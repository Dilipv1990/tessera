import { useEffect, useState, type FormEvent } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom';
import { api, ApiError, slug } from '../lib/api.ts';
import type { EntityDef, FieldDef, Row } from '../lib/types.ts';
import { FieldInput, type FormValue } from './FieldInput.tsx';
import { useEntityMeta } from './useEntityMeta.ts';

type Values = Record<string, FormValue>;

function initialValues(meta: EntityDef, row: Row | null): Values {
  const v: Values = {};
  for (const f of meta.fields) {
    const raw = row ? row[f.name] : f.default;
    v[f.name] = f.type === 'boolean' ? raw === true : raw === null || raw === undefined ? '' : String(raw);
  }
  return v;
}

/** Mirrors the server's required check so the user gets instant feedback; the server stays the source of truth. */
function clientErrors(fields: FieldDef[], values: Values): Record<string, string> {
  const errors: Record<string, string> = {};
  for (const f of fields) {
    if (f.required && f.type !== 'boolean' && String(values[f.name] ?? '').trim() === '') errors[f.name] = `${f.label} is required`;
  }
  return errors;
}

export function FormView() {
  const { entity, id } = useParams();
  const isNew = !id;
  const { meta, error: metaError } = useEntityMeta(entity);
  const navigate = useNavigate();
  const location = useLocation();
  const [row, setRow] = useState<Row | null>(null);
  const [values, setValues] = useState<Values>({});
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [banner, setBanner] = useState<{ kind: 'ok' | 'error'; text: string } | null>(
    (location.state as { saved?: boolean } | null)?.saved ? { kind: 'ok', text: 'Saved' } : null,
  );
  const [loadError, setLoadError] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!meta) return;
    if (isNew) { setRow(null); setValues(initialValues(meta, null)); return; }
    api.get(meta.name, id!).then((r) => { setRow(r); setValues(initialValues(meta, r)); }).catch((e: Error) => setLoadError(e.message));
  }, [meta, id, isNew]);

  if (metaError) return <p className="error pad">{metaError}</p>;
  if (loadError) return <p className="error pad">{loadError}</p>;
  if (!meta || (!isNew && !row)) return <p className="muted pad">Loading…</p>;

  const title = isNew ? `New ${meta.label}` : String(row?.[meta.titleField ?? 'id'] ?? meta.label);

  async function save(e: FormEvent) {
    e.preventDefault();
    const local = clientErrors(meta!.fields, values);
    setErrors(local);
    if (Object.keys(local).length) { setBanner({ kind: 'error', text: 'Please fix the highlighted fields' }); return; }
    setBusy(true);
    setBanner(null);
    try {
      if (isNew) {
        const created = await api.create(meta!.name, values);
        navigate(`/app/${slug(meta!.name)}/${created.id}`, { replace: true, state: { saved: true } });
      } else {
        const updated = await api.update(meta!.name, id!, values);
        setRow(updated);
        setValues(initialValues(meta!, updated));
        setBanner({ kind: 'ok', text: 'Saved' });
      }
    } catch (err) {
      if (err instanceof ApiError) {
        setErrors(err.fields);
        setBanner({ kind: 'error', text: err.message });
      } else setBanner({ kind: 'error', text: 'Could not reach the server' });
    } finally {
      setBusy(false);
    }
  }

  async function remove() {
    if (!window.confirm(`Delete this ${meta!.label.toLowerCase()}? This cannot be undone.`)) return;
    try {
      await api.remove(meta!.name, id!);
      navigate(`/app/${slug(meta!.name)}`);
    } catch (err) {
      setBanner({ kind: 'error', text: (err as Error).message });
    }
  }

  return (
    <section className="page">
      <div className="page-head">
        <div>
          <Link to={`/app/${slug(meta.name)}`} className="back">← Back to list</Link>
          <h1>{title}</h1>
        </div>
        <div className="actions">
          {!isNew && <button type="button" className="danger" onClick={() => void remove()}>Delete</button>}
          <button type="submit" form="record-form" className="primary" disabled={busy}>{busy ? 'Saving…' : 'Save'}</button>
        </div>
      </div>
      {banner && <p className={`banner ${banner.kind}`} role={banner.kind === 'error' ? 'alert' : 'status'}>{banner.text}</p>}
      <form id="record-form" className="form-grid" onSubmit={save} noValidate>
        {meta.fields.map((f) => (
          <FieldInput
            key={f.name}
            field={f}
            value={values[f.name] ?? ''}
            error={errors[f.name]}
            onChange={(v) => {
              setValues((prev) => ({ ...prev, [f.name]: v }));
              if (banner?.kind === 'ok') setBanner(null);
            }}
          />
        ))}
      </form>
    </section>
  );
}
