import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { api, slug } from '../lib/api.ts';
import { formatValue } from '../lib/format.ts';
import type { ListResult } from '../lib/types.ts';
import { useEntityMeta } from './useEntityMeta.ts';

const PAGE_SIZE = 20;

export function ListView() {
  const { entity } = useParams();
  const { meta, error: metaError } = useEntityMeta(entity);
  const navigate = useNavigate();
  const [result, setResult] = useState<ListResult | null>(null);
  const [error, setError] = useState('');
  const [page, setPage] = useState(1);
  const [sort, setSort] = useState<string | null>(null);
  const [filters, setFilters] = useState<Record<string, string>>({});

  // Reset view state when switching entities.
  useEffect(() => { setPage(1); setSort(null); setFilters({}); setResult(null); }, [entity]);

  const columns = useMemo(() => {
    if (!meta) return [];
    const names = meta.listView?.columns ?? meta.fields.slice(0, 5).map((f) => f.name);
    return names.map((n) => meta.fields.find((f) => f.name === n)!).filter(Boolean);
  }, [meta]);
  const filterable = useMemo(() => meta?.fields.filter((f) => f.type === 'select' || f.type === 'boolean') ?? [], [meta]);
  const activeSort = sort ?? meta?.listView?.defaultSort ?? 'created_at desc';

  useEffect(() => {
    if (!meta) return;
    let live = true;
    const params: Record<string, string> = { page: String(page), pageSize: String(PAGE_SIZE), sort: activeSort };
    for (const [k, v] of Object.entries(filters)) if (v !== '') params[k] = v;
    api.list(meta.name, params)
      .then((r) => { if (live) { setResult(r); setError(''); } })
      .catch((e: Error) => live && setError(e.message));
    return () => { live = false; };
  }, [meta, page, activeSort, filters]);

  if (metaError) return <p className="error pad">{metaError}</p>;
  if (!meta) return <p className="muted pad">Loading…</p>;

  const [sortField, sortDir] = activeSort.split(' ');
  const toggleSort = (field: string) => {
    setSort(sortField === field && sortDir === 'asc' ? `${field} desc` : `${field} asc`);
    setPage(1);
  };
  const pages = result ? Math.max(1, Math.ceil(result.total / PAGE_SIZE)) : 1;
  const titleField = meta.titleField ?? columns[0]?.name;

  return (
    <section className="page">
      <div className="page-head">
        <h1>{meta.label}</h1>
        <div className="actions">
          <button type="button" className="primary" onClick={() => navigate(`/app/${slug(meta.name)}/new`)}>New</button>
        </div>
      </div>

      {filterable.length > 0 && (
        <div className="filters" role="group" aria-label="Filters">
          {filterable.map((f) => (
            <label key={f.name}>
              {f.label}
              <select
                value={filters[f.name] ?? ''}
                onChange={(e) => { setFilters((p) => ({ ...p, [f.name]: e.target.value })); setPage(1); }}
              >
                <option value="">All</option>
                {f.type === 'boolean'
                  ? [<option key="t" value="true">Yes</option>, <option key="f" value="false">No</option>]
                  : f.options?.map((o) => <option key={o} value={o}>{o}</option>)}
              </select>
            </label>
          ))}
        </div>
      )}

      {error && <p className="error" role="alert">{error}</p>}

      <table className="list">
        <thead>
          <tr>
            {columns.map((c) => (
              <th key={c.name} aria-sort={sortField === c.name ? (sortDir === 'asc' ? 'ascending' : 'descending') : 'none'}
                className={c.type === 'money' || c.type === 'number' ? 'num' : undefined}>
                <button type="button" className="sort" onClick={() => toggleSort(c.name)}>
                  {c.label}{sortField === c.name ? (sortDir === 'asc' ? ' ▲' : ' ▼') : ''}
                </button>
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {result?.data.map((row) => (
            <tr key={row.id} onClick={() => navigate(`/app/${slug(meta.name)}/${row.id}`)}>
              {columns.map((c) => (
                <td key={c.name} className={c.type === 'money' || c.type === 'number' ? 'num' : undefined}>
                  {c.name === titleField
                    ? <Link to={`/app/${slug(meta.name)}/${row.id}`} onClick={(e) => e.stopPropagation()}>{formatValue(c, row[c.name]) || '(untitled)'}</Link>
                    : formatValue(c, row[c.name])}
                </td>
              ))}
            </tr>
          ))}
          {result && result.data.length === 0 && (
            <tr><td colSpan={columns.length} className="muted">No records match.</td></tr>
          )}
        </tbody>
      </table>

      <div className="pager">
        <span className="muted">{result ? `${result.total} record${result.total === 1 ? '' : 's'}` : 'Loading…'}</span>
        <button type="button" disabled={page <= 1} onClick={() => setPage(page - 1)}>Previous</button>
        <span>Page {page} of {pages}</span>
        <button type="button" disabled={page >= pages} onClick={() => setPage(page + 1)}>Next</button>
      </div>
    </section>
  );
}
