import React, { useCallback, useEffect, useState } from 'react';
import { onAuthStateChanged, signOut as firebaseSignOut } from 'firebase/auth';
import Landing from './Landing.jsx';
import { Signup, Login } from './Auth.jsx';
import Dashboard from './Dashboard.jsx';
import { Docs, Terms } from './Docs.jsx';
import { About, Changelog, Contact, Partners, Privacy, Cookies, Refund, Dmca, DoNotSell, PARTNERS } from './Pages.jsx';
import ProductPage from './products/ProductPage.jsx';
import { PRODUCTS } from './products/index.js';
import { clearKey, getKey } from './api.js';
import { auth } from './firebase.js';

// Hash routes: #/  #/signup  #/login  #/docs  #/terms  #/app  #/app/topup  #/app/key  #/app/usage
const parse = () => {
  const p = (location.hash.replace(/^#/, '') || '/').split('?')[0];
  return p.startsWith('/') ? p : `/${p}`;
};

function ProductIcon({ kind }) {
  const paths = {
    shield: <><path d="M12 3 19 6v5c0 4.4-2.8 7.7-7 10-4.2-2.3-7-5.6-7-10V6l7-3Z" /><path d="m9 12 2 2 4-4" /></>,
    image: <><rect x="3" y="4" width="18" height="16" rx="2" /><circle cx="8.5" cy="9" r="1.5" /><path d="m21 15-5-5L5 20" /></>,
    text: <><path d="M5 6h14M5 10h14M5 14h9M5 18h7" /></>,
    grid: <><rect x="4" y="4" width="6" height="6" rx="1" /><rect x="14" y="4" width="6" height="6" rx="1" /><rect x="4" y="14" width="6" height="6" rx="1" /><rect x="14" y="14" width="6" height="6" rx="1" /></>,
    slide: <><path d="M4 7h16M4 17h16" /><circle cx="9" cy="7" r="2" /><circle cx="15" cy="17" r="2" /><path d="m12 10 2 2-2 2" /></>,
    puzzle: <><path d="M4 4h6v3a2 2 0 1 0 4 0V4h6v6h-3a2 2 0 1 0 0 4h3v6h-6v-3a2 2 0 1 0-4 0v3H4v-6h3a2 2 0 1 0 0-4H4V4Z" /></>,
    browser: <><rect x="3" y="4" width="18" height="16" rx="2" /><path d="M3 9h18M7 6.5h.01M10 6.5h.01" /></>,
  };
  return (
    <svg className="product-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
      {paths[kind] || paths.grid}
    </svg>
  );
}

export default function App() {
  const [path, setPath] = useState(parse());
  const [authed, setAuthed] = useState(Boolean(getKey()));
  const [menuOpen, setMenuOpen] = useState(false);
  const [productOpen, setProductOpen] = useState(false);

  useEffect(() => {
    const on = () => { setPath(parse()); window.scrollTo(0, 0); };
    window.addEventListener('hashchange', on);
    return () => window.removeEventListener('hashchange', on);
  }, []);
  useEffect(() => onAuthStateChanged(auth, (user) => setAuthed(Boolean(user || getKey()))), []);

  useEffect(() => { setMenuOpen(false); setProductOpen(false); }, [path]);

  useEffect(() => {
    if (path === '/faq') document.getElementById('faq')?.scrollIntoView({ block: 'start', behavior: 'instant' });
    if (path === '/api-reference') document.getElementById('api-reference')?.scrollIntoView({ block: 'start', behavior: 'instant' });
    if (path.startsWith('/recognition/')) {
      const type = path.split('/')[2];
      document.getElementById(`coverage-${type}`)?.scrollIntoView({ block: 'center', behavior: 'instant' });
    }
  }, [path]);

  const go = useCallback((p) => { location.hash = p; }, []);
  const signOut = useCallback(() => {
    clearKey();
    setAuthed(false);
    firebaseSignOut(auth).catch((error) => console.error('Firebase sign-out failed', error));
    location.hash = '/';
  }, []);

  useEffect(() => {
    const titles = {
      '/': 'Solvr',
      '/docs': 'API reference · Solvr',
      '/api-reference': 'API reference · Solvr',
      '/changelog': 'Changelog · Solvr',
      '/faq': 'Frequently asked questions · Solvr',
      '/about': 'About · Solvr',
      '/contact': 'Contact · Solvr',
      '/partners': 'Partners · Solvr',
      '/terms': 'Terms of use · Solvr',
      '/privacy': 'Privacy policy · Solvr',
      '/cookies': 'Cookie policy · Solvr',
      '/refunds': 'Refund policy · Solvr',
      '/dmca': 'DMCA · Solvr',
      '/do-not-sell': 'Do not sell my info · Solvr',
      '/signup': 'Create account · Solvr',
      '/login': 'Sign in · Solvr',
    };
    document.title = path.startsWith('/app')
      ? 'Your account · Solvr'
      : PRODUCTS[path]
        ? `${PRODUCTS[path].title} · Solvr`
        : titles[path] || 'Solvr';
  }, [path]);

  let page;
  if (path.startsWith('/app')) {
    page = authed ? <Dashboard sub={path.split('/')[2] || ''} go={go} onSignOut={signOut} /> : <Login go={go} onAuthed={() => setAuthed(true)} />;
  } else if (path === '/signup') page = <Signup go={go} onAuthed={() => setAuthed(true)} />;
  else if (path === '/login') page = <Login go={go} onAuthed={() => setAuthed(true)} />;
  else if (path === '/docs' || path === '/api-reference') page = <Docs />;
  else if (path === '/changelog') page = <Changelog />;
  else if (path === '/terms') page = <Terms />;
  else if (path === '/about') page = <About />;
  else if (path === '/contact') page = <Contact />;
  else if (path === '/partners') page = <Partners />;
  else if (path === '/privacy') page = <Privacy />;
  else if (path === '/cookies') page = <Cookies />;
  else if (path === '/refunds') page = <Refund />;
  else if (path === '/dmca') page = <Dmca />;
  else if (path === '/do-not-sell') page = <DoNotSell />;
  else if (PRODUCTS[path]) page = <ProductPage product={PRODUCTS[path]} />;
  else page = <Landing go={go} />;

  return (
    <>
      <header className={`nav${menuOpen ? ' menu-open' : ''}`}>
        <div className="wrap nav-in">
          <a className="brand" href="#/">Solvr</a>
          <button
            type="button"
            className="menu-toggle"
            aria-label={menuOpen ? 'Close navigation menu' : 'Open navigation menu'}
            aria-expanded={menuOpen}
            aria-controls="main-navigation"
            onClick={() => setMenuOpen((open) => !open)}
          >
            <span />
            <span />
            <span />
          </button>
          <nav id="main-navigation" className="nav-links" aria-label="Main">
            <div className={`product-nav${productOpen ? ' product-open' : ''}`}>
              <button
                type="button"
                className="product-trigger"
                aria-expanded={productOpen}
                aria-controls="product-menu"
                onClick={() => setProductOpen((open) => !open)}
              >
                Product <span className="product-chevron" aria-hidden="true">⌄</span>
              </button>
              <div id="product-menu" className="product-menu">
                <section aria-labelledby="token-solvers-title">
                  <h2 id="token-solvers-title">Token Solver</h2>
                  <a href="#/products/token-turnstiles" onClick={() => { setProductOpen(false); setMenuOpen(false); }}><ProductIcon kind="shield" /><span>Turnstiles</span></a>
                  <span className="product-coming"><ProductIcon kind="puzzle" /><span>hCaptcha Token</span><small>Coming soon</small></span>
                  <span className="product-coming"><ProductIcon kind="grid" /><span>GeeTest</span><small>Coming soon</small></span>
                  <span className="product-coming"><ProductIcon kind="text" /><span>MTCaptcha</span><small>Coming soon</small></span>
                </section>
                <section aria-labelledby="recognition-title">
                  <h2 id="recognition-title">Recognition</h2>
                  {[
                    ['recognition-turnstile', 'Cloudflare Turnstile', 'shield'],
                    ['recaptcha-v2-image-grid', 'reCAPTCHA v2 image grid', 'image'],
                    ['mtcaptcha-text', 'MTCaptcha text', 'text'],
                    ['tiktok', 'TikTok', 'grid'],
                    ['captchafox-slide', 'CaptchaFox slide', 'slide'],
                    ['geetest-image', 'GeeTest image', 'image'],
                    ['geetest-slide', 'GeeTest slide', 'puzzle'],
                  ].map(([slug, label, icon]) => (
                    <a key={slug} href={`#/products/${slug}`} onClick={() => { setProductOpen(false); setMenuOpen(false); }}><ProductIcon kind={icon} /><span>{label}</span></a>
                  ))}
                  <p className="product-more">More recognition types coming later</p>
                </section>
                <section aria-labelledby="integrations-title">
                  <h2 id="integrations-title">Integration</h2>
                  {[['playwright', 'Playwright', 'PW'], ['puppeteer', 'Puppeteer', 'P'], ['selenium', 'Selenium', 'S']].map(([slug, tool, icon]) => (
                    <a key={tool} href={`#/products/${slug}`} onClick={() => { setProductOpen(false); setMenuOpen(false); }}><span className={`integration-icon integration-${icon.toLowerCase()}`} aria-hidden="true">{icon}</span><span>{tool}</span></a>
                  ))}
                </section>
              </div>
            </div>
            <a href="#/docs" onClick={() => setMenuOpen(false)}>Docs</a>
            <a href="#/" onClick={(e) => { setMenuOpen(false); if (path === '/') { e.preventDefault(); document.getElementById('pricing')?.scrollIntoView({ behavior: 'smooth' }); } else { sessionStorage.setItem('jump', 'pricing'); } }}>Pricing</a>
            {authed ? <a className="btn primary small" href="#/app" onClick={() => setMenuOpen(false)}>My account</a> : <><a href="#/login" onClick={() => setMenuOpen(false)}>Sign in</a><a className="btn primary small" href="#/signup" onClick={() => setMenuOpen(false)}>Create account</a></>}
          </nav>
        </div>
      </header>
      {page}
      <footer className="foot">
        <div className="wrap foot-cols">
          <nav aria-label="Company">
            <h4>Company</h4>
            <a href="#/about">About</a>
            <a href="#/contact">Contact</a>
            <a href="#/partners">Partners</a>
          </nav>
          <nav aria-label="Partners">
            <h4>Partners</h4>
            {PARTNERS.map((p) => <a key={p.name} href={p.url} target="_blank" rel="noopener noreferrer">{p.name}</a>)}
          </nav>
          <nav aria-label="Resources">
            <h4>Resources</h4>
            <a href="#/docs">API docs</a>
            <a href="#/api-reference">API Reference</a>
            <a href="#/changelog">Changelog</a>
            <a href="#/faq">FAQ</a>
          </nav>
          <nav aria-label="Legal">
            <h4>Legal</h4>
            <a href="#/privacy">Privacy Policy</a>
            <a href="#/terms">Terms of Service</a>
            <a href="#/dmca">DMCA</a>
            <a href="#/cookies">Cookie Policy</a>
            <a href="#/do-not-sell">Do Not Sell My Info</a>
            <a href="#/refunds">Refund Policy</a>
          </nav>
        </div>
        <div className="wrap foot-in"><span>© Solvr · Captcha solving, pay as you go</span><span><a href="#/docs">API docs</a></span></div>
      </footer>
    </>
  );
}
