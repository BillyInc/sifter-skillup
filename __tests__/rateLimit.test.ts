import {
  parseRetryAfter,
  resolveRetryDelaySeconds,
  RETRY_AFTER_MAX_SECONDS,
  RETRY_AFTER_MIN_SECONDS,
  RETRY_AFTER_DEFAULT_SECONDS,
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
