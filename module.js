'use strict';

const fs = require('fs');
const path = require('path');

/**
 * IndexedHeap
 * -----------
 * A plain array-based binary heap, with one twist: every element stored in
 * the heap keeps track of its own current array index (under `indexKey`).
 *
 * Why bother? A textbook heap only gives you O(log n) access to the root.
 * Locating an arbitrary element to update its priority or delete it
 * normally costs O(n) (linear scan). By having each element remember
 * "where am I right now", we can jump straight to it and fix the heap in
 * O(log n) instead.
 *
 * This class is intentionally generic (it doesn't know about "priority
 * queues" or "min vs max") - it just heapifies whatever `compare` says.
 * `PersistentPriorityQueue` below uses two instances of it: one ordered
 * as a min-heap, one as a max-heap, both pointing at the *same* element
 * objects.
 */
class IndexedHeap {
  /**
   * @param {(a: object, b: object) => number} compare  negative => a stays above b
   * @param {string} indexKey  property name this heap uses to remember an
   *                           element's position (e.g. 'minIndex' / 'maxIndex')
   */
  constructor(compare, indexKey) {
    this._compare = compare;
    this._indexKey = indexKey;
    this.data = [];
  }

  get size() {
    return this.data.length;
  }

  peek() {
    return this.data.length ? this.data[0] : null;
  }

  push(el) {
    el[this._indexKey] = this.data.length;
    this.data.push(el);
    this._siftUp(this.data.length - 1);
  }

  /** Remove and return the root element. */
  pop() {
    return this.removeAt(0);
  }

  /** Remove and return the element currently sitting at `index`. */
  removeAt(index) {
    if (index === null || index === undefined || index < 0 || index >= this.data.length) {
      return null;
    }
    const removed = this.data[index];
    const last = this.data.pop();

    if (index < this.data.length) {
      this.data[index] = last;
      last[this._indexKey] = index;
      // The moved element could belong either above or below its new spot.
      this._siftDown(index);
      this._siftUp(index);
    }

    removed[this._indexKey] = -1;
    return removed;
  }

  /** Call after an element's priority changed in place, to restore heap order. */
  fix(index) {
    if (index === null || index === undefined || index < 0 || index >= this.data.length) return;
    this._siftDown(index);
    this._siftUp(index);
  }

  _siftUp(i) {
    while (i > 0) {
      const parent = (i - 1) >> 1;
      if (this._compare(this.data[i], this.data[parent]) < 0) {
        this._swap(i, parent);
        i = parent;
      } else {
        break;
      }
    }
  }

  _siftDown(i) {
    const n = this.data.length;
    for (;;) {
      let best = i;
      const l = 2 * i + 1;
      const r = 2 * i + 2;
      if (l < n && this._compare(this.data[l], this.data[best]) < 0) best = l;
      if (r < n && this._compare(this.data[r], this.data[best]) < 0) best = r;
      if (best === i) break;
      this._swap(i, best);
      i = best;
    }
  }

  _swap(i, j) {
    const a = this.data[i];
    const b = this.data[j];
    this.data[i] = b;
    this.data[j] = a;
    a[this._indexKey] = j;
    b[this._indexKey] = i;
  }
}

/**
 * PersistentPriorityQueue
 * ------------------------
 * A priority queue that supports both extract_min and extract_max in
 * O(log n), plus O(log n) update/delete of an arbitrary element by id,
 * with its state persisted to a JSON file on disk.
 *
 * Implementation:
 *  - Every inserted item becomes one shared element object
 *    { id, priority, value, minIndex, maxIndex }.
 *  - The SAME object is pushed into two IndexedHeap instances: one
 *    ordered as a min-heap, one as a max-heap. Because the two heaps
 *    share the object, `elements.get(id).minIndex` / `.maxIndex` always
 *    tell you exactly where that element sits in each heap - no
 *    scanning required.
 *  - `elements` (a Map<id, element>) is the source of truth for
 *    "does this id exist" and is also what gets written to disk.
 *  - After every mutating call the full element list is serialized to
 *    `filePath` (atomically, via write-to-temp + rename). On
 *    construction, if the file already exists, it is loaded and both
 *    heaps are rebuilt from it.
 */
class PersistentPriorityQueue {
  /**
   * @param {string} [filePath] where to persist state. Defaults to
   *                            ./pqueue.json next to this module.
   */
  constructor(filePath) {
    this.filePath = filePath || path.join(__dirname, 'pqueue.json');
    this.elements = new Map(); // id -> { id, priority, value, minIndex, maxIndex }
    this.nextId = 1;

    this.minHeap = new IndexedHeap((a, b) => a.priority - b.priority, 'minIndex');
    this.maxHeap = new IndexedHeap((a, b) => b.priority - a.priority, 'maxIndex');

    this._load();
  }

  // ---------------------------------------------------------------------
  // Persistence
  // ---------------------------------------------------------------------

  _load() {
    if (!fs.existsSync(this.filePath)) return;

    const raw = fs.readFileSync(this.filePath, 'utf-8').trim();
    if (!raw) return;

    const state = JSON.parse(raw);
    this.nextId = state.nextId || 1;

    for (const item of state.elements || []) {
      const el = { id: item.id, priority: item.priority, value: item.value, minIndex: -1, maxIndex: -1 };
      this.elements.set(el.id, el);
      this.minHeap.push(el);
      this.maxHeap.push(el);
    }
  }

  _save() {
    const state = {
      nextId: this.nextId,
      elements: [...this.elements.values()].map(({ id, priority, value }) => ({ id, priority, value })),
    };
    const tmpPath = `${this.filePath}.tmp`;
    fs.writeFileSync(tmpPath, JSON.stringify(state, null, 2), 'utf-8');
    fs.renameSync(tmpPath, this.filePath);
  }

  // ---------------------------------------------------------------------
  // Public API
  // ---------------------------------------------------------------------

  /**
   * Insert a new item with the given priority (lower value = "smaller").
   * @returns {number} the id assigned to this item, needed for update/delete.
   */
  insert(priority, value) {
    if (typeof priority !== 'number' || Number.isNaN(priority)) {
      throw new TypeError('priority must be a number');
    }

    const id = this.nextId++;
    const el = { id, priority, value, minIndex: -1, maxIndex: -1 };

    this.elements.set(id, el);
    this.minHeap.push(el);
    this.maxHeap.push(el);

    this._save();
    return id;
  }

  /** Remove and return the item with the smallest priority, or null if empty. */
  extract_min() {
    if (this.minHeap.size === 0) return null;

    const el = this.minHeap.pop();
    this.maxHeap.removeAt(el.maxIndex);
    this.elements.delete(el.id);

    this._save();
    return { id: el.id, priority: el.priority, value: el.value };
  }

  /** Remove and return the item with the largest priority, or null if empty. */
  extract_max() {
    if (this.maxHeap.size === 0) return null;

    const el = this.maxHeap.pop();
    this.minHeap.removeAt(el.minIndex);
    this.elements.delete(el.id);

    this._save();
    return { id: el.id, priority: el.priority, value: el.value };
  }

  /**
   * Look at the current min and max items without removing them.
   * @returns {{min: object|null, max: object|null}}
   */
  peek() {
    const minEl = this.minHeap.peek();
    const maxEl = this.maxHeap.peek();
    return {
      min: minEl ? { id: minEl.id, priority: minEl.priority, value: minEl.value } : null,
      max: maxEl ? { id: maxEl.id, priority: maxEl.priority, value: maxEl.value } : null,
    };
  }

  /**
   * Change the priority of an existing item (identified by the id
   * returned from insert). O(log n).
   * @returns {boolean} true if the item existed and was updated.
   */
  update(id, newPriority) {
    if (typeof newPriority !== 'number' || Number.isNaN(newPriority)) {
      throw new TypeError('newPriority must be a number');
    }

    const el = this.elements.get(id);
    if (!el) return false;

    el.priority = newPriority;
    this.minHeap.fix(el.minIndex);
    this.maxHeap.fix(el.maxIndex);

    this._save();
    return true;
  }

  /**
   * Remove an item by id, wherever it currently sits in the heap. O(log n).
   * @returns {boolean} true if the item existed and was removed.
   */
  delete(id) {
    const el = this.elements.get(id);
    if (!el) return false;

    this.minHeap.removeAt(el.minIndex);
    this.maxHeap.removeAt(el.maxIndex);
    this.elements.delete(id);

    this._save();
    return true;
  }

  /** @returns {boolean} true if the queue currently holds no items. */
  is_empty() {
    return this.elements.size === 0;
  }

  /** Convenience helper (not part of the required API): current item count. */
  size() {
    return this.elements.size;
  }
}

module.exports = PersistentPriorityQueue;
module.exports.PersistentPriorityQueue = PersistentPriorityQueue;
module.exports.IndexedHeap = IndexedHeap;
