import React from 'react';
import { api, usd, TYPE_LABELS } from './api.js';
import { Code, useLoad } from './ui.jsx';

const REQUEST = `POST /v1/solve
Authorization: Bearer solvr_…

{
  "type": "turnstile",
  "websiteURL": "https://example.com/login",
  "websiteKey": "0x4AAAAAAA…"
}`;
const RESPONSE = `{
  "taskId": "6f0c…",
  "type": "turnstile",
  "chargedUsd": 0.001,
  "balanceUsd": 4.992,
  "solution": { "token": "0.xK3…", "userAgent": "Mozilla/5.0…" }
}`;

const CHANNELS = [
  {
    name: 'Chrome extension',
    for: 'You browse and fill forms',
    body: 'Detects Turnstile, reCAPTCHA, hCaptcha, text and slide captchas on the page, solves them, and fills in the answer. Your key stays inside the extension.',
  },
  {
    name: 'Telegram bot',
    for: 'You are on your phone',
    body: 'Send a photo of a text captcha and get the text back. Top up and check your balance in the same chat.',
  },
  {
    name: 'REST API',
    for: 'You build software',
    body: 'One endpoint for every supported captcha. Charged before the solve, refunded automatically if it fails.',
  },
];

// Honest coverage: which channel handles which captcha today.
const COVERAGE = [
  ['turnstile', true, true, false],
  ['recaptcha_v2_image', true, true, false],
  ['hcaptcha_grid', true, true, false],
  ['hcaptcha_click', true, false, false],
  ['hcaptcha_drag', true, false, false],
  ['aws_waf', true, false, false],
  ['ocr', true, true, true],
  ['geetest_slide', true, true, false],
  ['geetest_image', true, false, false],
  ['geetest_token', true, false, false],
  ['mtcaptcha_token', true, false, false],
  ['mtcaptcha_ocr', true, false, false],
  ['prosopo', true, false, false],
  ['captchafox_slide', true, false, false],
  ['tiktok', true, false, false],
];

const FAQ = [
  ['What if a solve fails?', 'You are charged when a solve starts and refunded in full if it fails or times out. You only pay for solves that return an answer.'],
  ['Which coins can I pay with?', 'Stablecoins on low-fee networks. The list is shown when you top up. Send only the coin and network shown, or the payment can be lost.'],
  ['When does my balance update?', 'After the network confirms your payment, usually within a few minutes. The top-up page updates on its own and the Telegram bot messages you.'],
  ['Do you keep my captcha images?', 'No. Images are sent to the solver and not stored. We keep a record of each solve (type, time, result, charge) so you can see your usage.'],
  ['What happens if I lose my API key?', 'Your key is your login and there is no password reset yet. Save it in a password manager. If you lose it, contact support and we can move your balance to a new account.'],
  ['What am I allowed to use it for?', 'Testing, accessibility, and collecting data you have the right to access. See the acceptable use rules before you start.'],
];

export default function Landing({ go }) {
  const pricing = useLoad(() => api('GET', '/v1/pricing', undefined, ''), []);
  const options = useLoad(() => api('GET', '/v1/options', undefined, ''), []);
  const per1k = pricing.data?.per1kUsd;
  const min = options.data?.minTopupUsd;

  return (
    <>
      <section className="hero wrap">
        <div className="hero-copy">
          <p className="eyebrow">Captcha solving, pay as you go</p>
          <h1>Captchas solved where you already work.</h1>
          <p className="lead">
            Use it from your browser, from Telegram, or from your own code. Top up with crypto and pay only for solves that succeed.
          </p>
          <div className="cta">
            <a className="btn primary" href="#/signup">Create an account</a>
            <a className="btn ghost" href="#/docs">Read the API docs</a>
          </div>
          <ul className="facts">
            <li>Failed solves are refunded automatically</li>
            <li>{min ? `Top up from ${usd(min, 0)}` : 'Top up with stablecoins'}</li>
            <li>No subscription</li>
          </ul>
        </div>
        <div className="hero-demo" aria-label="Example API request and response">
          <p className="demo-label">Request</p>
          <Code label="Request">{REQUEST}</Code>
          <p className="demo-label">Response, a few seconds later</p>
          <Code label="Response">{RESPONSE}</Code>
        </div>
      </section>

      <section className="wrap band" id="channels">
        <h2>Three ways in, one balance</h2>
        <div className="grid3">
          {CHANNELS.map((c) => (
            <article key={c.name} className="tile">
              <p className="tile-for">{c.for}</p>
              <h3>{c.name}</h3>
              <p>{c.body}</p>
            </article>
          ))}
        </div>
      </section>

      <section className="wrap band" id="coverage">
        <h2>What each channel can solve today</h2>
        <p className="sub">The API covers everything below. The extension and the bot cover the parts that fit them.</p>
        <div className="tablewrap">
          <table>
            <thead><tr><th>Captcha</th><th>API</th><th>Extension</th><th>Telegram</th></tr></thead>
            <tbody>
              {COVERAGE.map(([k, ...ch]) => (
                <tr key={k} id={`coverage-${k}`}>
                  <td>{TYPE_LABELS[k]}</td>
                  {ch.map((on, i) => <td key={i} className={on ? 'yes' : 'no'}>{on ? <span aria-label="Supported">Yes</span> : <span aria-label="Not supported">–</span>}</td>)}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section className="wrap band" id="pricing">
        <h2>Pricing</h2>
        <p className="sub">Per 1,000 successful solves. You are never charged for a failed one.</p>
        <div className="tablewrap narrow">
          <table>
            <thead><tr><th>Captcha</th><th className="num">Price per 1,000</th></tr></thead>
            <tbody>
              {per1k
                ? Object.entries(per1k).map(([k, v]) => <tr key={k}><td>{TYPE_LABELS[k] || k}</td><td className="num">{usd(v, 2)}</td></tr>)
                : <tr><td colSpan="2" className="muted">{pricing.error ? 'Prices are unavailable right now.' : 'Loading prices…'}</td></tr>}
            </tbody>
          </table>
        </div>
      </section>

      <section className="wrap band" id="crypto">
        <h2>Pay with crypto</h2>
        <ol className="steps">
          <li><strong>Pick an amount.</strong> {min ? `From ${usd(min, 0)}.` : ''} Your balance is in US dollars.</li>
          <li><strong>Choose a coin and network.</strong> We show a one-time address and a QR code.</li>
          <li><strong>Send the payment.</strong> The address is valid for about 30 minutes.</li>
          <li><strong>Start solving.</strong> Your balance updates after the network confirms.</li>
        </ol>
        {options.data?.coins?.length > 0 && (
          <p className="sub">Available now: {options.data.coins.map((c) => `${c.coin} on ${c.network}`).join(', ')}.</p>
        )}
      </section>

      <section className="wrap band" id="faq">
        <h2>Questions</h2>
        <div className="faq">
          {FAQ.map(([q, a]) => (
            <details key={q}><summary>{q}</summary><p>{a}</p></details>
          ))}
        </div>
      </section>

      <section className="wrap band final">
        <h2>Try it with a small top-up</h2>
        <p className="sub">Create an account in a few seconds. No email needed.</p>
        <a className="btn primary" href="#/signup">Create an account</a>
      </section>
    </>
  );
}
