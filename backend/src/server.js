
import express from 'express';
import { existsSync } from 'node:fs';
import { randomUUID, timingSafeEqual } from 'node:crypto';
import { AppError, InsufficientFunds } from './errors.js';
import { microsToUsd, usdToMicros } from './money.js';
import { SOLVE_KINDS } from './tasks.js';

const wrap = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);

function safeEqual(a, b) {
  const x = Buffer.from(String(a));
  const y = Buffer.from(String(b));
  return x.length === y.length && timingSafeEqual(x, y);
}

const bearer = (req) => (req.headers.authorization || '').replace(/^Bearer /, '');
const clampLimit = (v) => Math.min(Math.max(parseInt(v, 10) || 100, 1), 500);

export function createApp({ store, solver, gateway, upstream, firebaseAuth = null, config }) {
  const app = express();
  app.disable('x-powered-by');

  // The webhook needs the raw bytes for signature checks, so it is registered before express.json().
  app.post(
    '/webhooks/crypto',
    express.raw({ type: '*/*', limit: '100kb' }),
    wrap(async (req, res) => {
      let event;
      try {
        event = gateway.parseWebhook(req.body, req.headers);
      } catch {
        throw new AppError(401, 'bad_signature', 'Invalid signature');
      }
      const topup = await store.topupByInvoice(event.invoiceId);
      if (!topup) return res.json({ ok: true, ignored: true }); // unknown invoice: acknowledge, do nothing

      if (event.status === 'confirmed') {
        const credit = usdToMicros(event.receivedUsd);
        if (credit >= usdToMicros(config.minTopupUsd)) {
          // refId = invoiceId, so a repeated webhook can never credit twice.
          await store.post({ userId: topup.userId, type: 'topup', amountMicros: credit, refId: topup.invoiceId });
          await store.saveTopup({ invoiceId: topup.invoiceId, status: 'paid', txHash: event.txHash, creditedMicros: credit });
        } else {
          await store.saveTopup({ invoiceId: topup.invoiceId, status: 'underpaid', txHash: event.txHash });
        }
      } else if (['expired', 'failed', 'partial', 'confirming', 'waiting'].includes(event.status)) {
        if (topup.status !== 'paid') await store.saveTopup({ invoiceId: topup.invoiceId, status: event.status });
      }
      res.json({ ok: true });
    }),
  );

  app.use(express.json({ limit: '8mb' })); // base64 captcha images

  // ---------------- admin ----------------
  const adminAuth = (req, _res, next) => {
    if (!config.adminToken || !safeEqual(bearer(req), config.adminToken)) {
      return next(new AppError(401, 'unauthorized', 'Unauthorized'));
    }
    next();
  };

  const toUserRow = (u) => ({
    id: u.id, email: u.email, telegramId: u.telegramId, status: u.status, createdAt: u.createdAt,
    balanceUsd: microsToUsd(u.balanceMicros),
  });
  const per1k = (micros) => micros / 1000; // micro-USD per solve -> USD per 1,000 solves
  const currentPricing = () => Object.fromEntries(Object.entries(solver.pricing).map(([k, v]) => [k, per1k(v)]));

  app.get('/api/admin/stats', adminAuth, wrap(async (_req, res) => {
    const s = await store.stats();
    res.json({
      users: s.users,
      solvesToday: s.solvesToday,
      failedToday: s.failedToday,
      successRateToday: s.successRateToday,
      revenueTodayUsd: microsToUsd(s.revenueTodayMicros),
      topupsPaidUsd: microsToUsd(s.topupsPaidMicros),
      topupsPaidCount: s.topupsPaidCount,
      customerBalancesUsd: microsToUsd(s.customerBalancesMicros),
      byTypeToday: s.byTypeToday,
    });
  }));

  app.get('/api/admin/users', adminAuth, wrap(async (req, res) => {
    const rows = await store.listUsers({ q: String(req.query.q || ''), limit: clampLimit(req.query.limit) });
    res.json({ users: rows.map(toUserRow) });
  }));

  app.post('/api/admin/users', adminAuth, wrap(async (req, res) => {
    const { user, apiKey } = await store.createUser({ email: req.body?.email, telegramId: req.body?.telegramId });
    res.status(201).json({ userId: user.id, apiKey }); // the only time the key is visible
  }));

  app.post('/api/admin/users/:id/status', adminAuth, wrap(async (req, res) => {
    const status = req.body?.status;
    if (!['active', 'suspended'].includes(status)) throw new AppError(400, 'bad_request', 'status must be active or suspended');
    const u = await store.setUserStatus(req.params.id, status);
    if (!u) throw new AppError(404, 'not_found', 'User not found');
    res.json({ id: u.id, status: u.status });
  }));

  // Manual credit or debit (refunds, goodwill, corrections). Always recorded in the ledger.
  app.post('/api/admin/users/:id/adjust', adminAuth, wrap(async (req, res) => {
    const { amountUsd, reason } = req.body || {};
    if (typeof amountUsd !== 'number' || !Number.isFinite(amountUsd) || amountUsd === 0 || Math.abs(amountUsd) > 10000) {
      throw new AppError(400, 'bad_amount', 'amountUsd must be a non-zero number up to 10,000');
    }
    if (typeof reason !== 'string' || reason.trim().length < 3) throw new AppError(400, 'bad_request', 'A reason is required');
    if (!(await store.getUser(req.params.id))) throw new AppError(404, 'not_found', 'User not found');
    try {
      const out = await store.post({ userId: req.params.id, type: 'adjustment', amountMicros: usdToMicros(amountUsd), refId: randomUUID(), note: reason.trim() });
      res.json({ balanceUsd: microsToUsd(out.balance) });
    } catch (e) {
      if (e instanceof InsufficientFunds) throw new AppError(400, 'insufficient_balance', 'That would make the balance negative');
      throw e;
    }
  }));

  app.get('/api/admin/tasks', adminAuth, wrap(async (req, res) => {
    const rows = await store.listTasks({ limit: clampLimit(req.query.limit) });
    res.json({
      tasks: rows.map((t) => ({
        id: t.id, user: t.user, kind: t.kind, status: t.status, chargedUsd: microsToUsd(t.priceMicros || 0),
        latencyMs: t.latencyMs ?? null, error: t.error ?? null, startedAt: t.startedAt,
      })),
    });
  }));

  app.get('/api/admin/topups', adminAuth, wrap(async (req, res) => {
    const rows = await store.listTopups({ limit: clampLimit(req.query.limit) });
    res.json({
      topups: rows.map((t) => ({
        invoiceId: t.invoiceId, user: t.user, amountUsd: t.amountUsd, coin: t.coin, network: t.network,
        status: t.status, txHash: t.txHash ?? null, createdAt: t.createdAt,
      })),
    });
  }));

  app.get('/api/admin/pricing', adminAuth, wrap(async (_req, res) => {
    res.json({ per1kUsd: currentPricing() });
  }));

  // Takes USD per 1,000 solves, e.g. { "turnstile": 1.5 }. Applies immediately to new solves.
  app.put('/api/admin/pricing', adminAuth, wrap(async (req, res) => {
    const input = req.body?.per1kUsd;
    if (!input || typeof input !== 'object') throw new AppError(400, 'bad_request', 'per1kUsd is required');
    const next = {};
    for (const [kind, v] of Object.entries(input)) {
      if (!SOLVE_KINDS.includes(kind)) throw new AppError(400, 'bad_request', `Unknown type ${kind}`);
      if (typeof v !== 'number' || !(v > 0) || v > 1000) throw new AppError(400, 'bad_request', `${kind}: price must be between 0 and 1000 USD per 1K`);
      next[kind] = Math.round(v * 1000);
    }
    await store.setSettings({
      per1kUsd: Object.fromEntries(Object.entries({ ...solver.pricing, ...next }).map(([k, v]) => [k, per1k(v)])),
    });
    Object.assign(solver.pricing, next);
    res.json({ per1kUsd: currentPricing() });
  }));

  app.get('/api/admin/settings', adminAuth, wrap(async (_req, res) => {
    res.json({
      per1kUsd: currentPricing(),
      minTopupUsd: config.minTopupUsd,
      maxTopupUsd: config.maxTopupUsd,
    });
  }));

  app.put('/api/admin/settings', adminAuth, wrap(async (req, res) => {
    const body = req.body || {};
    const nextPricing = {};
    if (body.per1kUsd !== undefined) {
      if (!body.per1kUsd || typeof body.per1kUsd !== 'object' || Array.isArray(body.per1kUsd)) {
        throw new AppError(400, 'bad_request', 'per1kUsd must be an object');
      }
      for (const [kind, value] of Object.entries(body.per1kUsd)) {
        if (!SOLVE_KINDS.includes(kind)) throw new AppError(400, 'bad_request', `Unknown type ${kind}`);
        if (typeof value !== 'number' || !(value > 0) || value > 1000) {
          throw new AppError(400, 'bad_request', `${kind}: price must be between 0 and 1000 USD per 1K`);
        }
        nextPricing[kind] = Math.round(value * 1000);
      }
    }
    const minTopupUsd = body.minTopupUsd ?? config.minTopupUsd;
    const maxTopupUsd = body.maxTopupUsd ?? config.maxTopupUsd;
    if (typeof minTopupUsd !== 'number' || !Number.isFinite(minTopupUsd) || minTopupUsd <= 0 ||
        typeof maxTopupUsd !== 'number' || !Number.isFinite(maxTopupUsd) || maxTopupUsd < minTopupUsd) {
      throw new AppError(400, 'bad_request', 'Top-up limits must be positive numbers and maximum must be at least the minimum');
    }
    await store.setSettings({
      per1kUsd: Object.fromEntries(Object.entries({ ...solver.pricing, ...nextPricing }).map(([k, v]) => [k, per1k(v)])),
      minTopupUsd,
      maxTopupUsd,
    });
    Object.assign(solver.pricing, nextPricing);
    config.minTopupUsd = minTopupUsd;
    config.maxTopupUsd = maxTopupUsd;
    res.json({ per1kUsd: currentPricing(), minTopupUsd, maxTopupUsd });
  }));

  let upstreamCache = { at: 0, value: null };
  app.get('/api/admin/upstream', adminAuth, wrap(async (_req, res) => {
    if (Date.now() - upstreamCache.at > 60_000) {
      try {
        const b = await upstream.getBalance();
        upstreamCache = { at: Date.now(), value: { ok: true, balanceUsd: b.balance, plan: b.plan?.planType || null } };
      } catch (e) {
        upstreamCache = { at: Date.now(), value: { ok: false, error: e.message } };
      }
    }
    res.json({ ...upstreamCache.value, lowBalanceUsd: config.lowBalanceUsd ?? null });
  }));

  // ---------------- public ----------------
  if (config.trustProxy) app.set('trust proxy', config.trustProxy); // needed behind Heroku or a load balancer

  // Self-service signup for the website. An account is just an API key plus an optional email.
  // Limited per IP so it cannot be used to flood the user table.
  const signupHits = new Map();
  const signupLimited = (ip) => {
    const now = Date.now();
    if (signupHits.size > 10_000) signupHits.clear();
    const recent = (signupHits.get(ip) || []).filter((t) => now - t < 3_600_000);
    const limited = recent.length >= (config.signupPerHour ?? 5);
    if (!limited) recent.push(now);
    signupHits.set(ip, recent);
    return limited;
  };

  app.post('/v1/signup', wrap(async (req, res) => {
    if (signupLimited(req.ip)) throw new AppError(429, 'rate_limited', 'Too many sign-ups from this network. Try again later.');
    let email = req.body?.email;
    if (email !== undefined && email !== null && email !== '') {
      if (typeof email !== 'string' || email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        throw new AppError(400, 'bad_request', 'That email address does not look right');
      }
      email = email.trim().toLowerCase();
    } else {
      email = null;
    }
    const { apiKey } = await store.createUser({ email });
    res.status(201).json({ apiKey }); // shown once; there is no password to reset
  }));

  app.post('/v1/auth/profile', wrap(async (req, res) => {
    if (!firebaseAuth) throw new AppError(503, 'auth_unavailable', 'Firebase Authentication is not configured');
    const token = bearer(req);
    if (!token) throw new AppError(401, 'unauthorized', 'Firebase ID token is required');
    let identity;
    try {
      identity = await firebaseAuth.verifyIdToken(token);
    } catch {
      throw new AppError(401, 'unauthorized', 'Invalid Firebase ID token');
    }
    const { user, apiKey } = await store.ensureFirebaseUser({ uid: identity.uid, email: identity.email || null });
    res.status(201).json({ userId: user.id, apiKey });
  }));

  app.get('/v1/pricing', (_req, res) => {
    res.json({ per1kUsd: Object.fromEntries(Object.entries(solver.pricing).map(([k, v]) => [k, per1k(v)])) });
  });

  // ---------------- customers ----------------
  const auth = wrap(async (req, _res, next) => {
    let user = null;
    if (req.headers['x-bot-secret']) {
      // The Telegram bot authenticates as a service and names the customer.
      if (!config.botSecret || !safeEqual(req.headers['x-bot-secret'], config.botSecret)) throw new AppError(401, 'unauthorized', 'Unauthorized');
      const tg = String(req.headers['x-telegram-id'] || '');
      if (!/^\d{1,20}$/.test(tg)) throw new AppError(400, 'bad_request', 'X-Telegram-Id is required');
      const u = await store.ensureTelegramUser(tg);
      user = u.status === 'active' ? u : null;
    } else {
      const key = bearer(req);
      if (key && key.startsWith('solvr_')) {
        user = await store.userByApiKey(key);
      } else if (key && firebaseAuth) {
        try {
          const identity = await firebaseAuth.verifyIdToken(key);
          user = await store.userByFirebaseUid(identity.uid);
        } catch {
          user = null;
        }
      }
    }
    if (!user) throw new AppError(401, 'unauthorized', 'Missing or invalid credentials, or the account is suspended');
    req.user = user;
    next();
  });

  app.get('/v1/balance', auth, wrap(async (req, res) => {
    res.json({ balanceUsd: microsToUsd(await store.balance(req.user.id)) });
  }));

  app.post('/v1/keys/rotate', auth, wrap(async (req, res) => {
    res.json({ apiKey: await store.rotateKey(req.user.id) });
  }));

  app.post('/v1/solve', auth, wrap(async (req, res) => {
    const out = await solver.solve(req.user, req.body);
    res.json({
      taskId: out.taskId,
      type: out.type,
      chargedUsd: microsToUsd(out.chargedMicros),
      balanceUsd: microsToUsd(await store.balance(req.user.id)),
      ...(out.solution !== undefined ? { solution: out.solution } : {}),
      ...(out.answers !== undefined ? { answers: out.answers, meta: out.meta, ...(out.size ? { size: out.size } : {}) } : {}),
    });
  }));

  app.post('/v1/topups', auth, wrap(async (req, res) => {
    const { amountUsd, coin, network } = req.body || {};
    const option = config.coins.find((c) => c.coin === coin && c.network === network);
    if (!option) throw new AppError(400, 'unsupported_coin', `Choose one of: ${config.coins.map((c) => `${c.coin} on ${c.network}`).join(', ')}`);
    if (typeof amountUsd !== 'number' || amountUsd < config.minTopupUsd || amountUsd > config.maxTopupUsd) {
      throw new AppError(400, 'bad_amount', `Amount must be between $${config.minTopupUsd} and $${config.maxTopupUsd}`);
    }
    const invoiceId = randomUUID();
    const inv = await gateway.createInvoice({ invoiceId, amountUsd, coin, network });
    await store.saveTopup({
      invoiceId, userId: req.user.id, amountUsd, coin, network, address: inv.address,
      amountCrypto: inv.amountCrypto, expiresAt: inv.expiresAt, status: 'waiting', createdAt: Date.now(),
    });
    res.status(201).json({ invoiceId, address: inv.address, coin, network, amountCrypto: inv.amountCrypto, expiresAt: inv.expiresAt, payUrl: inv.payUrl });
  }));

  app.get('/v1/topups/:id', auth, wrap(async (req, res) => {
    const t = await store.topupByInvoice(req.params.id);
    if (!t || t.userId !== req.user.id) throw new AppError(404, 'not_found', 'Top-up not found');
    res.json({ invoiceId: t.invoiceId, status: t.status, amountUsd: t.amountUsd, address: t.address, expiresAt: t.expiresAt });
  }));

  app.get('/v1/me', auth, wrap(async (req, res) => {
    res.json({
      email: req.user.email,
      telegramLinked: Boolean(req.user.telegramId),
      createdAt: req.user.createdAt,
      balanceUsd: microsToUsd(await store.balance(req.user.id)),
    });
  }));

  app.get('/v1/usage', auth, wrap(async (req, res) => {
    const rows = await store.userTasks(req.user.id, clampLimit(req.query.limit));
    res.json({
      tasks: rows.map((t) => ({
        id: t.id, type: t.kind, status: t.status, startedAt: t.startedAt, latencyMs: t.latencyMs ?? null,
        chargedUsd: t.status === 'done' ? microsToUsd(t.priceMicros || 0) : 0, // failed solves are refunded
      })),
    });
  }));

  app.get('/v1/topups', auth, wrap(async (req, res) => {
    const rows = await store.userTopups(req.user.id, clampLimit(req.query.limit));
    res.json({
      topups: rows.map((t) => ({
        invoiceId: t.invoiceId, amountUsd: t.amountUsd, coin: t.coin, network: t.network, status: t.status, createdAt: t.createdAt,
      })),
    });
  }));

  app.get('/v1/options', (_req, res) => res.json({
    types: SOLVE_KINDS, coins: config.coins, minTopupUsd: config.minTopupUsd, maxTopupUsd: config.maxTopupUsd,
  }));
  app.get('/healthz', (_req, res) => res.json({ ok: true }));

  // The built React dashboard, if present (run `npm run build` in /admin).
  if (config.adminUiDir && existsSync(config.adminUiDir)) {
    app.use('/admin', express.static(config.adminUiDir));
  }
  // The public website (landing page and customer dashboard), if built: run `npm run build` in /web.
  if (config.webUiDir && existsSync(config.webUiDir)) {
    app.use(express.static(config.webUiDir));
  }

  // eslint-disable-next-line no-unused-vars
  app.use((err, _req, res, _next) => {
    if (err instanceof AppError) return res.status(err.status).json({ error: { code: err.code, message: err.message } });
    if (err?.type === 'entity.too.large') return res.status(413).json({ error: { code: 'too_large', message: 'Request too large' } });
    if (err instanceof SyntaxError) return res.status(400).json({ error: { code: 'bad_json', message: 'Invalid JSON' } });
    console.error(err);
    res.status(500).json({ error: { code: 'internal', message: 'Something went wrong' } });
  });

  return app;
}
