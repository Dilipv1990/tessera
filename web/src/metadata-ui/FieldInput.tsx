import type { FieldDef } from '../lib/types.ts';

export type FormValue = string | boolean;

interface Props {
  field: FieldDef;
  value: FormValue;
  error?: string;
  onChange: (value: FormValue) => void;
}

/** One input rendered from field metadata. The label is always tied to the input for accessibility. */
export function FieldInput({ field, value, error, onChange }: Props) {
  const id = `f-${field.name}`;
  const describedBy = error ? `${id}-error` : undefined;
  const common = { id, name: field.name, 'aria-invalid': !!error, 'aria-describedby': describedBy };
  let input: React.ReactNode;

  switch (field.type) {
    case 'boolean':
      return (
        <div className={`field checkbox ${error ? 'has-error' : ''}`}>
          <input {...common} type="checkbox" checked={value === true} onChange={(e) => onChange(e.target.checked)} />
          <label htmlFor={id}>{field.label}</label>
          {error && <p id={describedBy} className="error">{error}</p>}
        </div>
      );
    case 'select':
      input = (
        <select {...common} value={String(value)} onChange={(e) => onChange(e.target.value)}>
          <option value="">{field.required ? 'Select…' : '(none)'}</option>
          {field.options?.map((o) => <option key={o} value={o}>{o}</option>)}
        </select>
      );
      break;
    case 'longtext':
      input = <textarea {...common} rows={4} value={String(value)} onChange={(e) => onChange(e.target.value)} />;
      break;
    case 'date':
      input = <input {...common} type="date" value={String(value)} onChange={(e) => onChange(e.target.value)} />;
      break;
    case 'money':
    case 'number':
      input = (
        <input {...common} type="text" inputMode="decimal" className="num" value={String(value)} onChange={(e) => onChange(e.target.value)} />
      );
      break;
    default:
      input = (
        <input
          {...common}
          type={field.format === 'email' ? 'email' : 'text'}
          maxLength={field.maxLength}
          value={String(value)}
          onChange={(e) => onChange(e.target.value)}
        />
      );
  }

  return (
    <div className={`field ${error ? 'has-error' : ''}`}>
      <label htmlFor={id}>
        {field.label}
        {field.required && <span className="req" aria-hidden="true"> *</span>}
      </label>
      {input}
      {error && <p id={describedBy} className="error">{error}</p>}
    </div>
  );
}
