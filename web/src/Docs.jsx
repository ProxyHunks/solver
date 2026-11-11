import React from 'react';
import { Code } from './ui.jsx';

const BASE = '<your API URL>';

const EXAMPLES = [
  {
    id: 'turnstile',
    title: 'Cloudflare Turnstile',
    note: 'Returns a token. The call waits until the solver finishes, usually a few seconds.',
    req: `{
  "type": "turnstile",
  "websiteURL": "https://example.com/login",
  "websiteKey": "0x4AAAAAAA…",
  "metadata": { "action": "login", "cdata": "optional" }
}`,
    res: `{ "taskId": "…", "chargedUsd": 0.001, "balanceUsd": 4.99,
  "solution": { "token": "0.xK3…", "userAgent": "Mozilla/5.0…" } }`,
  },
  {
    id: 'recaptcha',
    title: 'reCAPTCHA v2 image grid',
    note: 'Send the tiles as base64 images. You get back the indexes of the matching tiles, counting from 0.',
    req: `{
  "type": "recaptcha_v2_image",
  "question": "Select all squares with traffic lights",
  "queries": ["<base64 image>", "<base64 image>"]
}`,
    res: `{ "taskId": "…", "chargedUsd": 0.001, "balanceUsd": 4.99, "answers": [0, 3, 7] }`,
  },
  {
    id: 'hcaptcha',
    title: 'hCaptcha',
    note: 'Three variants: hcaptcha_grid (pick tiles), hcaptcha_click (click points) and hcaptcha_drag (needs an examples image). Answers are indexes or coordinates.',
    req: `{
  "type": "hcaptcha_grid",
  "question": "Please click each image containing a bus",
  "queries": ["<base64 image>", "…"]
}`,
    res: `{ "taskId": "…", "chargedUsd": 0.001, "balanceUsd": 4.99, "answers": [1, 4] }`,
  },
  {
    id: 'ocr',
    title: 'Text / OCR',
    note: 'Optional hints: numeric, case, minLength, maxLength.',
    req: `{
  "type": "ocr",
  "queries": ["<base64 image>"],
  "numeric": false,
  "minLength": 4,
  "maxLength": 6
}`,
    res: `{ "taskId": "…", "chargedUsd": 0.001, "balanceUsd": 4.99, "answers": ["7K4P2"] }`,
  },
  {
    id: 'awswaf',
    title: 'AWS WAF image',
    note: 'The question uses the form aws:<type>:<target>.',
    req: `{
  "type": "aws_waf",
  "question": "aws:grid:bag",
  "queries": ["<base64 image>"]
}`,
    res: `{ "taskId": "…", "chargedUsd": 0.001, "balanceUsd": 4.99, "answers": [2, 5] }`,
  },
];

const ERRORS = [
  ['400 bad_request', 'A field is missing or malformed. You are not charged.'],
  ['401 unauthorized', 'The key is missing, wrong, or the account is suspended.'],
  ['402 insufficient_balance', 'Top up and try again. Nothing was sent to the solver.'],
  ['422 captcha_unsolvable', 'The captcha could not be solved. Refunded.'],
  ['503 busy / service_unavailable', 'Solvers are busy or temporarily down. Refunded. Retry after a moment.'],
  ['504 timeout', 'The solver took too long. Refunded.'],
];

export function Docs() {
  return (
    <main className="wrap docs">
      <h1>API reference</h1>
      <p className="lead">Every request uses your API key as a bearer token. Replace <code>{BASE}</code> with the address of this service.</p>

      <h2>Authentication</h2>
      <Code label="Header">{`Authorization: Bearer solvr_…`}</Code>

      <h2 id="api-reference">Solve a captcha</h2>
      <p>One endpoint for every type: <code>POST /v1/solve</code>. You are charged when the solve starts and refunded automatically if it fails.</p>
      <Code label="curl">{`curl -X POST ${BASE}/v1/solve \\
  -H "Authorization: Bearer solvr_…" \\
  -H "Content-Type: application/json" \\
  -d '{"type":"turnstile","websiteURL":"https://example.com","websiteKey":"0x4AAAAAAA…"}'`}</Code>

      {EXAMPLES.map((e) => (
        <section key={e.id} id={e.id}>
          <h3>{e.title}</h3>
          <p>{e.note}</p>
          <Code label={`${e.title} request`}>{e.req}</Code>
          <Code label={`${e.title} response`}>{e.res}</Code>
        </section>
      ))}

      <h2>Balance, pricing and history</h2>
      <Code label="Other endpoints">{`GET  /v1/balance          your balance in USD
GET  /v1/usage            your latest solves
GET  /v1/pricing          price per 1,000 solves (no key needed)
POST /v1/topups           create a crypto top-up  {"amountUsd":10,"coin":"USDT","network":"TRC20"}
GET  /v1/topups/:id       status of a top-up
POST /v1/keys/rotate      replace your key (the old one stops working)`}</Code>

      <h2>Errors</h2>
      <p>Errors look like <code>{`{"error":{"code":"insufficient_balance","message":"…"}}`}</code>.</p>
      <div className="tablewrap"><table>
        <thead><tr><th>Status and code</th><th>Meaning</th></tr></thead>
        <tbody>{ERRORS.map(([c, m]) => <tr key={c}><td><code>{c}</code></td><td>{m}</td></tr>)}</tbody>
      </table></div>
    </main>
  );
}

export function Terms() {
  return (
    <main className="wrap docs">
      <h1>Terms of use</h1>
      <p className="policy-note" role="note">Last updated November 10, 2026. These general terms need review for the laws that apply to Solvr and its customers. The operator has not provided a governing jurisdiction.</p>
      <p>These terms apply when you access or use Solvr’s website, API, browser extension, and Telegram bot. By creating an account or using the service, you agree to these terms. If you do not agree, do not use Solvr. “We” means the operator of Solvr; “you” means the individual or organization using it.</p>
      <h2>Eligibility and permitted use</h2>
      <p>You may use Solvr only where lawful and only for systems, content, and data that you own or are authorized to access. You are responsible for obtaining any required permissions and for complying with applicable law, third-party terms, and the rules of the websites and services you interact with.</p>
      <h2>Prohibited use</h2>
      <p>You may not use Solvr to commit fraud, access accounts or systems without authorization, evade bans or access controls, spam or harass others, interfere with a service, violate another person’s rights, or facilitate any unlawful activity. We may investigate suspected abuse, restrict access, or suspend an account when reasonably necessary to protect users, Solvr, or others.</p>
      <h2>Accounts and API keys</h2>
      <p>Your API key is your credential. Keep it confidential, use it only in trusted software, and promptly rotate it if you believe it has been exposed. Anyone with your key may use your account and balance. You are responsible for activity made with your key until it is disabled or replaced. We store a hash of the key and cannot recover the original key. Provide accurate optional account information and keep your contact email current if you provide one.</p>
      <h2>Service and third parties</h2>
      <p>Solvr forwards the data needed for a solve to CaptchaSonic and depends on third-party systems, networks, and payment providers. Availability, speed, and results may vary; not every request can be completed. Solvr does not control third-party websites and is not responsible for their decisions, rules, or response to a returned answer. We may change, suspend, or discontinue service features, with notice where reasonably practical.</p>
      <h2>Prices, balances, and payments</h2>
      <p>Prices are shown in US dollars and may change; a solve is charged at the price in effect when it is requested. Top-up amounts, supported coins, networks, minimums, and payment instructions are shown before payment. You must send the correct asset to the exact address and network shown. Blockchain transfers may be irreversible, and incorrect or insufficient payments may be delayed or unrecoverable. A displayed balance is a service credit for Solvr, not a bank account or cryptocurrency wallet.</p>
      <h2>Refunds</h2>
      <p>Failed or timed-out solves are not charged; any provisional debit is returned to your Solvr balance. You may request a refund of unused balance under the <a href="#/refunds">Refund Policy</a>. Non-refundable payment or network fees may be deducted only where permitted by law and explained before processing. A destination website rejecting a returned answer does not by itself mean the solve failed. Mandatory consumer rights are not affected.</p>
      <h2>Privacy</h2>
      <p>Our handling of personal information is described in the <a href="#/privacy">Privacy Policy</a> and <a href="#/cookies">Cookie Policy</a>. Do not submit personal or confidential information in captcha data unless you have the right and a lawful basis to do so.</p>
      <h2>Intellectual property and feedback</h2>
      <p>Solvr and its branding, software, and site content are owned by or licensed to the operator. These terms give you permission to use the service, not ownership of it. You retain rights you have in information you submit and grant us the limited permission needed to process it to provide the service. If you send suggestions, we may use them to improve the service without obligation to you.</p>
      <h2>Disclaimers and limits</h2>
      <p>To the extent permitted by law, the service is provided “as is” and “as available,” without a guarantee that it will be uninterrupted, error-free, or suitable for a particular purpose. Nothing in these terms excludes or limits a right, warranty, or liability that cannot lawfully be excluded or limited. To the extent permitted by law, we are not liable for indirect or consequential loss arising from your use of the service.</p>
      <h2>Changes and termination</h2>
      <p>We may update these terms as the service or law changes. The revised date will appear above. Continued use after an update takes effect means you accept the updated terms where permitted by law. You may stop using Solvr at any time. We may suspend or terminate access for a breach of these terms, suspected abuse, security reasons, or where required by law.</p>
      <h2>Governing law and contact</h2>
      <p>The operator has not supplied a business jurisdiction, so these general terms do not specify a governing law or court. Mandatory rights and protections under the law that applies to you remain in place. Contact <a href="mailto:support@solvr.co.ke">support@solvr.co.ke</a> with questions.</p>
    </main>
  );
}
