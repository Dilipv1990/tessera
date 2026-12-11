// Loads local test users (server/seed/seed-users.json) and test customers
// (server/seed/seed-customers.csv) through the same validation the API uses.
// Neither file is committed: both are generated locally. Safe to re-run:
// customers are matched by name.
import { existsSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { config } from '../lib/config.ts';
import { parseCsv } from '../lib/csv.ts';
import { createPool } from '../lib/db.ts';
import { upsertUser } from '../platform/auth.ts';
import { Registry, ident, tableName, validate } from '../platform/metadata/index.ts';

const pool = createPool();
try {
  const usersFile = path.join(config.seedDir, 'seed-users.json');
  if (!existsSync(usersFile)) {
    console.warn('No server/seed/seed-users.json: create it as described under "Local files" in README.md. Skipping users.');
  } else {
    const { users } = JSON.parse(await readFile(usersFile, 'utf8')) as {
      users: { email: string; name: string; roles: string[]; password: string }[];
    };
    for (const u of users) {
      if (!u.email || !u.password) {
        throw new Error(`Fill in the login id and local test password for "${u.name}" in seed-users.json`);
      }
      await upsertUser(pool, u);
    }
    console.log(`users: ${users.length} upserted`);
  }

  const customersFile = path.join(config.seedDir, 'seed-customers.csv');
  if (!existsSync(customersFile)) {
    console.warn('No server/seed/seed-customers.csv: generate it locally (see "Seed data" in README.md). Skipping customers.');
  }
  const registry = await Registry.fromDirectory(config.metadataDir);
  const customer = registry.getEntity('Customer')!;
  const rows = existsSync(customersFile) ? parseCsv(await readFile(customersFile, 'utf8')) : [];
  let inserted = 0;
  for (const row of rows) {
    const { data, errors } = validate(customer, row, 'create');
    if (Object.keys(errors).length) throw new Error(`Bad seed row ${JSON.stringify(row)}: ${JSON.stringify(errors)}`);
    const table = ident(tableName(customer.name));
    const exists = await pool.query(`SELECT 1 FROM ${table} WHERE customer_name = $1`, [data.customer_name]);
    if (exists.rowCount) continue;
    const cols = [...Object.keys(data), 'owner'];
    await pool.query(
      `INSERT INTO ${table} (${cols.map(ident).join(', ')}) VALUES (${cols.map((_, i) => `$${i + 1}`).join(', ')})`,
      [...Object.values(data), 'seed'],
    );
    inserted++;
  }
  console.log(`customers: ${inserted} inserted, ${rows.length - inserted} already present`);
} finally {
  await pool.end();
}
