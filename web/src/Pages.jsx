import React, { useState } from 'react';

// Edit these: partner names and links shown in the footer and on /partners.
export const PARTNERS = [
  { name: 'ProxyHunks', url: 'https://proxyhunks.xyz', blurb: 'Residential and datacenter proxies.' },
  { name: 'Hunks SMS', url: 'https://vnumbers.proxyhunks.xyz', blurb: 'Virtual numbers for SMS verification.' },
];

const PolicyNote = () => (
  <p className="policy-note" role="note">
    Last updated November 10, 2026. This general policy draft needs review for the laws that apply to Solvr and its customers. The operator has not provided a governing jurisdiction.
  </p>
);

export function About() {
  return (
    <main className="wrap docs about-page">
      <section className="about-intro">
        <p className="eyebrow">About Solvr</p>
        <h1>Captcha solving that fits your workflow.</h1>
        <p className="lead">Solvr brings captcha solving to your browser, Telegram, and software through one simple service.</p>
        <p>Top up with crypto and pay only for successful solves. Failed or timed-out solves are refunded automatically. Use the browser extension, send a text captcha to the Telegram bot, or integrate through the REST API.</p>
      </section>

      <section className="about-contact" aria-labelledby="about-contact-title">
        <div className="about-contact-copy">
          <p className="eyebrow">Get in touch</p>
          <h2 id="about-contact-title">How can we help?</h2>
          <p>Questions about your account, a payment, or working together? Send us a message and we’ll get back to you by email.</p>
          <p className="contact-email">Prefer email? <a href="mailto:support@solvr.co.ke">support@solvr.co.ke</a></p>
        </div>
        <ContactForm />
      </section>

      <section className="about-partners" aria-labelledby="about-partners-title">
        <p className="eyebrow">Our network</p>
        <h2 id="about-partners-title">Tools that work alongside Solvr</h2>
        <p className="sub">Explore services from our partners.</p>
        <PartnerCards />
      </section>
    </main>
  );
}

function ContactForm() {
  const [submitted, setSubmitted] = useState(false);

  const submit = (event) => {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const name = String(form.get('name') || '').trim();
    const email = String(form.get('email') || '').trim();
    const topic = String(form.get('topic') || 'General question');
    const message = String(form.get('message') || '').trim();
    const body = `Name: ${name}\nEmail: ${email}\nTopic: ${topic}\n\n${message}`;
    window.location.href = `mailto:support@solvr.co.ke?subject=${encodeURIComponent(`[Solvr] ${topic}`)}&body=${encodeURIComponent(body)}`;
    setSubmitted(true);
  };

  return (
    <form className="contact-form" onSubmit={submit}>
      <label className="field">
        <span>Your name</span>
        <input name="name" autoComplete="name" required maxLength={100} />
      </label>
      <label className="field">
        <span>Email address</span>
        <input name="email" type="email" autoComplete="email" required maxLength={254} />
      </label>
      <label className="field">
        <span>What is this about?</span>
        <select name="topic" defaultValue="Account support">
          <option>Account support</option>
          <option>Payment question</option>
          <option>Partnership</option>
          <option>Feedback</option>
          <option>Other</option>
        </select>
      </label>
      <label className="field">
        <span>Message</span>
        <textarea name="message" rows="5" required minLength={10} maxLength={4000} />
      </label>
      <p className="contact-form-note">Please don’t include your API key or sensitive payment details. Submitting opens your email app; the message is not sent by this website.</p>
      <button className="btn primary" type="submit">Open email app</button>
      {submitted && <p className="contact-form-status" role="status">Your email app should open with the message ready. If it didn’t, email <a href="mailto:support@solvr.co.ke">support@solvr.co.ke</a>.</p>}
    </form>
  );
}

function PartnerCards() {
  return (
    <div className="partner-grid">
      {PARTNERS.map((p, index) => (
        <article className="partner-card" key={p.name}>
          <div className="partner-card-top">
            <span className="partner-index">0{index + 1} / PARTNER</span>
            <h3>{p.name}</h3>
          </div>
          <p>{p.blurb}</p>
          <a href={p.url} target="_blank" rel="noopener noreferrer" aria-label={`Visit ${p.name} (opens in a new tab)`}>
            Explore {p.name}<span aria-hidden="true"> ↗</span>
          </a>
        </article>
      ))}
    </div>
  );
}

export function Contact() {
  return (
    <main className="wrap docs contact-page">
      <h1>Contact</h1>
      <p className="lead">For account support, payment questions, or partnership enquiries, send us a message.</p>
      <p>For payment questions, include the top-up invoice ID if you have one. Never send your API key.</p>
      <ContactForm />
    </main>
  );
}

export function Partners() {
  return (
    <main className="wrap docs">
      <h1>Partners</h1>
      <p className="lead">Services from teams we’re glad to work alongside.</p>
      <PartnerCards />
    </main>
  );
}

export function Changelog() {
  return (
    <main className="wrap docs">
      <h1>Changelog</h1>
      <p className="lead">Product updates and improvements to Solvr.</p>
      <section className="changelog-empty">
        <h2>No release notes yet</h2>
        <p>When updates are published, you’ll find them here.</p>
      </section>
    </main>
  );
}

export function Privacy() {
  return (
    <main className="wrap docs">
      <h1>Privacy policy</h1>
      <PolicyNote />
      <p>This policy describes information handled when you use Solvr’s website, API, browser extension, or Telegram bot. “We” means the operator of Solvr. Please do not send information that is not needed to use the service.</p>
      <h2>Information we handle</h2>
      <ul>
        <li><strong>Account details:</strong> an internal account identifier, account status, and the date the account was created. Email is optional. The Telegram bot associates an account with your Telegram user ID.</li>
        <li><strong>API credentials:</strong> the server stores a hash of your API key, not the original key. The browser stores the key in session storage when you sign in, and in local storage only if you select “Remember me.” Anyone who obtains the key can use the account.</li>
        <li><strong>Usage and billing records:</strong> solve type, status, time, price, processing time, and error category; account balance and ledger entries; and top-up amount, coin, network, invoice status, and transaction hash when supplied by the payment system. The service does not include captcha images in its account-history records.</li>
        <li><strong>Captcha request data:</strong> data and images you submit are sent to CaptchaSonic to perform the requested solve. Do not submit personal or confidential material unless you have the right to do so. CaptchaSonic handles data under its own terms and privacy practices.</li>
        <li><strong>Connection data:</strong> the hosting and network providers used to deliver Solvr may process technical information such as IP address, browser details, and request time in their logs.</li>
      </ul>
      <h2>How we use information</h2>
      <p>We use this information to create and secure accounts, authenticate requests, provide captcha-solving functions, maintain balances and transaction records, prevent abuse, diagnose errors, respond to support requests, and meet legal obligations.</p>
      <h2>When information is shared</h2>
      <ul>
        <li>CaptchaSonic receives the captcha data needed to perform a solve.</li>
        <li>A crypto payment processor or gateway may receive invoice and payment details when a real payment integration is enabled. Solvr’s current reference backend uses a mock gateway; the payment provider depends on the deployed version.</li>
        <li>Hosting, infrastructure, and communications providers may process information on our behalf to operate the service.</li>
        <li>We may disclose information when reasonably necessary to comply with law, protect users or the service, or address fraud, security, or legal claims.</li>
      </ul>
      <p>We do not sell personal information or authorize its sharing for cross-context behavioural advertising. We do not use third-party advertising or analytics tools in the website code described by this policy.</p>
      <h2>Cookies, storage, and external services</h2>
      <p>The website does not use advertising or analytics cookies. It uses browser session storage for your sign-in key and uses local storage only when you choose “Remember me.” Google Fonts are loaded from Google’s font servers, so your browser makes a request to Google when a page uses those fonts.</p>
      <h2>Retention and security</h2>
      <p>We keep information for as long as reasonably needed to provide and secure the service, maintain account and payment records, resolve disputes, and comply with applicable law. The reference backend currently keeps account and transaction records in server memory, which is lost when that process restarts. A deployment that uses a persistent database or different infrastructure may retain records differently. We use API-key hashing and access controls, but no internet service can guarantee absolute security.</p>
      <h2>Your choices and requests</h2>
      <p>You may choose not to provide an email, avoid submitting unnecessary personal data in captcha requests, and clear the stored API key by signing out. Depending on the law that applies, you may also have rights to access, correct, delete, or restrict certain personal information. To make a request, email <a href="mailto:support@solvr.co.ke">support@solvr.co.ke</a>. We may ask for reasonable information to verify the request. We will respond as required by applicable law; some records may need to be retained for security, accounting, or legal reasons.</p>
      <h2>Changes and contact</h2>
      <p>We may update this policy as the service or its providers change. The revised date will appear above. Questions or privacy requests: <a href="mailto:support@solvr.co.ke">support@solvr.co.ke</a>.</p>
    </main>
  );
}

export function Cookies() {
  return (
    <main className="wrap docs">
      <h1>Cookie policy</h1>
      <PolicyNote />
      <p>Solvr’s website does not currently set cookies for advertising, analytics, or cross-site tracking.</p>
      <h2>Browser storage used for sign-in</h2>
      <p>When you sign in, the site stores your API key in session storage so it remains available for the current browser session. If you select “Remember me,” it also stores the key in local storage on that device so you can remain signed in after closing the browser. The key is a credential: protect your device and do not share it. Signing out removes the stored key. If browser storage is blocked, sign-in may only last until the page is closed or refreshed.</p>
      <h2>Third-party resources</h2>
      <p>The site loads fonts from Google Fonts. Your browser contacts Google’s font servers to retrieve them, and Google may receive technical connection information such as your IP address. This is a request for a font resource, not a Solvr advertising cookie.</p>
      <h2>Changes</h2>
      <p>If we add cookies, analytics, or other optional storage, we will update this policy and provide any notices or choices required by applicable law. Questions: <a href="mailto:support@solvr.co.ke">support@solvr.co.ke</a>.</p>
    </main>
  );
}

export function Refund() {
  return (
    <main className="wrap docs">
      <h1>Refund policy</h1>
      <PolicyNote />
      <h2>Failed solves</h2>
      <p>If a solve fails or times out, Solvr does not charge for it; any provisional debit is refunded to your Solvr balance automatically. If the balance does not update, email <a href="mailto:support@solvr.co.ke">support@solvr.co.ke</a> with the task ID. Do not include your API key.</p>
      <h2>Unused balance</h2>
      <p>You may request a refund of your unused balance by emailing <a href="mailto:support@solvr.co.ke">support@solvr.co.ke</a> from the email on your account, if available, or by providing enough information for us to verify account ownership. We will review the balance and return approved amounts using a supported payment method. Non-refundable network or payment-provider fees may be deducted only where permitted by law; we will explain any deduction before processing. Any mandatory consumer rights remain unaffected.</p>
      <h2>Crypto payments and top-ups</h2>
      <p>A blockchain transfer generally cannot be reversed by Solvr once broadcast or confirmed. A payment sent using the wrong coin, network, or address, or a payment that is below the displayed minimum, may be delayed or unrecoverable. Contact us promptly with the invoice ID and transaction hash so we can investigate. A confirmed payment is credited according to the invoice and payment records available to us; duplicate credits are not refundable as a second payment.</p>
      <h2>Results and disputed charges</h2>
      <p>If a captcha-solving request returns an answer but the destination website rejects it, that does not necessarily mean the solve failed; the destination may apply its own checks or the captcha may have expired. Email the task ID and a description of the issue. We will review the available task record and may issue a balance adjustment where appropriate. Please do not send captcha images or your API key in support requests.</p>
      <h2>Processing and legal rights</h2>
      <p>We will acknowledge refund requests and process approved refunds within a reasonable time, subject to payment-network processing. Nothing in this policy limits rights that cannot be waived under applicable law.</p>
    </main>
  );
}

export function Dmca() {
  return (
    <main className="wrap docs">
      <h1>DMCA</h1>
      <PolicyNote />
      <p>Solvr respects intellectual-property rights. If you believe material hosted on the Solvr website infringes your copyright, send a notice to <a href="mailto:support@solvr.co.ke">support@solvr.co.ke</a> with the subject “Copyright notice.” This contact receives notices; it is not a representation that a statutory agent has been registered in any jurisdiction.</p>
      <h2>Include in your notice</h2>
      <ul>
        <li>Your name and contact details, including an email address.</li>
        <li>A description of the copyrighted work you believe has been infringed.</li>
        <li>The exact URL or other information that lets us locate the material.</li>
        <li>A statement that you have a good-faith belief that the disputed use is not authorized by the copyright owner, its agent, or law.</li>
        <li>A statement that the information in your notice is accurate and, where required by law, that you are the owner or authorized to act for the owner.</li>
        <li>Your physical or electronic signature.</li>
      </ul>
      <p>Please send notices only for material you believe infringes your rights. Knowingly making false or misleading claims may have legal consequences.</p>
      <h2>Review and response</h2>
      <p>We may request additional information, restrict access to material, or notify the account holder when appropriate. We may take action against repeat infringers where appropriate and permitted by law. We cannot guarantee removal of material hosted or controlled by third parties.</p>
      <h2>Counter-notices</h2>
      <p>If your material was removed or disabled and you believe this happened by mistake or misidentification, email us at the address above with the relevant URL, your contact details, an explanation of the mistake, and any statements or signature required by the law that applies to your claim. We may forward the counter-notice to the person who submitted the original notice and restore material only where appropriate and legally permitted.</p>
    </main>
  );
}

export function DoNotSell() {
  return (
    <main className="wrap docs">
      <h1>Do not sell my info</h1>
      <PolicyNote />
      <p>Solvr does not sell personal information or share it for cross-context behavioural advertising. We do not use personal information to build advertising profiles.</p>
      <p>To operate the service, we handle account identifiers, an optional email address, a Telegram user ID when you use the bot, a hash of the API key, and usage and payment records. Captcha data is sent to CaptchaSonic to provide the solve you request. Service providers may process information only to provide infrastructure, payments, or other services to Solvr; we do not authorize those disclosures for their own targeted advertising.</p>
      <h2>Submit a privacy request</h2>
      <p>If you are entitled to opt out of a sale or sharing under the law where you live, or want to ask about or request deletion of personal information, email <a href="mailto:support@solvr.co.ke">support@solvr.co.ke</a> with “Privacy request” in the subject. Tell us your region and what you are requesting, but do not send your API key. We may verify your request and will respond as required by applicable law. If we change our practices, we will update this notice.</p>
    </main>
  );
}
