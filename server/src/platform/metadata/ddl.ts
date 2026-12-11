import type pg from 'pg';
import { tableName } from './registry.ts';
import type { EntityDef, FieldDef } from './types.ts';

/** Quotes an identifier. Names are already validated by checkEntity; this is defence in depth. */
export function ident(name: string): string {
  if (!/^[a-z][a-z0-9_]*$/.test(name)) throw new Error(`Unsafe identifier: ${name}`);
  return `"${name}"`;
}

export function columnType(f: FieldDef): string {
  switch (f.type) {
    case 'text': return f.maxLength ? `varchar(${f.maxLength})` : 'text';
    case 'longtext': return 'text';
    case 'select': return 'text';
    case 'number': return 'numeric';
    case 'money': return 'numeric(18,2)';
    case 'boolean': return 'boolean';
    case 'date': return 'date';
  }
}

/**
 * v0 schema sync: creates the table if it is missing and adds columns for new
 * fields. It never drops or retypes anything; that is task 02 (migrations).
 */
export async function ensureTable(pool: pg.Pool, def: EntityDef): Promise<{ created: boolean; addedColumns: string[] }> {
  const table = tableName(def.name);
  const exists = (await pool.query('SELECT to_regclass($1) AS t', [`public.${table}`])).rows[0].t !== null;
  if (!exists) {
    await pool.query(`CREATE TABLE ${ident(table)} (
      id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
      created_at timestamptz NOT NULL DEFAULT now(),
      modified_at timestamptz NOT NULL DEFAULT now(),
      owner text
    )`);
  }
  const existing = new Set(
    (await pool.query<{ column_name: string }>(
      `SELECT column_name FROM information_schema.columns WHERE table_schema = 'public' AND table_name = $1`,
      [table],
    )).rows.map((r) => r.column_name),
  );
  const added: string[] = [];
  for (const f of def.fields) {
    if (existing.has(f.name)) continue;
    await pool.query(`ALTER TABLE ${ident(table)} ADD COLUMN ${ident(f.name)} ${columnType(f)}`);
    added.push(f.name);
  }
  for (const f of def.fields.filter((x) => x.unique)) {
    // Case-insensitive uniqueness for text; one index per unique field.
    const expr = f.type === 'text' || f.type === 'longtext' ? `lower(${ident(f.name)})` : ident(f.name);
    await pool.query(`CREATE UNIQUE INDEX IF NOT EXISTS ${ident(`${table}_${f.name}_uniq`)} ON ${ident(table)} (${expr})`);
  }
  return { created: !exists, addedColumns: added };
}
