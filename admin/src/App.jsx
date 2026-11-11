import React, { useCallback, useEffect, useState } from 'react';
import { api, ApiError, getToken, setToken, usd, when } from './api.js';

const TABS = [
  ['overview', 'Overview'],
  ['users', 'Users'],
  ['solves', 'Solves'],
  ['topups', 'Top-ups'],
  ['settings', 'Settings'],
];

// Loads data from an admin endpoint and reloads on demand.
function useLoad(path, deps = []) {
  const [state, set] = useState({ data: null, error: null, loading: true });
  const load = useCallback(async () => {
    set((s) => ({ ...s, loading: true, error: null }));
    try {
      set({ data: await api('GET', path), error: null, loading: false });
    } catch (e) {
      set({ data: null, error: e, loading: false });
    }
  }, [path]);
  useEffect(() => { load(); }, [load, ...deps]); // eslint-disable-line react-hooks/exhaustive-deps
  return { ...state, reload: load };
}

function Status({ value }) {
  const good = ['done', 'paid', 'active'];
  const bad = ['failed', 'expired', 'suspended', 'underpaid'];
  const cls = good.includes(value) ? 'good' : bad.includes(value) ? 'bad' : 'neutral';
  return <span className={`pill ${cls}`}>{value}</span>;
}

function Problem({ error, onAuth }) {
  useEffect(() => { if (error instanceof ApiError && error.status === 401) onAuth(); }, [error, onAuth]);
  return <p className="problem" role="alert">{error.message}</p>;
}

function Table({ head, rows, empty }) {
  if (!rows.length) return <p className="empty">{empty}</p>;
  return (
    <div className="tablewrap">
      <table>
        <thead><tr>{head.map((h) => <th key={h}>{h}</th>)}</tr></thead>
        <tbody>{rows}</tbody>
      </table>
    </div>
  );
}

function Stat({ label, value, note }) {
  return (
    <div className="stat">
      <span className="stat-label">{label}</span>
      <span className="stat-value">{value}</span>
      {note && <span className="stat-note">{note}</span>}
    </div>
  );
}

function Overview({ onAuth }) {
  const stats = useLoad('/stats');
  const up = useLoad('/upstream');
  if (stats.error) return <Problem error={stats.error} onAuth={onAuth} />;
  const s = stats.data;
  const u = up.data;
  const low = u?.ok && u.lowBalanceUsd != null && u.balanceUsd < u.lowBalanceUsd;
  return (
    <section>
      <div className="head">
        <h2>Overview</h2>
        <button className="ghost" onClick={() => { stats.reload(); up.reload(); }}>Refresh</button>
      </div>
      {s && (
        <div className="stats">
          <Stat label="Revenue today (UTC)" value={usd(s.revenueTodayUsd, 3)} note={`${s.solvesToday} solves`} />
          <Stat label="Success rate today" value={s.successRateToday == null ? '–' : `${(s.successRateToday * 100).toFixed(1)}%`} note={`${s.failedToday} failed and refunded`} />
          <Stat label="Customers" value={s.users} note={`${usd(s.customerBalancesUsd, 2)} held in balances`} />
          <Stat label="Top-ups received" value={usd(s.topupsPaidUsd, 2)} note={`${s.topupsPaidCount} paid`} />
        </div>
      )}
      <div className={`upstream ${low ? 'warn' : ''}`}>
        <h3>CaptchaSonic account</h3>
        {!u ? <p className="empty">Checking…</p> : u.ok ? (
          <p>
            Balance <strong>{usd(u.balanceUsd, 2)}</strong>{u.plan ? ` · plan ${u.plan}` : ''}
            {low && <strong className="alert"> Below your alert level of {usd(u.lowBalanceUsd, 0)}. Top up now so customers are not affected.</strong>}
          </p>
        ) : <p className="problem">Could not read the upstream balance: {u.error}</p>}
      </div>
      {s && Object.keys(s.byTypeToday).length > 0 && (
        <div className="bytype">
          <h3>Solves today by type</h3>
          <ul>
            {Object.entries(s.byTypeToday).map(([k, v]) => <li key={k}><span>{k}</span><strong>{v}</strong></li>)}
          </ul>
        </div>
      )}
    </section>
  );
}

function Users({ onAuth }) {
  const [q, setQ] = useState('');
  const [query, setQuery] = useState('');
  const list = useLoad(`/users?q=${encodeURIComponent(query)}`);
  const [created, setCreated] = useState(null);
  const [form, setForm] = useState({ email: '', telegramId: '' });
  const [adjust, setAdjust] = useState(null); // user being adjusted
  const [msg, setMsg] = useState('');

  const run = async (fn) => {
    setMsg('');
    try { await fn(); list.reload(); } catch (e) { setMsg(e.message); if (e.status === 401) onAuth(); }
  };

  return (
    <section>
      <div className="head"><h2>Users</h2></div>
      <form className="row" onSubmit={(e) => { e.preventDefault(); setQuery(q); }}>
        <label className="grow"><span>Search</span><input id="user-search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Email, Telegram id or user id" /></label>
        <button type="submit">Search</button>
      </form>

      <form className="row card" onSubmit={(e) => {
        e.preventDefault();
        run(async () => {
          const r = await api('POST', '/users', { email: form.email || null, telegramId: form.telegramId || null });
          setCreated(r);
          setForm({ email: '', telegramId: '' });
        });
      }}>
        <label className="grow"><span>New user email</span><input id="new-email" type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} /></label>
        <label className="grow"><span>Telegram id (optional)</span><input id="new-tg" inputMode="numeric" value={form.telegramId} onChange={(e) => setForm({ ...form, telegramId: e.target.value })} /></label>
        <button type="submit">Create user</button>
      </form>
      {created && (
        <div className="notice" role="status">
          <strong>API key for the new user. It is shown once.</strong>
          <code>{created.apiKey}</code>
          <button className="ghost" onClick={() => navigator.clipboard?.writeText(created.apiKey).catch(() => {})}>Copy</button>
          <button className="ghost" onClick={() => setCreated(null)}>Done</button>
        </div>
      )}
      {msg && <p className="problem" role="alert">{msg}</p>}
      {list.error && <Problem error={list.error} onAuth={onAuth} />}

      {list.data && (
        <Table
          head={['User', 'Balance', 'Status', 'Joined', '']}
          empty="No users match."
          rows={list.data.users.map((u) => (
            <tr key={u.id}>
              <td><strong>{u.email || (u.telegramId ? `Telegram ${u.telegramId}` : 'No contact')}</strong><div className="sub">{u.id}</div></td>
              <td className="num">{usd(u.balanceUsd, 3)}</td>
              <td><Status value={u.status} /></td>
              <td>{when(u.createdAt)}</td>
              <td className="actions">
                <button className="ghost" onClick={() => setAdjust({ user: u, amount: '', reason: '' })}>Adjust balance</button>
                <button className="ghost" onClick={() => run(() => api('POST', `/users/${u.id}/status`, { status: u.status === 'active' ? 'suspended' : 'active' }))}>
                  {u.status === 'active' ? 'Suspend' : 'Reactivate'}
                </button>
              </td>
            </tr>
          ))}
        />
      )}

      {adjust && (
        <div className="modal-bg" role="dialog" aria-modal="true" aria-labelledby="adj-title">
          <form className="modal" onSubmit={(e) => {
            e.preventDefault();
            run(async () => {
              await api('POST', `/users/${adjust.user.id}/adjust`, { amountUsd: Number(adjust.amount), reason: adjust.reason });
              setAdjust(null);
            });
          }}>
            <h3 id="adj-title">Adjust balance</h3>
            <p className="sub">{adjust.user.email || adjust.user.telegramId || adjust.user.id} · now {usd(adjust.user.balanceUsd, 3)}</p>
            <label><span>Amount in USD (negative to deduct)</span><input id="adj-amount" type="number" step="0.001" required value={adjust.amount} onChange={(e) => setAdjust({ ...adjust, amount: e.target.value })} /></label>
            <label><span>Reason (kept in the ledger)</span><input id="adj-reason" required minLength={3} value={adjust.reason} onChange={(e) => setAdjust({ ...adjust, reason: e.target.value })} /></label>
            <div className="row end">
              <button type="button" className="ghost" onClick={() => setAdjust(null)}>Cancel</button>
              <button type="submit">Apply</button>
            </div>
          </form>
        </div>
      )}
    </section>
  );
}

function Solves({ onAuth }) {
  const l = useLoad('/tasks?limit=200');
  if (l.error) return <Problem error={l.error} onAuth={onAuth} />;
  return (
    <section>
      <div className="head"><h2>Solves</h2><button className="ghost" onClick={l.reload}>Refresh</button></div>
      {l.data && (
        <Table
          head={['When', 'User', 'Type', 'Status', 'Charged', 'Time', 'Error']}
          empty="No solves yet."
          rows={l.data.tasks.map((t) => (
            <tr key={t.id}>
              <td>{when(t.startedAt)}</td><td>{t.user}</td><td>{t.kind}</td><td><Status value={t.status} /></td>
              <td className="num">{t.status === 'failed' ? 'refunded' : usd(t.chargedUsd, 4)}</td>
              <td className="num">{t.latencyMs == null ? '–' : `${(t.latencyMs / 1000).toFixed(1)} s`}</td>
              <td className="sub">{t.error || ''}</td>
            </tr>
          ))}
        />
      )}
    </section>
  );
}

function Topups({ onAuth }) {
  const l = useLoad('/topups?limit=200');
  if (l.error) return <Problem error={l.error} onAuth={onAuth} />;
  return (
    <section>
      <div className="head"><h2>Top-ups</h2><button className="ghost" onClick={l.reload}>Refresh</button></div>
      {l.data && (
        <Table
          head={['When', 'User', 'Amount', 'Coin', 'Status', 'Transaction']}
          empty="No top-ups yet."
          rows={l.data.topups.map((t) => (
            <tr key={t.invoiceId}>
              <td>{when(t.createdAt)}</td><td>{t.user}</td><td className="num">{usd(t.amountUsd, 2)}</td>
              <td>{t.coin} · {t.network}</td><td><Status value={t.status} /></td>
              <td className="sub mono">{t.txHash || '–'}</td>
            </tr>
          ))}
        />
      )}
    </section>
  );
}

function Settings({ onAuth }) {
  const l = useLoad('/settings');
  const [edit, setEdit] = useState({});
  const [minTopupUsd, setMinTopupUsd] = useState('');
  const [maxTopupUsd, setMaxTopupUsd] = useState('');
  const [msg, setMsg] = useState('');
  useEffect(() => {
    if (l.data) {
      setMinTopupUsd(String(l.data.minTopupUsd));
      setMaxTopupUsd(String(l.data.maxTopupUsd));
    }
  }, [l.data]);
  if (l.error) return <Problem error={l.error} onAuth={onAuth} />;
  const save = async (e) => {
    e.preventDefault();
    const per1kUsd = Object.fromEntries(Object.entries(edit).filter(([, v]) => v !== '').map(([k, v]) => [k, Number(v)]));
    try {
      await api('PUT', '/settings', {
        per1kUsd,
        minTopupUsd: Number(minTopupUsd),
        maxTopupUsd: Number(maxTopupUsd),
      });
      setEdit({});
      setMsg('Settings saved.');
      l.reload();
    } catch (err) { setMsg(err.message); if (err.status === 401) onAuth(); }
  };
  return (
    <section>
      <div className="head"><h2>Settings</h2></div>
      <p className="sub">Set customer prices per 1,000 successful solves and top-up limits. Changes are saved to Firestore.</p>
      {l.data && (
        <form onSubmit={save} className="pricing">
          {Object.entries(l.data.per1kUsd).map(([k, v]) => (
            <label key={k} className="price-row">
              <span>{k}<small>now {usd(v, 2)} per 1K</small></span>
              <input id={`price-${k}`} type="number" step="0.01" min="0.01" placeholder={String(v)} value={edit[k] ?? ''} onChange={(e) => setEdit({ ...edit, [k]: e.target.value })} />
            </label>
          ))}
          <label className="price-row">
            <span>Minimum top-up<small>USD</small></span>
            <input id="min-topup" type="number" step="0.01" min="0.01" required value={minTopupUsd} onChange={(e) => setMinTopupUsd(e.target.value)} />
          </label>
          <label className="price-row">
            <span>Maximum top-up<small>USD</small></span>
            <input id="max-topup" type="number" step="0.01" min="0.01" required value={maxTopupUsd} onChange={(e) => setMaxTopupUsd(e.target.value)} />
          </label>
          <div className="row end"><button type="submit">Save settings</button></div>
        </form>
      )}
      {msg && <p className="note" role="status">{msg}</p>}
    </section>
  );
}

function Login({ onDone }) {
  const [token, setTok] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const submit = async (e) => {
    e.preventDefault();
    setBusy(true); setError('');
    setToken(token.trim());
    try { await api('GET', '/stats'); onDone(); } catch (err) { setToken(''); setError(err.status === 401 ? 'That token is not correct.' : err.message); }
    setBusy(false);
  };
  return (
    <main className="login">
      <form onSubmit={submit} className="card">
        <h1>Solvr Admin</h1>
        <label><span>Admin token</span><input id="token" type="password" autoComplete="current-password" required value={token} onChange={(e) => setTok(e.target.value)} /></label>
        {error && <p className="problem" role="alert">{error}</p>}
        <button type="submit" disabled={busy}>{busy ? 'Checking…' : 'Sign in'}</button>
      </form>
    </main>
  );
}

export default function App() {
  const [authed, setAuthed] = useState(Boolean(getToken()));
  const [tab, setTab] = useState(() => (TABS.some(([k]) => k === location.hash.slice(1)) ? location.hash.slice(1) : 'overview'));
  const out = useCallback(() => { setToken(''); setAuthed(false); }, []);
  useEffect(() => { location.hash = tab; }, [tab]);

  if (!authed) return <Login onDone={() => setAuthed(true)} />;
  const View = { overview: Overview, users: Users, solves: Solves, topups: Topups, settings: Settings }[tab];
  return (
    <div className="shell">
      <header>
        <strong className="brand">Solvr Admin</strong>
        <nav aria-label="Sections">
          {TABS.map(([k, label]) => (
            <button key={k} className={tab === k ? 'tab on' : 'tab'} aria-current={tab === k ? 'page' : undefined} onClick={() => setTab(k)}>{label}</button>
          ))}
        </nav>
        <button className="ghost" onClick={out}>Sign out</button>
      </header>
      <main><View onAuth={out} /></main>
    </div>
  );
}
