import type { FastifyInstance, FastifyReply } from 'fastify';
import type pg from 'pg';
import { ident, tableName, validate, type EntityDef, type Registry } from '../platform/metadata/index.ts';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const RESERVED_QUERY = new Set(['page', 'pageSize', 'sort']);
const SYSTEM_SORTABLE = ['created_at', 'modified_at'];

type EntityParams = { entity: string };
type RecordParams = { entity: string; id: string };

function notFound(reply: FastifyReply, message: string) {
  return reply.code(404).send({ error: 'NOT_FOUND', message });
}

function uniqueViolation(err: unknown, def: EntityDef) {
  const e = err as { code?: string; constraint?: string };
  if (e.code !== '23505') return null;
  const table = tableName(def.name);
  const field = def.fields.find((f) => e.constraint === `${table}_${f.name}_uniq`);
  return {
    error: 'DUPLICATE',
    message: field ? `${field.label} must be unique; this value is already used` : 'This record already exists',
    fields: field ? { [field.name]: `${field.label} is already used` } : {},
  };
}

export async function resourceRoutes(app: FastifyInstance, opts: { pool: pg.Pool; registry: Registry }) {
  const { pool, registry } = opts;

  const resolve = (name: string) => registry.getEntity(name);

  // LIST: ?page=1&pageSize=20&sort=field%20desc&<field>=<value> (equality filters)
  app.get<{ Params: EntityParams; Querystring: Record<string, string> }>('/api/resource/:entity', async (req, reply) => {
    const def = resolve(req.params.entity);
    if (!def) return notFound(reply, `Unknown entity "${req.params.entity}"`);
    const q = req.query;

    const page = Math.max(1, Number.parseInt(q.page ?? '1', 10) || 1);
    const pageSize = Math.min(200, Math.max(1, Number.parseInt(q.pageSize ?? '20', 10) || 20));

    const filterInput: Record<string, string> = {};
    for (const [k, v] of Object.entries(q)) if (!RESERVED_QUERY.has(k)) filterInput[k] = v;
    const { data: filters, errors } = validate(def, filterInput, 'update');
    if (Object.keys(errors).length) return reply.code(400).send({ error: 'BAD_FILTER', fields: errors });

    const where: string[] = [];
    const params: unknown[] = [];
    for (const [field, value] of Object.entries(filters)) {
      if (value === null) where.push(`${ident(field)} IS NULL`);
      else { params.push(value); where.push(`${ident(field)} = $${params.length}`); }
    }

    const sortSpec = (q.sort ?? def.listView?.defaultSort ?? 'created_at desc').trim().split(/\s+/);
    const sortField = sortSpec[0]!;
    const sortDir = (sortSpec[1] ?? 'asc').toLowerCase();
    const sortable = new Set([...def.fields.map((f) => f.name), ...SYSTEM_SORTABLE]);
    if (!sortable.has(sortField) || !['asc', 'desc'].includes(sortDir)) {
      return reply.code(400).send({ error: 'BAD_SORT', message: `Cannot sort by "${q.sort}"` });
    }

    const table = ident(tableName(def.name));
    const whereSql = where.length ? `WHERE ${where.join(' AND ')}` : '';
    const total = Number((await pool.query(`SELECT count(*) AS n FROM ${table} ${whereSql}`, params)).rows[0].n);
    params.push(pageSize, (page - 1) * pageSize);
    const { rows } = await pool.query(
      // id as a tie-breaker keeps paging stable when sort values repeat
      `SELECT * FROM ${table} ${whereSql} ORDER BY ${ident(sortField)} ${sortDir} NULLS LAST, id
       LIMIT $${params.length - 1} OFFSET $${params.length}`,
      params,
    );
    return { data: rows, total, page, pageSize };
  });

  app.get<{ Params: RecordParams }>('/api/resource/:entity/:id', async (req, reply) => {
    const def = resolve(req.params.entity);
    if (!def) return notFound(reply, `Unknown entity "${req.params.entity}"`);
    if (!UUID.test(req.params.id)) return notFound(reply, 'Record not found');
    const { rows } = await pool.query(`SELECT * FROM ${ident(tableName(def.name))} WHERE id = $1`, [req.params.id]);
    return rows[0] ?? notFound(reply, 'Record not found');
  });

  app.post<{ Params: EntityParams }>('/api/resource/:entity', async (req, reply) => {
    const def = resolve(req.params.entity);
    if (!def) return notFound(reply, `Unknown entity "${req.params.entity}"`);
    const { data, errors } = validate(def, req.body, 'create');
    if (Object.keys(errors).length) {
      return reply.code(400).send({ error: 'VALIDATION', message: 'Please fix the highlighted fields', fields: errors });
    }
    const cols = Object.keys(data);
    const values = cols.map((c) => data[c]);
    cols.push('owner');
    values.push(req.user?.email ?? null);
    try {
      const { rows } = await pool.query(
        `INSERT INTO ${ident(tableName(def.name))} (${cols.map(ident).join(', ')})
         VALUES (${cols.map((_, i) => `$${i + 1}`).join(', ')}) RETURNING *`,
        values,
      );
      return reply.code(201).send(rows[0]);
    } catch (err) {
      const dup = uniqueViolation(err, def);
      if (dup) return reply.code(409).send(dup);
      throw err;
    }
  });

  app.put<{ Params: RecordParams }>('/api/resource/:entity/:id', async (req, reply) => {
    const def = resolve(req.params.entity);
    if (!def) return notFound(reply, `Unknown entity "${req.params.entity}"`);
    if (!UUID.test(req.params.id)) return notFound(reply, 'Record not found');
    const { data, errors } = validate(def, req.body, 'update');
    if (Object.keys(errors).length) {
      return reply.code(400).send({ error: 'VALIDATION', message: 'Please fix the highlighted fields', fields: errors });
    }
    const cols = Object.keys(data);
    const sets = cols.map((c, i) => `${ident(c)} = $${i + 1}`);
    sets.push('modified_at = now()');
    try {
      const { rows } = await pool.query(
        `UPDATE ${ident(tableName(def.name))} SET ${sets.join(', ')} WHERE id = $${cols.length + 1} RETURNING *`,
        [...cols.map((c) => data[c]), req.params.id],
      );
      return rows[0] ?? notFound(reply, 'Record not found');
    } catch (err) {
      const dup = uniqueViolation(err, def);
      if (dup) return reply.code(409).send(dup);
      throw err;
    }
  });

  app.delete<{ Params: RecordParams }>('/api/resource/:entity/:id', async (req, reply) => {
    const def = resolve(req.params.entity);
    if (!def) return notFound(reply, `Unknown entity "${req.params.entity}"`);
    if (!UUID.test(req.params.id)) return notFound(reply, 'Record not found');
    const { rowCount } = await pool.query(`DELETE FROM ${ident(tableName(def.name))} WHERE id = $1`, [req.params.id]);
    return rowCount ? { ok: true } : notFound(reply, 'Record not found');
  });
}
