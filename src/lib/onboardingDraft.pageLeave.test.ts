/**
 * A tab that becomes hidden inside the debounce window sends the last
 * keystrokes at once (visibilitychange hidden), through the same token check as
 * every other draft write: a draft typed under one account is never sent under
 * another account's token. A tab closed or reloaded outright is NOT covered
 * (request() has no keepalive). The browser's event target is faked; draft
 * storage is real.
 */
const mockStore = new Map<string, string>();
jest.mock("@react-native-async-storage/async-storage", () => ({
  __esModule: true,
  default: {
    getItem: async (k: string) => (mockStore.has(k) ? mockStore.get(k)! : null),
    setItem: async (k: string, v: string) => void mockStore.set(k, v),
    removeItem: async (k: string) => void mockStore.delete(k),
    getAllKeys: async () => [...mockStore.keys()],
    multiRemove: async (ks: string[]) => ks.forEach((k) => mockStore.delete(k)),
    multiGet: async (ks: string[]) => ks.map((k) => [k, mockStore.get(k) ?? null]),
    multiSet: async (kv: [string, string][]) => kv.forEach(([k, v]) => mockStore.set(k, v)),
    clear: async () => void mockStore.clear(),
  },
}));
jest.mock("@react-native-community/netinfo", () => ({
  __esModule: true,
  default: { fetch: jest.fn(), addEventListener: jest.fn(() => () => undefined) },
}));
let mockToken: string | null = "tok-a";
jest.mock("./api", () => ({
  __esModule: true,
  API_BASE: "http://test",
  request: jest.fn(async () => null),
  API: { getToken: jest.fn(async () => mockToken) },
}));


let apiRequest: jest.Mock;
const request = () => apiRequest;
const puts = () => request().mock.calls.filter(([, o]) => o?.method === "PUT");

type Listener = () => void;
const listeners: Record<string, Listener[]> = {};
const fire = (type: string) => (listeners[type] ?? []).forEach((l) => l());
const add = (type: string, l: Listener) => { (listeners[type] ??= []).push(l); };
const g = globalThis as unknown as { window: Record<string, unknown>; document?: Record<string, unknown> };
const originalWindow = g.window;
const originalDocument = g.document;

type Draft = typeof import("./onboardingDraft");
let draft: Draft;

beforeEach(() => {
  jest.useFakeTimers();
  mockStore.clear();
  mockToken = "tok-a";
  for (const key of Object.keys(listeners)) delete listeners[key];
  delete (globalThis as Record<string, unknown>).__levelupDraftHiddenFlush;
  g.window = { ...(originalWindow ?? {}), addEventListener: add };
  g.document = { visibilityState: "visible", addEventListener: add };
  // A fresh module registry per test: the listeners are installed once per module.
  jest.resetModules();
  draft = require("./onboardingDraft");
  apiRequest = require("./api").request;
  apiRequest.mockClear();
});
afterEach(() => {
  draft.cancelPendingOnboardingDraft();
  jest.useRealTimers();
  g.window = originalWindow;
  g.document = originalDocument;
});

const type = async (userId: string, name: string) => {
  await draft.patchOnboardingDraft(userId, { mode: "student", choice: "ss3", step: 2, studentProfile: { secondarySchoolName: name } as never });
};
const settle = async () => { for (let i = 0; i < 5; i += 1) await jest.advanceTimersByTimeAsync(0); };

describe("page-leave flush of the pending draft", () => {
  const leave = () => { (g.document as Record<string, unknown>).visibilityState = "hidden"; fire("visibilitychange"); };
  it("sends the pending keystrokes when the page becomes hidden, inside the debounce window, once", async () => {
    await type("u1", "Ibadan Gram");
    expect(puts()).toHaveLength(0);
    leave();
    await settle();
    expect(puts()).toHaveLength(1);
    expect(JSON.parse(puts()[0][1].body).studentProfile.secondarySchoolName).toBe("Ibadan Gram");
    expect(puts()[0][1].headers).toEqual({ Authorization: "Bearer tok-a" });
    await jest.advanceTimersByTimeAsync(draft.SERVER_DRAFT_DEBOUNCE_MS * 2);
    expect(puts()).toHaveLength(1);
  });

  it("does not send when the page is merely visible again", async () => {
    await type("u1", "Abc");
    fire("visibilitychange"); // visibilityState is still "visible"
    await settle();
    expect(puts()).toHaveLength(0);
  });

  it("sends nothing on leave when another account's token has been stored since the edit", async () => {
    await type("u1", "Abc");
    mockToken = "tok-b";
    leave();
    await settle();
    expect(puts()).toHaveLength(0);
  });

  it("sends nothing on leave after the draft was wiped (sign-out / user switch)", async () => {
    await type("u1", "Abc");
    draft.cancelPendingOnboardingDraft();
    leave();
    await settle();
    expect(puts()).toHaveLength(0);
  });

  it("registers its listeners once, however many writes are scheduled", async () => {
    await type("u1", "A");
    await type("u1", "Ab");
    await type("u2", "Abc");
    expect(listeners.visibilitychange).toHaveLength(1);
    expect(listeners.pagehide ?? []).toHaveLength(0);
  });

  it("a hot-reloaded copy of the module replaces the previous listener instead of stacking another", async () => {
    await type("u1", "A");
    expect(listeners.visibilitychange).toHaveLength(1);
    const first = listeners.visibilitychange[0];
    const removed: Listener[] = [];
    (g.document as Record<string, unknown>).removeEventListener = (_t: string, l: Listener) => {
      removed.push(l);
      listeners.visibilitychange = listeners.visibilitychange.filter((x) => x !== l);
    };
    jest.resetModules(); // what a hot reload does
    const reloaded = require("./onboardingDraft") as Draft;
    await reloaded.patchOnboardingDraft("u1", { mode: "student", choice: "ss3", step: 2 });
    expect(removed).toEqual([first]);
    expect(listeners.visibilitychange).toHaveLength(1);
    reloaded.cancelPendingOnboardingDraft();
  });
});
