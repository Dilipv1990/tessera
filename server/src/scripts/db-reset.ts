// Creates the development and test databases if they are missing, then wipes
// the public schema of each and re-runs migrations + metadata table sync.
// Usage: npm run db:reset            (both databases)
import pg from 'pg';
import { config } from '../lib/config.ts';
import { ensureTable, Registry } from '../platform/metadata/index.ts';
import { runMigrations } from '../platform/migrate.ts';

async function ensureDatabase(url: string): Promise<void> {
  const target = new URL(url);
  const dbName = decodeURIComponent(target.pathname.slice(1));
  if (!/^[a-z_][a-z0-9_]*$/.test(dbName)) throw new Error(`Refusing unusual database name "${dbName}"`);
  const admin = new URL(url);
  admin.pathname = '/postgres';
  const client = new pg.Client({ connectionString: admin.toString() });
  await client.connect();
  try {
    const exists = (await client.query('SELECT 1 FROM pg_database WHERE datname = $1', [dbName])).rowCount;
    if (!exists) {
      await client.query(`CREATE DATABASE "${dbName}"`);
      console.log(`created database ${dbName}`);
    }
  } finally {
    await client.end();
  }
}

async function reset(url: string): Promise<void> {
  await ensureDatabase(url);
  const pool = new pg.Pool({ connectionString: url });
  try {
    await pool.query('DROP SCHEMA public CASCADE; CREATE SCHEMA public;');
    const applied = await runMigrations(pool);
    const registry = await Registry.fromDirectory(config.metadataDir);
    for (const def of registry.listEntities()) await ensureTable(pool, def);
    const name = new URL(url).pathname.slice(1);
    console.log(`reset ${name}: ${applied.length} migration(s), ${registry.listEntities().length} entity table(s)`);
  } finally {
    await pool.end();
  }
}

const urls = [process.env.DATABASE_URL, process.env.TEST_DATABASE_URL].filter((u): u is string => !!u);
if (urls.length === 0) {
  console.error('DATABASE_URL / TEST_DATABASE_URL are not set. Create .env first (see "Local files" in README.md).');
  process.exit(1);
}
for (const url of urls) await reset(url);
