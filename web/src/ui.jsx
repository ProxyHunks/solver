import React, { useCallback, useEffect, useState } from 'react';

export function CopyButton({ text, label = 'Copy', className = 'btn ghost small' }) {
  const [done, setDone] = useState(false);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text);
      setDone(true);
      setTimeout(() => setDone(false), 1800);
    } catch {
      // Clipboard can be refused (some app views): select the text so the person can copy it by hand.
      const el = document.getElementById('copy-fallback');
      if (el) { const r = document.createRange(); r.selectNodeContents(el); const s = getSelection(); s.removeAllRanges(); s.addRange(r); }
    }
  };
  return <button type="button" className={className} onClick={copy}>{done ? 'Copied' : label}</button>;
}

export function Code({ children, label }) {
  return (
    <div className="code" role="group" aria-label={label}>
      <pre><code>{children}</code></pre>
    </div>
  );
}

// Loads from the API and exposes reload.
export function useLoad(fn, deps = []) {
  const [s, set] = useState({ data: null, error: null, loading: true });
  const load = useCallback(async () => {
    set((x) => ({ ...x, loading: true }));
    try { set({ data: await fn(), error: null, loading: false }); } catch (e) { set({ data: null, error: e, loading: false }); }
  }, deps); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { load(); }, [load]);
  return { ...s, reload: load };
}

export function Pill({ value }) {
  const good = ['done', 'paid'];
  const bad = ['failed', 'expired', 'underpaid'];
  return <span className={`pill ${good.includes(value) ? 'good' : bad.includes(value) ? 'bad' : 'neutral'}`}>{value}</span>;
}
