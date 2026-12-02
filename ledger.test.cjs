'use strict';

const assert = require('node:assert/strict');
const { test } = require('node:test');
const ledger = require('../ledger.js');

const record = (id, cents, year, month, day, description = '') =>
  ({ id, cents, timestamp: new Date(year, month - 1, day, 12).toISOString(), description });
const rows = [
  record('last-year', -500, 2025, 12, 31, 'Coffee'),
  record('income', 150000, 2026, 1, 2, 'Salary'),
  record('coffee', -599, 2026, 1, 3, 'Iced COFFEE'),
  record('lunch', -1200, 2026, 2, 1, '午餐'),
];

test('parses signs, whole amounts, decimal cents, and Unicode descriptions', () => {
  assert.deepEqual(ledger.parse('+10'), { cents: 1000, description: '' });
  assert.deepEqual(ledger.parse('-5.99 Coffee'), { cents: -599, description: 'Coffee' });
  assert.deepEqual(ledger.parse('  12.3 午餐  '), { cents: -1230, description: '午餐' });
  assert.deepEqual(ledger.parse('+0.01'), { cents: 1, description: '' });
});

test('rejects malformed, zero, and out-of-range amounts', () => {
  for (const input of ['', 'Coffee', '5.999', '-', '-0.00', '5Coffee', '1e3', '+90071992547409.92']) {
    assert.throws(() => ledger.parse(input));
  }
  assert.equal(ledger.parse('+90071992547409.91').cents, Number.MAX_SAFE_INTEGER);
});

test('adds cents exactly and formats very large totals', () => {
  const sum = ledger.totals([{ cents: 10 }, { cents: 20 }, { cents: -11 }]);
  assert.deepEqual(sum, { income: 30n, expenses: 11n, net: 19n });
  assert.equal(ledger.money(sum.net), '$0.19');
  assert.equal(ledger.money(BigInt(Number.MAX_SAFE_INTEGER) * 2n), '$180,143,985,094,819.82');
});

test('month and year totals follow local dates across the year boundary', () => {
  const current = ledger.dateKeys(new Date(2026, 0, 1));
  assert.deepEqual(current, { year: '2026', month: '2026-01', day: '2026-01-01' });
  assert.deepEqual(ledger.totals(ledger.select(rows, { period: current.month })),
    { income: 150000n, expenses: 599n, net: 149401n });
  assert.deepEqual(ledger.totals(ledger.select(rows, { period: current.year })),
    { income: 150000n, expenses: 1799n, net: 148201n });
  assert.equal(ledger.select(rows, { period: '2025' })[0].id, 'last-year');
});

test('combines date, type and description filters and sorts newest first', () => {
  const filtered = ledger.select(rows, { period: '2026-01', type: 'expense', query: 'coffee' });
  assert.deepEqual(filtered.map(({ id }) => id), ['coffee']);
  assert.equal(ledger.select(rows, { query: '午餐' })[0].id, 'lunch');
  assert.deepEqual(ledger.newest(rows).map(({ id }) => id), ['lunch', 'coffee', 'income', 'last-year']);
});

test('storage persists add, edit, delete, and both undo operations', () => {
  const values = new Map();
  const storage = { getItem: (key) => values.get(key) ?? null, setItem: (key, value) => values.set(key, value) };
  const repository = ledger.store(storage);
  const original = rows[1];
  assert.deepEqual(repository.read(), []);
  repository.write((items) => ledger.change(items, 'add', original));
  assert.deepEqual(ledger.store(storage).read(), [original]);
  repository.write((items) => ledger.change(items, 'delete', original));
  assert.deepEqual(repository.read(), []);
  repository.write((items) => ledger.change(items, 'add', original));
  repository.write((items) => ledger.change(items, 'edit', { ...original, cents: 100000, description: 'Pay' }));
  const [edited] = repository.read();
  assert.equal(edited.timestamp, original.timestamp);
  assert.equal(ledger.totals([edited]).net, 100000n);
  repository.write((items) => ledger.change(items, 'delete', edited));
  assert.deepEqual(repository.read(), []);
  repository.write((items) => ledger.change(items, 'add', edited));
  assert.deepEqual(repository.read(), [edited]);
  values.set(ledger.key, 'unreadable');
  repository.replace(rows);
  assert.deepEqual(repository.read(), rows);
});

test('backup round trips and rejects corrupted records and duplicates', () => {
  assert.deepEqual(ledger.decode(ledger.encode(rows)), rows);
  assert.throws(() => ledger.decode(ledger.encode([rows[0], rows[0]])));
  assert.throws(() => ledger.decode(ledger.encode([{ ...rows[0], cents: 1.5 }])));
  assert.throws(() => ledger.decode(ledger.encode([{ ...rows[0], timestamp: '2026-02-31T00:00:00.000Z' }])));
  assert.throws(() => ledger.decode('{"version":2,"transactions":[]}'));
});

test('CSV quotes descriptions and preserves signed amounts and Unicode', () => {
  const sample = { ...rows[0], description: '=1,"午餐"' };
  assert.ok(ledger.csv([sample]).includes('expense,-5.00,"\'=1,""午餐"""'));
});
