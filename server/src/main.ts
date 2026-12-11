import { buildApp } from './app.ts';
import { config } from './lib/config.ts';
import { createPool } from './lib/db.ts';

const pool = createPool();
const app = await buildApp({ pool, logger: true });
await app.listen({ port: config.port, host: '127.0.0.1' });

const shutdown = async () => {
  await app.close();
  await pool.end();
  process.exit(0);
};
process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
