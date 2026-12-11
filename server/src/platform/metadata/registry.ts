import { readdir, readFile } from 'node:fs/promises';
import path from 'node:path';
import { FIELD_TYPES, SYSTEM_COLUMNS, type EntityDef } from './types.ts';

const IDENT = /^[a-z][a-z0-9_]{0,62}$/;

export class MetadataError extends Error {}

/** Table name for an entity: "Customer" -> "customer", "SalesOrder" -> "sales_order". */
export function tableName(entity: string): string {
  return entity.replace(/([a-z0-9])([A-Z])/g, '$1_$2').toLowerCase();
}

/** Throws a MetadataError describing every problem in the definition. */
export function checkEntity(def: EntityDef, source = def?.name ?? 'entity'): EntityDef {
  const problems: string[] = [];
  if (!def || typeof def !== 'object') throw new MetadataError(`${source}: not an object`);
  if (!/^[A-Z][A-Za-z0-9]*$/.test(def.name ?? '')) problems.push('name must be PascalCase letters/digits');
  if (!def.label) problems.push('label is required');
  if (!def.module) problems.push('module is required');
  if (!Array.isArray(def.fields) || def.fields.length === 0) problems.push('fields must be a non-empty array');
  const seen = new Set<string>();
  for (const f of def.fields ?? []) {
    const where = `field "${f?.name}"`;
    if (!IDENT.test(f?.name ?? '')) problems.push(`${where}: name must be snake_case`);
    if ((SYSTEM_COLUMNS as readonly string[]).includes(f.name)) problems.push(`${where}: name is reserved`);
    if (seen.has(f.name)) problems.push(`${where}: duplicate`);
    seen.add(f.name);
    if (!f.label) problems.push(`${where}: label is required`);
    if (!(FIELD_TYPES as readonly string[]).includes(f.type)) problems.push(`${where}: unknown type "${f.type}"`);
    if (f.type === 'select' && (!Array.isArray(f.options) || f.options.length === 0)) {
      problems.push(`${where}: select needs options`);
    }
    if (f.maxLength !== undefined && (!Number.isInteger(f.maxLength) || f.maxLength < 1)) {
      problems.push(`${where}: maxLength must be a positive integer`);
    }
  }
  if (def.titleField && !seen.has(def.titleField)) problems.push(`titleField "${def.titleField}" is not a field`);
  for (const c of def.listView?.columns ?? []) if (!seen.has(c)) problems.push(`listView column "${c}" is not a field`);
  if (!IDENT.test(tableName(def.name ?? ''))) problems.push('derived table name is not a valid identifier');
  if (problems.length) throw new MetadataError(`${source}: ${problems.join('; ')}`);
  return def;
}

export class Registry {
  private byKey = new Map<string, EntityDef>();

  static async fromDirectory(dir: string): Promise<Registry> {
    const reg = new Registry();
    const files = (await readdir(dir)).filter((f) => f.endsWith('.entity.json')).sort();
    for (const file of files) {
      const raw = JSON.parse(await readFile(path.join(dir, file), 'utf8')) as EntityDef & { _comment?: string };
      delete raw._comment;
      reg.add(checkEntity(raw, file));
    }
    return reg;
  }

  add(def: EntityDef): void {
    const key = def.name.toLowerCase();
    if (this.byKey.has(key)) throw new MetadataError(`Entity ${def.name} is defined twice`);
    this.byKey.set(key, def);
  }

  /** Case-insensitive lookup; accepts "Customer", "customer" or the table name "sales_order". */
  getEntity(name: string): EntityDef | undefined {
    const key = name.toLowerCase().replace(/_/g, '');
    return this.byKey.get(key) ?? [...this.byKey.values()].find((d) => tableName(d.name) === name.toLowerCase());
  }

  listEntities(): EntityDef[] {
    return [...this.byKey.values()].sort((a, b) => a.module.localeCompare(b.module) || a.label.localeCompare(b.label));
  }
}
