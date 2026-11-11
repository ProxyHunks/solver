import React, { useState } from 'react';
import { api, saveKey, remembered } from './api.js';
import { CopyButton } from './ui.jsx';

export function Signup({ go, onAuthed }) {
  const [email, setEmail] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [key, setKey] = useState('');
  const [saved, setSaved] = useState(false);

  const submit = async (e) => {
    e.preventDefault();
    setBusy(true); setError('');
    try {
      const r = await api('POST', '/v1/signup', email.trim() ? { email: email.trim() } : {}, '');
      setKey(r.apiKey);
    } catch (err) { setError(err.message); }
    setBusy(false);
  };

  if (key) {
    return (
      <main className="wrap auth">
        <div className="panel">
          <h1>Save your API key</h1>
          <p>This key is your login and your credential for the extension and the API. We show it once and cannot recover it.</p>
          <div className="keybox" id="copy-fallback">{key}</div>
          <div className="row"><CopyButton text={key} label="Copy key" className="btn primary" /></div>
          <label className="check">
            <input id="saved" type="checkbox" checked={saved} onChange={(e) => setSaved(e.target.checked)} />
            <span>I saved my key somewhere safe</span>
          </label>
          <button className="btn primary" disabled={!saved} onClick={() => { saveKey(key, false); onAuthed(); go('/app'); }}>Continue to my account</button>
        </div>
      </main>
    );
  }

  return (
    <main className="wrap auth">
      <form className="panel" onSubmit={submit}>
        <h1>Create an account</h1>
        <p>You get an API key right away. An email is optional and only used if you contact support.</p>
        <label className="field"><span>Email (optional)</span>
          <input id="email" type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} />
        </label>
        {error && <p className="problem" role="alert">{error}</p>}
        <button className="btn primary" type="submit" disabled={busy}>{busy ? 'Creating…' : 'Create account'}</button>
        <p className="muted">Already have a key? <a href="#/login">Sign in</a></p>
      </form>
    </main>
  );
}

export function Login({ go, onAuthed }) {
  const [key, setKey] = useState('');
  const [remember, setRemember] = useState(remembered());
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const submit = async (e) => {
    e.preventDefault();
    setBusy(true); setError('');
    const k = key.trim();
    try {
      await api('GET', '/v1/me', undefined, k);
      saveKey(k, remember);
      onAuthed();
      go('/app');
    } catch (err) {
      setError(err.status === 401 ? 'That key was not recognised, or the account is suspended.' : err.message);
    }
    setBusy(false);
  };

  return (
    <main className="wrap auth">
      <form className="panel" onSubmit={submit}>
        <h1>Sign in</h1>
        <p>Paste your API key. It starts with <code>solvr_</code>.</p>
        <label className="field"><span>API key</span>
          <input id="apikey" type="password" autoComplete="current-password" required value={key} onChange={(e) => setKey(e.target.value)} />
        </label>
        <label className="check">
          <input id="remember" type="checkbox" checked={remember} onChange={(e) => setRemember(e.target.checked)} />
          <span>Remember me on this device</span>
        </label>
        {error && <p className="problem" role="alert">{error}</p>}
        <button className="btn primary" type="submit" disabled={busy}>{busy ? 'Checking…' : 'Sign in'}</button>
        <p className="muted">New here? <a href="#/signup">Create an account</a></p>
      </form>
    </main>
  );
}
