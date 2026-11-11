export default {
  title: 'Selenium integration',
  category: 'Integration',
  status: 'REST API',
  summary: 'An overview of assessing Solvr’s REST API for an authorized Selenium QA project.',
  description: 'Solvr does not currently offer a dedicated Selenium binding or WebDriver extension. This page describes the scope of the integration category without implying a framework-specific SDK or turnkey automation support.',
  sections: [
    { title: 'Integration scope', body: 'The available reference is Solvr’s general REST API documentation. There is no official Selenium SDK, WebDriver extension, or framework-specific setup guide at this time.' },
    { title: 'Project planning', body: 'Before considering an integration, confirm written authorization, identify an approved test environment, and check which product types are currently listed as available.' },
    { title: 'Responsible automation', body: 'This page does not provide instructions for automating live challenges. Do not use automation to evade access controls or test a third-party service without its permission.' },
    { title: 'Service considerations', body: 'Results and availability depend on Solvr and its upstream providers. Review published pricing and refund terms; keep API keys private and out of shared test artifacts.' },
    { title: 'Documentation and policies', body: 'The API reference contains general service information. The Terms of Service and Privacy Policy explain permitted use and request-data handling.' },
  ],
};
