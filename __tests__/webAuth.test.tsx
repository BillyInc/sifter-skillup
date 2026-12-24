/**
 * The Vite web shell aliases `@/hooks/useAuth` to web/src/webAuth.tsx, so it is
 * the primary build. It must share the native provider's sign-in/out logic:
 * sign-out/delete clear device data, login reconciles the owner and saves the
 * profile before the token, and a queued write works after login.
 */
import React from "react";
import { Text } from "react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import NetInfo from "@react-native-community/netinfo";
import { render, waitFor, act, cleanup } from "@testing-library/react-native";

import { WebAuthProvider, useAuth } from "../web/src/webAuth";
import { addSignupLinkNotice, clearSignupLinkNotice, peekSignupLinkNotices } from "../web/src/signupLinkNotice";
import { OfflineQueue, offlineWrite } from "../src/lib/offlineQueue";
import { DEVICE_OWNER_KEY } from "../src/lib/localUserState";
import { markExplicitLogout } from "../src/lib/logoutState";
import { getSavedSessionProfile } from "../src/lib/sessionProfile";

const mockCalls: string[] = [];
let mockTokenValue: string | null = null;
let mockProfileAtTokenTime: string | null = null;
let mockReadProfile: () => Promise<string | null> = async () => null;
const mockAuthLogin = jest.fn();
const mockGetMe = jest.fn();

jest.mock("@react-native-community/netinfo", () => ({
  __esModule: true,
  default: {
    fetch: jest.fn().mockResolvedValue({ isConnected: false, isInternetReachable: false }),
    addEventListener: jest.fn(() => () => undefined),
  },
}));
jest.mock("../src/lib/api", () => ({
  API_BASE: "http://api.test",
  API: {
    authLogin: (...a: unknown[]) => mockAuthLogin(...a),
    authGuest: (...a: unknown[]) => mockAuthLogin(...a),
    saveToken: jest.fn(async (t: string) => {
      mockCalls.push("saveToken");
      // What was already persisted at the moment the token goes live.
      mockProfileAtTokenTime = await mockReadProfile();
      mockTokenValue = t;
    }),
    clearToken: jest.fn(async () => { mockCalls.push("clearToken"); mockTokenValue = null; }),
    getToken: jest.fn(async () => mockTokenValue),
    hasStoredToken: jest.fn(() => mockTokenValue !== null),
    getMe: (...a: unknown[]) => mockGetMe(...a),
    deleteMe: jest.fn().mockResolvedValue(undefined),
  },
}));
jest.mock("../src/lib/offlineStorage", () => ({
  switchLocalUser: jest.fn().mockResolvedValue(undefined),
}));
jest.mock("../src/lib/careerCache", () => ({
  setCareerCacheIdentity: jest.fn().mockResolvedValue(undefined),
}));
jest.mock("../src/lib/deviceId", () => ({
  getOrCreateDeviceId: jest.fn(async () => "device-1"),
}));

let auth: any;
function Probe() {
  auth = useAuth();
  return <Text>{auth.user ? auth.user.id : "anon"}</Text>;
}

const flush = () => new Promise((r) => setTimeout(r, 0));
const PROFILE_KEY = "@levelup_session_profile_v1";

async function mount() {
  render(<WebAuthProvider><Probe /></WebAuthProvider>);
  await waitFor(() => expect(auth?.loading).toBe(false));
}
async function login(id: string, provider = "email") {
  mockAuthLogin.mockResolvedValue({ token: `tok-${id}`, user: { id, email: `${id}@x.y`, auth_provider: provider } });
  await act(async () => { await auth.signInEmail("e", "p"); });
  await waitFor(() => expect(auth.user?.id).toBe(id));
}

beforeEach(async () => {
  mockReadProfile = () => AsyncStorage.getItem(PROFILE_KEY);
  mockCalls.length = 0;
  mockTokenValue = null;
  mockProfileAtTokenTime = null;
  auth = null;
  mockGetMe.mockReset();
  (NetInfo.fetch as jest.Mock).mockResolvedValue({ isConnected: false, isInternetReachable: false });
  await AsyncStorage.clear();
  await OfflineQueue.clear();
});

describe("web sign-in", () => {
  it("saves the session profile before the token and records the device owner", async () => {
    await mount();
    await login("u1");
    expect(mockCalls).toContain("saveToken");
    // Profile first, token second.
    expect(JSON.parse(mockProfileAtTokenTime as string).id).toBe("u1");
    expect((await getSavedSessionProfile<{ id: string }>())?.id).toBe("u1");
    expect(await AsyncStorage.getItem(DEVICE_OWNER_KEY)).toBe("u1");
  });

  it("a write made after login is queued (it was refused with no profile)", async () => {
    await mount();
    expect(await offlineWrite("/api/flags", "POST", { n: 0 })).toEqual({ queued: false, reason: "no_profile" });
    await login("u1");
    const result = await offlineWrite("/api/flags", "POST", { n: 1 });
    expect(result.queued).toBe(true);
    expect(OfflineQueue.getItems()[0].ownerId).toBe("u1");
  });

  it("restoring a saved session saves the profile, so writes queue without a fresh login", async () => {
    mockTokenValue = "stored-token";
    mockGetMe.mockResolvedValue({ id: "u7", email: "u7@x.y" });
    await mount();
    await waitFor(() => expect(auth.user?.id).toBe("u7"));
    expect((await getSavedSessionProfile<{ id: string }>())?.id).toBe("u7");
    expect(await AsyncStorage.getItem(DEVICE_OWNER_KEY)).toBe("u7");
    expect((await offlineWrite("/api/flags", "POST", { n: 1 })).queued).toBe(true);
  });

  it("a different account signing in after continue-later does not inherit the first one's data", async () => {
    await mount();
    await login("u1");
    await offlineWrite("/api/flags", "POST", { n: 1 });
    await AsyncStorage.setItem("@sifter_xp_v1", "u1-xp");
    await act(async () => { await auth.signOut({ preserveLocalUserState: true }); });
    // continue later keeps it all
    expect(OfflineQueue.pendingCount).toBe(1);
    expect(await AsyncStorage.getItem("@sifter_xp_v1")).toBe("u1-xp");

    await login("u2");
    expect(OfflineQueue.pendingCount).toBe(0);
    expect(await AsyncStorage.getItem("@sifter_xp_v1")).toBeNull();
  });
});

describe("web sign-out and deletion", () => {
  async function signedInWithData() {
    await mount();
    await login("u1");
    await offlineWrite("/api/flags", "POST", { n: 1 });
    await AsyncStorage.setItem("@sifter_xp_v1", "u1-xp");
    await AsyncStorage.setItem("sifter_cache_x", "{}");
    expect(OfflineQueue.pendingCount).toBe(1);
  }

  it("signOut clears the queue, cached reads, learner keys, profile and owner", async () => {
    await signedInWithData();
    await act(async () => { await auth.signOut(); });
    expect(auth.user).toBeNull();
    expect(OfflineQueue.pendingCount).toBe(0);
    expect(await AsyncStorage.getItem("@sifter_xp_v1")).toBeNull();
    expect(await AsyncStorage.getItem("sifter_cache_x")).toBeNull();
    expect(await AsyncStorage.getItem(PROFILE_KEY)).toBeNull();
    expect(await AsyncStorage.getItem(DEVICE_OWNER_KEY)).toBeNull();
    expect(mockCalls).toContain("clearToken");
  });

  it("signOut and deleteAccount drop the stored sign-up link notice so the next person on this device never sees it", async () => {
    const notice = { kind: "school" as const, message: "We could not use that school code." };
    await signedInWithData();
    addSignupLinkNotice(notice);
    expect(peekSignupLinkNotices()).toEqual([notice]);
    await act(async () => { await auth.signOut(); });
    expect(peekSignupLinkNotices()).toEqual([]);

    await signedInWithData();
    addSignupLinkNotice(notice);
    await act(async () => { await auth.deleteAccount(); });
    expect(peekSignupLinkNotices()).toEqual([]);
    clearSignupLinkNotice();
  });

  it("signOut with preserveLocalUserState keeps the unsent writes and learner data", async () => {
    await signedInWithData();
    await act(async () => { await auth.signOut({ preserveLocalUserState: true }); });
    expect(OfflineQueue.pendingCount).toBe(1);
    expect(await AsyncStorage.getItem("@sifter_xp_v1")).toBe("u1-xp");
    expect(await AsyncStorage.getItem(PROFILE_KEY)).toBeNull();
    expect(await AsyncStorage.getItem(DEVICE_OWNER_KEY)).toBe("u1");
  });

  it("deleteAccount clears them too", async () => {
    await signedInWithData();
    await act(async () => { await auth.deleteAccount(); });
    expect(auth.user).toBeNull();
    expect(OfflineQueue.pendingCount).toBe(0);
    expect(await AsyncStorage.getItem("@sifter_xp_v1")).toBeNull();
    expect(await AsyncStorage.getItem(DEVICE_OWNER_KEY)).toBeNull();
  });

  it("nothing that is still being sent is kept for a deleted account, only after a sign-out", async () => {
    const { API } = jest.requireMock("../src/lib/api");
    const { setCareerCacheIdentity } = jest.requireMock("../src/lib/careerCache");
    const last = () => setCareerCacheIdentity.mock.calls.at(-1);
    await signedInWithData();
    await act(async () => { await auth.signOut(); });
    expect(last()).toMatchObject([null, { deleted: undefined }]);
    await act(async () => { await auth.signInEmail("a@b.c", "pw"); });
    await act(async () => { await auth.deleteAccount(); });
    expect(last()).toMatchObject([null, { deleted: true }]);
    // The answer to the deletion was lost, and the account is gone.
    await act(async () => { await auth.signInEmail("a@b.c", "pw"); });
    API.deleteMe.mockRejectedValueOnce(new Error("timeout"))
      .mockRejectedValueOnce(Object.assign(new Error("User not found"), { status: 401 }));
    for (let i = 0; i < 2; i += 1) await act(async () => { await auth.deleteAccount().catch(() => {}); });
    expect(last()).toMatchObject([null, { deleted: true }]);
    expect(auth.user).toBeNull();
  });

  it("deleteAccount that fails keeps the session and local data", async () => {
    const { API } = jest.requireMock("../src/lib/api");
    await signedInWithData();
    mockCalls.length = 0;
    API.deleteMe.mockRejectedValueOnce(Object.assign(new Error("boom"), { status: 500 }));
    let caught: unknown;
    await act(async () => { await auth.deleteAccount().catch((e: unknown) => { caught = e; }); });
    expect(caught).toMatchObject({ status: 500 });
    expect(auth.user?.id).toBe("u1");
    expect(mockCalls).not.toContain("clearToken");
    expect(OfflineQueue.pendingCount).toBe(1);
    expect(await AsyncStorage.getItem("@sifter_xp_v1")).toBe("u1-xp");
  });

  it("deleteAccount: a 401 on the first attempt is an expired session: it ends but keeps local data", async () => {
    const { API } = jest.requireMock("../src/lib/api");
    await signedInWithData();
    mockCalls.length = 0;
    API.deleteMe.mockRejectedValueOnce(Object.assign(new Error("Unauthorized"), { status: 401 }));
    await act(async () => { await auth.deleteAccount().catch(() => {}); });
    expect(auth.user).toBeNull();
    expect(mockCalls).toContain("clearToken");
    expect(OfflineQueue.pendingCount).toBe(1);
    expect(await AsyncStorage.getItem("@sifter_xp_v1")).toBe("u1-xp");
  });

  it("deleteAccount: a 401 right after a failed attempt (lost response) clears local data like a real deletion", async () => {
    const { API } = jest.requireMock("../src/lib/api");
    await signedInWithData();
    API.deleteMe.mockRejectedValueOnce(new Error("The request took too long. Please try again."));
    await act(async () => { await auth.deleteAccount().catch(() => {}); });
    expect(auth.user?.id).toBe("u1");
    API.deleteMe.mockRejectedValueOnce(Object.assign(new Error("User not found"), { status: 401 }));
    await act(async () => { await auth.deleteAccount().catch(() => {}); });
    expect(auth.user).toBeNull();
    expect(OfflineQueue.pendingCount).toBe(0);
    expect(await AsyncStorage.getItem("@sifter_xp_v1")).toBeNull();
  });

  describe("deleteAccount failed-attempt flag", () => {
    const failOnce = async () => {
      const { API } = jest.requireMock("../src/lib/api");
      API.deleteMe.mockRejectedValueOnce(new Error("The request took too long. Please try again."));
      await act(async () => { await auth.deleteAccount().catch(() => {}); });
    };
    const reject401 = async (message: string) => {
      const { API } = jest.requireMock("../src/lib/api");
      API.deleteMe.mockRejectedValueOnce(Object.assign(new Error(message), { status: 401 }));
      await act(async () => { await auth.deleteAccount().catch(() => {}); });
    };
    const keptLocal = async () => {
      expect(auth.user).toBeNull();
      expect(OfflineQueue.pendingCount).toBe(1);
      expect(await AsyncStorage.getItem("@sifter_xp_v1")).toBe("u1-xp");
    };

    it("another user's 401 after the first user's failed attempt is an expired session", async () => {
      await signedInWithData();
      await failOnce();
      await act(async () => { await auth.signOut({ preserveLocalUserState: true }); });
      await login("u2");
      await AsyncStorage.setItem("@sifter_xp_v1", "u2-xp");
      await reject401("User not found");
      expect(auth.user).toBeNull();
      expect(await AsyncStorage.getItem("@sifter_xp_v1")).toBe("u2-xp");
    });

    it("is forgotten after sign-out and sign-in of the same user", async () => {
      await signedInWithData();
      await failOnce();
      await act(async () => { await auth.signOut({ preserveLocalUserState: true }); });
      await login("u1");
      await reject401("User not found");
      await keptLocal();
    });

    it("is forgotten when the delete dialog is closed or reopened (clearDeleteAttempt)", async () => {
      await signedInWithData();
      await failOnce();
      act(() => { auth.clearDeleteAttempt(); });
      await reject401("User not found");
      await keptLocal();
    });

    it("a device_mismatch 401 after a failed attempt is not read as a deletion", async () => {
      await signedInWithData();
      await failOnce();
      await reject401("device_mismatch");
      await keptLocal();
    });
  });

  it("a refreshUser still in flight cannot bring the profile back after sign-out", async () => {
    await signedInWithData();
    let release!: (p: unknown) => void;
    mockGetMe.mockImplementationOnce(() => new Promise((r) => { release = r; }));
    let refresh!: Promise<void>;
    await act(async () => { refresh = auth.refreshUser(); });
    await act(async () => { await auth.signOut(); });
    await act(async () => { release({ id: "u1" }); await refresh; await flush(); });
    expect(auth.user).toBeNull();
    expect(await AsyncStorage.getItem(PROFILE_KEY)).toBeNull();
  });
});

describe("web forced logout", () => {
  it("clears device data when another tab signs out in full", async () => {
    const handlers: Record<string, () => void> = {};
    const w = window as any;
    const g = globalThis as any;
    const hadDocument = "document" in g;
    const prevDocument = g.document;
    const prev = { wa: w.addEventListener, wr: w.removeEventListener };
    g.document = { addEventListener: jest.fn(), removeEventListener: jest.fn(), visibilityState: "visible" };
    w.addEventListener = (n: string, h: () => void) => { handlers[n] = h; };
    w.removeEventListener = jest.fn();
    try {
      await mount();
      await login("u1");
      await offlineWrite("/api/flags", "POST", { n: 1 });
      await markExplicitLogout(); // another tab signed out
      mockTokenValue = null;
      await act(async () => { handlers.pageshow(); });
      await waitFor(() => expect(auth.user).toBeNull());
      await waitFor(() => expect(OfflineQueue.pendingCount).toBe(0));
      expect(await AsyncStorage.getItem(PROFILE_KEY)).toBeNull();
    } finally {
      await act(async () => { cleanup(); }); // the signed-out watcher is mounted too: unmount before the stubs go
      w.addEventListener = prev.wa; w.removeEventListener = prev.wr;
      if (hadDocument) g.document = prevDocument; else delete g.document;
    }
  });
});

describe("web restore failures (match native)", () => {
  const apiError = (message: string, status: number) => Object.assign(new Error(message), { status });
  async function withCachedSession() {
    mockTokenValue = "stored-token";
    await AsyncStorage.setItem(PROFILE_KEY, JSON.stringify({ id: "u7", email: "u7@x.y" }));
    await AsyncStorage.setItem(DEVICE_OWNER_KEY, "u7");
    await AsyncStorage.setItem("@sifter_xp_v1", "u7-xp");
  }

  it("offline: keeps the token and shows the cached session", async () => {
    await withCachedSession();
    mockGetMe.mockRejectedValue(new TypeError("Failed to fetch"));
    await mount();
    await waitFor(() => expect(auth.user?.id).toBe("u7"));
    expect(mockTokenValue).toBe("stored-token");
    expect(mockCalls).not.toContain("clearToken");
    expect(await AsyncStorage.getItem("@sifter_xp_v1")).toBe("u7-xp");
  });

  it("a timeout is treated as offline too", async () => {
    await withCachedSession();
    mockGetMe.mockRejectedValue(new Error("The request took too long. Please try again."));
    await mount();
    await waitFor(() => expect(auth.user?.id).toBe("u7"));
    expect(mockTokenValue).toBe("stored-token");
  });

  it("a transient 5xx keeps the token and the stored data (no cached user, no sign-out)", async () => {
    await withCachedSession();
    mockGetMe.mockRejectedValue(apiError("Service unavailable", 503));
    await mount();
    expect(auth.user).toBeNull();
    expect(mockTokenValue).toBe("stored-token");
    expect(mockCalls).not.toContain("clearToken");
    expect(await AsyncStorage.getItem("@sifter_xp_v1")).toBe("u7-xp");
    expect(await AsyncStorage.getItem(DEVICE_OWNER_KEY)).toBe("u7");
  });

  it("a 401 on the token itself clears the token", async () => {
    await withCachedSession();
    mockGetMe.mockRejectedValue(apiError("Unauthorized", 401));
    await mount();
    expect(auth.user).toBeNull();
    expect(mockCalls).toContain("clearToken");
  });

  it("a 401 keeps the unsent writes and writes the preserve marker before the token is cleared", async () => {
    await withCachedSession();
    await offlineWrite("/api/flags", "POST", { n: 1 }).catch(() => undefined);
    await AsyncStorage.setItem("sifter_offline_queue", JSON.stringify([
      { id: "q1", ownerId: "u7", endpoint: "/api/flags", method: "POST", body: {}, priority: "normal", attempts: 0, maxAttempts: 5, createdAt: new Date().toISOString() },
    ]));
    const { hasPreserveLocalState } = jest.requireActual("../src/lib/logoutState");
    const { API } = jest.requireMock("../src/lib/api");
    let markerAtClear: boolean | null = null;
    API.clearToken.mockImplementationOnce(async () => {
      markerAtClear = await hasPreserveLocalState();
      mockTokenValue = null;
    });
    mockGetMe.mockRejectedValue(apiError("Unauthorized", 401));
    await mount();
    expect(auth.user).toBeNull();
    expect(markerAtClear).toBe(true);
    expect(await AsyncStorage.getItem(DEVICE_OWNER_KEY)).toBe("u7");
    expect(await AsyncStorage.getItem("@sifter_xp_v1")).toBe("u7-xp");
    expect(JSON.parse((await AsyncStorage.getItem("sifter_offline_queue")) ?? "[]")).toHaveLength(1);
  });

  it("a 401 does not clear a token another tab has already replaced", async () => {
    await withCachedSession();
    mockGetMe.mockImplementation(async () => {
      mockTokenValue = "fresh-token"; // another tab signed in while we waited
      throw apiError("Unauthorized", 401);
    });
    await mount();
    expect(mockCalls).not.toContain("clearToken");
    expect(mockTokenValue).toBe("fresh-token");
  });

  it("a 401 in a second tab leaves the first tab's unsent writes alone", async () => {
    const listeners: Record<string, ((e?: unknown) => void)[]> = {};
    const w = window as any;
    const g = globalThis as any;
    const hadDocument = "document" in g;
    const prevDocument = g.document;
    const prev = { wa: w.addEventListener, wr: w.removeEventListener };
    g.document = { addEventListener: jest.fn(), removeEventListener: jest.fn(), visibilityState: "visible" };
    w.addEventListener = (n: string, h: () => void) => { (listeners[n] ??= []).push(h); };
    w.removeEventListener = (n: string, h: () => void) => { listeners[n] = (listeners[n] ?? []).filter((x) => x !== h); };
    try {
      await mount(); // tab 1
      await login("u1");
      expect((await offlineWrite("/api/flags", "POST", { n: 1 })).queued).toBe(true);

      // Tab 2 opens after the token expired: its restore gets a 401.
      mockGetMe.mockRejectedValue(apiError("Unauthorized", 401));
      let auth2: any;
      function Probe2() { auth2 = useAuth(); return null; }
      render(<WebAuthProvider><Probe2 /></WebAuthProvider>);
      await waitFor(() => expect(auth2?.loading).toBe(false));
      expect(mockTokenValue).toBeNull();

      // Tab 1 now sees the token removal.
      await act(async () => { (listeners.storage ?? []).forEach((h) => h({ key: "sifter_auth_token_v2" })); });
      await waitFor(() => expect(auth.user).toBeNull());
      await act(async () => { await flush(); await flush(); });
      expect(OfflineQueue.pendingCount).toBe(1);
      expect(await AsyncStorage.getItem(DEVICE_OWNER_KEY)).toBe("u1");
      expect(JSON.parse((await AsyncStorage.getItem("sifter_offline_queue")) ?? "[]")[0].ownerId).toBe("u1");
    } finally {
      await act(async () => { cleanup(); }); // unmount both tabs while the listener stubs still exist
      w.addEventListener = prev.wa; w.removeEventListener = prev.wr;
      if (hadDocument) g.document = prevDocument; else delete g.document;
    }
  });

  it.each(["device_mismatch", "device_required"])("%s ends the session like an expired one: the learner's own work stays", async (message) => {
    await withCachedSession();
    mockGetMe.mockRejectedValue(apiError(message, 401));
    await mount();
    expect(auth.user).toBeNull();
    expect(mockCalls).toContain("clearToken");
    expect(await AsyncStorage.getItem("@sifter_xp_v1")).toBe("u7-xp");
    expect(await AsyncStorage.getItem(DEVICE_OWNER_KEY)).toBe("u7");
    expect(await AsyncStorage.getItem(PROFILE_KEY)).toBeNull();
  });

  it("signOut with preserveLocalUserState writes the preserve marker before the token is cleared", async () => {
    await mount();
    await login("u1");
    const { hasPreserveLocalState } = jest.requireActual("../src/lib/logoutState");
    const { API } = jest.requireMock("../src/lib/api");
    let markerAtClear: boolean | null = null;
    API.clearToken.mockImplementationOnce(async () => {
      markerAtClear = await hasPreserveLocalState();
      mockTokenValue = null;
    });
    await act(async () => { await auth.signOut({ preserveLocalUserState: true }); });
    expect(markerAtClear).toBe(true);
  });
});

describe("sign-in notice after a session ends without a sign-out", () => {
  const apiError = (message: string, status: number) => Object.assign(new Error(message), { status });
  const { peekSignInNotice, clearSignInNotice } = jest.requireActual("../src/lib/signInNotice");
  beforeEach(() => clearSignInNotice());

  it("a 401 on restore leaves a neutral session-ended notice", async () => {
    mockTokenValue = "stored-token";
    mockGetMe.mockRejectedValue(apiError("Unauthorized", 401));
    await mount();
    expect(peekSignInNotice()).toBe("session-ended");
  });
  it("a transient 5xx or being offline leaves no notice", async () => {
    mockTokenValue = "stored-token";
    mockGetMe.mockRejectedValue(apiError("Service unavailable", 503));
    await mount();
    expect(peekSignInNotice()).toBeNull();
  });
  it("deleteAccount 401 on the first attempt is session-ended", async () => {
    const { API } = jest.requireMock("../src/lib/api");
    await mount(); await login("u1");
    API.deleteMe.mockRejectedValueOnce(apiError("Unauthorized", 401));
    await act(async () => { await auth.deleteAccount().catch(() => {}); });
    expect(peekSignInNotice()).toBe("session-ended");
  });
  it("deleteAccount 401 after a failed attempt is the hedged maybe-deleted notice", async () => {
    const { API } = jest.requireMock("../src/lib/api");
    await mount(); await login("u1");
    API.deleteMe.mockRejectedValueOnce(new Error("The request took too long. Please try again."));
    await act(async () => { await auth.deleteAccount().catch(() => {}); });
    API.deleteMe.mockRejectedValueOnce(apiError("User not found", 401));
    await act(async () => { await auth.deleteAccount().catch(() => {}); });
    expect(peekSignInNotice()).toBe("maybe-deleted");
  });
  it("sign-in, sign-out and a successful deletion clear it, so it cannot reach someone else", async () => {
    const { setSignInNotice } = jest.requireActual("../src/lib/signInNotice");
    await mount();
    setSignInNotice("session-ended");
    await login("u2");
    expect(peekSignInNotice()).toBeNull();
    setSignInNotice("maybe-deleted");
    await act(async () => { await auth.signOut(); });
    expect(peekSignInNotice()).toBeNull();
    await login("u3");
    setSignInNotice("maybe-deleted");
    await act(async () => { await auth.deleteAccount(); });
    expect(peekSignInNotice()).toBeNull();
  });
});
