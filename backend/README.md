# Solvr backend

One API for the Telegram bot, the Chrome extension and the website. It wraps the CaptchaSonic API,
charges a USD balance topped up with crypto, and refunds any solve that fails.

```
cp .env.example .env   # fill in the three required values
npm install
npm test               # 16 tests, no network needed
node src/index.js      # loads .env from the backend directory
```

## Endpoints

| Method | Path | Auth | Purpose |
|---|---|---|---|
| POST | /v1/solve | Bearer user key | Solve a captcha. Charged first, refunded if it fails. |
| GET | /v1/balance | Bearer user key | Balance in USD |
| POST | /v1/topups | Bearer user key | Create a crypto invoice `{amountUsd, coin, network}` |
| GET | /v1/topups/:id | Bearer user key | Invoice status |
| POST | /webhooks/crypto | Signature | Gateway callback. Credits once, on `confirmed` only. |
| POST | /admin/users | Bearer ADMIN_TOKEN | Create a user, returns their key once |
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

1. Replace `MemoryStore` with a Firestore or Postgres store (same methods, `post()` in a transaction).
2. Write the real gateway adapter in `src/gateway.js` (two methods) and swap it in `src/index.js`.
3. Set real prices in `src/pricing.js` or `PRICING_JSON` from your CaptchaSonic rates.
4. Confirm the Turnstile task type against the live API (`TURNSTILE_TASK_TYPE` overrides it).
5. Get written permission from CaptchaSonic to resell.
