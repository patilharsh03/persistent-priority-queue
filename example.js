'use strict';

/**
 * Small runnable demo: simulates a task scheduler where lower priority
 * numbers mean "more urgent".
 *
 * Run with:  node example.js
 */

const path = require('path');
const PersistentPriorityQueue = require('./module');

const DATA_FILE = path.join(__dirname, 'example-data.json');
const pq = new PersistentPriorityQueue(DATA_FILE);

console.log('--- Inserting tasks (priority = urgency, lower = more urgent) ---');
const ids = {};
ids.deploy = pq.insert(5, 'Deploy hotfix to production');
ids.email = pq.insert(8, 'Reply to onboarding email');
ids.p0bug = pq.insert(1, 'Fix P0 outage');
ids.standup = pq.insert(6, 'Prepare standup notes');
ids.review = pq.insert(3, 'Review teammate\'s pull request');

console.log('Current size:', pq.size());
console.log('peek():', pq.peek());

console.log('\n--- Most urgent task first (extract_min) ---');
console.log(pq.extract_min()); // "Fix P0 outage"

console.log('\n--- Least urgent task (extract_max) ---');
console.log(pq.extract_max()); // "Reply to onboarding email"

console.log('\n--- Escalating the standup task to urgent (update) ---');
pq.update(ids.standup, 0);
console.log('peek() after update:', pq.peek());

console.log('\n--- Cancelling the code review task (delete) ---');
console.log('deleted?', pq.delete(ids.review));

console.log('\n--- Draining the rest of the queue ---');
while (!pq.is_empty()) {
  console.log(pq.extract_min());
}

console.log('\nis_empty():', pq.is_empty());
console.log(`\nState was persisted to: ${DATA_FILE}`);
console.log('Delete that file (or run "npm run clean") to start fresh next time.');
