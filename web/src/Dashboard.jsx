import React, { useEffect, useRef, useState } from 'react';
import QRCode from 'qrcode';
import { api, saveKey, getKey, remembered, usd, when, TYPE_LABELS } from './api.js';
import { CopyButton, Pill, useLoad } from './ui.jsx';

const TABS = [['', 'Overview'], ['topup', 'Top up'], ['key', 'API key'], ['usage', 'Usage']];

function Overview({ me, go }) {
  const usage = useLoad(() => api('GET', '/v1/usage?limit=5'), []);
  return (
    <>
      <div className="balance-card">
        <div>
          <p className="muted">Balance</p>
          <p className="balance">{usd(me.balanceUsd, 3)}</p>
        </div>
        <button className="btn primary" onClick={() => go('/app/topup')}>Top up</button>
      </div>
      <div className="grid2">
        <article className="tile">
          <h3>Use it in your browser</h3>
          <p>Install the Chrome extension, then paste your API URL and key into its popup.</p>
        </article>
        <article className="tile">
          <h3>Use it on Telegram</h3>
          <p>{me.telegramLinked ? 'Your Telegram account is linked.' : 'Open the Solvr bot and send a photo of a text captcha.'}</p>
        </article>
      </div>
      <h3>Latest solves</h3>
      {usage.data && (usage.data.tasks.length
        ? <UsageTable tasks={usage.data.tasks} />
        : <p className="muted">No solves yet. Once you start, they show up here.</p>)}
    </>
  );
}

function UsageTable({ tasks }) {
  return (
    <div className="tablewrap">
      <table>
        <thead><tr><th>When</th><th>Captcha</th><th>Status</th><th className="num">Charged</th><th className="num">Time</th></tr></thead>
        <tbody>
          {tasks.map((t) => (
            <tr key={t.id}>
              <td>{when(t.startedAt)}</td>
              <td>{TYPE_LABELS[t.type] || t.type}</td>
              <td><Pill value={t.status} /></td>
              <td className="num">{t.status === 'failed' ? 'refunded' : usd(t.chargedUsd, 4)}</td>
              <td className="num">{t.latencyMs == null ? '–' : `${(t.latencyMs / 1000).toFixed(1)} s`}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function Usage() {
  const l = useLoad(() => api('GET', '/v1/usage?limit=200'), []);
  return (
    <>
      <h2>Usage</h2>
      {l.error && <p className="problem" role="alert">{l.error.message}</p>}
      {l.data && (l.data.tasks.length ? <UsageTable tasks={l.data.tasks} /> : <p className="muted">No solves yet.</p>)}
    </>
  );
}

function Invoice({ invoice, onDone }) {
  const [status, setStatus] = useState('waiting');
  const [qr, setQr] = useState('');
  const [now, setNow] = useState(Date.now());
  const doneRef = useRef(false);

  useEffect(() => { QRCode.toDataURL(invoice.address, { margin: 1, width: 192 }).then(setQr).catch(() => setQr('')); }, [invoice.address]);
  useEffect(() => {
    const tick = setInterval(() => setNow(Date.now()), 1000);
    const poll = setInterval(async () => {
      try {
        const s = await api('GET', `/v1/topups/${invoice.invoiceId}`);
        setStatus(s.status);
        if (['paid', 'expired', 'failed', 'underpaid'].includes(s.status) && !doneRef.current) { doneRef.current = true; onDone(s.status); }
      } catch { /* keep polling */ }
    }, 10_000);
    return () => { clearInterval(tick); clearInterval(poll); };
  }, [invoice.invoiceId]); // eslint-disable-line react-hooks/exhaustive-deps

  const left = Math.max(0, Math.round((invoice.expiresAt - now) / 1000));
  const mm = `${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}`;

  if (status === 'paid') return <div className="panel ok" role="status"><h3>Payment received</h3><p>Your balance has been updated.</p></div>;
  if (['expired', 'failed', 'underpaid'].includes(status)) {
    return <div className="panel" role="status"><h3>This top-up {status === 'underpaid' ? 'was below the minimum' : status}</h3><p>Start a new one below.</p></div>;
  }
  return (
    <div className="panel invoice">
      <div className="invoice-main">
        <h3>Send {invoice.amountCrypto} {invoice.coin} on {invoice.network}</h3>
        <p className="muted">Send only this coin on this network. Anything else can be lost.</p>
        <p className="label">Address</p>
        <div className="keybox" id="copy-fallback">{invoice.address}</div>
        <div className="row">
          <CopyButton text={invoice.address} label="Copy address" className="btn primary" />
          <span className="muted">{left > 0 ? `Valid for ${mm}` : 'Expired'}</span>
        </div>
        <p className="muted" aria-live="polite">Waiting for payment. This page updates on its own.</p>
      </div>
      {qr && <img className="qr" src={qr} alt={`QR code for the ${invoice.coin} address`} width="192" height="192" />}
    </div>
  );
}

function TopUp({ refresh }) {
  const opts = useLoad(() => api('GET', '/v1/options', undefined, ''), []);
  const [amount, setAmount] = useState('10');
  const [coin, setCoin] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [invoice, setInvoice] = useState(null);
  const history = useLoad(() => api('GET', '/v1/topups?limit=10'), [invoice?.invoiceId]);

  const o = opts.data;
  useEffect(() => { if (o && !coin && o.coins.length) setCoin(`${o.coins[0].coin}|${o.coins[0].network}`); }, [o, coin]);

  const submit = async (e) => {
    e.preventDefault();
    setBusy(true); setError('');
    const [c, n] = coin.split('|');
    try { setInvoice(await api('POST', '/v1/topups', { amountUsd: Number(amount), coin: c, network: n })); }
    catch (err) { setError(err.message); }
    setBusy(false);
  };

  return (
    <>
      <h2>Top up with crypto</h2>
      {invoice && <Invoice invoice={invoice} onDone={(s) => { refresh(); history.reload(); if (s !== 'paid') setInvoice(null); }} />}
      {!invoice && o && (
        <form className="panel" onSubmit={submit}>
          <label className="field"><span>Amount in USD (from {usd(o.minTopupUsd, 0)} to {usd(o.maxTopupUsd, 0)})</span>
            <input id="amount" type="number" inputMode="decimal" min={o.minTopupUsd} max={o.maxTopupUsd} step="1" required value={amount} onChange={(e) => setAmount(e.target.value)} />
          </label>
          <div className="chips" role="group" aria-label="Quick amounts">
            {[o.minTopupUsd, 10, 25, 50].filter((v, i, a) => a.indexOf(v) === i).map((v) => (
              <button type="button" key={v} className={`chip ${Number(amount) === v ? 'on' : ''}`} onClick={() => setAmount(String(v))}>${v}</button>
            ))}
          </div>
          <label className="field"><span>Coin and network</span>
            <select id="coin" value={coin} onChange={(e) => setCoin(e.target.value)}>
              {o.coins.map((c) => <option key={`${c.coin}|${c.network}`} value={`${c.coin}|${c.network}`}>{c.coin} on {c.network}</option>)}
            </select>
          </label>
          {error && <p className="problem" role="alert">{error}</p>}
          <button className="btn primary" type="submit" disabled={busy || !coin}>{busy ? 'Creating address…' : 'Get payment address'}</button>
        </form>
      )}
      <h3>Recent top-ups</h3>
      {history.data && (history.data.topups.length ? (
        <div className="tablewrap"><table>
          <thead><tr><th>When</th><th className="num">Amount</th><th>Coin</th><th>Status</th></tr></thead>
          <tbody>{history.data.topups.map((t) => (
            <tr key={t.invoiceId}><td>{when(t.createdAt)}</td><td className="num">{usd(t.amountUsd, 2)}</td><td>{t.coin} · {t.network}</td><td><Pill value={t.status} /></td></tr>
          ))}</tbody>
        </table></div>
      ) : <p className="muted">No top-ups yet.</p>)}
    </>
  );
}

function KeyPage() {
  const [confirm, setConfirm] = useState(false);
  const [fresh, setFresh] = useState('');
  const [error, setError] = useState('');
  const rotate = async () => {
    setError('');
    try {
      const r = await api('POST', '/v1/keys/rotate', {});
      saveKey(r.apiKey, remembered()); // this browser keeps working with the new key
      setFresh(r.apiKey); setConfirm(false);
    } catch (e) { setError(e.message); }
  };
  return (
    <>
      <h2>API key</h2>
      <div className="panel">
        <p>Your key is shown only when it is created. If you create a new one, the old key stops working immediately, including in the extension and in your code.</p>
        {fresh && (
          <>
            <p><strong>Your new key. Copy it now.</strong></p>
            <div className="keybox" id="copy-fallback">{fresh}</div>
            <div className="row"><CopyButton text={fresh} label="Copy key" className="btn primary" /></div>
          </>
        )}
        {error && <p className="problem" role="alert">{error}</p>}
        {!confirm
          ? <button className="btn ghost" onClick={() => setConfirm(true)}>Create a new key</button>
          : <div className="row"><button className="btn danger" onClick={rotate}>Replace my key</button><button className="btn ghost" onClick={() => setConfirm(false)}>Cancel</button></div>}
      </div>
    </>
  );
}

export default function Dashboard({ sub, go, onSignOut }) {
  const me = useLoad(() => api('GET', '/v1/me'), [getKey()]);
  useEffect(() => { if (me.error?.status === 401) onSignOut(); }, [me.error]); // eslint-disable-line react-hooks/exhaustive-deps
  const view = { '': Overview, topup: TopUp, key: KeyPage, usage: Usage }[sub] || Overview;
  const View = view;
  return (
    <main className="wrap dash">
      <div className="dash-head">
        <h1>Your account</h1>
        <div className="row">
          {me.data && <span className="muted">{me.data.email || 'No email on file'}</span>}
          <button className="btn ghost small" onClick={onSignOut}>Sign out</button>
        </div>
      </div>
      <nav className="subnav" aria-label="Account sections">
        {TABS.map(([k, label]) => (
          <a key={k} href={`#/app${k ? `/${k}` : ''}`} className={sub === k ? 'on' : ''} aria-current={sub === k ? 'page' : undefined}>{label}</a>
        ))}
      </nav>
      {me.error && me.error.status !== 401 && <p className="problem" role="alert">{me.error.message}</p>}
      {me.data && <View me={me.data} go={go} refresh={me.reload} />}
    </main>
  );
}
