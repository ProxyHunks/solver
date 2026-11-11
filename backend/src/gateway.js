
import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto';

export class MockGateway {
  constructor({ webhookSecret }) {
    if (!webhookSecret) throw new Error('webhookSecret is required');
    this.secret = webhookSecret;
  }

  async createInvoice({ invoiceId, amountUsd, coin, network }) {
    return {
      address: `MOCK-${network}-${randomBytes(10).toString('hex')}`,
      amountCrypto: amountUsd.toFixed(2), // stablecoins are ~1:1 with USD
      expiresAt: Date.now() + 30 * 60 * 1000,
      payUrl: null,
      invoiceId,
      coin,
    };
  }

  sign(rawBody) {
    return createHmac('sha256', this.secret).update(rawBody).digest('hex');
  }

  parseWebhook(rawBody, headers) {
    const sig = String(headers['x-signature'] || '');
    const expected = this.sign(rawBody);
    const a = Buffer.from(sig);
    const b = Buffer.from(expected);
    if (a.length !== b.length || !timingSafeEqual(a, b)) throw new Error('bad signature');
    const p = JSON.parse(rawBody.toString('utf8'));
    return {
      invoiceId: String(p.invoice_id),
      status: String(p.status),
      txHash: p.tx_hash ? String(p.tx_hash) : null,
      receivedUsd: Number(p.received_usd ?? 0),
    };
  }
}
