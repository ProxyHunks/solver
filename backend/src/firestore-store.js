import { createHash, randomBytes, randomUUID } from 'node:crypto';
import { InsufficientFunds } from './errors.js';

const hash = (value) => createHash('sha256').update(value).digest('hex');
const newKey = () => `solvr_${randomBytes(24).toString('hex')}`;
const ledgerId = (type, refId) => hash(`${type}:${refId}`);
const dataWithId = (doc) => ({ id: doc.id, ...doc.data() });

export class FirestoreStore {
  constructor(db) {
    this.db = db;
    this.users = db.collection('users');
    this.ledger = db.collection('Ledger');
    this.tasks = db.collection('Tasks');
    this.topups = db.collection('Topup');
    this.settings = db.collection('Settings');
  }

  async createUser({ email = null, telegramId = null } = {}) {
    const id = randomUUID();
    const apiKey = newKey();
    const user = {
      id, email, telegramId, status: 'active', createdAt: Date.now(),
      balanceMicros: 0, keyHash: hash(apiKey),
    };
    await this.users.doc(id).create(user);
    return { user, apiKey };
  }

  async ensureFirebaseUser({ uid, email = null }) {
    const userRef = this.users.doc(uid);
    const apiKey = newKey();
    const result = await this.db.runTransaction(async (tx) => {
      const snap = await tx.get(userRef);
      if (snap.exists) return { user: { id: snap.id, ...snap.data() }, apiKey: null };
      const user = {
        id: uid, firebaseUid: uid, email, telegramId: null, status: 'active',
        createdAt: Date.now(), balanceMicros: 0, keyHash: hash(apiKey),
      };
      tx.create(userRef, user);
      return { user, apiKey };
    });
    return result;
  }

  async userByFirebaseUid(uid) {
    const snap = await this.users.doc(uid).get();
    return snap.exists ? { id: snap.id, ...snap.data() } : null;
  }

  async userByApiKey(apiKey) {
    const result = await this.users.where('keyHash', '==', hash(apiKey)).limit(1).get();
    if (result.empty) return null;
    const user = dataWithId(result.docs[0]);
    return user.status === 'active' ? user : null;
  }

  async ensureTelegramUser(telegramId) {
    const result = await this.users.where('telegramId', '==', String(telegramId)).limit(1).get();
    if (!result.empty) return dataWithId(result.docs[0]);
    return (await this.createUser({ telegramId: String(telegramId) })).user;
  }

  async rotateKey(userId) {
    const userRef = this.users.doc(userId);
    const apiKey = newKey();
    await this.db.runTransaction(async (tx) => {
      const snap = await tx.get(userRef);
      if (!snap.exists) throw new Error('User not found');
      tx.update(userRef, { keyHash: hash(apiKey) });
    });
    return apiKey;
  }

  async getUser(userId) {
    const snap = await this.users.doc(userId).get();
    return snap.exists ? { id: snap.id, ...snap.data() } : null;
  }

  async setUserStatus(userId, status) {
    const userRef = this.users.doc(userId);
    const snap = await userRef.get();
    if (!snap.exists) return null;
    await userRef.update({ status });
    return { id: snap.id, ...snap.data(), status };
  }

  async balance(userId) {
    const user = await this.getUser(userId);
    return user?.balanceMicros ?? 0;
  }

  async post({ userId, type, amountMicros, refId, note }) {
    const userRef = this.users.doc(userId);
    const ledgerRef = this.ledger.doc(ledgerId(type, refId));
    return this.db.runTransaction(async (tx) => {
      const [entry, userSnap] = await Promise.all([tx.get(ledgerRef), tx.get(userRef)]);
      if (entry.exists) return { duplicate: true, balance: userSnap.exists ? (userSnap.data().balanceMicros || 0) : 0 };
      if (!userSnap.exists) throw new Error('User not found');
      const next = (userSnap.data().balanceMicros || 0) + amountMicros;
      if (next < 0) throw new InsufficientFunds();
      tx.update(userRef, { balanceMicros: next });
      tx.create(ledgerRef, { userId, type, amountMicros, refId, note: note ?? null, balanceAfter: next, at: Date.now() });
      return { duplicate: false, balance: next };
    });
  }

  async saveTask(task) {
    const { id, ...fields } = task;
    await this.tasks.doc(id).set(fields, { merge: true });
  }

  async saveTopup(topup) {
    const { invoiceId, ...fields } = topup;
    await this.topups.doc(invoiceId).set(fields, { merge: true });
  }

  async topupByInvoice(invoiceId) {
    const snap = await this.topups.doc(invoiceId).get();
    return snap.exists ? { invoiceId: snap.id, ...snap.data() } : null;
  }

  async userTasks(userId, limit = 100) {
    const result = await this.tasks.where('userId', '==', userId).orderBy('startedAt', 'desc').limit(limit).get();
    return result.docs.map(dataWithId);
  }

  async userTopups(userId, limit = 100) {
    const result = await this.topups.where('userId', '==', userId).orderBy('createdAt', 'desc').limit(limit).get();
    return result.docs.map(dataWithId);
  }

  async listUsers({ q = '', limit = 100 } = {}) {
    const result = await this.users.get();
    const needle = q.trim().toLowerCase();
    return result.docs
      .map(dataWithId)
      .filter((u) => !needle || [u.id, u.email, u.telegramId].some((v) => v && String(v).toLowerCase().includes(needle)))
      .sort((a, b) => b.createdAt - a.createdAt)
      .slice(0, limit)
      .map((u) => ({ ...u, balanceMicros: u.balanceMicros || 0 }));
  }

  async listTasks({ limit = 100 } = {}) {
    const [result, users] = await Promise.all([this.tasks.orderBy('startedAt', 'desc').limit(limit).get(), this.users.get()]);
    const names = new Map(users.docs.map((doc) => {
      const user = dataWithId(doc);
      return [doc.id, user.email || user.telegramId || doc.id];
    }));
    return result.docs.map((doc) => {
      const task = dataWithId(doc);
      return { ...task, user: names.get(task.userId) || task.userId };
    });
  }

  async listTopups({ limit = 100 } = {}) {
    const [result, users] = await Promise.all([this.topups.orderBy('createdAt', 'desc').limit(limit).get(), this.users.get()]);
    const names = new Map(users.docs.map((doc) => {
      const user = dataWithId(doc);
      return [doc.id, user.email || user.telegramId || doc.id];
    }));
    return result.docs.map((doc) => {
      const topup = { invoiceId: doc.id, ...doc.data() };
      return { ...topup, user: names.get(topup.userId) || topup.userId };
    });
  }

  async stats() {
    const since = new Date().setUTCHours(0, 0, 0, 0);
    const [userDocs, taskDocs, topupDocs] = await Promise.all([
      this.users.get(),
      this.tasks.where('startedAt', '>=', since).get(),
      this.topups.where('status', '==', 'paid').get(),
    ]);
    const tasks = taskDocs.docs.map((doc) => doc.data());
    const done = tasks.filter((task) => task.status === 'done');
    const failed = tasks.filter((task) => task.status === 'failed');
    const paid = topupDocs.docs.map((doc) => doc.data());
    return {
      users: userDocs.size,
      solvesToday: done.length,
      failedToday: failed.length,
      successRateToday: tasks.length ? done.length / tasks.length : null,
      revenueTodayMicros: done.reduce((sum, task) => sum + (task.priceMicros || 0), 0),
      topupsPaidMicros: paid.reduce((sum, topup) => sum + (topup.creditedMicros || 0), 0),
      topupsPaidCount: paid.length,
      customerBalancesMicros: userDocs.docs.reduce((sum, doc) => sum + (doc.data().balanceMicros || 0), 0),
      byTypeToday: done.reduce((counts, task) => ({ ...counts, [task.kind]: (counts[task.kind] || 0) + 1 }), {}),
    };
  }

  async getSettings(defaults = {}) {
    const ref = this.settings.doc('admin');
    let snap = await ref.get();
    if (!snap.exists && Object.keys(defaults).length) {
      await this.db.runTransaction(async (tx) => {
        const current = await tx.get(ref);
        if (!current.exists) tx.create(ref, defaults);
      });
      snap = await ref.get();
    }
    return { ...defaults, ...(snap.exists ? snap.data() : {}) };
  }

  async setSettings(settings) {
    await this.settings.doc('admin').set(settings, { merge: true });
    return this.getSettings();
  }
}
