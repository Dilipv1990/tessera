import type { FieldDef } from './types.ts';

/** Display formatting for list cells. Money stays a decimal string; only grouping is added. */
export function formatValue(field: FieldDef | undefined, value: unknown): string {
  if (value === null || value === undefined || value === '') return '';
  if (!field) return String(value);
  switch (field.type) {
    case 'boolean':
      return value ? 'Yes' : 'No';
    case 'money': {
      const [int = '0', frac = '00'] = String(value).split('.');
      const neg = int.startsWith('-');
      const digits = neg ? int.slice(1) : int;
      return `${neg ? '-' : ''}${digits.replace(/\B(?=(\d{3})+(?!\d))/g, ',')}.${frac.padEnd(2, '0')}`;
    }
    default:
      return String(value);
  }
}
