import tokenTurnstiles from './token-turnstiles.js';
import recognitionTurnstile from './recognition-turnstile.js';
import recaptchaImageGrid from './recaptcha-v2-image-grid.js';
import mtcaptchaText from './mtcaptcha-text.js';
import tiktok from './tiktok.js';
import captchafoxSlide from './captchafox-slide.js';
import geetestImage from './geetest-image.js';
import geetestSlide from './geetest-slide.js';
import playwright from './playwright.js';
import puppeteer from './puppeteer.js';
import selenium from './selenium.js';

export const PRODUCTS = {
  '/products/token-turnstiles': tokenTurnstiles,
  '/products/recognition-turnstile': recognitionTurnstile,
  '/products/recaptcha-v2-image-grid': recaptchaImageGrid,
  '/products/mtcaptcha-text': mtcaptchaText,
  '/products/tiktok': tiktok,
  '/products/captchafox-slide': captchafoxSlide,
  '/products/geetest-image': geetestImage,
  '/products/geetest-slide': geetestSlide,
  '/products/playwright': playwright,
  '/products/puppeteer': puppeteer,
  '/products/selenium': selenium,
};
