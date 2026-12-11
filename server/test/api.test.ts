// Integration tests against a real PostgreSQL database (TEST_DATABASE_URL).
// Each run wipes that database's public schema first. Skipped if the variable is unset.
import assert from 'node:assert/strict';
import { mkdtemp, copyFile, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { after, before, describe, test } from 'node:test';
import pg from 'pg';
import { buildApp } from '../src/app.ts';
import { config } from '../src/lib/config.ts';
import { upsertUser } from '../src/platform/auth.ts';

const url = process.env.TEST_DATABASE_URL;
const TEST_PASSWORD = `local-test-${Math.random().toString(36).slice(2)}`;
// Login id generated per run; the login endpoint only needs a unique, case-insensitive string.
const TEST_LOGIN = `test-admin-${Math.random().toString(36).slice(2)}`;

describe('API', { skip: !url && 'TEST_DATABASE_URL not set' }, () => {
  let pool: pg.Pool;
  let app: Awaited<ReturnType<typeof buildApp>>;
  let cookie = '';

  before(async () => {
    pool = new pg.Pool({ connectionString: url });
    await pool.query('DROP SCHEMA public CASCADE; CREATE SCHEMA public;');
    // Metadata dir = the real entities + one extra entity, to prove no code is needed for new entities.
    const dir = await mkdtemp(path.join(os.tmpdir(), 'tessera-meta-'));
    for (const f of ['customer.entity.json', 'item.entity.json']) await copyFile(path.join(config.metadataDir, f), path.join(dir, f));
    await writeFile(path.join(dir, 'supplier.entity.json'), JSON.stringify({
      name: 'Supplier', label: 'Supplier', module: 'Buying',
      fields: [{ name: 'supplier_name', label: 'Supplier name', type: 'text', required: true }],
    }));
    app = await buildApp({ pool, metadataDir: dir });
    await upsertUser(pool, { email: TEST_LOGIN, name: 'Test Admin', roles: ['System Manager'], password: TEST_PASSWORD });
  });

  after(async () => {
    await app?.close();
    await pool?.end();
  });

  test('rejects requests without a session', async () => {
    const res = await app.inject({ method: 'GET', url: '/api/resource/customer' });
    assert.equal(res.statusCode, 401);
  });

  test('rejects a wrong password with a generic message', async () => {
    const res = await app.inject({ method: 'POST', url: '/api/auth/login', payload: { email: TEST_LOGIN, password: 'wrong' } });
    assert.equal(res.statusCode, 401);
    assert.equal(res.json().message, 'Email or password is incorrect');
  });

  test('logs in', async () => {
    const res = await app.inject({ method: 'POST', url: '/api/auth/login', payload: { email: TEST_LOGIN.toUpperCase(), password: TEST_PASSWORD } });
    assert.equal(res.statusCode, 200);
    const set = res.cookies.find((c) => c.name === 'tessera_session');
    assert.ok(set?.httpOnly);
    cookie = `tessera_session=${set!.value}`;
    const me = await app.inject({ method: 'GET', url: '/api/auth/me', headers: { cookie } });
    assert.equal(me.json().user.email, TEST_LOGIN);
  });

  test('lists metadata, including an entity added without code', async () => {
    const res = await app.inject({ method: 'GET', url: '/api/meta', headers: { cookie } });
    assert.deepEqual(res.json().entities.map((e: { name: string }) => e.name).sort(), ['Customer', 'Item', 'Supplier']);
    const meta = await app.inject({ method: 'GET', url: '/api/meta/customer', headers: { cookie } });
    assert.equal(meta.json().titleField, 'customer_name');
  });

  test('create, read, update, filter, sort and delete', async () => {
    const created = await app.inject({ method: 'POST', url: '/api/resource/customer', headers: { cookie },
      payload: { customer_name: 'Test Customer A', credit_limit: '750', since: '2026-01-15' } });
    assert.equal(created.statusCode, 201);
    const c = created.json();
    assert.equal(c.credit_limit, '750.00');
    assert.equal(c.since, '2026-01-15');
    assert.equal(c.customer_type, 'Company');
    assert.equal(c.owner, TEST_LOGIN);

    await app.inject({ method: 'POST', url: '/api/resource/customer', headers: { cookie },
      payload: { customer_name: 'Test Customer B', customer_type: 'Individual', credit_limit: '0' } });

    const upd = await app.inject({ method: 'PUT', url: `/api/resource/customer/${c.id}`, headers: { cookie }, payload: { credit_limit: '800.5' } });
    assert.equal(upd.json().credit_limit, '800.50');
    assert.equal(upd.json().customer_name, 'Test Customer A');

    const filtered = await app.inject({ method: 'GET', url: '/api/resource/customer?customer_type=Individual', headers: { cookie } });
    assert.deepEqual(filtered.json().data.map((r: { customer_name: string }) => r.customer_name), ['Test Customer B']);

    const sorted = await app.inject({ method: 'GET', url: '/api/resource/customer?sort=credit_limit%20desc', headers: { cookie } });
    assert.deepEqual(sorted.json().data.map((r: { customer_name: string }) => r.customer_name), ['Test Customer A', 'Test Customer B']);
    assert.equal(sorted.json().total, 2);

    const badSort = await app.inject({ method: 'GET', url: '/api/resource/customer?sort=password', headers: { cookie } });
    assert.equal(badSort.statusCode, 400);

    const del = await app.inject({ method: 'DELETE', url: `/api/resource/customer/${c.id}`, headers: { cookie } });
    assert.equal(del.statusCode, 200);
    const gone = await app.inject({ method: 'GET', url: `/api/resource/customer/${c.id}`, headers: { cookie } });
    assert.equal(gone.statusCode, 404);
  });

  test('validation errors come back per field', async () => {
    const res = await app.inject({ method: 'POST', url: '/api/resource/customer', headers: { cookie }, payload: { customer_type: 'Partner' } });
    assert.equal(res.statusCode, 400);
    const { fields } = res.json();
    assert.equal(fields.customer_name, 'Customer name is required');
    assert.match(fields.customer_type, /one of/);
  });

  test('unique fields return 409, case-insensitively', async () => {
    const make = (code: string) => app.inject({ method: 'POST', url: '/api/resource/item', headers: { cookie },
      payload: { item_code: code, item_name: 'Two-person tent', standard_price: '189' } });
    assert.equal((await make('TENT-2P')).statusCode, 201);
    const dup = await make('tent-2p');
    assert.equal(dup.statusCode, 409);
    assert.match(dup.json().fields.item_code, /already used/);
  });

  test('entity added only as a file works end to end', async () => {
    const res = await app.inject({ method: 'POST', url: '/api/resource/supplier', headers: { cookie }, payload: { supplier_name: 'Larch Mills' } });
    assert.equal(res.statusCode, 201);
  });

  test('logout ends the session', async () => {
    await app.inject({ method: 'POST', url: '/api/auth/logout', headers: { cookie } });
    const res = await app.inject({ method: 'GET', url: '/api/meta', headers: { cookie } });
    assert.equal(res.statusCode, 401);
  });
});
