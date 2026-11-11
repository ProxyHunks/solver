// Thin client for the CaptchaSonic REST API (https://captchasonic.com/en/docs/api).
//
// Two response styles exist upstream:
//  - Token tasks (Turnstile, Cloudflare): createTask -> { errorId, status:"idle", taskId },
//    then poll getTaskResult until status is "completed" (solution) or "failed" (errorDescription).
//  - Image tasks (reCAPTCHA grid, hCaptcha, AWS WAF, OCR): createTask answers directly with
//    { code:200, msg, answers } and no polling.

export const ERROR_NAMES = {
  1: 'KEY_DOES_NOT_EXIST',
  2: 'NO_SLOT_AVAILABLE',
  3: 'ZERO_BALANCE',
  10: 'ERROR_BAD_PARAMETERS',
  12: 'ERROR_CAPTCHA_UNSOLVABLE',
  14: 'PLAN_EXPIRED',
  16: 'RATE_LIMITED',
  17: 'DAILY_LIMIT_EXCEEDED',
  18: 'QUOTA_LIMIT_EXCEEDED',
  21: 'SERVICE_UNAVAILABLE',
};

// Worth retrying: the same request may succeed in a moment.
const RETRYABLE = new Set([2, 16, 21]);
// Problems with OUR upstream account. Customers must never see these; you need an alert.
const ACCOUNT_PROBLEM = new Set([1, 3, 14, 17, 18]);

export class CaptchaSonicError extends Error {
  constructor({ code, name, description, httpStatus, retryable }) {
    super(description || name || `Upstream error ${code ?? httpStatus}`);
    this.name = 'CaptchaSonicError';
    this.code = code;
    this.errorName = name;
    this.httpStatus = httpStatus;
    this.retryable = Boolean(retryable);
    this.accountProblem = ACCOUNT_PROBLEM.has(code);
  }
}

const sleepReal = (ms) => new Promise((r) => setTimeout(r, ms));

export class CaptchaSonic {
  constructor({
    apiKey,
    baseUrl = 'https://api.captchasonic.com',
    fetchImpl = globalThis.fetch,
    sleep = sleepReal,
    pollIntervalMs = 3000,
    taskTimeoutMs = 120_000,
    requestTimeoutMs = 30_000,
  }) {
    if (!apiKey) throw new Error('CaptchaSonic apiKey is required');
    this.apiKey = apiKey;
    this.baseUrl = baseUrl.replace(/\/$/, '');
    this.fetch = fetchImpl;
    this.sleep = sleep;
    this.pollIntervalMs = pollIntervalMs;
    this.taskTimeoutMs = taskTimeoutMs;
    this.requestTimeoutMs = requestTimeoutMs;
  }

  async #request(method, path, body) {
    const url = `${this.baseUrl}${path}`;
    const init = {
      method,
      headers: { 'Content-Type': 'application/json' },
      signal: AbortSignal.timeout(this.requestTimeoutMs),
    };
    if (body !== undefined) init.body = JSON.stringify(body);
    const res = await this.fetch(url, init);
    let data = null;
    try {
      data = await res.json();
    } catch {
      /* non-JSON body */
    }
    if (!res.ok) {
      // The docs do not define HTTP-level errors, so treat 429 and 5xx as retryable.
      throw new CaptchaSonicError({
        httpStatus: res.status,
        code: data?.code,
        name: data?.code ? ERROR_NAMES[data.code] : undefined,
        description: data?.errorDescription || data?.msg || `HTTP ${res.status}`,
        retryable: res.status === 429 || res.status >= 500,
      });
    }
    return data ?? {};
  }

  // Throws if the body reports a failure in either response style.
  #assertOk(data) {
    if (typeof data.errorId === 'number' && data.errorId !== 0) {
      throw new CaptchaSonicError({
        code: data.errorId,
        name: ERROR_NAMES[data.errorId],
        description: data.errorDescription,
        retryable: RETRYABLE.has(data.errorId),
      });
    }
    if (typeof data.code === 'number' && data.code !== 200) {
      throw new CaptchaSonicError({
        code: data.code,
        name: ERROR_NAMES[data.code],
        description: data.msg,
        retryable: RETRYABLE.has(data.code),
      });
    }
  }

  async createTask(task) {
    const data = await this.#request('POST', '/createTask', { apiKey: this.apiKey, task });
    this.#assertOk(data);
    return data;
  }

  async getTaskResult(taskId) {
    const data = await this.#request('POST', '/getTaskResult', { apiKey: this.apiKey, taskId });
    this.#assertOk(data);
    return data;
  }

  // Balance in USD, plus plan details. Docs: GET /balance?apiKey=...
  async getBalance() {
    const data = await this.#request('GET', `/balance?apiKey=${encodeURIComponent(this.apiKey)}`);
    if (data.status && data.status !== 'ok') {
      throw new CaptchaSonicError({ description: `Balance check failed: ${data.status}` });
    }
    return data;
  }

  // Creates the task and, for token tasks, waits for the result.
  // Returns { solution } for token tasks or { answers } for image tasks.
  async solve(task) {
    const created = await this.createTask(task);

    if (created.answers !== undefined) {
      return { answers: created.answers, meta: created.meta, size: created.size };
    }
    if (!created.taskId) {
      throw new CaptchaSonicError({ description: 'Upstream returned neither answers nor a taskId' });
    }

    const deadline = Date.now() + this.taskTimeoutMs;
    for (;;) {
      await this.sleep(this.pollIntervalMs);
      const r = await this.getTaskResult(created.taskId);
      if (r.status === 'completed') return { solution: r.solution };
      if (r.status === 'failed') {
        throw new CaptchaSonicError({ description: r.errorDescription || 'Upstream task failed' });
      }
      if (Date.now() > deadline) {
        const e = new CaptchaSonicError({ description: 'Timed out waiting for the solver' });
        e.timeout = true;
        throw e;
      }
      // "idle" and "processing" both mean keep waiting.
    }
  }
}
