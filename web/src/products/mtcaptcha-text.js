export default {
  title: 'MTCaptcha text recognition',
  category: 'Recognition',
  status: 'Available',
  summary: 'Text recognition for supported MTCaptcha image challenges in authorized test environments.',
  description: 'Solvr’s MTCaptcha text listing uses an upstream OCR capability for supported requests. It is intended as a high-level product overview, not a guarantee that a challenge or the protected application will accept a result.',
  sections: [
    { title: 'What it is for', body: 'This listing applies to text recognition for the supported MTCaptcha image workflow. It is distinct from MTCaptcha token solving, which is not currently listed as available.' },
    { title: 'Suitable environments', body: 'Use it only for accessibility evaluation or quality assurance on systems you own or have explicit permission to test. Prefer documented test modes when available.' },
    { title: 'Recognition limits', body: 'Image clarity, text appearance, and upstream availability can influence results. An answer may be incomplete, and the destination application may independently reject it.' },
    { title: 'Data and privacy', body: 'The submitted image is forwarded to the upstream provider for processing and is not included in Solvr’s account-history records. Do not submit confidential or unnecessary personal data.' },
    { title: 'Pricing and refunds', body: 'See the live pricing page for current rates. If a request fails or times out, Solvr’s published Refund Policy applies. Contact support with a task ID if your account history appears incorrect.' },
  ],
};
