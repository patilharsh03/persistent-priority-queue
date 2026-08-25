# Persistent Priority Queue

A priority queue implemented in JavaScript (Node.js, no external
dependencies) that supports both `extract_min` **and** `extract_max`
efficiently, and persists its state to a local JSON file so it survives
process restarts.

## How it works

**Data structure.** Each inserted item becomes one shared element object:

```js
{ id, priority, value, minIndex, maxIndex }
```

## Setup / running it

No dependencies to install (only Node core `fs`/`path` are used).

```bash
node example.js   # runs a small task-scheduler demo, prints each step
node test.js      # runs the assertion-based test suite
npm run clean     # removes the JSON files the demo/tests leave behind
```

Requires Node.js >= 14.
