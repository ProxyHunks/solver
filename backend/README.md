# Solvr backend

One API for the Telegram bot, the Chrome extension and the website. It wraps the CaptchaSonic API,
charges a USD balance topped up with crypto, and refunds any solve that fails.

```
cp .env.example .env   # configure the API secrets and Firebase service-account path
npm install
npm test               # no network needed
npm start
```

The backend uses Firebase Admin SDK for email/password ID-token verification and Firestore
persistence. Put the service-account JSON at `backend/googleservicekey.json` (or set
`FIREBASE_SERVICE_ACCOUNT_PATH` to its path); this file is ignored by Git and must never be
committed. Create the Firestore database and deploy rules/indexes with `firebase deploy --only firestore`.
Enable Email/Password in
Firebase Authentication. Data is stored in `users`, `Ledger`, `Tasks`, `Topup`, and `Settings`
collections; API keys are stored only as SHA-256 hashes.

## Endpoints

| Method | Path | Auth | Purpose |
|---|---|---|---|
| POST | /v1/auth/profile | Firebase ID token | Create/sync the authenticated customer profile and return a one-time API key. |
| POST | /v1/solve | Firebase ID token or API key | Solve a captcha. Charged first, refunded if it fails. |
| GET | /v1/balance | Firebase ID token or API key | Balance in USD |
| POST | /v1/topups | Firebase ID token or API key | Create a crypto invoice `{amountUsd, coin, network}` |
| GET | /v1/topups/:id | Firebase ID token or API key | Invoice status |
| POST | /webhooks/crypto | Signature | Gateway callback. Credits once, on `confirmed` only. |
| POST | /api/admin/users | Bearer ADMIN_TOKEN | Create a user, returns their key once |
| GET/PUT | /api/admin/settings | Bearer ADMIN_TOKEN | Read or update prices and top-up limits |
| GET | /v1/types | none | Supported solve types |

## Solve types

`turnstile`, `recaptcha_v2_image`, `hcaptcha_grid`, `hcaptcha_click`, `hcaptcha_drag`, `aws_waf`, `ocr`.

```
curl -X POST localhost:3000/v1/solve \
  -H "Authorization: Bearer solvr_..." -H "Content-Type: application/json" \
  -d '{"type":"turnstile","websiteURL":"https://example.com","websiteKey":"0x4AAA..."}'
```

Image types take base64 images in `queries` (and `examples` for drag). Token types return
`solution: {token, userAgent}`; image types return `answers`.

## Before real money flows

1. Configure Firebase Authentication and Firestore before starting the API.
2. Write the real gateway adapter in `src/gateway.js` (two methods) and swap it in `src/index.js`.
3. Set real prices in `src/pricing.js` or `PRICING_JSON` from your CaptchaSonic rates.
4. Confirm the Turnstile task type against the live API (`TURNSTILE_TASK_TYPE` overrides it).
5. Get written permission from CaptchaSonic to resell.
