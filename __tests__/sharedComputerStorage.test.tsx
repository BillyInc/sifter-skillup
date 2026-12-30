/**
 * A browser used by more than one person. Runs the real storage code behind
 * both sign-in providers: the deployed Expo one and the Vite shell's.
 */
import React from "react";
import { Text } from "react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { act, cleanup, render, waitFor } from "@testing-library/react-native";

import { AuthProvider, useAuth as useExpoAuth } from "../src/hooks/useAuth";
import { WebAuthProvider, useAuth as useWebAuth } from "../web/src/webAuth";
import { flushQueue, queueNote, queuedNote, setCached, setCareerCacheIdentity } from "../src/lib/careerCache";
import { clearSignInNotice, peekSignInNotice } from "../src/lib/signInNotice";
import { OfflineQueue, offlineWrite } from "../src/lib/offlineQueue";
import { saveAdminProvisioningDrafts } from "../src/lib/adminResume";
import { browseStateKey, readBrowseState, writeBrowseState } from "../src/lib/browseSessionState";
import { clearAllDeviceUserData, clearTextOnSessionExpiry, reconcileDeviceOwner } from "../src/lib/localUserState";
import { beginSignOut, endExpiredSession } from "../src/lib/sessionLifecycle";
import { endExpiredSessionOf } from "../src/lib/expiredSession";
import { hasExplicitLogout, hasPreserveLocalState } from "../src/lib/logoutState";
import { RouteIntegrityGuard } from "../src/components/RouteIntegrityGuard";
import { getOrCreateDeviceId } from "../src/lib/deviceId";
import { jwt } from "../src/lib/testing/staleTabHarness";

let mockToken: string | null = null;
const mockGetMe = jest.fn();
const mockLogin = jest.fn();
const mockGuest = jest.fn();
const mockDeleteMe = jest.fn();

jest.mock("@react-native-community/netinfo", () => ({
  __esModule: true,
  default: { fetch: jest.fn(async () => ({ isConnected: false, isInternetReachable: false })), addEventListener: jest.fn(() => () => undefined) },
}));
jest.mock("expo-router", () => {
  const router = { replace: jest.fn() };
  return { usePathname: () => "/explore", useRouter: () => router, useGlobalSearchParams: () => ({}) };
});
jest.mock("expo-crypto", () => {
  class Key {
    static generate = async () => new Key();
    static import = () => new Key();
    encoded = async () => "k";
  }
  return {
    AESEncryptionKey: Key,
    AESKeySize: { AES256: 256 },
    AESSealedData: { fromCombined: (v: string) => v },
    aesEncryptAsync: async (v: Uint8Array) => ({ combined: async () => Buffer.from(v).toString("base64") }),
    aesDecryptAsync: async (v: string) => Buffer.from(v, "base64"),
  };
});
jest.mock("@craftzdog/react-native-buffer", () => ({ Buffer: require("buffer").Buffer }));
jest.mock("../src/lib/api", () => ({
  API_BASE: "http://api.test",
  request: jest.fn(async () => null),
  API: {
    authLogin: (...a: unknown[]) => mockLogin(...a),
    authGuest: (...a: unknown[]) => mockGuest(...a),
    deleteMe: (...a: unknown[]) => mockDeleteMe(...a),
    saveToken: jest.fn(async (t: string) => { mockToken = t; }),
    clearToken: jest.fn(async () => { mockToken = null; }),
    getToken: jest.fn(async () => mockToken),
    hasStoredToken: jest.fn(() => mockToken !== null),
    getMe: (...a: unknown[]) => mockGetMe(...a),
    checkStreak: jest.fn(async () => undefined),
    updateMe: jest.fn(async () => undefined),
  },
}));
jest.mock("../src/lib/offlineStorage", () => ({
  switchLocalUser: jest.fn(async () => undefined),
  onLoginSync: jest.fn(async () => undefined),
  getOrCreateDeviceId: jest.fn(async () => "device-1"),
}));
jest.mock("../src/lib/deviceId", () => ({ getOrCreateDeviceId: jest.fn(async () => "device-1") }));
jest.mock("../src/components/auth/StarknetWalletBridge", () => ({
  StarknetWalletBridgeProvider: ({ children }: { children: React.ReactNode }) => children,
  useStarknetWalletBridge: () => ({ wallet: null, address: null, status: "unavailable", connectionMode: null, ready: false }),
}));
jest.mock("../src/components/auth/PrivyStarknetBootstrap", () => ({ PrivyStarknetBootstrap: () => null }));
jest.mock("../src/lib/config", () => ({ PRIVY_ENABLED: false }));

const person = (id: string, provider = "email") => ({ id, auth_provider: provider, onboarding_completed: true });
const note = { entityType: "opportunity", entityId: "o1", body: "ada-note" };
const LESSON_NOTES = "sifter_notes_v1";
const RECENT = "@levelup_recent_searches_v1";
const DRAFT = "@levelup_onboarding_draft_v1:ada";

/** Everything stored, with sealed values opened, as someone with the browser's tools could read it. */
async function stored(): Promise<string> {
  const rows = await AsyncStorage.multiGet(await AsyncStorage.getAllKeys());
  return rows.map(([k, v]) => {
    const sealed = /"combined":"([^"]+)"/.exec(v ?? "")?.[1];
    return `${k} = ${v}${sealed ? ` ${Buffer.from(sealed, "base64").toString()}` : ""}`;
  }).join("\n");
}

const put = (key: string, value: unknown) => AsyncStorage.setItem(key, typeof value === "string" ? value : JSON.stringify(value));

/** What a JS student and an admin, both "ada", leave in the browser. */
async function leaveTraces() {
  await queueNote(note);
  await setCached("saved_items", ["ada-saved"], 60_000);
  await offlineWrite("/api/flags", "POST", { text: "ada-write" });
  await saveAdminProvisioningDrafts([{ id: "local-draft-1", fullName: "ada-student", guardianName: "ada-guardian" }] as never, "ada");
  await put("@levelup_before_you_choose_interests_v1:ada", ["ada-interest"]);
  await put("@levelup_before_you_choose_questions_v1:ada", ["ada-question"]);
  await put(DRAFT, { userId: "ada", choice: "js2", studentProfile: { userType: "js2", schoolName: "ada-school", interestAreas: ["ada-draft-interest"] }, updatedAt: "2026-01-01" });
  await put("@levelup_starting_point_v1:ada", { userType: "js2", schoolName: "ada-school" });
  await put("@levelup_setup_unsaved_v1:ada", "1");
  await put("@levelup_educator_profile_v1:ada", { institutionName: "ada-institution" });
  await put(LESSON_NOTES, [{ text: "ada-lesson" }]);
  await put(RECENT, ["ada-search"]);
}
const expired = () => Object.assign(new Error("Token expired"), { status: 401 });
const UNSENT = ["ada-note", "ada-write", "ada-lesson"];
const PRIVATE_AT_EXPIRY = ["ada-student", "ada-guardian", "ada-interest", "ada-question", "ada-draft-interest", "ada-search"];

describe.each([
  ["Expo website and app", AuthProvider, useExpoAuth],
  ["Vite shell", WebAuthProvider, useWebAuth],
] as const)("shared computer: %s", (_name, Provider, useAuth) => {
  let auth: any;
  function Probe() {
    auth = useAuth();
    // Mounted beside the provider's own watcher in the Expo app, as in app/_layout.tsx.
    return <>{Provider === (AuthProvider as unknown) ? <RouteIntegrityGuard /> : null}<Text>{auth.user?.id ?? "anon"}</Text></>;
  }
  const settle = () => act(async () => { await new Promise((r) => setTimeout(r, 20)); });
  /** A page load: the tab's memory is gone, storage is not. */
  let view: ReturnType<typeof render> | null = null;
  let loads = 0;
  async function load() {
    const page = <Provider key={++loads}><Probe /></Provider>;
    await setCareerCacheIdentity(null, { keepStored: true });
    if (view) view.rerender(page); // a new key: the provider starts again
    else view = render(page);
    await settle();
    await waitFor(() => expect(auth.loading).toBe(false));
  }
  async function signIn(id: string) {
    mockLogin.mockResolvedValueOnce({ token: jwt(id), user: person(id) });
    await act(async () => { await auth.signInEmail("e", "p"); });
    await settle();
    expect(auth.user?.id).toBe(id);
  }
  async function adaThenExpiry() {
    await load();
    await signIn("ada");
    await leaveTraces();
    mockGetMe.mockRejectedValue(Object.assign(new Error("Token expired"), { status: 401 }));
    await load();
    expect(auth.user).toBeNull();
  }

  beforeEach(async () => {
    cleanup();
    view = null;
    await OfflineQueue.clear();
    await setCareerCacheIdentity(null);
    await AsyncStorage.clear();
    clearSignInNotice();
    mockToken = null;
    mockGetMe.mockReset();
    global.fetch = jest.fn(async () => ({ ok: true, status: 200, headers: { get: () => null }, json: async () => ({ success: true, data: { status: "real" } }) })) as never;
  });
  afterAll(cleanup);

  it("an expired session removes roster rows and a JS student's own text, and keeps unsent work", async () => {
    await adaThenExpiry();
    const left = await stored();
    for (const text of PRIVATE_AT_EXPIRY) expect(left).not.toContain(text);
    for (const text of [...UNSENT, "ada-school"]) expect(left).toContain(text);
    expect(mockToken).toBeNull();
    expect(peekSignInNotice()).toBe("session-ended-removed");
  });

  it("says only that the session ended when nothing was removed", async () => {
    await load();
    await signIn("ada");
    await put(RECENT, ["search"]);
    mockGetMe.mockRejectedValue(Object.assign(new Error("Token expired"), { status: 401 }));
    await load();
    expect(peekSignInNotice()).toBe("session-ended");
    expect(await AsyncStorage.getItem(RECENT)).not.toBeNull(); // not a JS student
  });

  it("says that text was removed when the only thing removed was roster rows", async () => {
    await load();
    await signIn("ada");
    await saveAdminProvisioningDrafts([{ id: "local-draft-1", fullName: "ada-student" }] as never, "ada");
    mockGetMe.mockRejectedValue(Object.assign(new Error("Token expired"), { status: 401 }));
    await load();
    expect(peekSignInNotice()).toBe("session-ended-removed");
  });

  it("expiry, reload, then another person: nothing of the first is left or sent", async () => {
    await adaThenExpiry();
    await signIn("ben");
    await flushQueue();
    expect(global.fetch).not.toHaveBeenCalled();
    expect(await stored()).not.toMatch(/ada/);
  });

  it("expiry, then the same person: their note is still there and is sent as them", async () => {
    await adaThenExpiry();
    await signIn("ada");
    expect((await queuedNote("opportunity", "o1"))?.body).toBe("ada-note");
    await flushQueue();
    const calls = (global.fetch as jest.Mock).mock.calls.filter(([url]) => String(url).endsWith("/api/career/notes"));
    expect(calls).toHaveLength(1);
    expect(calls[0][1].headers.Authorization).toBe(`Bearer ${jwt("ada")}`);
    expect(await stored()).toContain("ada-write");
  });

  it("'Continue later' keeps unsent work and drafts for the author; another account removes them", async () => {
    await load();
    await signIn("ada");
    await leaveTraces();
    await act(async () => { await auth.signOut({ preserveLocalUserState: true }); });
    await load();
    const left = await stored();
    for (const text of [...UNSENT, "ada-draft-interest"]) expect(left).toContain(text);
    expect(await queuedNote("opportunity", "o1")).toBeNull(); // nobody signed in: not shown
    await signIn("ben");
    expect(await stored()).not.toMatch(/ada/);
  });

  it("a guest in between is never given the unsent note and does not remove it", async () => {
    await adaThenExpiry();
    mockGuest.mockResolvedValue({ token: jwt("guest_1"), user: person("guest_1", "guest") });
    await act(async () => { await auth.authGuest(); });
    await settle();
    expect(auth.user?.id).toBe("guest_1");
    expect(await queuedNote("opportunity", "o1")).toBeNull();
    await flushQueue();
    expect(global.fetch).not.toHaveBeenCalled();
    expect(await stored()).toContain("ada-note");
    await signIn("ben");
    expect(await stored()).not.toMatch(/ada/);
  });

  it("a full sign-out removes what every account left, not only the one signing out", async () => {
    await load();
    await signIn("ben");
    await leaveTraces();
    await put("sifter_offline_queue", [{ id: "q1", ownerId: "ada", endpoint: "/api/flags", method: "POST", body: { text: "ada-write" }, priority: "normal", createdAt: new Date().toISOString(), attempts: 0, maxAttempts: 5 }]);
    await act(async () => { await auth.signOut(); });
    expect(await stored()).not.toMatch(/ada/);
  });

  async function startGuest() {
    mockGuest.mockResolvedValue({ token: jwt("guest_1"), user: person("guest_1", "guest") });
    await act(async () => { await auth.authGuest(); });
    await settle();
    expect(auth.user?.id).toBe("guest_1");
  }

  it("ending a guest session removes the guest's own data and keeps the other person's unsent work", async () => {
    await adaThenExpiry();
    await startGuest();
    await queueNote({ ...note, body: "guest-note" });
    expect((await offlineWrite("/api/flags", "POST", { text: "guest-write" })).queued).toBe(true);
    await put("@levelup_starting_point_v1:guest_1", { schoolName: "guest-school" });
    await put(LESSON_NOTES, [{ text: "guest-lesson" }]);
    await act(async () => { await auth.signOut(); });
    const left = await stored();
    expect(left).not.toMatch(/guest/);
    for (const text of ["ada-note", "ada-write", "ada-school"]) expect(left).toContain(text);
    await signIn("ada");
    await flushQueue();
    const bodies = (global.fetch as jest.Mock).mock.calls.filter(([url]) => String(url).endsWith("/api/career/notes"));
    expect(bodies).toHaveLength(1);
    expect(bodies[0][1].headers.Authorization).toBe(`Bearer ${jwt("ada")}`);
  });

  it("interests kept by 'Continue later' stay through a guest and until someone else signs in", async () => {
    await load();
    await signIn("ada");
    await leaveTraces();
    await act(async () => { await auth.signOut({ preserveLocalUserState: true }); });
    await startGuest();
    await act(async () => { await auth.signOut(); });
    for (const text of ["ada-interest", "ada-draft-interest"]) expect(await stored()).toContain(text);
    await signIn("ben");
    expect(await stored()).not.toMatch(/ada/);
  });

  async function guestExpires() {
    mockGetMe.mockRejectedValue(expired());
    await load();
    expect(auth.user).toBeNull();
    expect(mockToken).toBeNull();
  }

  it("a guest's session expiring keeps what a student left with 'Continue later', and does not say text was removed", async () => {
    await load();
    await signIn("ada");
    await leaveTraces();
    await act(async () => { await auth.signOut({ preserveLocalUserState: true }); });
    await startGuest();
    await guestExpires();
    expect(peekSignInNotice()).toBe("session-ended");
    const kept = ["ada-interest", "ada-draft-interest", "ada-question", "ada-note", "ada-write", "ada-school"];
    for (const text of kept) expect(await stored()).toContain(text);
    await signIn("ada");
    for (const text of kept) expect(await stored()).toContain(text);
  });

  it("a guest's session expiring removes the guest's own text and says so", async () => {
    await load();
    await signIn("ada");
    await leaveTraces();
    await act(async () => { await auth.signOut({ preserveLocalUserState: true }); });
    await startGuest();
    await put("@levelup_before_you_choose_questions_v1:guest_1", ["guest-question"]);
    await put("@levelup_onboarding_draft_v1:guest_1", { choice: "js1", studentProfile: { userType: "js1", interestAreas: ["guest-interest"] } });
    await put(RECENT, ["guest-search"]);
    await guestExpires();
    expect(peekSignInNotice()).toBe("session-ended-removed");
    expect(await stored()).not.toMatch(/guest-(question|interest|search)/);
    for (const text of ["ada-interest", "ada-question", "ada-draft-interest"]) expect(await stored()).toContain(text);
  });

  it("a guest session found expired while deleting is treated the same", async () => {
    await load();
    await signIn("ada");
    await leaveTraces();
    await act(async () => { await auth.signOut({ preserveLocalUserState: true }); });
    await startGuest();
    mockDeleteMe.mockRejectedValue(expired());
    await act(async () => { await auth.deleteAccount().catch(() => undefined); });
    expect(auth.user).toBeNull();
    expect(peekSignInNotice()).toBe("session-ended");
    for (const text of ["ada-interest", "ada-question"]) expect(await stored()).toContain(text);
  });

  it.each(["device_mismatch", "device_required"])("%s (another device took over) keeps unsent work like an expiry", async (message) => {
    await load();
    await signIn("ada");
    await leaveTraces();
    mockGetMe.mockRejectedValue(Object.assign(new Error(message), { status: 401 }));
    await load();
    const left = await stored();
    for (const text of UNSENT) expect(left).toContain(text);
    for (const text of PRIVATE_AT_EXPIRY) expect(left).not.toContain(text);
    expect(peekSignInNotice()).toBe("session-ended-removed");
  });

  it("does not end the session or clear anything when another tab has replaced the token", async () => {
    await load();
    await signIn("ada");
    await leaveTraces();
    // The saved token is rejected, but by then another tab has signed in again.
    mockGetMe.mockImplementation(async () => { mockToken = "newer-token"; throw expired(); });
    await load();
    expect(mockToken).toBe("newer-token");
    expect(await hasExplicitLogout()).toBe(false);
    expect(peekSignInNotice()).toBeNull();
    const left = await stored();
    for (const text of PRIVATE_AT_EXPIRY) expect(left).toContain(text);
  });

  it("says nothing was removed when only empty lists and blank rows were there", async () => {
    await load();
    await signIn("ada");
    await saveAdminProvisioningDrafts([{ id: "local-draft-1", fullName: " ", guardianName: null, studentType: "ss1", studentClass: "SS1", status: "draft" }] as never, "ada");
    await put("@levelup_before_you_choose_questions_v1:ada", []);
    await put("@levelup_before_you_choose_interests_v1:ada", []);
    await put(DRAFT, { userId: "ada", choice: "js2", studentProfile: { userType: "js2", interestAreas: [" "] }, updatedAt: "2026-01-01" });
    mockGetMe.mockRejectedValue(expired());
    await load();
    expect(peekSignInNotice()).toBe("session-ended");
    expect(await AsyncStorage.getItem("@levelup_admin_provisioning_drafts_v1:ada")).toBeNull();
  });

  describe("browser Back brings an old page back from the browser's cache", () => {
    const handlers: Record<string, Set<() => void>> = {};
    const w = window as any;
    const g = globalThis as any;
    const before = { add: w.addEventListener, remove: w.removeEventListener, doc: g.document };
    beforeEach(() => {
      for (const k of Object.keys(handlers)) delete handlers[k];
      g.document = { addEventListener: jest.fn(), removeEventListener: jest.fn(), visibilityState: "visible" };
      w.addEventListener = (n: string, h: () => void) => { (handlers[n] ??= new Set()).add(h); };
      w.removeEventListener = (n: string, h: () => void) => { handlers[n]?.delete(h); };
    });
    afterEach(async () => {
      await act(async () => { cleanup(); });
      w.addEventListener = before.add; w.removeEventListener = before.remove;
      if (before.doc) g.document = before.doc; else delete g.document;
    });
    /** Every listener on the page hears both events, whichever component added it. */
    const pressBack = async () => {
      await act(async () => { for (const n of ["pageshow", "popstate"]) for (const h of [...(handlers[n] ?? [])]) h(); });
      await settle();
      await settle();
    };

    it("after an expiry: the person is signed out and their unsent work stays", async () => {
      await load();
      await signIn("ada");
      await leaveTraces();
      await endExpiredSession("ada", async () => { mockToken = null; }); // the page opened next
      expect(auth.user?.id).toBe("ada"); // this page was frozen meanwhile
      await pressBack();
      expect(auth.user).toBeNull();
      const left = await stored();
      for (const text of UNSENT) expect(left).toContain(text);
      for (const text of PRIVATE_AT_EXPIRY) expect(left).not.toContain(text);
      await signIn("ada");
      expect((await queuedNote("opportunity", "o1"))?.body).toBe("ada-note");
    });

    it("after a full sign-out: everything is still removed", async () => {
      await load();
      await signIn("ada");
      await leaveTraces();
      const { beginSignOut } = jest.requireActual("../src/lib/sessionLifecycle");
      await beginSignOut();
      mockToken = null;
      await pressBack();
      expect(auth.user).toBeNull();
      expect(await stored()).not.toMatch(/ada/);
    });

    it("after a guest came and went: the first person's unsent work stays", async () => {
      await load();
      await signIn("ada");
      await leaveTraces();
      const { beginSignOut, completeSignIn, completeSignOut, prepareSignIn } = jest.requireActual("../src/lib/sessionLifecycle");
      await endExpiredSession("ada", async () => { mockToken = null; });
      await prepareSignIn(person("guest_1", "guest"));
      await completeSignIn(person("guest_1", "guest"));
      await beginSignOut({ guest: true });
      await completeSignOut({ userId: "guest_1", guest: true });
      await pressBack();
      expect(auth.user).toBeNull();
      for (const text of ["ada-note", "ada-write"]) expect(await stored()).toContain(text);
    });

    it("when the token vanished and nobody signed out: treated as an expiry", async () => {
      await load();
      await signIn("ada");
      await leaveTraces();
      mockToken = null;
      await pressBack();
      expect(auth.user).toBeNull();
      const left = await stored();
      for (const text of UNSENT) expect(left).toContain(text);
      for (const text of PRIVATE_AT_EXPIRY) expect(left).not.toContain(text);
    });
  });

  it("signing in keeps the person's own drafts", async () => {
    await load();
    await signIn("ada");
    await leaveTraces();
    await act(async () => { await auth.signOut({ preserveLocalUserState: true }); });
    await load();
    await signIn("ada");
    const left = await stored();
    for (const text of ["ada-draft-interest", "ada-student", "ada-institution", "ada-question", ...UNSENT]) expect(left).toContain(text);
  });

  it("a session found expired while deleting the account is treated the same", async () => {
    await load();
    await signIn("ada");
    await leaveTraces();
    mockDeleteMe.mockRejectedValue(Object.assign(new Error("Token expired"), { status: 401 }));
    await act(async () => { await auth.deleteAccount().catch(() => undefined); });
    const left = await stored();
    for (const text of PRIVATE_AT_EXPIRY) expect(left).not.toContain(text);
    for (const text of UNSENT) expect(left).toContain(text);
  });
});

describe("steps other tabs depend on", () => {
  beforeEach(async () => {
    await AsyncStorage.clear();
    clearSignInNotice();
  });

  it.each([
    ["an account's", (guard: () => Promise<boolean>) => endExpiredSession("ada", async () => undefined, guard)],
    ["a guest's", (guard: () => Promise<boolean>) => endExpiredSessionOf({ id: "ada", auth_provider: "guest" }, async () => undefined, guard)],
  ])("a sign-in that lands at the end of %s expiry keeps its text and gets no notice", async (_name, end) => {
    // Every check passes except the last one, which is the one before the text is removed.
    let checks = 0;
    await end(async () => { checks++; return true; });
    const last = checks;
    clearSignInNotice();
    await put("@levelup_before_you_choose_interests_v1:ada", ["ada-interest"]);
    checks = 0;
    await end(async () => ++checks < last);
    expect(checks).toBe(last);
    expect(await stored()).toContain("ada-interest");
    expect(peekSignInNotice()).toBeNull();
  });

  it("a guest leaving marks the device's data as someone's to keep before the token goes", async () => {
    await beginSignOut({ guest: true });
    expect(await hasExplicitLogout()).toBe(true);
    expect(await hasPreserveLocalState()).toBe(true);
    await beginSignOut();
    expect(await hasPreserveLocalState()).toBe(false);
  });
});

describe("what an expiry reports and recognises", () => {
  beforeEach(() => AsyncStorage.clear());
  it("reports removed text when the only text was an interest in the setup draft", async () => {
    await put(DRAFT, { choice: "js1", studentProfile: { userType: "js1", interestAreas: ["ada-draft-interest"] } });
    expect(await clearTextOnSessionExpiry()).toBe(true);
    expect(await stored()).not.toContain("ada-draft-interest");
  });
  it("knows a JS student from the choice in the draft alone", async () => {
    await put(DRAFT, { choice: "js3", studentProfile: { schoolName: "ada-school", interestAreas: ["ada-draft-interest"] } });
    await put(RECENT, ["ada-search"]);
    expect(await clearTextOnSessionExpiry()).toBe(true);
    const left = await stored();
    for (const text of ["ada-draft-interest", "ada-search"]) expect(left).not.toContain(text);
    expect(left).toContain("ada-school");
  });
  it("reports a guardian's name as removed text even when the student name is blank", async () => {
    await saveAdminProvisioningDrafts([{ id: "local-draft-1", fullName: "", guardianName: "ada-guardian" }] as never, "ada");
    expect(await clearTextOnSessionExpiry()).toBe(true);
  });
});

describe("signing in when this device's id cannot be read", () => {
  it("still removes other people's notes, and keeps the person's own", async () => {
    await setCareerCacheIdentity(null);
    await AsyncStorage.clear();
    for (const [id, body] of [["ada", "ada-note"], ["ben", "ben-note"]]) {
      await setCareerCacheIdentity(id);
      await queueNote({ ...note, body });
      await setCareerCacheIdentity(null, { keepStored: true });
    }
    jest.mocked(getOrCreateDeviceId).mockRejectedValueOnce(new Error("storage blocked"));
    await setCareerCacheIdentity("ada", { dropOthers: true });
    expect(await stored()).toContain("ada-note");
    expect(await stored()).not.toMatch(/ben/);
  });
});

describe("search text kept for the browser tab", () => {
  const session = new Map<string, string>();
  beforeEach(() => {
    session.clear();
    (globalThis as any).sessionStorage = {
      get length() { return session.size; },
      key: (i: number) => [...session.keys()][i] ?? null,
      getItem: (k: string) => session.get(k) ?? null,
      setItem: (k: string, v: string) => void session.set(k, v),
      removeItem: (k: string) => void session.delete(k),
    };
  });
  afterEach(() => { delete (globalThis as any).sessionStorage; });
  it.each([
    ["expiry", () => clearTextOnSessionExpiry()],
    ["a full sign-out", () => clearAllDeviceUserData("ada")],
    ["another account signing in", () => reconcileDeviceOwner("ben")],
  ])("is removed by %s", async (_name, leave) => {
    await reconcileDeviceOwner("ada");
    writeBrowseState(browseStateKey("explore", "ada"), { fields: { query: "ada-query" } });
    writeBrowseState(browseStateKey("admission", "ada"), { fields: { query: "ada-query" } });
    session.set("other", "x");
    await leave();
    expect([...session.keys()]).toEqual(["other"]);
    expect(readBrowseState(browseStateKey("explore", "ada"))).toBeNull();
  });
});

describe("another open tab", () => {
  it("adopting a guest session does not remove the first person's unsent note", async () => {
    await setCareerCacheIdentity("ada");
    await queueNote(note);
    await setCareerCacheIdentity("guest_1");
    expect(await queuedNote("opportunity", "o1")).toBeNull();
    expect(await stored()).toContain("ada-note");
  });
});
