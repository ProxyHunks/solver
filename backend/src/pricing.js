// What YOU charge per successful solve, in micro-USD (1000 = $0.001, i.e. $1.00 per 1K).
//
// PLACEHOLDERS. CaptchaSonic's homepage shows $0.20 per 1K for reCAPTCHA images only.
// Log in at captchasonic.com/app, read the real per-type rates, then set your own prices
// here (or via the PRICING_JSON env var) so each type keeps a margin above its cost.
export const DEFAULT_PRICING = {
  turnstile: 1000,
  recaptcha_v2_image: 1000,
  hcaptcha_grid: 1000,
  hcaptcha_click: 1000,
  hcaptcha_drag: 1000,
  aws_waf: 1000,
  ocr: 1000,
  geetest_slide: 1000,
  geetest_image: 1000,
  geetest_token: 1000,
  mtcaptcha_token: 1000,
  mtcaptcha_ocr: 1000,
  prosopo: 1000,
  captchafox_slide: 1000,
  tiktok: 1000,
};

export function loadPricing(env = process.env) {
  if (!env.PRICING_JSON) return { ...DEFAULT_PRICING };
  return { ...DEFAULT_PRICING, ...JSON.parse(env.PRICING_JSON) };
}
