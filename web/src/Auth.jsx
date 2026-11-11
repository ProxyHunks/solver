import React, { useState } from 'react';
import { createUserWithEmailAndPassword, signInWithEmailAndPassword, signOut as firebaseSignOut } from 'firebase/auth';
import { api, clearKey, saveKey, remembered } from './api.js';
import { auth } from './firebase.js';
import { CopyButton } from './ui.jsx';

export function Signup({ go, onAuthed }) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [key, setKey] = useState('');
  const [saved, setSaved] = useState(false);

  const submit = async (e) => {
    e.preventDefault();
    setBusy(true); setError('');
    try {
      await createUserWithEmailAndPassword(auth, email.trim(), password);
      const profile = await api('POST', '/v1/auth/profile', {});
      clearKey();
      if (profile.apiKey) setKey(profile.apiKey);
      else { onAuthed(); go('/app'); }
    } catch (err) {
      const messages = {
        'auth/email-already-in-use': 'An account already uses this email. Sign in instead.',
        'auth/invalid-email': 'Enter a valid email address.',
        'auth/weak-password': 'Use a password with at least 6 characters.',
      };
      setError(messages[err.code] || err.message);
    } finally { setBusy(false); }
  };

  if (key) {
    return (
      <main className="wrap auth">
        <div className="panel">
          <h1>Save your API key</h1>
          <p>This API key can be used by the extension and API integrations. We show it once and cannot recover it.</p>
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
        <p>Use your email and password to sign in. You can also create an API key for integrations.</p>
        <label className="field"><span>Email</span>
          <input id="email" type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
        </label>
        <label className="field"><span>Password</span>
          <input id="password" type="password" autoComplete="new-password" minLength={6} required value={password} onChange={(e) => setPassword(e.target.value)} />
        </label>
        {error && <p className="problem" role="alert">{error}</p>}
        <button className="btn primary" type="submit" disabled={busy}>{busy ? 'Creating…' : 'Create account'}</button>
        <p className="muted">Already have an account? <a href="#/login">Sign in</a></p>
      </form>
    </main>
  );
}

export function Login({ go, onAuthed }) {
  const [key, setKey] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [keyMode, setKeyMode] = useState(false);
  const [remember, setRemember] = useState(remembered());
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const submit = async (e) => {
    e.preventDefault();
    setBusy(true); setError('');
    try {
      if (keyMode) {
        const k = key.trim();
        await api('GET', '/v1/me', undefined, k);
        await firebaseSignOut(auth);
        saveKey(k, remember);
      } else {
        await signInWithEmailAndPassword(auth, email.trim(), password);
        const token = await auth.currentUser.getIdToken();
        await api('POST', '/v1/auth/profile', {}, token);
        await api('GET', '/v1/me', undefined, token);
        clearKey();
      }
      onAuthed();
      go('/app');
    } catch (err) {
      setError(err.status === 401
        ? (keyMode ? 'That key was not recognised, or the account is suspended.' : 'That email or password was not recognised.')
        : err.message);
    } finally { setBusy(false); }
  };

  return (
    <main className="wrap auth">
      <form className="panel" onSubmit={submit}>
        <h1>Sign in</h1>
        {keyMode ? <>
          <p>Use an API key created for your account.</p>
          <label className="field"><span>API key</span>
            <input id="apikey" type="password" autoComplete="current-password" required value={key} onChange={(e) => setKey(e.target.value)} />
          </label>
          <label className="check">
            <input id="remember" type="checkbox" checked={remember} onChange={(e) => setRemember(e.target.checked)} />
            <span>Remember me on this device</span>
          </label>
        </> : <>
          <p>Sign in with your email and password.</p>
          <label className="field"><span>Email</span>
            <input id="login-email" type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
          </label>
          <label className="field"><span>Password</span>
            <input id="login-password" type="password" autoComplete="current-password" required value={password} onChange={(e) => setPassword(e.target.value)} />
          </label>
        </>}
        {error && <p className="problem" role="alert">{error}</p>}
        <button className="btn primary" type="submit" disabled={busy}>{busy ? 'Checking…' : 'Sign in'}</button>
        <button className="btn" type="button" onClick={() => { setKeyMode(!keyMode); setError(''); }}>
          {keyMode ? 'Sign in with email instead' : 'Sign in with an API key'}
        </button>
        <p className="muted">New here? <a href="#/signup">Create an account</a></p>
      </form>
    </main>
  );
}
