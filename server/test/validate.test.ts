import assert from 'node:assert/strict';
import { test } from 'node:test';
import { checkEntity, normaliseMoney, validate, type EntityDef } from '../src/platform/metadata/index.ts';

const customer: EntityDef = {
  name: 'Customer', label: 'Customer', module: 'Sales',
  fields: [
    { name: 'customer_name', label: 'Customer name', type: 'text', required: true, maxLength: 10 },
    { name: 'email', label: 'Email', type: 'text', format: 'email' },
    { name: 'customer_type', label: 'Type', type: 'select', options: ['Company', 'Individual'], default: 'Company' },
    { name: 'credit_limit', label: 'Credit limit', type: 'money', default: 0 },
    { name: 'is_active', label: 'Active', type: 'boolean', default: true },
    { name: 'since', label: 'Customer since', type: 'date' },
    { name: 'score', label: 'Score', type: 'number' },
  ],
};

test('create applies defaults and normalises money', () => {
  const { data, errors } = validate(customer, { customer_name: 'Alder', credit_limit: '12.5' }, 'create');
  assert.deepEqual(errors, {});
  assert.equal(data.credit_limit, '12.50');
  assert.equal(data.customer_type, 'Company');
  assert.equal(data.is_active, true);
  assert.equal(data.since, null);
});

test('required, maxLength, email, select, date, money precision', () => {
  const { errors } = validate(customer, {
    customer_name: '', email: 'not-an-email', customer_type: 'Partner',
    credit_limit: '1.005', since: '2025-02-30', score: 'abc',
  }, 'create');
  assert.equal(errors.customer_name, 'Customer name is required');
  assert.match(errors.email!, /valid email/);
  assert.match(errors.customer_type!, /one of: Company, Individual/);
  assert.match(errors.credit_limit!, /at most 2 decimal/);
  assert.match(errors.since!, /YYYY-MM-DD/);
  assert.match(errors.score!, /must be a number/);
  assert.match(validate(customer, { customer_name: 'x'.repeat(11) }, 'create').errors.customer_name!, /at most 10/);
});

test('update is partial and rejects unknown fields', () => {
  const ok = validate(customer, { credit_limit: '7' }, 'update');
  assert.deepEqual(ok, { data: { credit_limit: '7.00' }, errors: {} });
  const bad = validate(customer, { colour: 'red' }, 'update');
  assert.match(bad.errors.colour!, /Unknown field/);
});

test('money never goes through floats', () => {
  assert.equal(normaliseMoney('0.1'), '0.10');
  assert.equal(normaliseMoney('-0'), '0.00');
  assert.equal(normaliseMoney('007.5'), '7.50');
  assert.equal(normaliseMoney('99999999999999999.99'), '99999999999999999.99');
});

test('checkEntity reports every metadata problem', () => {
  assert.throws(
    () => checkEntity({ name: 'bad name', label: '', module: 'X', fields: [
      { name: 'id', label: 'Id', type: 'text' },
      { name: 'kind', label: 'Kind', type: 'select' },
      { name: 'kind', label: 'Kind', type: 'colour' as never },
    ] }),
    (err: Error) => /PascalCase/.test(err.message) && /reserved/.test(err.message) &&
      /select needs options/.test(err.message) && /duplicate/.test(err.message) && /unknown type/.test(err.message),
  );
});
