export default {
  title: 'Puppeteer integration',
  category: 'Integration',
  status: 'REST API',
  summary: 'An overview of using Solvr’s general REST API in an approved Puppeteer QA environment.',
  description: 'Solvr does not currently ship a dedicated Puppeteer library or plugin. The listing is for teams assessing whether the general service interface fits a controlled, authorized test plan.',
  sections: [
    { title: 'What is available', body: 'Puppeteer projects can consult Solvr’s general REST API documentation. There is no official Puppeteer adapter, package, or framework-specific setup guide currently offered.' },
    { title: 'Planning a test', body: 'Confirm the target system owner has approved the work and check the current supported types and prices. Prefer dedicated test environments and provider-sanctioned test modes.' },
    { title: 'Safe use', body: 'This page does not provide automation instructions for live challenge flows. Do not use browser automation to evade access controls, platform rules, or protections on systems you do not own.' },
    { title: 'Availability and billing', body: 'Service behavior depends on Solvr and upstream availability. Review the published pricing and refund terms, and protect account credentials in any test environment.' },
    { title: 'Further reading', body: 'Use the API reference for general interface details. Solvr’s Terms of Service and Privacy Policy explain permitted use and how request data is handled.' },
  ],
};
