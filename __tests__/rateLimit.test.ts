import {
  parseRetryAfter,
  resolveRetryDelaySeconds,
  RETRY_AFTER_MAX_SECONDS,
  RETRY_AFTER_MIN_SECONDS,
  RETRY_AFTER_DEFAULT_SECONDS,
  RateLimitedError,
  guestCooldownSeconds,
  GUEST_READY_TEXT,
} from '../src/lib/rateLimit';

describe('parseRetryAfter', () => {
  it('parses delta-seconds', () => {
    expect(parseRetryAfter('30')).toBe(30);
    expect(parseRetryAfter(' 7 ')).toBe(7);
  });
  it('parses an HTTP-date relative to now', () => {
    const now = Date.parse('2026-12-03T10:00:00Z');
    expect(parseRetryAfter('Thu, 03 Dec 2026 10:01:00 GMT', now)).toBe(60);
    expect(parseRetryAfter('Thu, 03 Dec 2026 09:00:00 GMT', now)).toBe(0);
  });
  it('returns undefined for missing or junk values', () => {
    expect(parseRetryAfter(null)).toBeUndefined();
    expect(parseRetryAfter(undefined)).toBeUndefined();
    expect(parseRetryAfter('')).toBeUndefined();
    expect(parseRetryAfter('soon')).toBeUndefined();
    expect(parseRetryAfter('-5')).toBeUndefined();
  });
  it('rejects strings that merely contain a letter or a number', () => {
    for (const junk of ['abc 5', 'Retry 12', '5 seconds', '1.5', '12abc', 'Mon 5', 'Thu, 03 Dec 2026']) {
      expect(parseRetryAfter(junk)).toBeUndefined();
    }
  });
  it('accepts the obsolete RFC 850 and asctime HTTP-date forms', () => {
    const now = Date.parse('2026-12-03T10:00:00Z');
    expect(parseRetryAfter('Thursday, 03-Dec-26 10:00:45 GMT', now)).toBe(45);
    expect(parseRetryAfter('Thu Dec  3 10:00:45 2026', now)).toBe(45);
  });
  it('prefers the response Date header over the local clock for skew', () => {
    const skewedLocalNow = Date.parse('2026-12-03T09:00:00Z'); // an hour behind
    expect(
      parseRetryAfter('Thu, 03 Dec 2026 10:01:00 GMT', skewedLocalNow, 'Thu, 03 Dec 2026 10:00:30 GMT'),
    ).toBe(30);
    // An unusable Date header falls back to the local clock.
    expect(parseRetryAfter('Thu, 03 Dec 2026 10:01:00 GMT', Date.parse('2026-12-03T10:00:00Z'), 'junk')).toBe(60);
    // Delta-seconds ignore the Date header.
    expect(parseRetryAfter('20', 0, 'Thu, 03 Dec 2026 10:00:30 GMT')).toBe(20);
  });
});

describe('resolveRetryDelaySeconds', () => {
  it('floors tiny and zero values', () => {
    expect(resolveRetryDelaySeconds(0)).toBe(RETRY_AFTER_MIN_SECONDS);
    expect(resolveRetryDelaySeconds(1)).toBe(RETRY_AFTER_MIN_SECONDS);
  });
  it('caps long windows', () => {
    expect(resolveRetryDelaySeconds(3600)).toBe(RETRY_AFTER_MAX_SECONDS);
  });
  it('passes through in-range values', () => {
    expect(resolveRetryDelaySeconds(42)).toBe(42);
  });
  it('backs off exponentially without a header, up to the cap', () => {
    expect(resolveRetryDelaySeconds(undefined, 1)).toBe(RETRY_AFTER_DEFAULT_SECONDS);
    expect(resolveRetryDelaySeconds(undefined, 2)).toBe(RETRY_AFTER_DEFAULT_SECONDS * 2);
    expect(resolveRetryDelaySeconds(undefined, 10)).toBe(RETRY_AFTER_MAX_SECONDS);
  });
});

describe('RateLimitedError', () => {
  it('pluralises seconds in its default message', () => {
    expect(new RateLimitedError(1).message).toContain('in 1 second.');
    expect(new RateLimitedError(30).message).toContain('in 30 seconds.');
  });
});

describe('guestCooldownSeconds', () => {
  const api429 = (retryAfterSeconds?: number) => Object.assign(new Error('x'), { status: 429, retryAfterSeconds });
  it('passes a RateLimitedError through unchanged', () => {
    expect(guestCooldownSeconds(new RateLimitedError(42))).toBe(42);
  });
  it('bounds a raw 429 ApiError like the native provider does', () => {
    expect(guestCooldownSeconds(api429(30))).toBe(30);
    expect(guestCooldownSeconds(api429(0))).toBe(RETRY_AFTER_MIN_SECONDS);
    expect(guestCooldownSeconds(api429(99999))).toBe(RETRY_AFTER_MAX_SECONDS);
  });
  it('doubles the default wait for consecutive 429s without a hint', () => {
    expect(guestCooldownSeconds(api429(), 1)).toBe(RETRY_AFTER_DEFAULT_SECONDS);
    expect(guestCooldownSeconds(api429(), 2)).toBe(RETRY_AFTER_DEFAULT_SECONDS * 2);
  });
  it('is undefined for anything that is not a throttle', () => {
    expect(guestCooldownSeconds(new Error('x'))).toBeUndefined();
    expect(guestCooldownSeconds(Object.assign(new Error('x'), { status: 500 }))).toBeUndefined();
    expect(guestCooldownSeconds(null)).toBeUndefined();
    expect(guestCooldownSeconds('429')).toBeUndefined();
  });
  it('treats a non-finite retryAfterSeconds as no hint, never a NaN cooldown', () => {
    expect(guestCooldownSeconds(api429(NaN), 1)).toBe(RETRY_AFTER_DEFAULT_SECONDS);
    expect(guestCooldownSeconds(api429(NaN), 2)).toBe(RETRY_AFTER_DEFAULT_SECONDS * 2);
    expect(guestCooldownSeconds(api429(Infinity), 1)).toBe(RETRY_AFTER_DEFAULT_SECONDS);
    expect(Number.isNaN(guestCooldownSeconds(api429(NaN)))).toBe(false);
  });
  it('keeps the ready text neutral', () => {
    expect(GUEST_READY_TEXT).toBe('You can try again now.');
  });
});
