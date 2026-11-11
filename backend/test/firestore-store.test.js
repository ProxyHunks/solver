import test from 'node:test';
import assert from 'node:assert/strict';
import { FirestoreStore } from '../src/firestore-store.js';
import { InsufficientFunds } from '../src/errors.js';

class FakeFirestore {
  constructor() {
    this.collections = new Map();
  }

  collection(name) {
    if (!this.collections.has(name)) this.collections.set(name, new Map());
    const records = this.collections.get(name);
    const query = (filters = [], max = Infinity) => ({
      where: (field, op, value) => query([...filters, [field, op, value]], max),
      limit: (size) => query(filters, size),
      get: async () => {
        const docs = [...records.entries()]
          .filter(([, value]) => filters.every(([field, op, expected]) => op === '==' && value[field] === expected))
          .slice(0, max)
          .map(([id, value]) => ({ id, data: () => value }));
        return { docs, empty: docs.length === 0, size: docs.length };
      },
    });
    return {
      doc: (id) => ({
        id,
        get: async () => {
          const value = records.get(id);
          return { id, exists: value !== undefined, data: () => value };
        },
        create: async (value) => {
          if (records.has(id)) throw new Error('already exists');
          records.set(id, value);
        },
        set: async (value, options = {}) => {
          records.set(id, options.merge ? { ...records.get(id), ...value } : value);
        },
        update: async (value) => {
          if (!records.has(id)) throw new Error('missing document');
          records.set(id, { ...records.get(id), ...value });
        },
      }),
      where: (field, op, value) => query([[field, op, value]]),
    };
  }

  async runTransaction(work) {
    return work({
      get: (ref) => ref.get(),
      create: (ref, value) => ref.create(value),
      update: (ref, value) => ref.update(value),
    });
  }
}

test('Firestore store keeps hashed API keys and posts ledger entries once transactionally', async () => {
  const db = new FakeFirestore();
  const store = new FirestoreStore(db);
  const { user, apiKey } = await store.createUser({ email: 'customer@example.com' });
  assert.notEqual(db.collections.get('users').get(user.id).keyHash, apiKey);
  assert.equal((await store.userByApiKey(apiKey)).id, user.id);

  const entry = { userId: user.id, type: 'topup', amountMicros: 5000, refId: 'invoice-1' };
  assert.deepEqual(await store.post(entry), { duplicate: false, balance: 5000 });
  assert.deepEqual(await store.post(entry), { duplicate: true, balance: 5000 });
  await assert.rejects(
    store.post({ userId: user.id, type: 'solve', amountMicros: -6000, refId: 'task-1' }),
    InsufficientFunds,
  );
  assert.equal(await store.balance(user.id), 5000);
  assert.equal(db.collections.get('Ledger').size, 1);
});

test('Firestore store writes admin settings to the Settings collection', async () => {
  const db = new FakeFirestore();
  const store = new FirestoreStore(db);
  const defaults = await store.getSettings({ minTopupUsd: 5, maxTopupUsd: 1000 });
  assert.equal(defaults.maxTopupUsd, 1000);
  assert.equal(db.collections.get('Settings').get('admin').minTopupUsd, 5);
  await store.setSettings({ minTopupUsd: 8, maxTopupUsd: 80 });
  assert.deepEqual(await store.getSettings({ minTopupUsd: 5 }), { minTopupUsd: 8, maxTopupUsd: 80 });
  assert.ok(db.collections.has('Settings'));
});
