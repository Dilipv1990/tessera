import type { EntityDef, FieldDef, FieldValue, RecordData } from './types.ts';

export type FieldErrors = Record<string, string>;

const DECIMAL = /^-?\d+(\.\d+)?$/;
const MONEY = /^-?\d+(\.\d{1,2})?$/;
const DATE = /^(\d{4})-(\d{2})-(\d{2})$/;
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function isValidDate(s: string): boolean {
  const m = DATE.exec(s);
  if (!m) return false;
  const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])];
  const dt = new Date(Date.UTC(y, mo - 1, d));
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === mo - 1 && dt.getUTCDate() === d;
}

/** Normalises a money string to exactly two decimals without float arithmetic. */
export function normaliseMoney(s: string): string {
  const neg = s.startsWith('-');
  const [int, frac = ''] = (neg ? s.slice(1) : s).split('.');
  const intPart = String(BigInt(int!)); // strips leading zeros
  return `${neg && (intPart !== '0' || /[1-9]/.test(frac)) ? '-' : ''}${intPart}.${frac.padEnd(2, '0')}`;
}

function isEmpty(v: unknown): boolean {
  return v === undefined || v === null || (typeof v === 'string' && v.trim() === '');
}

/** Converts one incoming value to its stored form, or returns an error message. */
function coerce(field: FieldDef, raw: unknown): { value?: FieldValue; error?: string } {
  const label = field.label;
  if (isEmpty(raw)) return { value: null };
  switch (field.type) {
    case 'text':
    case 'longtext': {
      if (typeof raw !== 'string' && typeof raw !== 'number') return { error: `${label} must be text` };
      const s = String(raw).trim();
      if (field.maxLength && s.length > field.maxLength) {
        return { error: `${label} must be at most ${field.maxLength} characters` };
      }
      if (field.format === 'email' && !EMAIL.test(s)) return { error: `${label} must be a valid email address` };
      return { value: s };
    }
    case 'select': {
      const s = String(raw);
      if (!field.options!.includes(s)) return { error: `${label} must be one of: ${field.options!.join(', ')}` };
      return { value: s };
    }
    case 'number': {
      const s = String(raw).trim();
      if (!DECIMAL.test(s)) return { error: `${label} must be a number` };
      return { value: s };
    }
    case 'money': {
      const s = String(raw).trim();
      if (!DECIMAL.test(s)) return { error: `${label} must be an amount like 1250.00` };
      if (!MONEY.test(s)) return { error: `${label} can have at most 2 decimal places` };
      return { value: normaliseMoney(s) };
    }
    case 'boolean': {
      if (typeof raw === 'boolean') return { value: raw };
      if (raw === 'true' || raw === '1' || raw === 1) return { value: true };
      if (raw === 'false' || raw === '0' || raw === 0) return { value: false };
      return { error: `${label} must be true or false` };
    }
    case 'date': {
      const s = String(raw).trim();
      if (!isValidDate(s)) return { error: `${label} must be a date in YYYY-MM-DD format` };
      return { value: s };
    }
  }
}

export interface ValidationResult {
  data: RecordData;
  errors: FieldErrors;
}

/**
 * Validates input against the entity's metadata.
 * mode "create": applies defaults and checks every required field.
 * mode "update": only fields present in the input are checked (partial update).
 */
export function validate(def: EntityDef, input: unknown, mode: 'create' | 'update'): ValidationResult {
  const data: RecordData = {};
  const errors: FieldErrors = {};
  const body = (input && typeof input === 'object' ? input : {}) as Record<string, unknown>;
  const known = new Set(def.fields.map((f) => f.name));

  for (const key of Object.keys(body)) {
    if (!known.has(key) && !['id', 'created_at', 'modified_at', 'owner'].includes(key)) {
      errors[key] = `Unknown field "${key}"`;
    }
  }

  for (const field of def.fields) {
    const present = Object.prototype.hasOwnProperty.call(body, field.name);
    if (mode === 'update' && !present) continue;
    let raw = body[field.name];
    if (mode === 'create' && isEmpty(raw) && field.default !== undefined) raw = field.default;
    const { value, error } = coerce(field, raw);
    if (error) { errors[field.name] = error; continue; }
    if (field.required && value === null) { errors[field.name] = `${field.label} is required`; continue; }
    data[field.name] = value ?? null;
  }
  return { data, errors };
}
