/**
 * Typing in a school/programme field patches the onboarding draft on every
 * keystroke. The local copy is written at once, the server PUT is debounced.
 * Real draft storage; AsyncStorage and the network are in-memory fakes.
 */
import {
  SERVER_DRAFT_DEBOUNCE_MS,
  cancelPendingOnboardingDraft,
  clearOnboardingDraft,
  discardPendingOnboardingDraft,
  flushOnboardingDraft,
  patchOnboardingDraft,
  saveOnboardingDraft,
} from "./onboardingDraft";
import { beginSignOut, completeSignOut, prepareSignIn } from "./sessionLifecycle";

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

const request = () => jest.requireMock("./api").request as jest.Mock;
const puts = () => request().mock.calls.filter(([, o]) => o?.method === "PUT");
const putBodies = () => puts().map(([, o]) => JSON.parse(o.body));
const keyFor = (id: string) => `@levelup_onboarding_draft_v1:${id}`;
const local = (id: string) => JSON.parse(mockStore.get(keyFor(id)) ?? "null");
const type = async (userId: string, name: string) => {
  await patchOnboardingDraft(userId, { mode: "student", choice: "ss3", step: 2, studentProfile: { secondarySchoolName: name } as never });
};

beforeEach(() => {
  jest.useFakeTimers();
  mockStore.clear();
  mockToken = "tok-a";
  request().mockClear();
  cancelPendingOnboardingDraft();
});
afterEach(() => {
  cancelPendingOnboardingDraft();
  jest.useRealTimers();
});

describe("debounced server draft write", () => {
  it("a burst of keystrokes writes local at once and sends ONE PUT with the final text", async () => {
    for (const name of ["I", "Ib", "Ibad", "Ibadan Grammar"]) {
      await type("u1", name);
      expect(local("u1").studentProfile.secondarySchoolName).toBe(name); // local is immediate
      await jest.advanceTimersByTimeAsync(100);
    }
    expect(puts()).toHaveLength(0);
    await jest.advanceTimersByTimeAsync(SERVER_DRAFT_DEBOUNCE_MS);
    expect(puts()).toHaveLength(1);
    expect(putBodies()[0].studentProfile.secondarySchoolName).toBe("Ibadan Grammar");
    expect(putBodies()[0].step).toBe(2);
  });

  it("waits the full debounce after the LAST keystroke: nothing at 1 ms short, one PUT at the boundary", async () => {
    await type("u1", "Ib");
    await jest.advanceTimersByTimeAsync(SERVER_DRAFT_DEBOUNCE_MS - 1);
    await type("u1", "Ibadan"); // restarts the window
    await jest.advanceTimersByTimeAsync(SERVER_DRAFT_DEBOUNCE_MS - 1);
    expect(puts()).toHaveLength(0);
    await jest.advanceTimersByTimeAsync(1);
    expect(puts()).toHaveLength(1);
    expect(putBodies()[0].studentProfile.secondarySchoolName).toBe("Ibadan");
  });

  it("sends the same payload as before (an unregistered name is persisted as typed)", async () => {
    await type("u1", "My Unlisted School");
    await jest.advanceTimersByTimeAsync(SERVER_DRAFT_DEBOUNCE_MS);
    expect(Object.keys(putBodies()[0]).sort()).toEqual(["choice", "educatorProfile", "mode", "step", "studentProfile"]);
    expect(putBodies()[0].studentProfile).toEqual({ secondarySchoolName: "My Unlisted School" });
  });

  it("flush sends the pending draft now, once, and the timer does not send it again", async () => {
    await type("u1", "Abc");
    await flushOnboardingDraft("u1");
    expect(puts()).toHaveLength(1);
    await jest.advanceTimersByTimeAsync(SERVER_DRAFT_DEBOUNCE_MS * 2);
    expect(puts()).toHaveLength(1);
  });

  it("flush with nothing pending sends nothing", async () => {
    await flushOnboardingDraft();
    expect(puts()).toHaveLength(0);
  });

  it("an immediate patch (step change) sends now and supersedes the pending typing write", async () => {
    await type("u1", "Ibad");
    await patchOnboardingDraft("u1", { step: 3 }, { immediate: true });
    expect(puts()).toHaveLength(1);
    expect(putBodies()[0].step).toBe(3);
    expect(putBodies()[0].studentProfile.secondarySchoolName).toBe("Ibad");
    await jest.advanceTimersByTimeAsync(SERVER_DRAFT_DEBOUNCE_MS * 2);
    expect(puts()).toHaveLength(1);
  });

  it("saveOnboardingDraft stays immediate by default", async () => {
    await saveOnboardingDraft({ userId: "u1", mode: "student", choice: "ss3", step: 1 });
    expect(puts()).toHaveLength(1);
  });

  it("each user has their own pending write", async () => {
    await type("u1", "One");
    await type("u2", "Two");
    await flushOnboardingDraft("u1");
    expect(putBodies().map((b) => b.studentProfile.secondarySchoolName)).toEqual(["One"]);
    await jest.advanceTimersByTimeAsync(SERVER_DRAFT_DEBOUNCE_MS);
    expect(putBodies().map((b) => b.studentProfile.secondarySchoolName)).toEqual(["One", "Two"]);
  });

  it("the write carries the token current when the learner typed", async () => {
    await type("u1", "Abc");
    await jest.advanceTimersByTimeAsync(SERVER_DRAFT_DEBOUNCE_MS);
    expect(puts()[0][1].headers).toEqual({ Authorization: "Bearer tok-a" });
  });

  it("a write typed under one token is skipped (not re-sent) once another session's token is stored", async () => {
    await type("u1", "Abc");
    mockToken = "tok-b"; // another account signs in before the timer fires
    await jest.advanceTimersByTimeAsync(SERVER_DRAFT_DEBOUNCE_MS);
    expect(puts()).toHaveLength(0);
    expect(local("u1").studentProfile.secondarySchoolName).toBe("Abc");
  });

  it("a write typed while signed out (no token) is never sent", async () => {
    mockToken = null;
    await type("u1", "Abc");
    await jest.advanceTimersByTimeAsync(SERVER_DRAFT_DEBOUNCE_MS);
    expect(puts()).toHaveLength(0);
    expect(local("u1").studentProfile.secondarySchoolName).toBe("Abc");
  });

  it("a failed PUT (401/offline) leaves the local draft and does not throw", async () => {
    request().mockRejectedValueOnce(new Error("offline"));
    await type("u1", "Abc");
    await jest.advanceTimersByTimeAsync(SERVER_DRAFT_DEBOUNCE_MS);
    expect(puts()).toHaveLength(1);
    expect(local("u1").studentProfile.secondarySchoolName).toBe("Abc");
  });
});

describe("pending writes never survive a wipe or a switch", () => {
  it("clearOnboardingDraft (finish / Back / full wipe) cancels the pending PUT", async () => {
    await type("u1", "Abc");
    await clearOnboardingDraft("u1");
    await jest.advanceTimersByTimeAsync(SERVER_DRAFT_DEBOUNCE_MS * 2);
    expect(puts()).toHaveLength(0);
    expect(local("u1")).toBeNull();
  });

  it("beginSignOut cancels the pending PUT (continue later keeps the local copy)", async () => {
    await type("u1", "Abc");
    await beginSignOut({ preserveLocalUserState: true });
    await jest.advanceTimersByTimeAsync(SERVER_DRAFT_DEBOUNCE_MS * 2);
    expect(puts()).toHaveLength(0);
    expect(local("u1").studentProfile.secondarySchoolName).toBe("Abc");
  });

  it("a full sign-out leaves no pending PUT and no draft", async () => {
    await type("u1", "Abc");
    await beginSignOut();
    await completeSignOut({ userId: "u1" });
    await jest.advanceTimersByTimeAsync(SERVER_DRAFT_DEBOUNCE_MS * 2);
    expect(puts().filter(([, o]) => o.method === "PUT")).toHaveLength(0);
    expect(local("u1")).toBeNull();
  });

  it("a sign-out learned from another tab (completeSignOut alone) cancels it too", async () => {
    await type("u1", "Abc");
    await completeSignOut({ userId: "u1", preserveLocalUserState: true });
    await jest.advanceTimersByTimeAsync(SERVER_DRAFT_DEBOUNCE_MS * 2);
    expect(puts()).toHaveLength(0);
  });

  it("a user switch (prepareSignIn for another account) cancels the previous user's PUT", async () => {
    await type("u1", "Abc");
    await prepareSignIn({ id: "u2", auth_provider: "email" });
    await jest.advanceTimersByTimeAsync(SERVER_DRAFT_DEBOUNCE_MS * 2);
    expect(puts()).toHaveLength(0);
  });

  it("an edit still in flight when the wipe runs writes nothing, locally or remotely", async () => {
    const inFlight = type("u1", "Abc"); // reads the local snapshot asynchronously
    await clearOnboardingDraft("u1");
    await inFlight;
    await jest.advanceTimersByTimeAsync(SERVER_DRAFT_DEBOUNCE_MS * 2);
    expect(puts()).toHaveLength(0);
    expect(local("u1")).toBeNull();
  });

  it("discarding for a form that left a user drops the PUT but keeps the local edit", async () => {
    await type("u1", "Abc");
    discardPendingOnboardingDraft("u1");
    await jest.advanceTimersByTimeAsync(SERVER_DRAFT_DEBOUNCE_MS * 2);
    expect(puts()).toHaveLength(0);
    expect(local("u1").studentProfile.secondarySchoolName).toBe("Abc");
    // not a wipe: a later edit is still sent
    await type("u1", "Abcd");
    await jest.advanceTimersByTimeAsync(SERVER_DRAFT_DEBOUNCE_MS);
    expect(puts()).toHaveLength(1);
  });
});

describe("server draft payload for JS students", () => {
  it("omits interestAreas for a JS profile but keeps them in the device copy, and leaves other profiles alone", async () => {
    await saveOnboardingDraft({ userId: "u9", mode: "student", choice: "js2", step: 1, studentProfile: { userType: "js2", secondarySchoolName: "S", interestAreas: ["Art"] } as never });
    expect(putBodies().pop().studentProfile).toEqual({ userType: "js2", secondarySchoolName: "S" });
    expect(local("u9").studentProfile.interestAreas).toEqual(["Art"]);
    request().mockClear();
    await saveOnboardingDraft({ userId: "u9", mode: "student", choice: "ss1_secondary", step: 1, studentProfile: { userType: "senior_secondary", interestAreas: ["Sciences"] } as never });
    expect(putBodies().pop().studentProfile).toEqual({ userType: "senior_secondary", interestAreas: ["Sciences"] });
  });
});
