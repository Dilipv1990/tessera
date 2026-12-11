import pg from 'pg';
import { databaseUrl } from './config.ts';

// Keep DATE values as plain 'YYYY-MM-DD' strings: converting them to JS Dates
// shifts them by the local time zone. NUMERIC already comes back as a string,
// which is what we want for money (never parseFloat money).
pg.types.setTypeParser(1082, (v) => v);

export type Db = pg.Pool;

export function createPool(url = databaseUrl()): pg.Pool {
  return new pg.Pool({ connectionString: url, max: 10 });
}
