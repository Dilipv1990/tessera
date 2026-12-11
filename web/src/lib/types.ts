// Mirrors server/src/platform/metadata/types.ts (v0). Kept separate so the web
// app has no build-time dependency on server code.
export type FieldType = 'text' | 'longtext' | 'number' | 'money' | 'boolean' | 'date' | 'select';

export interface FieldDef {
  name: string;
  label: string;
  type: FieldType;
  required?: boolean;
  unique?: boolean;
  maxLength?: number;
  format?: 'email';
  options?: string[];
  default?: string | number | boolean | null;
}

export interface EntityDef {
  name: string;
  label: string;
  module: string;
  titleField?: string;
  fields: FieldDef[];
  listView?: { columns?: string[]; defaultSort?: string };
}

export interface EntitySummary { name: string; label: string; module: string }
export type Row = Record<string, string | boolean | null> & { id: string };
export interface ListResult { data: Row[]; total: number; page: number; pageSize: number }
export interface User { id: string; email: string; name: string; roles: string[] }
