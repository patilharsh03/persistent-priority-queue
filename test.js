'use strict';

/**
 * Lightweight assertion-based test suite (no external test framework needed).
 * Run with: node test.js
 */

const assert = require('assert');
const fs = require('fs');
const path = require('path');
const PersistentPriorityQueue = require('./module');

const DATA_FILE = path.join(__dirname, 'test-data.json');
if (fs.existsSync(DATA_FILE)) fs.unlinkSync(DATA_FILE);

let passed = 0;
function test(name, fn) {
  fn();
  passed++;
  console.log(`  ok - ${name}`);
}

console.log('PersistentPriorityQueue tests');

// -------------------------------------------------------------------------
test('empty queue behaves correctly', () => {
  const pq = new PersistentPriorityQueue(DATA_FILE);
  assert.strictEqual(pq.is_empty(), true);
  assert.strictEqual(pq.extract_min(), null);
  assert.strictEqual(pq.extract_max(), null);
  assert.deepStrictEqual(pq.peek(), { min: null, max: null });
  if (fs.existsSync(DATA_FILE)) fs.unlinkSync(DATA_FILE);
});

// -------------------------------------------------------------------------
test('insert / extract_min returns items in ascending priority order', () => {
  const pq = new PersistentPriorityQueue(DATA_FILE);
  [5, 1, 4, 2, 3].forEach((p) => pq.insert(p, `task-${p}`));

  const order = [];
  while (!pq.is_empty()) order.push(pq.extract_min().priority);

  assert.deepStrictEqual(order, [1, 2, 3, 4, 5]);
  fs.unlinkSync(DATA_FILE);
});

// -------------------------------------------------------------------------
test('insert / extract_max returns items in descending priority order', () => {
  const pq = new PersistentPriorityQueue(DATA_FILE);
  [5, 1, 4, 2, 3].forEach((p) => pq.insert(p, `task-${p}`));

  const order = [];
  while (!pq.is_empty()) order.push(pq.extract_max().priority);

  assert.deepStrictEqual(order, [5, 4, 3, 2, 1]);
  fs.unlinkSync(DATA_FILE);
});

// -------------------------------------------------------------------------
test('peek does not remove items', () => {
  const pq = new PersistentPriorityQueue(DATA_FILE);
  pq.insert(10, 'a');
  pq.insert(2, 'b');
  pq.insert(7, 'c');

  const before = pq.peek();
  assert.strictEqual(before.min.value, 'b');
  assert.strictEqual(before.max.value, 'a');
  assert.strictEqual(pq.size(), 3);

  const after = pq.peek();
  assert.deepStrictEqual(before, after);
  fs.unlinkSync(DATA_FILE);
});

// -------------------------------------------------------------------------
test('update changes priority and re-orders the heap', () => {
  const pq = new PersistentPriorityQueue(DATA_FILE);
  const id1 = pq.insert(5, 'a');
  const id2 = pq.insert(10, 'b');
  pq.insert(15, 'c');

  assert.strictEqual(pq.peek().min.value, 'a');

  pq.update(id2, 1); // 'b' becomes the smallest
  assert.strictEqual(pq.peek().min.value, 'b');

  pq.update(id1, 100); // 'a' becomes the largest
  assert.strictEqual(pq.peek().max.value, 'a');

  assert.strictEqual(pq.update(99999, 1), false); // unknown id
  fs.unlinkSync(DATA_FILE);
});

// -------------------------------------------------------------------------
test('delete removes an arbitrary item from both heaps', () => {
  const pq = new PersistentPriorityQueue(DATA_FILE);
  const id1 = pq.insert(5, 'a');
  pq.insert(1, 'b');
  pq.insert(9, 'c');

  assert.strictEqual(pq.delete(id1), true);
  assert.strictEqual(pq.size(), 2);
  assert.strictEqual(pq.delete(id1), false); // already gone
  assert.strictEqual(pq.delete(123456), false); // never existed

  const order = [];
  while (!pq.is_empty()) order.push(pq.extract_min().value);
  assert.deepStrictEqual(order, ['b', 'c']);
  fs.unlinkSync(DATA_FILE);
});

// -------------------------------------------------------------------------
test('state survives a reload from disk', () => {
  const pq1 = new PersistentPriorityQueue(DATA_FILE);
  pq1.insert(3, 'first');
  pq1.insert(1, 'second');
  const id = pq1.insert(2, 'third');
  pq1.update(id, 10);

  // Simulate the process restarting: a brand new instance reads the same file.
  const pq2 = new PersistentPriorityQueue(DATA_FILE);
  assert.strictEqual(pq2.size(), 3);
  assert.strictEqual(pq2.peek().min.value, 'second');
  assert.strictEqual(pq2.peek().max.value, 'third');

  fs.unlinkSync(DATA_FILE);
});

// -------------------------------------------------------------------------
test('handles duplicate priorities correctly', () => {
  const pq = new PersistentPriorityQueue(DATA_FILE);
  pq.insert(5, 'a');
  pq.insert(5, 'b');
  pq.insert(5, 'c');

  const values = new Set();
  while (!pq.is_empty()) values.add(pq.extract_min().value);
  assert.deepStrictEqual(values, new Set(['a', 'b', 'c']));
  fs.unlinkSync(DATA_FILE);
});

// -------------------------------------------------------------------------
test('rejects non-numeric priorities', () => {
  const pq = new PersistentPriorityQueue(DATA_FILE);
  assert.throws(() => pq.insert('high', 'a'), TypeError);
  const id = pq.insert(1, 'a');
  assert.throws(() => pq.update(id, 'low'), TypeError);
  fs.unlinkSync(DATA_FILE);
});

console.log(`\n${passed} tests passed.`);
