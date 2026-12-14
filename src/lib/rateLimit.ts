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

// RFC 9110 HTTP-date: IMF-fixdate, plus the two obsolete forms recipients must accept.
const HTTP_DATE_PATTERNS = [
  /^(Mon|Tue|Wed|Thu|Fri|Sat|Sun), \d{2} (Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec) \d{4} \d{2}:\d{2}:\d{2} GMT$/,
  /^(Monday|Tuesday|Wednesday|Thursday|Friday|Saturday|Sunday), \d{2}-(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)-\d{2} \d{2}:\d{2}:\d{2} GMT$/,
  /^(Mon|Tue|Wed|Thu|Fri|Sat|Sun) (Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec) [ \d]\d \d{2}:\d{2}:\d{2} \d{4}$/,
];

function parseHttpDate(raw: string): number | undefined {
  if (!HTTP_DATE_PATTERNS.some((re) => re.test(raw))) return undefined;
  // asctime has no zone and is GMT by definition; Date.parse would read it as local.
  const at = Date.parse(/GMT$/.test(raw) ? raw : `${raw} GMT`);
  return Number.isNaN(at) ? undefined : at;
}

/**
 * Parse a Retry-After header: integer delta-seconds or an HTTP-date.
 * Anything else ("abc 5", "Retry 12", "-5", "1.5") is rejected.
 *
 * `serverDate` is the response's own Date header; when valid it replaces the
 * local clock as the reference for an HTTP-date, so client clock skew does not
 * stretch or shrink the wait.
 *
 * Returns whole seconds (>= 0), or undefined when absent/unparseable.
 */
export function parseRetryAfter(
  value: string | null | undefined,
  now: number = Date.now(),
  serverDate?: string | null,
): number | undefined {
  if (value == null) return undefined;
  const raw = String(value).trim();
  if (!raw) return undefined;
  if (/^\d+$/.test(raw)) return Math.min(Number(raw), Number.MAX_SAFE_INTEGER);
  const at = parseHttpDate(raw);
  if (at === undefined) return undefined;
  const reference = serverDate ? (parseHttpDate(serverDate.trim()) ?? now) : now;
  return Math.max(0, Math.ceil((at - reference) / 1000));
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
        `Too many guest sessions are being started right now. Please try again in ${retryAfterSeconds} ${
          retryAfterSeconds === 1 ? 'second' : 'seconds'
        }.`,
    );
    this.name = 'RateLimitedError';
    this.retryAfterSeconds = retryAfterSeconds;
  }
}

/** Shown while a guest cooldown is running. */
export const GUEST_THROTTLED_TEXT =
  "Too many people are starting guest sessions right now. Wait a moment, then try again. You can also sign in with email.";
/** Replaces the throttled text, and is announced once, when the cooldown ends. */
export const GUEST_READY_TEXT = "You can try again now.";

/**
 * Cooldown (whole seconds) for a failed guest attempt, or undefined when the
 * failure is not a throttle. Accepts the RateLimitedError the native provider
 * throws and a raw 429 ApiError, which is what the web provider lets through.
 * `consecutive` is the run of 429s so far (1 for the first).
 */
export function guestCooldownSeconds(error: unknown, consecutive = 1): number | undefined {
  if (error instanceof RateLimitedError) return error.retryAfterSeconds;
  const e = error as { status?: unknown; retryAfterSeconds?: unknown } | null;
  if (e && typeof e === 'object' && e.status === 429) {
    return resolveRetryDelaySeconds(
      Number.isFinite(e.retryAfterSeconds) ? (e.retryAfterSeconds as number) : undefined,
      consecutive,
    );
  }
  return undefined;
}
