// All balances are integers in micro-USD (1 USD = 1,000,000) so there is never float drift.
export const MICROS = 1_000_000;

export function usdToMicros(usd) {
  const n = Number(usd);
  if (!Number.isFinite(n)) throw new TypeError('amount must be a number');
  return Math.round(n * MICROS);
}

export function microsToUsd(micros) {
  return micros / MICROS;
}

export function formatUsd(micros) {
  return `$${(micros / MICROS).toFixed(4)}`;
}
