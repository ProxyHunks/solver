export default {
  title: 'reCAPTCHA v2 image grid',
  category: 'Recognition',
  status: 'Available',
  summary: 'An overview of Solvr’s reCAPTCHA v2 image-grid recognition option for approved testing.',
  description: 'Solvr lists reCAPTCHA v2 image-grid recognition as an available upstream capability. This page is intended to help teams understand the scope and limits of the listing; it does not provide challenge instructions or guarantee a particular outcome.',
  sections: [
    { title: 'About this recognition type', body: 'Image-grid challenges present visual material for recognition. Solvr’s listing covers the named reCAPTCHA v2 image type; it should not be read as support for every reCAPTCHA version or configuration.' },
    { title: 'Appropriate evaluation', body: 'Use only in a system you own or are explicitly authorized to assess. If you are testing your own integration, use official test options supplied by the site or provider whenever possible.' },
    { title: 'Limitations', body: 'Image quality, challenge variations, and upstream service availability can affect results. A returned recognition result does not guarantee that the destination application will accept it.' },
    { title: 'Privacy and handling', body: 'Submitted challenge data is sent to the upstream provider for processing. Avoid submitting images with personal, sensitive, or confidential information. Review the Privacy Policy for additional details.' },
    { title: 'Pricing and help', body: 'Current prices are published on the Solvr site. Failed or timed-out tasks follow the Refund Policy. For support, provide the task ID rather than captcha content or your API key.' },
  ],
};
