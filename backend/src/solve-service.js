// The money-safe path for one solve:
//   validate -> charge -> call upstream (with retries) -> on any failure, refund.
// Customers only ever pay for a solve that succeeded.
import { randomUUID } from 'node:crypto';
import { AppError, InsufficientFunds } from './errors.js';
import { buildTask } from './tasks.js';
import { CaptchaSonicError } from './captchasonic.js';

class Semaphore {
  constructor(max) {
    this.max = max;
    this.active = 0;
    this.waiting = [];
  }
  async acquire() {
    if (this.active < this.max) {
      this.active += 1;
      return;
    }
    await new Promise((resolve) => this.waiting.push(resolve));
  }
  release() {
    const next = this.waiting.shift();
    if (next) next(); // hand the slot straight to the next waiter
    else this.active -= 1;
  }
}

export class SolveService {
  constructor({
    store,
    upstream,
    pricing,
    maxConcurrent = 20,
    maxAttempts = 3,
    sleep = (ms) => new Promise((r) => setTimeout(r, ms)),
    onAccountProblem = () => {},
  }) {
    this.store = store;
    this.upstream = upstream;
    this.pricing = pricing;
    this.maxAttempts = maxAttempts;
    this.sleep = sleep;
    this.onAccountProblem = onAccountProblem;
    this.gate = new Semaphore(maxConcurrent);
  }

  async #callUpstream(task) {
    await this.gate.acquire();
    try {
      for (let attempt = 1; ; attempt += 1) {
        try {
          return await this.upstream.solve(task);
        } catch (e) {
          const canRetry = e instanceof CaptchaSonicError && e.retryable && attempt < this.maxAttempts;
          if (!canRetry) throw e;
          await this.sleep(500 * 2 ** (attempt - 1)); // 0.5s, 1s, 2s...
        }
      }
    } finally {
      this.gate.release();
    }
  }

  // Never leak upstream details or our upstream account state to a customer.
  #toAppError(e) {
    if (e instanceof AppError) return e;
    if (e instanceof CaptchaSonicError) {
      if (e.accountProblem) {
        this.onAccountProblem(e);
        return new AppError(503, 'service_unavailable', 'Solver temporarily unavailable. You were not charged.');
      }
      if (e.timeout) return new AppError(504, 'timeout', 'The solver took too long. You were not charged.');
      if (e.code === 12) return new AppError(422, 'captcha_unsolvable', 'This captcha could not be solved. You were not charged.');
      if (e.code === 10) return new AppError(400, 'bad_request', 'The captcha data was rejected. You were not charged.');
      if (e.retryable) return new AppError(503, 'busy', 'Solvers are busy, try again shortly. You were not charged.');
    }
    return new AppError(502, 'upstream_error', 'Solving failed. You were not charged.');
  }

  async solve(user, input) {
    const { kind, task } = buildTask(input);
    const price = this.pricing[kind];
    if (!Number.isInteger(price) || price <= 0) {
      throw new AppError(400, 'unsupported_type', `${kind} is not available`);
    }

    const id = randomUUID();
    try {
      await this.store.post({ userId: user.id, type: 'solve', amountMicros: -price, refId: id });
    } catch (e) {
      if (e instanceof InsufficientFunds) {
        throw new AppError(402, 'insufficient_balance', 'Balance too low. Top up and try again.');
      }
      throw e;
    }

    const startedAt = Date.now();
    await this.store.saveTask({ id, userId: user.id, kind, status: 'running', priceMicros: price, startedAt });
    try {
      const result = await this.#callUpstream(task);
      await this.store.saveTask({ id, status: 'done', latencyMs: Date.now() - startedAt });
      return { taskId: id, type: kind, chargedMicros: price, ...result };
    } catch (e) {
      await this.store.post({ userId: user.id, type: 'refund', amountMicros: price, refId: id });
      await this.store.saveTask({ id, status: 'failed', error: e.errorName || e.message });
      throw this.#toAppError(e);
    }
  }
}
