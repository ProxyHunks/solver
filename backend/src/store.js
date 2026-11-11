// Storage interface used by the rest of the app. This in-memory version is for development
// and tests. A Firestore or Postgres version must implement the same methods, and `post()`
// MUST run inside a transaction there so balance and ledger never drift apart.
import { createHash, randomBytes, randomUUID } from 'node:crypto';
import { InsufficientFunds } from './errors.js';

const hashKey = (key) => createHash('sha256').update(key).digest('hex');
const newKey = () => `solvr_${randomBytes(24).toString('hex')}`;
const startOfUtcDay = () => new Date().setUTCHours(0, 0, 0, 0);

export class MemoryStore {
  constructor() {
    this.users = new Map();
    this.keyIndex = new Map(); // keyHash -> userId
    this.userKey = new Map(); // userId -> keyHash
    this.balances = new Map();
    this.ledger = [];
    this.ledgerKeys = new Set();
    this.tasks = new Map();
    this.topups = new Map();
  }

  // The plaintext key is returned once and never stored.
  async createUser({ email = null, telegramId = null, uid = null } = {}) {
    const id = uid || randomUUID();
    const apiKey = newKey();
    this.users.set(id, { id, firebaseUid: uid, email, telegramId, status: 'active', createdAt: Date.now() });
    this.keyIndex.set(hashKey(apiKey), id);
    this.userKey.set(id, hashKey(apiKey));
    this.balances.set(id, 0);
    return { user: this.users.get(id), apiKey };
  }

  async ensureFirebaseUser({ uid, email = null }) {
    const existing = this.users.get(uid);
    if (existing) return { user: existing, apiKey: null };
    return this.createUser({ uid, email });
  }

  async userByFirebaseUid(uid) {
    return this.users.get(uid) ?? null;
  }

  async userByApiKey(apiKey) {
    const id = this.keyIndex.get(hashKey(apiKey));
    const user = id && this.users.get(id);
    return user && user.status === 'active' ? user : null;
  }

  // Used by the Telegram bot, which authenticates as a service and names the user by Telegram id.
  async ensureTelegramUser(telegramId) {
    for (const u of this.users.values()) if (u.telegramId === String(telegramId)) return u;
    return (await this.createUser({ telegramId: String(telegramId) })).user;
  }

  // Replaces the user's key. The old one stops working immediately.
  async rotateKey(userId) {
    const old = this.userKey.get(userId);
    if (old) this.keyIndex.delete(old);
    const apiKey = newKey();
    this.keyIndex.set(hashKey(apiKey), userId);
    this.userKey.set(userId, hashKey(apiKey));
    return apiKey;
  }

  async getUser(userId) {
    return this.users.get(userId) ?? null;
  }

  async setUserStatus(userId, status) {
    const u = this.users.get(userId);
    if (!u) return null;
    u.status = status;
    return u;
  }

  async balance(userId) {
    return this.balances.get(userId) ?? 0;
  }

  // Append-only ledger. (type, refId) is unique, so repeating a call is a harmless no-op.
  // A debit that would push the balance below zero throws InsufficientFunds.
  async post({ userId, type, amountMicros, refId, note }) {
    const key = `${type}:${refId}`;
    if (this.ledgerKeys.has(key)) return { duplicate: true, balance: await this.balance(userId) };
    const next = (await this.balance(userId)) + amountMicros;
    if (next < 0) throw new InsufficientFunds();
    this.balances.set(userId, next);
    this.ledgerKeys.add(key);
    this.ledger.push({ userId, type, amountMicros, refId, note, balanceAfter: next, at: Date.now() });
    return { duplicate: false, balance: next };
  }

  async saveTask(task) {
    this.tasks.set(task.id, { ...this.tasks.get(task.id), ...task });
  }

  async saveTopup(topup) {
    this.topups.set(topup.invoiceId, { ...this.topups.get(topup.invoiceId), ...topup });
  }

  async topupByInvoice(invoiceId) {
    return this.topups.get(invoiceId) ?? null;
  }

  // ---- customer reads ----
  async userTasks(userId, limit = 100) {
    return [...this.tasks.values()]
      .filter((t) => t.userId === userId)
      .sort((a, b) => b.startedAt - a.startedAt)
      .slice(0, limit);
  }

  async userTopups(userId, limit = 100) {
    return [...this.topups.values()]
      .filter((t) => t.userId === userId)
      .sort((a, b) => b.createdAt - a.createdAt)
      .slice(0, limit);
  }

  // ---- admin reads ----
  async listUsers({ q = '', limit = 100 } = {}) {
    const needle = q.trim().toLowerCase();
    return [...this.users.values()]
      .filter((u) => !needle || [u.id, u.email, u.telegramId].some((v) => v && String(v).toLowerCase().includes(needle)))
      .sort((a, b) => b.createdAt - a.createdAt)
      .slice(0, limit)
      .map((u) => ({ ...u, balanceMicros: this.balances.get(u.id) ?? 0 }));
  }

  async listTasks({ limit = 100 } = {}) {
    return [...this.tasks.values()]
      .sort((a, b) => b.startedAt - a.startedAt)
      .slice(0, limit)
      .map((t) => ({ ...t, user: this.users.get(t.userId)?.email || this.users.get(t.userId)?.telegramId || t.userId }));
  }

  async listTopups({ limit = 100 } = {}) {
    return [...this.topups.values()]
      .sort((a, b) => b.createdAt - a.createdAt)
      .slice(0, limit)
      .map((t) => ({ ...t, user: this.users.get(t.userId)?.email || this.users.get(t.userId)?.telegramId || t.userId }));
  }

  async stats() {
    const since = startOfUtcDay();
    const tasks = [...this.tasks.values()];
    const today = tasks.filter((t) => t.startedAt >= since);
    const done = today.filter((t) => t.status === 'done');
    const failed = today.filter((t) => t.status === 'failed');
    const paid = [...this.topups.values()].filter((t) => t.status === 'paid');
    return {
      users: this.users.size,
      solvesToday: done.length,
      failedToday: failed.length,
      successRateToday: today.length ? done.length / today.length : null,
      revenueTodayMicros: done.reduce((s, t) => s + (t.priceMicros || 0), 0),
      topupsPaidMicros: paid.reduce((s, t) => s + (t.creditedMicros || 0), 0),
      topupsPaidCount: paid.length,
      customerBalancesMicros: [...this.balances.values()].reduce((s, v) => s + v, 0),
      byTypeToday: done.reduce((m, t) => ({ ...m, [t.kind]: (m[t.kind] || 0) + 1 }), {}),
    };
  }

  async getSettings(defaults = {}) {
    return { ...defaults, ...(this.settings || {}) };
  }

  async setSettings(settings) {
    this.settings = { ...(this.settings || {}), ...settings };
    return this.settings;
  }
}
