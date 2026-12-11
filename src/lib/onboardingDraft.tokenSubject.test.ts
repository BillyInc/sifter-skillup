/**
 * Two browser tabs share one stored token. When another account signs in, this
 * tab's onboarding form still holds the previous user's text, and the request
 * helper reads the CURRENT stored token. Every draft network write (PUT,
 * DELETE, and the GET + push resync) must therefore be skipped unless the
 * token's subject is the draft's user. Real draft module; AsyncStorage and the
 * network are in-memory fakes, and "localStorage" is one shared token variable.
 */
import {
  SERVER_DRAFT_DEBOUNCE_MS,
  cancelPendingOnboardingDraft,
  clearOnboardingDraft,
  flushOnboardingDraft,
  getOnboardingDraft,
  patchOnboardingDraft,
  saveOnboardingDraft,
} from "./onboardingDraft";

const mockStore = new Map<string, string>();
jest.mock("@react-native-async-storage/async-storage", () => ({
  __esModule: true,
  default: {
    getItem: async (k: string) => (mockStore.has(k) ? mockStore.get(k)! : null),
    setItem: async (k: string, v: string) => void mockStore.set(k, v),
    removeItem: async (k: string) => void mockStore.delete(k),
  },
}));

const jwt = (sub: string) => {
  const b64 = (o: object) => Buffer.from(JSON.stringify(o)).toString("base64").replace(/=+$/, "").replace(/\+/g, "-").replace(/\//g, "_");
  return `${b64({ alg: "HS256" })}.${b64({ sub })}.sig`;
};
// The one token every "tab" reads, like localStorage["sifter_auth_token_v2"].
let mockStoredToken: string | null = null;
// What the server received, with the Authorization it was sent under.
const mockSeen: { method: string; auth: string | null; body: any }[] = [];
let mockServerDraft: any = null;
let mockOnGet: (() => void) | null = null;
jest.mock("./api", () => ({
  __esModule: true,
  API_BASE: "http://test",
  API: { getToken: jest.fn(async () => mockStoredToken) },
  // Like the real request(): the stored token is attached unless the caller
  // overrides Authorization through options.headers.
  request: jest.fn(async (_path: string, opts: any = {}) => {
    const auth = opts.headers?.Authorization ?? (mockStoredToken ? `Bearer ${mockStoredToken}` : null);
    mockSeen.push({ method: opts.method ?? "GET", auth, body: opts.body ? JSON.parse(opts.body) : null });
    if (!opts.method) { mockOnGet?.(); return mockServerDraft; }
    return null;
  }),
}));

const A = "user-a";
const B = "user-b";
const key = (id: string) => `@levelup_onboarding_draft_v1:${id}`;
const local = (id: string) => JSON.parse(mockStore.get(key(id)) ?? "null");
const writes = () => mockSeen.filter((r) => r.method !== "GET");
const typeAs = (id: string, school: string, immediate = false) =>
  patchOnboardingDraft(id, { mode: "student", choice: "ss3_secondary", step: 2, studentProfile: { secondarySchoolName: school } as never }, { immediate });

beforeEach(() => {
  jest.useFakeTimers();
  mockStore.clear();
  mockSeen.length = 0;
  mockServerDraft = null;
  mockOnGet = null;
  mockStoredToken = jwt(A);
  cancelPendingOnboardingDraft();
});
afterEach(() => {
  cancelPendingOnboardingDraft();
  jest.useRealTimers();
});

describe("draft network writes are bound to the draft's user", () => {
  it("control: the owner's own token still writes, under that token", async () => {
    await typeAs(A, "Alpha School");
    await jest.advanceTimersByTimeAsync(SERVER_DRAFT_DEBOUNCE_MS);
    expect(writes()).toHaveLength(1);
    expect(writes()[0].auth).toBe(`Bearer ${jwt(A)}`);
    expect(writes()[0].body.studentProfile.secondarySchoolName).toBe("Alpha School");
  });

  it("typing in the stale tab after another account replaced the token sends nothing, immediate or debounced", async () => {
    mockStoredToken = jwt(B); // tab 2 signed in as B before A typed anything
    await typeAs(A, "A private school", true);
    await typeAs(A, "A private school, 12 A Street");
    await jest.advanceTimersByTimeAsync(SERVER_DRAFT_DEBOUNCE_MS * 2);
    await flushOnboardingDraft(A);
    expect(mockSeen).toHaveLength(0);
    // A's own local copy is kept, under A's key, and B's key is never created.
    expect(local(A).studentProfile.secondarySchoolName).toBe("A private school, 12 A Street");
    expect(local(B)).toBeNull();
  });

  it("a write deferred under A's token is skipped when B's token is stored by the time it fires", async () => {
    await typeAs(A, "typed while A was signed in");
    mockStoredToken = jwt(B);
    await jest.advanceTimersByTimeAsync(SERVER_DRAFT_DEBOUNCE_MS * 2);
    expect(mockSeen).toHaveLength(0);
    expect(local(A).studentProfile.secondarySchoolName).toBe("typed while A was signed in");
  });

  it("an explicit non-debounced save is guarded too", async () => {
    mockStoredToken = jwt(B);
    await saveOnboardingDraft({ userId: A, mode: "student", choice: "ss3_secondary", step: 1 });
    expect(mockSeen).toHaveLength(0);
    expect(local(A)).not.toBeNull();
  });

  it("clearing A's draft while B's token is stored sends no DELETE for B's account", async () => {
    await typeAs(A, "x", true);
    mockSeen.length = 0;
    mockStoredToken = jwt(B);
    await clearOnboardingDraft(A);
    expect(mockSeen.filter((r) => r.method === "DELETE")).toHaveLength(0);
  });

  it("reading A's draft while B's token is stored neither fetches B's draft nor copies it under A's key", async () => {
    await typeAs(A, "A local", true);
    mockSeen.length = 0;
    mockStoredToken = jwt(B);
    mockServerDraft = { userId: B, mode: "student", studentProfile: { secondarySchoolName: "B secret" }, updatedAt: "2999-01-01T00:00:00.000Z" };
    const got = await getOnboardingDraft(A);
    expect(mockSeen).toHaveLength(0);
    expect(got?.studentProfile?.secondarySchoolName).toBe("A local");
    expect(local(A).studentProfile.secondarySchoolName).toBe("A local");
  });

  it("a token swapped while the draft GET is in flight discards the response", async () => {
    await typeAs(A, "A local", true);
    mockSeen.length = 0;
    mockServerDraft = { userId: B, mode: "student", studentProfile: { secondarySchoolName: "B secret" }, updatedAt: "2999-01-01T00:00:00.000Z" };
    mockOnGet = () => { mockStoredToken = jwt(B); };
    const got = await getOnboardingDraft(A);
    expect(got?.studentProfile?.secondarySchoolName).toBe("A local");
    expect(local(A).studentProfile.secondarySchoolName).toBe("A local");
    expect(writes()).toHaveLength(0);
  });

  it("the GET-then-push resync is skipped for a mismatched token", async () => {
    mockStore.set(key(A), JSON.stringify({ userId: A, mode: "student", studentProfile: { secondarySchoolName: "A only local" }, updatedAt: "2026-01-01T00:00:00.000Z" }));
    mockStoredToken = jwt(B);
    await getOnboardingDraft(A);
    await jest.advanceTimersByTimeAsync(SERVER_DRAFT_DEBOUNCE_MS);
    expect(mockSeen).toHaveLength(0);
  });

  it("when the token matches, the resync still pushes the newer local copy", async () => {
    mockStore.set(key(A), JSON.stringify({ userId: A, mode: "student", studentProfile: { secondarySchoolName: "A only local" }, updatedAt: "2026-01-01T00:00:00.000Z" }));
    await getOnboardingDraft(A);
    await jest.advanceTimersByTimeAsync(0);
    expect(writes()).toHaveLength(1);
    expect(writes()[0].auth).toBe(`Bearer ${jwt(A)}`);
  });

  it("a token that is signed out entirely (null) sends nothing", async () => {
    mockStoredToken = null;
    await typeAs(A, "no session", true);
    expect(mockSeen).toHaveLength(0);
  });

  describe("tokens whose subject cannot be read", () => {
    it("control: the token the form was opened under keeps writing", async () => {
      mockStoredToken = "opaque-token-a";
      await getOnboardingDraft(A); // the form mounted: binds A to this token
      mockSeen.length = 0;
      await typeAs(A, "Alpha School");
      await jest.advanceTimersByTimeAsync(SERVER_DRAFT_DEBOUNCE_MS);
      expect(writes()).toHaveLength(1);
      expect(writes()[0].auth).toBe("Bearer opaque-token-a");
    });

    it("another session's opaque token, stored before A types, receives nothing", async () => {
      mockStoredToken = "opaque-token-a";
      await getOnboardingDraft(A);
      mockSeen.length = 0;
      mockStoredToken = "opaque-token-b"; // tab 2 signed in as B
      await typeAs(A, "A private school", true);
      await typeAs(A, "A private school, 12 A Street");
      await jest.advanceTimersByTimeAsync(SERVER_DRAFT_DEBOUNCE_MS * 2);
      await clearOnboardingDraft(A);
      expect(mockSeen).toHaveLength(0);
      expect(local(B)).toBeNull();
    });

    it("a full wipe (sign-in / sign-out) ends the binding, so the next user's form binds afresh", async () => {
      mockStoredToken = "opaque-token-a";
      await getOnboardingDraft(A);
      cancelPendingOnboardingDraft();
      mockStoredToken = "opaque-token-a2";
      mockSeen.length = 0;
      await getOnboardingDraft(A);
      await typeAs(A, "after a fresh sign-in");
      await jest.advanceTimersByTimeAsync(SERVER_DRAFT_DEBOUNCE_MS);
      expect(writes()).toHaveLength(1);
    });
  });
});
