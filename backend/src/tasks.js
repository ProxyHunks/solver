// Turns one of OUR request shapes into the exact CaptchaSonic task object.
// Our names stay stable even if upstream renames a task type.
import { AppError } from './errors.js';

// The docs disagree on the Turnstile type name (pages show AntiTurnstileTaskProxyLess,
// AntiTurnstileTask and TurnstileTaskProxyless). Override with TURNSTILE_TASK_TYPE if it fails.
const TURNSTILE_TYPE = process.env.TURNSTILE_TASK_TYPE || 'AntiTurnstileTaskProxyLess';

const str = (v, name) => {
  if (typeof v !== 'string' || !v.trim()) throw bad(`${name} is required`);
  return v;
};
const images = (v, name, { min = 1, max = 25 } = {}) => {
  if (!Array.isArray(v) || v.length < min || v.length > max) {
    throw bad(`${name} must be an array of ${min}-${max} base64 images`);
  }
  for (const item of v) {
    if (typeof item !== 'string' || item.length < 20) throw bad(`${name} contains an invalid image`);
  }
  return v;
};
const bad = (msg) => new AppError(400, 'bad_request', msg);

const BUILDERS = {
  turnstile: (i) => ({
    type: TURNSTILE_TYPE,
    websiteURL: str(i.websiteURL, 'websiteURL'),
    websiteKey: str(i.websiteKey, 'websiteKey'),
    ...(i.metadata ? { metadata: { action: i.metadata.action, cdata: i.metadata.cdata } } : {}),
  }),
  recaptcha_v2_image: (i) => ({
    type: 'ReCaptchaV2Image',
    question: str(i.question, 'question'),
    queries: images(i.queries, 'queries', { max: 16 }),
  }),
  hcaptcha_grid: (i) => ({
    type: 'PopularCaptchaImage',
    questionType: 'objectClassify',
    question: str(i.question, 'question'),
    queries: images(i.queries, 'queries'),
    ...(i.screenshot ? { screenshort: true } : {}), // upstream spells it "screenshort"
  }),
  hcaptcha_click: (i) => ({
    type: 'PopularCaptchaImage',
    questionType: 'objectClick',
    question: str(i.question, 'question'),
    queries: images(i.queries, 'queries', { max: 1 }),
    ...(i.screenshot ? { screenshort: true } : {}),
  }),
  hcaptcha_drag: (i) => ({
    type: 'PopularCaptchaImage',
    questionType: 'objectDrag',
    question: str(i.question, 'question'),
    queries: images(i.queries, 'queries', { max: 1 }),
    examples: images(i.examples, 'examples', { max: 1 }),
    ...(i.screenshot ? { screenshort: true } : {}),
  }),
  aws_waf: (i) => ({
    type: 'AwsWafImage',
    question: str(i.question, 'question'), // format: aws:<type>:<target>
    queries: images(i.queries, 'queries'),
    ...(i.websiteURL ? { websiteURL: i.websiteURL } : {}),
  }),
  ocr: (i) => ({
    type: 'OcrImage',
    queries: images(i.queries, 'queries', { max: 4 }),
    ...(i.module ? { module: String(i.module) } : {}),
    ...(typeof i.numeric === 'boolean' ? { numeric: i.numeric } : {}),
    ...(typeof i.case === 'boolean' ? { case: i.case } : {}),
    ...(Number.isInteger(i.minLength) ? { minLength: i.minLength } : {}),
    ...(Number.isInteger(i.maxLength) ? { maxLength: i.maxLength } : {}),
  }),
  // --- Added for the extension (formats from CaptchaSonic's Recognition API docs) ---
  geetest_slide: (i) => ({
    type: 'GeetestImage',
    question: 'slide',
    queries: images(i.queries, 'queries', { max: 1 }),
    examples: images(i.examples, 'examples', { max: 1 }),
    ...(i.websiteURL ? { websiteURL: i.websiteURL } : {}),
    ...(i.websiteKey ? { websiteKEY: i.websiteKey } : {}), // upstream spells it websiteKEY
  }),
  geetest_image: (i) => ({
    type: 'GeetestImage',
    gtv: Number.isInteger(i.gtv) ? i.gtv : 3,
    captchaId: str(i.captchaId, 'captchaId'),
    queries: images(i.queries, 'queries'),
  }),
  geetest_token: (i) => ({
    type: 'GeeTestTask',
    websiteURL: str(i.websiteURL, 'websiteURL'),
    captchaId: str(i.captchaId, 'captchaId'),
    ...(i.proxy ? { proxy: String(i.proxy) } : {}),
    ...(i.geetestApiServerSubdomain ? { geetestApiServerSubdomain: String(i.geetestApiServerSubdomain) } : {}),
  }),
  mtcaptcha_token: (i) => ({
    type: 'MtCaptchaTaskProxyless',
    websiteURL: str(i.websiteURL, 'websiteURL'),
    websiteKey: str(i.websiteKey, 'websiteKey'),
  }),
  mtcaptcha_ocr: (i) => ({
    type: 'OcrImage',
    module: 'mtcaptcha',
    websiteURL: str(i.websiteURL, 'websiteURL'),
    queries: images(i.queries, 'queries', { max: 1 }),
    ...(Number.isInteger(i.maxLength) ? { maxLength: i.maxLength } : {}),
  }),
  prosopo: (i) => ({
    type: 'prosopoClassification',
    websiteURL: str(i.websiteURL, 'websiteURL'),
    queries: images(i.queries, 'queries'),
  }),
  captchafox_slide: (i) => ({
    type: 'slideImage',
    websiteURL: str(i.websiteURL, 'websiteURL'),
    queries: images(i.queries, 'queries', { max: 2 }),
  }),
  tiktok: (i) => ({
    type: 'tiktokClassification',
    question: str(i.question, 'question'), // e.g. "tiktok_whirl:Drag the slider to fit the puzzle"
    queries: images(i.queries, 'queries'),
    examples: Array.isArray(i.examples) ? images(i.examples, 'examples', { min: 0 }) : [],
    websiteURL: i.websiteURL || 'www.tiktok.com',
  }),
};

export const SOLVE_KINDS = Object.keys(BUILDERS);

export function buildTask(input) {
  const kind = input?.type;
  const build = BUILDERS[kind];
  if (!build) throw new AppError(400, 'unsupported_type', `type must be one of: ${SOLVE_KINDS.join(', ')}`);
  return { kind, task: build(input) };
}
