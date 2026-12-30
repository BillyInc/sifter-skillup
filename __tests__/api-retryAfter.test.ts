/**
 * request() must surface a 429's Retry-After on the ApiError, and must not
 * attach one to other statuses.
 */
describe('request() Retry-After extraction', () => {
  const originalFetch = global.fetch;

  const respond = (status: number, headers: Record<string, string>, body: unknown = {}) => {
    global.fetch = jest.fn().mockResolvedValue({
      ok: status >= 200 && status < 300,
      status,
      headers: { get: (k: string) => headers[k] ?? headers[k.toLowerCase()] ?? null },
      text: async () => JSON.stringify(body),
    }) as unknown as typeof fetch;
  };

  const load = () => {
    jest.resetModules();
    jest.doMock('expo-secure-store', () => ({
      getItemAsync: jest.fn().mockResolvedValue(null),
      setItemAsync: jest.fn(),
      deleteItemAsync: jest.fn(),
    }));
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    return require('../src/lib/api').API as { authGuest: () => Promise<unknown> };
  };

  const failure = async (api: { authGuest: () => Promise<unknown> }) => {
    try {
      await api.authGuest();
    } catch (e) {
      return e as { status?: number; retryAfterSeconds?: number };
    }
    throw new Error('expected a rejection');
  };

  afterEach(() => {
    global.fetch = originalFetch;
  });

  it('extracts delta-seconds from a 429', async () => {
    respond(429, { 'Retry-After': '37' }, { detail: 'slow down' });
    const err = await failure(load());
    expect(err.status).toBe(429);
    expect(err.retryAfterSeconds).toBe(37);
  });

  it('uses the response Date header as the reference for an HTTP-date', async () => {
    respond(429, {
      'Retry-After': 'Thu, 03 Dec 2026 10:01:00 GMT',
      Date: 'Thu, 03 Dec 2026 10:00:30 GMT',
    });
    const err = await failure(load());
    expect(err.retryAfterSeconds).toBe(30);
  });

  it('leaves retryAfterSeconds unset for a missing or junk header', async () => {
    respond(429, {});
    expect((await failure(load())).retryAfterSeconds).toBeUndefined();
    respond(429, { 'Retry-After': 'Retry 12' });
    expect((await failure(load())).retryAfterSeconds).toBeUndefined();
  });

  it('ignores Retry-After on non-429 errors', async () => {
    respond(503, { 'Retry-After': '10' });
    const err = await failure(load());
    expect(err.status).toBe(503);
    expect(err.retryAfterSeconds).toBeUndefined();
  });
});
