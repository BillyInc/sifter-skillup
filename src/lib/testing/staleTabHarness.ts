/**
 * Test harness for the "two tabs, one stored token" scenarios. The REAL
 * request() runs; only its edges are faked: the stored token (SecureStore),
 * the device id, and fetch. So what a test asserts on is the Authorization
 * header and the body that actually reach fetch, including a headers override.
 *
 * Use from a test file:
 *   jest.mock("expo-secure-store", () => require("@/lib/testing/staleTabHarness").secureStoreMock);
 *   jest.mock("@/lib/deviceId", () => ({ getOrCreateDeviceId: jest.fn().mockResolvedValue("device-1") }));
 *   jest.mock("@/lib/config", () => ({ API_BASE: "https://example.invalid" }));
 */
export type SeenRequest = { path: string; method: string; auth: string | null; body: string };

export const harness = {
  token: null as string | null,
  /** token that replaces the stored one right after the next token read */
  swapAfterRead: null as string | null,
  onRequest: null as ((path: string) => void) | null,
  seen: [] as SeenRequest[],
  /** response data by path substring; first match wins, default is null */
  responses: [] as [string, unknown][],
};

/** No grades saved, unless a test says otherwise. */
const NO_GRADES: [string, unknown] = ["/api/student/subject-grades", { status: "real", data: null }];

export const jwt = (sub: string, n = 1) => {
  const b64 = (o: object) =>
    Buffer.from(JSON.stringify(o)).toString("base64").replace(/=+$/, "").replace(/\+/g, "-").replace(/\//g, "_");
  return `${b64({ alg: "HS256" })}.${b64({ sub, n })}.sig${n}`;
};

export const secureStoreMock = {
  getItemAsync: async () => {
    const read = harness.token;
    if (harness.swapAfterRead) {
      harness.token = harness.swapAfterRead;
      harness.swapAfterRead = null;
    }
    return read;
  },
  setItemAsync: async () => {},
  deleteItemAsync: async () => {},
};

export function resetHarness(token: string | null) {
  harness.token = token;
  harness.swapAfterRead = null;
  harness.onRequest = null;
  harness.seen.length = 0;
  // An account with nothing saved. Anything but "real" would be a failed read.
  harness.responses = [["/api/student/guidance-path", { status: "real", data: null }]];
  global.fetch = (async (url: string, init: RequestInit = {}) => {
    const path = String(url).replace("https://example.invalid", "");
    const headers = (init.headers ?? {}) as Record<string, string>;
    harness.seen.push({
      path,
      method: (init.method ?? "GET").toUpperCase(),
      auth: headers.Authorization ?? null,
      body: String(init.body ?? ""),
    });
    harness.onRequest?.(path);
    const hit = [...harness.responses, NO_GRADES].find(([part]) => path.includes(part));
    return {
      ok: true,
      status: 200,
      headers: { get: () => null },
      text: async () => JSON.stringify({ success: true, data: hit ? hit[1] : null }),
    } as unknown as Response;
  }) as typeof fetch;
}

export const isWrite = (r: SeenRequest) => r.method !== "GET" && !r.path.includes("onboarding-draft");
export const writes = () => harness.seen.filter(isWrite);
export const wrote = (path: string) => writes().filter((r) => r.path.includes(path));
