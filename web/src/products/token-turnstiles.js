export default {
  title: 'Turnstile token solving',
  category: 'Token Solver',
  status: 'Available',
  summary: 'A Cloudflare Turnstile token service for teams evaluating their own applications in approved test environments.',
  description: 'Solvr makes an upstream Turnstile token service available through the platform. This product page describes its place in Solvr; it is not a promise that every challenge can be completed or every returned result will be accepted by an application.',
  sections: [
    { title: 'What this listing covers', body: 'This listing is for Turnstile token requests handled through Solvr’s upstream provider. It is separate from the browser extension and does not include a site-specific configuration or a guarantee of compatibility.' },
    { title: 'Where it fits', body: 'Teams may evaluate it while validating a Turnstile-protected feature in a staging environment or another system they own. Coordinate with the site owner and use official testing mechanisms where available.' },
    { title: 'What to expect', body: 'Challenge setup, provider availability, and application-side checks affect outcomes. A returned token is not proof that a user or transaction is trusted, and the destination application remains responsible for its own verification.' },
    { title: 'Billing and records', body: 'Solvr displays prices before use. Successful requests are charged under the published pricing; failed and timed-out requests follow the Refund Policy. Account history shows task metadata, not submitted captcha images.' },
    { title: 'Before you use it', body: 'Get explicit permission for the systems you test, follow applicable laws and site terms, and avoid sending personal or confidential information. See the Terms of Service and Privacy Policy for more.' },
  ],
};
