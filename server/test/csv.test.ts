import assert from 'node:assert/strict';
import { test } from 'node:test';
import { parseCsv } from '../src/lib/csv.ts';

test('parses quotes, escaped quotes, commas and CRLF', () => {
  const rows = parseCsv('﻿name,note\r\n"Alder, Finch","He said ""hi"""\r\nBirch,plain\r\n\r\n');
  assert.deepEqual(rows, [
    { name: 'Alder, Finch', note: 'He said "hi"' },
    { name: 'Birch', note: 'plain' },
  ]);
});

test('rejects an unterminated quote', () => {
  assert.throws(() => parseCsv('a\n"oops'), /quoted field/);
});
