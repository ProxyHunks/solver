export default {
  title: 'Playwright integration',
  category: 'Integration',
  status: 'REST API',
  summary: 'A guide to evaluating Solvr’s general REST API from a Playwright-based QA project.',
  description: 'Solvr does not currently provide a dedicated Playwright package or plugin. This page explains what the integration listing means and where to find general API information; it is not a framework-specific implementation guide.',
  sections: [
    { title: 'What is available', body: 'The integration is through Solvr’s documented REST API. There is no official Playwright SDK, plugin, or framework-specific support package at this time.' },
    { title: 'How to assess fit', body: 'Review the API reference and supported product list, then compare them with your organization’s approved test plan. Ask the site owner for a sanctioned test mode where possible.' },
    { title: 'Boundaries', body: 'This page intentionally does not provide browser automation recipes for interacting with live challenges. Use automation only on systems you own or are explicitly authorized to test.' },
    { title: 'Operational considerations', body: 'Availability and results depend on Solvr and its upstream providers. Review pricing and failure-refund terms before adoption, and avoid placing API keys in public code or client-side repositories.' },
    { title: 'Related resources', body: 'The API reference explains the service at a general level. The Terms of Service, Privacy Policy, and Refund Policy describe use, data handling, and billing.' },
  ],
};
