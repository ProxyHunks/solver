export default {
  title: 'Cloudflare Turnstile recognition',
  category: 'Recognition',
  status: 'Available',
  summary: 'An overview of Cloudflare Turnstile recognition available through Solvr for permitted evaluation.',
  description: 'Solvr lists Cloudflare Turnstile among its supported recognition types. This page explains the product at a high level; support and outcomes can depend on the upstream provider and the environment being evaluated.',
  sections: [
    { title: 'Recognition overview', body: 'Turnstile is a challenge type used by websites to assess requests. Solvr’s recognition listing provides access to the named upstream capability; the destination site still makes its own decisions about access.' },
    { title: 'Evaluation use', body: 'Use this capability only for an application you own or where the site owner has given explicit permission. For production verification, prefer official test keys or testing guidance supplied by the site owner.' },
    { title: 'Compatibility and outcomes', body: 'Challenge configuration, environment, and upstream availability may affect whether a request returns a result. A result does not guarantee acceptance or indicate that a site’s broader controls have been validated.' },
    { title: 'Charges and support', body: 'Check the current pricing page before use. Failed or timed-out requests are handled under Solvr’s Refund Policy. Include a task ID when asking support about a specific request, and never send your API key.' },
    { title: 'More information', body: 'The API reference covers Solvr’s general service interface. The Privacy Policy explains that challenge data is sent to the upstream provider to fulfill a request.' },
  ],
};
