/**
 * Helpers for honouring HTTP 429 responses.
 *
 * The backend rate-limits guest/wallet account creation per IP and answers
 * 429 with a Retry-After header. The server value is trusted but bounded:
 * a floor stops a "Retry-After: 0" from becoming a hot loop, and a cap stops
 * a long window (up to an hour) from leaving the user staring at a dead
 * button. After the cap the user can simply try again and get a fresh answer.
 */

export const RETRY_AFTER_MIN_SECONDS = 5;
export const RETRY_AFTER_MAX_SECONDS = 120;
/** Used when a 429 carries no usable Retry-After header. */
export const RETRY_AFTER_DEFAULT_SECONDS = 15;

/**
 * Parse a Retry-After header: delta-seconds or an HTTP-date.
 * Returns whole seconds (>= 0), or undefined when absent/unparseable.
 */
export function parseRetryAfter(
  value: string | null | undefined,
  now: number = Date.now(),
): number | undefined {
  if (value == null) return undefined;
  const raw = String(value).trim();
  if (!raw) return undefined;
  if (/^\d+$/.test(raw)) return Math.min(Number(raw), Number.MAX_SAFE_INTEGER);
  // Date.parse accepts junk like "-5"; an HTTP-date always contains letters.
  if (!/[a-z]/i.test(raw)) return undefined;
  const at = Date.parse(raw);
  if (Number.isNaN(at)) return undefined;
  return Math.max(0, Math.ceil((at - now) / 1000));
}

/**
 * Wait to apply after a 429. `consecutive` is how many 429s in a row have been
 * seen (1 for the first). Without a server hint the wait doubles each time.
 */
export function resolveRetryDelaySeconds(
  retryAfterSeconds: number | undefined,
  consecutive = 1,
): number {
  const base =
    retryAfterSeconds !== undefined
      ? retryAfterSeconds
      : RETRY_AFTER_DEFAULT_SECONDS * 2 ** Math.max(0, consecutive - 1);
  return Math.min(RETRY_AFTER_MAX_SECONDS, Math.max(RETRY_AFTER_MIN_SECONDS, Math.ceil(base)));
}

/** Thrown instead of falling back to an offline guest when the server throttles us. */
export class RateLimitedError extends Error {
  retryAfterSeconds: number;
  constructor(retryAfterSeconds: number, message?: string) {
    super(
      message ??
        `Too many guest sessions are being started right now. Please try again in ${retryAfterSeconds} seconds.`,
    );
    this.name = 'RateLimitedError';
    this.retryAfterSeconds = retryAfterSeconds;
  }
}
