// Metadata v0: the shape of *.entity.json files. Task 02 extends the field types.
export const FIELD_TYPES = ['text', 'longtext', 'number', 'money', 'boolean', 'date', 'select'] as const;
export type FieldType = (typeof FIELD_TYPES)[number];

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

/** The value of one field as stored/returned: decimals and dates stay strings. */
export type FieldValue = string | boolean | null;
export type RecordData = Record<string, FieldValue>;

export const SYSTEM_COLUMNS = ['id', 'created_at', 'modified_at', 'owner'] as const;
