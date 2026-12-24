/**
 * The server refuses a DM or follow (403/404) after offlineWrite has already
 * returned { queued: true }. The queue publishes that refusal; the user sees
 * one short neutral toast (no hint about blocks/mutes) and the optimistic
 * change is rolled back or marked failed instead of looking sent.
 */
import React from "react";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { render, renderHook, act, waitFor } from "@testing-library/react-native";

import { OfflineQueue } from "../src/lib/offlineQueue";
import { useCommunity, useDMs } from "../src/hooks/useCommunity";
import { RefusalToasts, REFUSAL_TOAST_COALESCE_MS, REFUSAL_TOAST_DURATION_MS } from "../src/components/RefusalToasts";
import {
  REFUSAL_MESSAGES,
  _resetWriteRefusals,
  publishWriteRefusal,
  refusalKind,
  wasWriteRefused,
  watchWriteRefusal,
  writeWatcherCount,
  publishWriteSettled,
  subscribeWriteRefusals,
  MAX_WATCHERS,
  TERMINAL_TTL_MS,
  releaseAllWriteWatchers,
} from "../src/lib/writeRefusals";
import { showToast } from "../src/components/careerIntelligence/Toast";

jest.mock("../src/components/careerIntelligence/Toast", () => ({ showToast: jest.fn() }));
jest.mock("@react-native-community/netinfo", () => ({
  __esModule: true,
  default: {
    fetch: jest.fn().mockResolvedValue({ isConnected: true, isInternetReachable: true }),
    addEventListener: jest.fn(() => () => undefined),
  },
}));
jest.mock("../src/lib/sessionProfile", () => ({
  getSavedSessionProfile: jest.fn(async () => ({ id: "me" })),
}));
jest.mock("../src/lib/deviceId", () => ({
  getOrCreateDeviceId: jest.fn(async () => "device-123"),
}));
jest.mock("../src/lib/api", () => ({
  API_BASE: "http://api.test",
  API: { getToken: jest.fn(async () => "tok") },
}));
jest.mock("../src/lib/supabase", () => ({ supabase: null }));
jest.mock("expo-haptics", () => ({
  impactAsync: jest.fn(),
  notificationAsync: jest.fn(),
  ImpactFeedbackStyle: { Light: "light" },
  NotificationFeedbackType: { Success: "success" },
}));

const showToastMock = showToast as jest.Mock;
const fetchMock = jest.fn();
let writeStatus = 403;

const post = (id: string, authorId: string, isFollowing = false) => ({
  id,
  author: { id: authorId, name: authorId, avatar: "x", track: "t", isFollowing },
  content: id,
  reactions: {},
  comments: 0,
  quotes: 0,
  isBookmarked: false,
  hashtags: [],
  mentions: [],
  createdAt: "2026-01-01T00:00:00Z",
});

beforeEach(async () => {
  jest.clearAllMocks();
  _resetWriteRefusals();
  writeStatus = 403;
  fetchMock.mockReset();
  fetchMock.mockImplementation(async (url: string) => {
    if (String(url).includes("/api/community/feed")) {
      return { ok: true, json: async () => ({ posts: [post("p1", "other"), post("p2", "third")], has_more: false }) };
    }
    return { ok: false, status: writeStatus, headers: { get: () => null } };
  });
  (global as any).fetch = fetchMock;
  await AsyncStorage.clear();
  await OfflineQueue.clear();
});

describe("writeRefusals", () => {
  it("maps only the DM send and follow endpoints to a user-facing kind", () => {
    expect(refusalKind("/api/dms/send")).toBe("dm");
    expect(refusalKind("/api/dms/send?x=1")).toBe("dm");
    expect(refusalKind("/api/users/follow")).toBe("follow");
    expect(refusalKind("/api/users/follow-request")).toBe("follow");
    expect(refusalKind("/api/users/follow-request/respond")).toBeNull();
    expect(refusalKind("/api/users/block")).toBeNull();
    expect(refusalKind("/api/users/mute")).toBeNull();
  });

  it("uses neutral wording that does not say why", () => {
    for (const msg of Object.values(REFUSAL_MESSAGES)) {
      expect(msg).not.toMatch(/block|mute|follow(s|ed)? you|mutual|privacy|private/i);
    }
  });

  it("watchWriteRefusal fires once, also for a refusal that arrived first", () => {
    const cb = jest.fn();
    watchWriteRefusal("a", cb);
    publishWriteRefusal({ id: "b", endpoint: "/api/dms/send", status: 403 });
    expect(cb).not.toHaveBeenCalled();
    publishWriteRefusal({ id: "a", endpoint: "/api/dms/send", status: 403 });
    publishWriteRefusal({ id: "a", endpoint: "/api/dms/send", status: 403 });
    expect(cb).toHaveBeenCalledTimes(1);

    const late = jest.fn();
    expect(wasWriteRefused("b")).toBe(true);
    watchWriteRefusal("b", late);
    expect(late).toHaveBeenCalledTimes(1);
  });

  it("releases a watcher on settle, on cancel, and caps the number of watchers", () => {
    const refused = jest.fn();
    const settled = jest.fn();
    watchWriteRefusal("s", refused, settled);
    expect(writeWatcherCount()).toBe(1);
    publishWriteSettled("s");
    publishWriteSettled("s");
    expect(settled).toHaveBeenCalledTimes(1);
    expect(refused).not.toHaveBeenCalled();
    expect(writeWatcherCount()).toBe(0);

    const cancel = watchWriteRefusal("c", refused);
    cancel();
    cancel();
    expect(writeWatcherCount()).toBe(0);

    for (let i = 0; i < MAX_WATCHERS + 25; i++) watchWriteRefusal(`w${i}`, refused);
    expect(writeWatcherCount()).toBe(MAX_WATCHERS);
  });
});

describe("watchers removed without a settle are told they were dropped", () => {
  it("the cap evicts the oldest watcher with onSettled('released'), not a failure", () => {
    const evicted = jest.fn();
    watchWriteRefusal("first", jest.fn(), evicted);
    for (let i = 0; i < MAX_WATCHERS; i++) watchWriteRefusal(`w${i}`, jest.fn());
    expect(evicted).toHaveBeenCalledTimes(1);
    expect(evicted).toHaveBeenCalledWith("released");
    expect(writeWatcherCount()).toBe(MAX_WATCHERS);
  });

  it("a watcher past its TTL is told 'released' when a new one is added", () => {
    const now = jest.spyOn(Date, "now");
    now.mockReturnValue(1_000_000);
    const old = jest.fn();
    watchWriteRefusal("old", jest.fn(), old);
    now.mockReturnValue(1_000_000 + 8 * 24 * 60 * 60 * 1000);
    watchWriteRefusal("new", jest.fn());
    expect(old).toHaveBeenCalledWith("released");
    expect(writeWatcherCount()).toBe(1);
    now.mockRestore();
  });

  it("publishWriteSettled passes the outcome, defaulting to accepted", () => {
    const a = jest.fn();
    const b = jest.fn();
    watchWriteRefusal("a", jest.fn(), a);
    watchWriteRefusal("b", jest.fn(), b);
    publishWriteSettled("a");
    publishWriteSettled("b", "dropped");
    expect(a).toHaveBeenCalledWith("accepted");
    expect(b).toHaveBeenCalledWith("dropped");
  });
});

describe("RefusalToasts", () => {
  it("shows the neutral toast for a refused DM and a refused follow", () => {
    render(<RefusalToasts />);
    publishWriteRefusal({ id: "1", endpoint: "/api/dms/send", status: 403 });
    publishWriteRefusal({ id: "2", endpoint: "/api/users/follow", status: 404 });
    expect(showToastMock).toHaveBeenNthCalledWith(1, REFUSAL_MESSAGES.dm, "warning", REFUSAL_TOAST_DURATION_MS);
    expect(showToastMock).toHaveBeenNthCalledWith(2, REFUSAL_MESSAGES.follow, "warning", REFUSAL_TOAST_DURATION_MS);
  });

  it("coalesces a burst of same-kind refusals into one toast, then shows again later", () => {
    const now = jest.spyOn(Date, "now");
    now.mockReturnValue(1_000_000);
    render(<RefusalToasts />);
    publishWriteRefusal({ id: "a", endpoint: "/api/users/follow", status: 403 });
    publishWriteRefusal({ id: "b", endpoint: "/api/users/follow", status: 403 });
    expect(showToastMock).toHaveBeenCalledTimes(1);
    now.mockReturnValue(1_000_000 + REFUSAL_TOAST_COALESCE_MS + 1);
    publishWriteRefusal({ id: "c", endpoint: "/api/users/follow", status: 403 });
    expect(showToastMock).toHaveBeenCalledTimes(2);
    now.mockRestore();
  });

  it("stays silent for other refused writes and after unmount", () => {
    const { unmount } = render(<RefusalToasts />);
    publishWriteRefusal({ id: "3", endpoint: "/api/users/block", status: 403 });
    expect(showToastMock).not.toHaveBeenCalled();
    unmount();
    publishWriteRefusal({ id: "4", endpoint: "/api/dms/send", status: 403 });
    expect(showToastMock).not.toHaveBeenCalled();
  });
});

describe("queue drain publishes refusals", () => {
  it.each([403, 404])("a %i on /api/dms/send toasts once and drops the item", async (status) => {
    writeStatus = status;
    render(<RefusalToasts />);
    const { result } = renderHook(() => useDMs("me"));
    await act(async () => { await result.current.sendMessage("them", "hello"); });
    await act(async () => { await OfflineQueue.sync(); });
    expect(OfflineQueue.pendingCount).toBe(0);
    expect(showToastMock).toHaveBeenCalledTimes(1);
    expect(showToastMock).toHaveBeenCalledWith(REFUSAL_MESSAGES.dm, "warning", REFUSAL_TOAST_DURATION_MS);
    await waitFor(() => expect(result.current.failedMessages).toHaveLength(1));
    expect(result.current.failedMessages[0]).toMatchObject({ recipientId: "them", content: "hello" });
    act(() => result.current.dismissFailedMessage(result.current.failedMessages[0].queueId));
    expect(result.current.failedMessages).toHaveLength(0);
  });

  it("an accepted DM is not marked failed and shows no toast", async () => {
    fetchMock.mockImplementation(async () => ({ ok: true, status: 200, json: async () => ({}) }));
    render(<RefusalToasts />);
    const { result } = renderHook(() => useDMs("me"));
    await act(async () => { await result.current.sendMessage("them", "hello"); });
    await act(async () => { await OfflineQueue.sync(); });
    expect(showToastMock).not.toHaveBeenCalled();
    expect(result.current.failedMessages).toHaveLength(0);
  });

  it("rate limiting (429) is retried, not reported as a refusal", async () => {
    writeStatus = 429;
    render(<RefusalToasts />);
    const { result } = renderHook(() => useDMs("me"));
    await act(async () => { await result.current.sendMessage("them", "hello"); });
    await act(async () => { await OfflineQueue.sync(); });
    expect(OfflineQueue.pendingCount).toBe(1);
    expect(showToastMock).not.toHaveBeenCalled();
    expect(result.current.failedMessages).toHaveLength(0);
  });
});

describe("watcher cleanup", () => {
  it("is released after an accepted write", async () => {
    fetchMock.mockImplementation(async () => ({ ok: true, status: 200, json: async () => ({}) }));
    const { result } = renderHook(() => useDMs("me"));
    (require("@react-native-community/netinfo").default.fetch as jest.Mock).mockResolvedValueOnce({ isConnected: false });
    await act(async () => { await result.current.sendMessage("them", "hello"); });
    expect(writeWatcherCount()).toBe(1);
    await act(async () => { await OfflineQueue.sync(); });
    expect(writeWatcherCount()).toBe(0);
  });

  it("is released when the hook unmounts", async () => {
    const { result, unmount } = renderHook(() => useDMs("me"));
    (require("@react-native-community/netinfo").default.fetch as jest.Mock).mockResolvedValueOnce({ isConnected: false });
    await act(async () => { await result.current.sendMessage("them", "hello"); });
    expect(writeWatcherCount()).toBe(1);
    unmount();
    expect(writeWatcherCount()).toBe(0);
  });

  it("is released on sign-out (queue clear)", async () => {
    const { result } = renderHook(() => useDMs("me"));
    (require("@react-native-community/netinfo").default.fetch as jest.Mock).mockResolvedValueOnce({ isConnected: false });
    await act(async () => { await result.current.sendMessage("them", "hello"); });
    expect(writeWatcherCount()).toBe(1);
    await act(async () => { await OfflineQueue.clear(); });
    expect(writeWatcherCount()).toBe(0);
  });
});

describe("account switch and sign-out", () => {
  it("does not show the previous user's failed message to the next user", async () => {
    const hook = renderHook(({ id }: { id: string }) => useDMs(id), { initialProps: { id: "me" } });
    await act(async () => { await hook.result.current.sendMessage("them", "secret draft"); });
    await act(async () => { await OfflineQueue.sync(); });
    await waitFor(() => expect(hook.result.current.failedMessages).toHaveLength(1));
    hook.rerender({ id: "someone-else" });
    expect(hook.result.current.failedMessages).toHaveLength(0);
    hook.rerender({ id: "me" });
    expect(hook.result.current.failedMessages).toHaveLength(0);
  });

  it("ignores a refusal that arrives after the owner changed", async () => {
    const hook = renderHook(({ id }: { id: string }) => useDMs(id), { initialProps: { id: "me" } });
    (require("@react-native-community/netinfo").default.fetch as jest.Mock).mockResolvedValueOnce({ isConnected: false });
    await act(async () => { await hook.result.current.sendMessage("them", "hi"); });
    const queued = (OfflineQueue as any).queue[0];
    expect(queued).toBeDefined();
    hook.rerender({ id: "other-user" });
    // A late refusal for the old account's item.
    act(() => publishWriteRefusal({ id: queued.id, endpoint: "/api/dms/send", status: 403 }));
    expect(hook.result.current.failedMessages).toHaveLength(0);
  });

  it("does not publish a refusal that lands once someone else is signed in", async () => {
    const { getSavedSessionProfile } = require("../src/lib/sessionProfile");
    render(<RefusalToasts />);
    const { result } = renderHook(() => useDMs("me"));
    (require("@react-native-community/netinfo").default.fetch as jest.Mock).mockResolvedValueOnce({ isConnected: false });
    await act(async () => { await result.current.sendMessage("them", "hello"); });
    fetchMock.mockImplementation(async () => {
      getSavedSessionProfile.mockResolvedValue({ id: "other-user" });
      return { ok: false, status: 403, headers: { get: () => null } };
    });
    try {
      await act(async () => { await OfflineQueue.sync(); });
    } finally {
      getSavedSessionProfile.mockResolvedValue({ id: "me" });
    }
    expect(OfflineQueue.pendingCount).toBe(0);
    expect(showToastMock).not.toHaveBeenCalled();
    expect(writeWatcherCount()).toBe(0);
  });

  it("does not publish a refusal that lands after sign-out", async () => {
    const seen = jest.fn();
    render(<RefusalToasts />);
    const { result } = renderHook(() => useDMs("me"));
    const nf = require("@react-native-community/netinfo").default.fetch as jest.Mock;
    nf.mockResolvedValueOnce({ isConnected: false });
    await act(async () => { await result.current.sendMessage("them", "hello"); });
    const unsub = subscribeWriteRefusals(seen);
    // Sign out while the 403 is being handled: clear() runs during the queue
    // save that follows it, so the epoch has moved on before publishing.
    const q = OfflineQueue as any;
    const orig = q._saveQueue.bind(q);
    let cleared: Promise<void> | undefined;
    const spy = jest.spyOn(q, "_saveQueue").mockImplementation((epoch?: any) => {
      cleared ??= OfflineQueue.clear();
      return orig(epoch);
    });
    try {
      await act(async () => { await OfflineQueue.sync(); });
      await act(async () => { await cleared; });
    } finally {
      spy.mockRestore();
      unsub();
    }
    expect(cleared).toBeDefined();
    expect(seen).not.toHaveBeenCalled();
    expect(showToastMock).not.toHaveBeenCalled();
    expect(result.current.failedMessages).toHaveLength(0);
  });
});

describe("followUser optimistic state", () => {
  const isFollowing = (r: any, id: string) => r.current.feed.posts.find((p: any) => p.id === id).author.isFollowing;

  async function loaded() {
    const hook = renderHook(() => useCommunity("me", "track"));
    await waitFor(() => expect(hook.result.current.feed.posts.length).toBe(2));
    return hook;
  }

  it("shows following while queued, then rolls back and toasts when refused", async () => {
    render(<RefusalToasts />);
    const { result } = await loaded();
    // Keep the write queued first: offline-style hold by not draining yet.
    (require("@react-native-community/netinfo").default.fetch as jest.Mock).mockResolvedValueOnce({ isConnected: false });
    await act(async () => { await result.current.followUser("other", false); });
    expect(isFollowing(result, "p1")).toBe(true);
    expect(isFollowing(result, "p2")).toBe(false);
    await act(async () => { await OfflineQueue.sync(); });
    await waitFor(() => expect(isFollowing(result, "p1")).toBe(false));
    expect(showToastMock).toHaveBeenCalledWith(REFUSAL_MESSAGES.follow, "warning", REFUSAL_TOAST_DURATION_MS);
  });

  it("keeps following when the server accepts", async () => {
    fetchMock.mockImplementation(async (url: string) =>
      String(url).includes("/api/community/feed")
        ? { ok: true, json: async () => ({ posts: [post("p1", "other"), post("p2", "third")], has_more: false }) }
        : { ok: true, status: 200, json: async () => ({}) },
    );
    const { result } = await loaded();
    await act(async () => { await result.current.followUser("other", false); });
    await act(async () => { await OfflineQueue.sync(); });
    expect(isFollowing(result, "p1")).toBe(true);
    expect(showToastMock).not.toHaveBeenCalled();
  });

  it("double follow, both refused: ends not following with one toast", async () => {
    render(<RefusalToasts />);
    const { result } = await loaded();
    (require("@react-native-community/netinfo").default.fetch as jest.Mock).mockResolvedValue({ isConnected: false });
    await act(async () => {
      await result.current.followUser("other", false);
      await result.current.followUser("other", false);
    });
    expect(isFollowing(result, "p1")).toBe(true);
    (require("@react-native-community/netinfo").default.fetch as jest.Mock).mockResolvedValue({ isConnected: true, isInternetReachable: true });
    await act(async () => { await OfflineQueue.sync(); });
    await waitFor(() => expect(isFollowing(result, "p1")).toBe(false));
    expect(showToastMock).toHaveBeenCalledTimes(1);
    expect(writeWatcherCount()).toBe(0);
  });

  it("double follow, first refused and second accepted: stays following", async () => {
    render(<RefusalToasts />);
    const { result } = await loaded();
    const nf = require("@react-native-community/netinfo").default.fetch as jest.Mock;
    nf.mockResolvedValue({ isConnected: false });
    await act(async () => {
      await result.current.followUser("other", false);
      await result.current.followUser("other", false);
    });
    nf.mockResolvedValue({ isConnected: true, isInternetReachable: true });
    let n = 0;
    fetchMock.mockImplementation(async () =>
      ++n === 1 ? { ok: false, status: 403, headers: { get: () => null } } : { ok: true, status: 200, json: async () => ({}) });
    await act(async () => { await OfflineQueue.sync(); });
    expect(isFollowing(result, "p1")).toBe(true);
    expect(writeWatcherCount()).toBe(0);
  });

  it("does not overwrite a feed the server refreshed after the optimistic follow", async () => {
    const { result } = await loaded();
    (require("@react-native-community/netinfo").default.fetch as jest.Mock).mockResolvedValueOnce({ isConnected: false });
    await act(async () => { await result.current.followUser("other", false); });
    // Server-driven refresh says the user IS following.
    fetchMock.mockImplementation(async (url: string) =>
      String(url).includes("/api/community/feed")
        ? { ok: true, json: async () => ({ posts: [post("p1", "other", true), post("p2", "third")], has_more: false }) }
        : { ok: false, status: 403, headers: { get: () => null } });
    await act(async () => { await result.current.refresh(); });
    await act(async () => { await OfflineQueue.sync(); });
    expect(isFollowing(result, "p1")).toBe(true);
  });

  it("does not mark a private-account follow request as following", async () => {
    const { result } = await loaded();
    await act(async () => { await result.current.followUser("other", true); });
    expect(isFollowing(result, "p1")).toBe(false);
  });

  describe("rollback when the queue drops the write instead of the server accepting it", () => {
    const nf = () => require("@react-native-community/netinfo").default.fetch as jest.Mock;

    it("rolls back a follow refused after the feed was paged (load-more)", async () => {
      let feedCalls = 0;
      fetchMock.mockImplementation(async (url: string) => {
        if (String(url).includes("/api/community/feed")) {
          // First page, then every later call is the next page (load-more).
          return ++feedCalls > 1
            ? { ok: true, json: async () => ({ posts: [post("p3", "fourth")], has_more: false }) }
            : { ok: true, json: async () => ({ posts: [post("p1", "other"), post("p2", "third")], has_more: true, next_cursor: "c1" }) };
        }
        return { ok: false, status: 403, headers: { get: () => null } };
      });
      render(<RefusalToasts />);
      const { result } = await loaded();
      nf().mockResolvedValueOnce({ isConnected: false });
      await act(async () => { await result.current.followUser("other", false); });
      expect(isFollowing(result, "p1")).toBe(true);
      await act(async () => { result.current.loadMore(); });
      await waitFor(() => expect(result.current.feed.posts.length).toBe(3));
      expect(isFollowing(result, "p1")).toBe(true);
      await act(async () => { await OfflineQueue.sync(); });
      await waitFor(() => expect(isFollowing(result, "p1")).toBe(false));
      expect(showToastMock).toHaveBeenCalledTimes(1);
    });

    it.each([500, 401])("a follow given up after %i is rolled back with no toast", async (status) => {
      render(<RefusalToasts />);
      const { result } = await loaded();
      nf().mockResolvedValueOnce({ isConnected: false });
      await act(async () => { await result.current.followUser("other", false); });
      expect(isFollowing(result, "p1")).toBe(true);
      const q = (OfflineQueue as any).queue;
      q[0].attempts = q[0].maxAttempts - 1;
      writeStatus = status;
      await act(async () => { await OfflineQueue.sync(); });
      expect(OfflineQueue.pendingCount).toBe(0);
      await waitFor(() => expect(isFollowing(result, "p1")).toBe(false));
      expect(showToastMock).not.toHaveBeenCalled();
      expect(writeWatcherCount()).toBe(0);
    });

    it.each([500, 401])("first follow refused, second dropped after %i: ends not following", async (status) => {
      render(<RefusalToasts />);
      const { result } = await loaded();
      nf().mockResolvedValue({ isConnected: false });
      await act(async () => {
        await result.current.followUser("other", false);
        await result.current.followUser("other", false);
      });
      expect(isFollowing(result, "p1")).toBe(true);
      const q = (OfflineQueue as any).queue;
      expect(q).toHaveLength(2);
      q[1].attempts = q[1].maxAttempts - 1;
      nf().mockResolvedValue({ isConnected: true, isInternetReachable: true });
      let n = 0;
      fetchMock.mockImplementation(async () => ({
        ok: false,
        status: ++n === 1 ? 403 : status,
        headers: { get: () => null },
      }));
      await act(async () => { await OfflineQueue.sync(); });
      expect(OfflineQueue.pendingCount).toBe(0);
      await waitFor(() => expect(isFollowing(result, "p1")).toBe(false));
      // Only the 403 refusal toasts; the dropped write is silent.
      expect(showToastMock).toHaveBeenCalledTimes(1);
      expect(writeWatcherCount()).toBe(0);
    });

    it("a follow dropped with its account (dropOwner) is rolled back and released", async () => {
      const { result } = await loaded();
      nf().mockResolvedValueOnce({ isConnected: false });
      await act(async () => { await result.current.followUser("other", false); });
      expect(writeWatcherCount()).toBe(1);
      await act(async () => { await OfflineQueue.dropOwner("me"); });
      await waitFor(() => expect(isFollowing(result, "p1")).toBe(false));
      expect(writeWatcherCount()).toBe(0);
    });

    it("a DM dropped after give-up is marked not sent, without a toast", async () => {
      render(<RefusalToasts />);
      const { result } = renderHook(() => useDMs("me"));
      nf().mockResolvedValueOnce({ isConnected: false });
      await act(async () => { await result.current.sendMessage("them", "hello"); });
      const q = (OfflineQueue as any).queue;
      q[0].attempts = q[0].maxAttempts - 1;
      writeStatus = 500;
      await act(async () => { await OfflineQueue.sync(); });
      await waitFor(() => expect(result.current.failedMessages).toHaveLength(1));
      expect(showToastMock).not.toHaveBeenCalled();
    });
  });
});

describe("follow-up fixes to refused-write handling", () => {
  const nf = () => require("@react-native-community/netinfo").default.fetch as jest.Mock;
  const isFollowing = (r: any, id: string) => r.current.feed.posts.find((p: any) => p.id === id).author.isFollowing;
  const refusedFeed = () =>
    fetchMock.mockImplementation(async (url: string) =>
      String(url).includes("/api/community/feed")
        ? { ok: true, json: async () => ({ posts: [post("p1", "other"), post("p2", "third")], has_more: false }) }
        : { ok: false, status: 403, headers: { get: () => null } });
  async function loadedCommunity() {
    const hook = renderHook(() => useCommunity("me", "track"));
    await waitFor(() => expect(hook.result.current.feed.posts.length).toBe(2));
    return hook;
  }
  /** Hold the queue's persistence so offlineWrite stays pending until released. */
  function holdPersistence() {
    let release!: () => void;
    const gate = new Promise<void>(r => { release = r; });
    // setItem is already a jest mock: swap its implementation, then put it back.
    const mock = AsyncStorage.setItem as unknown as jest.Mock;
    const prev = mock.getMockImplementation()!;
    mock.mockImplementation(async (k: string, v: string) => {
      await gate;
      return prev(k, v);
    });
    return { release, restore: () => { mock.mockImplementation(prev); } };
  }

  describe("1. a refresh between two follows does not suppress the later rollback", () => {
    it("follow, refresh, follow, both refused: ends not following", async () => {
      refusedFeed();
      render(<RefusalToasts />);
      const { result } = await loadedCommunity();
      nf().mockResolvedValue({ isConnected: false });
      await act(async () => { await result.current.followUser("other", false); });
      await act(async () => { await result.current.refresh(); });
      // The refreshed feed is server-driven: not following.
      expect(isFollowing(result, "p1")).toBe(false);
      await act(async () => { await result.current.followUser("other", false); });
      expect(isFollowing(result, "p1")).toBe(true);
      nf().mockResolvedValue({ isConnected: true, isInternetReachable: true });
      await act(async () => { await OfflineQueue.sync(); });
      await waitFor(() => expect(isFollowing(result, "p1")).toBe(false));
      expect(writeWatcherCount()).toBe(0);
    });

    it("follow, refresh, follow: an earlier accepted follow still keeps it following", async () => {
      refusedFeed();
      const { result } = await loadedCommunity();
      nf().mockResolvedValue({ isConnected: false });
      await act(async () => { await result.current.followUser("other", false); });
      await act(async () => { await result.current.refresh(); });
      await act(async () => { await result.current.followUser("other", false); });
      nf().mockResolvedValue({ isConnected: true, isInternetReachable: true });
      let n = 0;
      fetchMock.mockImplementation(async (url: string) =>
        String(url).includes("/api/community/feed")
          ? { ok: true, json: async () => ({ posts: [post("p1", "other"), post("p2", "third")], has_more: false }) }
          : ++n === 1 ? { ok: true, status: 200, json: async () => ({}) } : { ok: false, status: 403, headers: { get: () => null } });
      await act(async () => { await OfflineQueue.sync(); });
      expect(isFollowing(result, "p1")).toBe(true);
    });

    it("a refresh after the last follow still lets the server's value win", async () => {
      refusedFeed();
      const { result } = await loadedCommunity();
      nf().mockResolvedValue({ isConnected: false });
      await act(async () => { await result.current.followUser("other", false); });
      await act(async () => { await result.current.followUser("other", false); });
      fetchMock.mockImplementation(async (url: string) =>
        String(url).includes("/api/community/feed")
          ? { ok: true, json: async () => ({ posts: [post("p1", "other", true), post("p2", "third")], has_more: false }) }
          : { ok: false, status: 403, headers: { get: () => null } });
      await act(async () => { await result.current.refresh(); });
      nf().mockResolvedValue({ isConnected: true, isInternetReachable: true });
      await act(async () => { await OfflineQueue.sync(); });
      expect(isFollowing(result, "p1")).toBe(true);
    });
  });

  describe("2. unmount while offlineWrite awaits persistence", () => {
    it("followUser registers no watcher after unmount", async () => {
      const { result, unmount } = await loadedCommunity();
      nf().mockResolvedValue({ isConnected: false });
      const hold = holdPersistence();
      let p!: Promise<void>;
      act(() => { p = result.current.followUser("other", false); });
      unmount();
      hold.release();
      await act(async () => { await p; });
      hold.restore();
      expect(writeWatcherCount()).toBe(0);
    });

    it("sendMessage keeps no watcher (or message text) after unmount", async () => {
      const { result, unmount } = renderHook(() => useDMs("me"));
      nf().mockResolvedValue({ isConnected: false });
      const hold = holdPersistence();
      let p!: Promise<void>;
      act(() => { p = result.current.sendMessage("them", "secret text"); });
      unmount();
      hold.release();
      await act(async () => { await p; });
      hold.restore();
      expect(writeWatcherCount()).toBe(0);
    });
  });

  describe("3. eviction is not reported as a failure", () => {
    it("a queued DM whose watcher is evicted by the cap is not marked failed", async () => {
      const { result } = renderHook(() => useDMs("me"));
      nf().mockResolvedValue({ isConnected: false });
      await act(async () => { await result.current.sendMessage("them", "hello"); });
      act(() => { for (let i = 0; i < MAX_WATCHERS; i++) watchWriteRefusal(`w${i}`, jest.fn()); });
      expect(result.current.failedMessages).toHaveLength(0);
      expect(OfflineQueue.pendingCount).toBe(1);
    });

    it("a queued follow whose watcher is evicted by the cap stays following", async () => {
      refusedFeed();
      const { result } = await loadedCommunity();
      nf().mockResolvedValue({ isConnected: false });
      await act(async () => { await result.current.followUser("other", false); });
      act(() => { for (let i = 0; i < MAX_WATCHERS; i++) watchWriteRefusal(`w${i}`, jest.fn()); });
      expect(isFollowing(result, "p1")).toBe(true);
    });
  });

  describe("4. an outcome published before the watcher registers is not lost", () => {
    it("a 'dropped' outcome is delivered to a watcher registered afterwards", () => {
      publishWriteSettled("early", "dropped");
      const settled = jest.fn();
      watchWriteRefusal("early", jest.fn(), settled);
      expect(settled).toHaveBeenCalledWith("dropped");
      expect(writeWatcherCount()).toBe(0);
    });

    it("an 'accepted' outcome is delivered too, and a retained outcome expires", () => {
      const now = jest.spyOn(Date, "now");
      now.mockReturnValue(5_000_000);
      publishWriteSettled("a", "accepted");
      publishWriteSettled("b", "accepted");
      const first = jest.fn();
      watchWriteRefusal("a", jest.fn(), first);
      expect(first).toHaveBeenCalledWith("accepted");
      now.mockReturnValue(5_000_000 + TERMINAL_TTL_MS + 1);
      const late = jest.fn();
      watchWriteRefusal("b", jest.fn(), late);
      expect(late).not.toHaveBeenCalled();
      expect(writeWatcherCount()).toBe(1);
      now.mockRestore();
    });

    it("retained outcomes are cleared on sign-out", () => {
      publishWriteSettled("x", "dropped");
      releaseAllWriteWatchers();
      const settled = jest.fn();
      watchWriteRefusal("x", jest.fn(), settled);
      expect(settled).not.toHaveBeenCalled();
    });

    it("a follow that is its own capacity victim is rolled back and leaks no watcher", async () => {
      refusedFeed();
      const { result } = await loadedCommunity();
      nf().mockResolvedValue({ isConnected: false });
      await (OfflineQueue as any)._ensureLoaded();
      // A full queue whose items are all newer than the next write.
      (OfflineQueue as any).queue = Array.from({ length: 2000 }, (_, i) => ({
        id: `seed${i}`, endpoint: "/api/posts/bookmark", method: "POST", body: {}, priority: "normal",
        createdAt: "2099-01-01T00:00:00.000Z", attempts: 0, ownerId: "me", maxAttempts: 5,
      }));
      await act(async () => { await result.current.followUser("other", false); });
      expect(isFollowing(result, "p1")).toBe(false);
      expect(writeWatcherCount()).toBe(0);
    });
  });
});

describe("terminal outcome retention is bounded", () => {
  it("replays recent outcomes but not ones past the 100-entry cap", () => {
    const now = jest.spyOn(Date, "now");
    now.mockReturnValue(9_000_000); // clock fixed: only the cap can evict
    for (let i = 0; i <= 100; i++) publishWriteSettled(`t${i}`, "accepted");
    const oldest = jest.fn();
    const newest = jest.fn();
    watchWriteRefusal("t0", jest.fn(), oldest);
    watchWriteRefusal("t100", jest.fn(), newest);
    expect(oldest).not.toHaveBeenCalled();
    expect(newest).toHaveBeenCalledWith("accepted");
    now.mockRestore();
  });
});

describe("a released later follow does not roll back to the refused base", () => {
  it("#1 refused, #2 evicted without a verdict: stays as is, no rollback", async () => {
    const nf = require("@react-native-community/netinfo").default.fetch as jest.Mock;
    const { result } = renderHook(() => useCommunity("me", "track"));
    await waitFor(() => expect(result.current.feed.posts.length).toBe(2));
    const flag = () => result.current.feed.posts.find((p: any) => p.id === "p1")!.author.isFollowing;
    nf.mockResolvedValue({ isConnected: false });
    await act(async () => {
      await result.current.followUser("other", false);
      await result.current.followUser("other", false);
    });
    const ids = (OfflineQueue as any).queue.map((i: any) => i.id);
    expect(ids).toHaveLength(2);
    // #1 is refused while #2 is still pending ...
    act(() => publishWriteRefusal({ id: ids[0], endpoint: "/api/users/follow", status: 403 }));
    expect(flag()).toBe(true);
    // ... then #2's watcher is evicted by the cap (no verdict).
    act(() => { for (let i = 0; i < MAX_WATCHERS; i++) watchWriteRefusal(`w${i}`, jest.fn()); });
    expect(flag()).toBe(true);
    // A later acceptance has nobody left to tell, and the state stays following.
    act(() => publishWriteSettled(ids[1], "accepted"));
    expect(flag()).toBe(true);
  });
});

describe("feed pagination", () => {
  const page = (ids: string[], next: string | null) => ({
    ok: true,
    json: async () => ({ posts: ids.map(i => post(i, `u${i}`)), next_cursor: next, has_more: next !== null }),
  });
  const cursors = () =>
    fetchMock.mock.calls
      .map(c => String(c[0]))
      .filter(u => u.includes("/api/community/feed"))
      .map(u => new URL(u).searchParams.get("cursor"));
  const ids = (r: any) => r.current.feed.posts.map((p: any) => p.id);

  it("each load-more uses the latest cursor and appends without duplicates", async () => {
    const pages: Record<string, any> = {
      "": page(["a1", "a2"], "c1"),
      c1: page(["b1", "b2"], "c2"),
      c2: page(["c1"], null),
    };
    fetchMock.mockImplementation(async (url: string) => pages[new URL(String(url)).searchParams.get("cursor") ?? ""]);
    const { result } = renderHook(() => useCommunity("me", "track"));
    await waitFor(() => expect(ids(result)).toEqual(["a1", "a2"]));
    await act(async () => { result.current.loadMore(); });
    await waitFor(() => expect(ids(result)).toEqual(["a1", "a2", "b1", "b2"]));
    await act(async () => { result.current.loadMore(); });
    await waitFor(() => expect(ids(result)).toEqual(["a1", "a2", "b1", "b2", "c1"]));
    expect(cursors()).toEqual([null, "c1", "c2"]);
    expect(new Set(ids(result)).size).toBe(5);
  });

  it("two loadMore calls in the same tick make one request and add no duplicate", async () => {
    const pages: Record<string, any> = {
      "": page(["a1"], "c1"),
      c1: page(["b1"], null),
    };
    fetchMock.mockImplementation(async (url: string) => pages[new URL(String(url)).searchParams.get("cursor") ?? ""]);
    const { result } = renderHook(() => useCommunity("me", "track"));
    await waitFor(() => expect(ids(result)).toEqual(["a1"]));
    await act(async () => { result.current.loadMore(); result.current.loadMore(); });
    await waitFor(() => expect(ids(result)).toEqual(["a1", "b1"]));
    expect(cursors()).toEqual([null, "c1"]);
  });

  it("a page already in the feed is not appended twice", async () => {
    const pages: Record<string, any> = {
      "": page(["a1", "a2"], "c1"),
      c1: page(["a2", "b1"], null),
    };
    fetchMock.mockImplementation(async (url: string) => pages[new URL(String(url)).searchParams.get("cursor") ?? ""]);
    const { result } = renderHook(() => useCommunity("me", "track"));
    await waitFor(() => expect(ids(result)).toEqual(["a1", "a2"]));
    await act(async () => { result.current.loadMore(); });
    await waitFor(() => expect(ids(result)).toEqual(["a1", "a2", "b1"]));
  });

  it("a load-more still in flight when a refresh lands is dropped", async () => {
    let releaseStale!: () => void;
    const stale = new Promise<void>(r => { releaseStale = r; });
    let refreshing = false; // flipped once the initial load is on screen
    fetchMock.mockImplementation(async (url: string) => {
      const c = new URL(String(url)).searchParams.get("cursor");
      if (c === "c1") { await stale; return page(["old1", "old2"], "stale-next"); }
      return !refreshing ? page(["a1"], "c1") : page(["n1", "n2"], "fresh-next");
    });
    const { result } = renderHook(() => useCommunity("me", "track"));
    await waitFor(() => expect(ids(result)).toEqual(["a1"]));
    await act(async () => { result.current.loadMore(); });       // in flight, held
    refreshing = true;
    await act(async () => { await result.current.refresh(); });  // replaces the feed
    expect(ids(result)).toEqual(["n1", "n2"]);
    await act(async () => { releaseStale(); await stale; });
    await act(async () => { await Promise.resolve(); });
    expect(ids(result)).toEqual(["n1", "n2"]);
    expect(result.current.feed.cursor).toBe("fresh-next");
    expect(result.current.feed.loading).toBe(false);
  });
});

describe("load-more guard: error paths and generations", () => {
  const page = (ids: string[], next: string | null) => ({
    ok: true,
    json: async () => ({ posts: ids.map(i => post(i, `u${i}`)), next_cursor: next, has_more: next !== null }),
  });
  const feedUrls = () => fetchMock.mock.calls.map(c => String(c[0])).filter(u => u.includes("/api/community/feed"));
  const cursors = () => feedUrls().map(u => new URL(u).searchParams.get("cursor"));
  const ids = (r: any) => r.current.feed.posts.map((p: any) => p.id);
  const cur = (url: string) => new URL(String(url)).searchParams.get("cursor");

  it("a rejected load-more does not block the next one", async () => {
    let calls = 0;
    fetchMock.mockImplementation(async (url: string) => {
      if (cur(url) === null) return page(["a1"], "c1");
      if (++calls === 1) throw new Error("network");
      return page(["b1"], null);
    });
    const { result } = renderHook(() => useCommunity("me", "track"));
    await waitFor(() => expect(ids(result)).toEqual(["a1"]));
    await act(async () => { result.current.loadMore(); });
    await waitFor(() => expect(result.current.feed.loading).toBe(false));
    expect(ids(result)).toEqual(["a1"]);
    await act(async () => { result.current.loadMore(); });
    await waitFor(() => expect(ids(result)).toEqual(["a1", "b1"]));
    expect(cursors()).toEqual([null, "c1", "c1"]);
  });

  it("a non-ok load-more does not block the next one", async () => {
    let calls = 0;
    fetchMock.mockImplementation(async (url: string) => {
      if (cur(url) === null) return page(["a1"], "c1");
      if (++calls === 1) return { ok: false, status: 500, json: async () => ({}) };
      return page(["b1"], null);
    });
    const { result } = renderHook(() => useCommunity("me", "track"));
    await waitFor(() => expect(ids(result)).toEqual(["a1"]));
    await act(async () => { result.current.loadMore(); });
    await waitFor(() => expect(result.current.feed.loading).toBe(false));
    await act(async () => { result.current.loadMore(); });
    await waitFor(() => expect(ids(result)).toEqual(["a1", "b1"]));
    expect(cursors()).toEqual([null, "c1", "c1"]);
  });

  it("a load-more that never settles does not block pagination after a refresh", async () => {
    let refreshed = false;
    fetchMock.mockImplementation(async (url: string) => {
      const c = cur(url);
      if (c === "c1") return new Promise(() => undefined); // never settles
      if (c === "n1") return page(["m1"], null);
      return refreshed ? page(["n0"], "n1") : page(["a1"], "c1");
    });
    const { result } = renderHook(() => useCommunity("me", "track"));
    await waitFor(() => expect(ids(result)).toEqual(["a1"]));
    await act(async () => { result.current.loadMore(); });
    refreshed = true;
    await act(async () => { await result.current.refresh(); });
    expect(ids(result)).toEqual(["n0"]);
    await act(async () => { result.current.loadMore(); });
    await waitFor(() => expect(ids(result)).toEqual(["n0", "m1"]));
  });

  it("a feed-mode switch during an in-flight load-more: the next load-more works and the old page is dropped", async () => {
    let release!: () => void;
    const held = new Promise<void>(r => { release = r; });
    fetchMock.mockImplementation(async (url: string) => {
      const u = new URL(String(url));
      const c = u.searchParams.get("cursor");
      const mode = u.searchParams.get("mode");
      if (mode === "following") {
        if (c === "c1") { await held; return page(["old1"], "old-next"); }
        return page(["a1"], "c1");
      }
      if (c === "d1") return page(["e2"], null);
      return page(["e1"], "d1");
    });
    const { result } = renderHook(() => useCommunity("me", "track"));
    await waitFor(() => expect(ids(result)).toEqual(["a1"]));
    await act(async () => { result.current.loadMore(); });      // held
    await act(async () => { result.current.setFeedMode("discover" as any); });
    await waitFor(() => expect(ids(result)).toEqual(["e1"]));
    await act(async () => { result.current.loadMore(); });
    await waitFor(() => expect(ids(result)).toEqual(["e1", "e2"]));
    await act(async () => { release(); await held; });
    await act(async () => { await Promise.resolve(); });
    expect(ids(result)).toEqual(["e1", "e2"]);
    expect(result.current.feed.cursor).toBe(null);
  });

  it("duplicate ids inside one page are added once", async () => {
    fetchMock.mockImplementation(async (url: string) =>
      cur(url) === null ? page(["a1"], "c1") : page(["b1", "b1", "a1", "b2"], null));
    const { result } = renderHook(() => useCommunity("me", "track"));
    await waitFor(() => expect(ids(result)).toEqual(["a1"]));
    await act(async () => { result.current.loadMore(); });
    await waitFor(() => expect(ids(result)).toEqual(["a1", "b1", "b2"]));
  });

  it("a load-more that adds nothing and returns the same cursor stops paginating", async () => {
    fetchMock.mockImplementation(async (url: string) =>
      cur(url) === null ? page(["a1"], "c1") : page(["a1"], "c1"));
    const { result } = renderHook(() => useCommunity("me", "track"));
    await waitFor(() => expect(ids(result)).toEqual(["a1"]));
    await act(async () => { result.current.loadMore(); });
    await waitFor(() => expect(result.current.feed.hasMore).toBe(false));
    await act(async () => { result.current.loadMore(); });
    expect(cursors()).toEqual([null, "c1"]);
  });
});

describe("feed races: user switch, refresh ordering, flags", () => {
  const page = (ids: string[], next: string | null) => ({
    ok: true,
    json: async () => ({ posts: ids.map(i => post(i, `u${i}`)), next_cursor: next, has_more: next !== null }),
  });
  const q = (url: string) => new URL(String(url)).searchParams;
  const ids = (r: any) => r.current.feed.posts.map((p: any) => p.id);
  const feedCalls = () => fetchMock.mock.calls.filter(c => String(c[0]).includes("/api/community/feed"));
  const gate = () => {
    let open!: () => void;
    const p = new Promise<void>(r => { open = r; });
    return { p, open };
  };
  const flush = async () => { await act(async () => { await Promise.resolve(); await Promise.resolve(); }); };

  it("a load-more from user A that lands after switching to user B is dropped", async () => {
    const held = gate();
    fetchMock.mockImplementation(async (url: string) => {
      const sp = q(url);
      if (sp.get("userId") === "A") {
        if (sp.get("cursor") === "cA") { await held.p; return page(["A-late"], null); }
        return page(["A1"], "cA");
      }
      return page(["B1"], null);
    });
    const { result, rerender } = renderHook(({ u }: { u: string }) => useCommunity(u, "track"), { initialProps: { u: "A" } });
    await waitFor(() => expect(ids(result)).toEqual(["A1"]));
    await act(async () => { result.current.loadMore(); });       // A's page, held
    rerender({ u: "B" });
    await waitFor(() => expect(ids(result)).toEqual(["B1"]));
    expect(feedCalls().some(c => q(c[0]).get("userId") === "B")).toBe(true);
    await act(async () => { held.open(); await held.p; });
    await flush();
    expect(ids(result)).toEqual(["B1"]);
    expect(result.current.feed.cursor).toBe(null);
    expect(result.current.feed.loading).toBe(false);
  });

  it("switching user clears the old user's posts, cursor and flags at once", async () => {
    const held = gate();
    fetchMock.mockImplementation(async (url: string) => {
      const sp = q(url);
      if (sp.get("userId") === "B") { await held.p; return page(["B1"], null); }
      return page(["A1"], "cA");
    });
    const { result, rerender } = renderHook(({ u }: { u: string }) => useCommunity(u, "track"), { initialProps: { u: "A" } });
    await waitFor(() => expect(ids(result)).toEqual(["A1"]));
    rerender({ u: "B" });
    await waitFor(() => expect(result.current.feed.refreshing).toBe(true));
    expect(ids(result)).toEqual([]);
    expect(result.current.feed.cursor).toBe(null);
    await act(async () => { held.open(); await held.p; });
    await waitFor(() => expect(ids(result)).toEqual(["B1"]));
  });

  it("a slow refresh from an earlier mode does not overwrite a newer refresh", async () => {
    const slow = gate();
    fetchMock.mockImplementation(async (url: string) => {
      if (q(url).get("mode") === "following") { await slow.p; return page(["follow1"], null); }
      return page(["disc1"], null);
    });
    const { result } = renderHook(() => useCommunity("me", "track"));  // following refresh held
    await act(async () => { result.current.setFeedMode("discover" as any); });
    await waitFor(() => expect(ids(result)).toEqual(["disc1"]));
    await act(async () => { slow.open(); await slow.p; });
    await flush();
    expect(ids(result)).toEqual(["disc1"]);
    expect(result.current.feedMode).toBe("discover");
    expect(result.current.feed.refreshing).toBe(false);
  });

  it("a refresh starting during a load-more keeps both flags accurate", async () => {
    const lm = gate();
    const rf = gate();
    let phase = 0;
    fetchMock.mockImplementation(async (url: string) => {
      const c = q(url).get("cursor");
      if (c === "c1") { await lm.p; return page(["b1"], null); }
      if (phase === 1) { await rf.p; return page(["n1"], null); }
      return page(["a1"], "c1");
    });
    const { result } = renderHook(() => useCommunity("me", "track"));
    await waitFor(() => expect(ids(result)).toEqual(["a1"]));
    await act(async () => { result.current.loadMore(); });
    expect(result.current.feed.loading).toBe(true);
    phase = 1;
    let refreshP!: Promise<void>;
    await act(async () => { refreshP = result.current.refresh(); });
    expect(result.current.feed.loading).toBe(true);     // not cleared by the refresh starting
    expect(result.current.feed.refreshing).toBe(true);
    await act(async () => { lm.open(); await lm.p; });
    await flush();
    expect(result.current.feed.refreshing).toBe(true);  // not cleared by the load-more settling
    await act(async () => { rf.open(); await refreshP; });
    expect(ids(result)).toEqual(["n1"]);
    expect(result.current.feed.loading).toBe(false);
    expect(result.current.feed.refreshing).toBe(false);
  });

  it("a failed refresh in a new mode still invalidates an in-flight load-more of the old mode", async () => {
    const held = gate();
    fetchMock.mockImplementation(async (url: string) => {
      const sp = q(url);
      if (sp.get("mode") === "discover") return { ok: false, status: 500, json: async () => ({}) };
      if (sp.get("cursor") === "c1") { await held.p; return page(["old1"], "old-next"); }
      return page(["a1"], "c1");
    });
    const { result } = renderHook(() => useCommunity("me", "track"));
    await waitFor(() => expect(ids(result)).toEqual(["a1"]));
    await act(async () => { result.current.loadMore(); });
    await act(async () => { result.current.setFeedMode("discover" as any); });
    await waitFor(() => expect(result.current.feed.refreshing).toBe(false));
    await act(async () => { held.open(); await held.p; });
    await flush();
    expect(ids(result)).toEqual([]);
    expect(result.current.feed.cursor).toBe(null);
  });

  it("a failed refresh in the SAME mode keeps an in-flight load-more's valid page", async () => {
    const held = gate();
    let failRefresh = false;
    fetchMock.mockImplementation(async (url: string) => {
      const c = q(url).get("cursor");
      if (c === "c1") { await held.p; return page(["b1"], null); }
      if (failRefresh) return { ok: false, status: 500, json: async () => ({}) };
      return page(["a1"], "c1");
    });
    const { result } = renderHook(() => useCommunity("me", "track"));
    await waitFor(() => expect(ids(result)).toEqual(["a1"]));
    await act(async () => { result.current.loadMore(); });
    failRefresh = true;
    await act(async () => { await result.current.refresh(); });
    expect(ids(result)).toEqual(["a1"]);
    await act(async () => { held.open(); await held.p; });
    await flush();
    expect(ids(result)).toEqual(["a1", "b1"]);
  });

  describe("load-more guard ownership", () => {
    const setup = async () => {
      const l1 = gate();
      const l2 = gate();
      let phase = 0;
      fetchMock.mockImplementation(async (url: string) => {
        const c = q(url).get("cursor");
        if (c === "c1") { await l1.p; return page(["old"], "x"); }
        if (c === "n1") { await l2.p; return page(["m1"], "m-next"); }
        return phase === 0 ? page(["a1"], "c1") : page(["n0"], "n1");
      });
      const hook = renderHook(() => useCommunity("me", "track"));
      await waitFor(() => expect(ids(hook.result)).toEqual(["a1"]));
      await act(async () => { hook.result.current.loadMore(); });          // L1, held
      phase = 1;
      await act(async () => { await hook.result.current.refresh(); });     // new generation
      await act(async () => { hook.result.current.loadMore(); });          // L2, held
      return { ...hook, l1, l2 };
    };

    it("a stale load-more settling does not release the guard of a newer one", async () => {
      const { result, l1 } = await setup();
      const before = feedCalls().length;
      await act(async () => { l1.open(); await l1.p; });
      await flush();
      await act(async () => { result.current.loadMore(); });               // L3 must be blocked
      expect(feedCalls().length).toBe(before);
    });

    it("a stale request does not clear the newer request's loading flag", async () => {
      const { result, l1 } = await setup();
      expect(result.current.feed.loading).toBe(true);
      await act(async () => { l1.open(); await l1.p; });
      await flush();
      expect(ids(result)).toEqual(["n0"]);
      expect(result.current.feed.loading).toBe(true);
    });
  });

  describe("owner isolation (no committed render exposes another owner's feed)", () => {
    const probe = (initial: { u: string }) => {
      const renders: [string, string, ...string[]][] = [];
      const hook = renderHook(({ u }: { u: string }) => {
        const r = useCommunity(u, "track");
        renders.push([u, r.feedMode, ...r.feed.posts.map((p: any) => p.id)]);
        return r;
      }, { initialProps: initial });
      return { ...hook, renders };
    };

    it("user switch: B never sees A's posts in ANY render", async () => {
      fetchMock.mockImplementation(async (url: string) =>
        q(url).get("userId") === "A" ? page(["A1"], null) : page(["B1"], null));
      const { result, rerender, renders } = probe({ u: "A" });
      await waitFor(() => expect(ids(result)).toEqual(["A1"]));
      rerender({ u: "B" });
      await waitFor(() => expect(ids(result)).toEqual(["B1"]));
      expect(renders.some(r => r[0] === "A" && r.includes("A1"))).toBe(true);   // the probe sees real data
      expect(renders.filter(r => r[0] === "B").every(r => !r.includes("A1"))).toBe(true);
      expect(renders.filter(r => r[0] === "B").map(r => r.slice(2))).toContainEqual(["B1"]);
    });

    it("mode switch: the new mode never shows the old mode's posts in ANY render", async () => {
      fetchMock.mockImplementation(async (url: string) =>
        q(url).get("mode") === "following" ? page(["F1"], null) : page(["D1"], null));
      const { result, renders } = probe({ u: "me" });
      await waitFor(() => expect(ids(result)).toEqual(["F1"]));
      await act(async () => { result.current.setFeedMode("discover" as any); });
      await waitFor(() => expect(ids(result)).toEqual(["D1"]));
      expect(renders.filter(r => r[1] === "discover").every(r => !r.includes("F1"))).toBe(true);
    });

    it("sign-out clears the feed in every render and does not fetch", async () => {
      fetchMock.mockImplementation(async () => page(["A1"], "cA"));
      const { result, rerender, renders } = probe({ u: "A" });
      await waitFor(() => expect(ids(result)).toEqual(["A1"]));
      const before = feedCalls().length;
      rerender({ u: "" });
      await flush();
      await act(async () => { result.current.refresh(); result.current.loadMore(); });
      await flush();
      expect(feedCalls().length).toBe(before);
      expect(ids(result)).toEqual([]);
      expect(result.current.feed.refreshing).toBe(false);
      expect(renders.filter(r => r[0] === "").every(r => r.length === 2)).toBe(true);
    });

    it("sign-out while a refresh is in flight: the late result is dropped", async () => {
      const held = gate();
      let n = 0;
      fetchMock.mockImplementation(async (url: string) => {
        if (!String(url).includes("/api/community/feed")) return { ok: false, status: 404, json: async () => ({}) };
        if (n++ === 0) { await held.p; return page(["A-late"], null); }
        return page(["x"], null);
      });
      const { result, rerender, renders } = probe({ u: "A" });
      await flush();
      rerender({ u: "" });
      await flush();
      await act(async () => { held.open(); await held.p; });
      await flush();
      expect(ids(result)).toEqual([]);
      expect(renders.filter(r => r[0] === "").every(r => r.length === 2)).toBe(true);
    });

    it("signing out and back in as the same user does not resurface the old session's posts", async () => {
      fetchMock.mockImplementation(async () => page(["A1"], null));
      const { result, rerender, renders } = probe({ u: "A" });
      await waitFor(() => expect(ids(result)).toEqual(["A1"]));
      rerender({ u: "" });
      await flush();
      const mark = renders.length;
      rerender({ u: "A" });
      await waitFor(() => expect(ids(result)).toEqual(["A1"]));
      expect(renders[mark].slice(2)).toEqual([]);      // first render back: nothing until it is loaded again
    });

    it("a stale refresh callback from the previous user's render makes no request and changes nothing", async () => {
      fetchMock.mockImplementation(async (url: string) =>
        q(url).get("userId") === "A" ? page(["A1"], null) : page(["B1"], null));
      const { result, rerender } = probe({ u: "A" });
      await waitFor(() => expect(ids(result)).toEqual(["A1"]));
      const staleRefresh = result.current.refresh;
      rerender({ u: "B" });
      await waitFor(() => expect(ids(result)).toEqual(["B1"]));
      const aCalls = () => feedCalls().filter(c => q(c[0]).get("userId") === "A").length;
      const before = aCalls();
      await act(async () => { await staleRefresh(); });
      expect(aCalls()).toBe(before);
      expect(ids(result)).toEqual(["B1"]);
    });

    it("A's late page after the switch is dropped while B's refresh is still held; flags are B's", async () => {
      const heldA = gate();
      const heldB = gate();
      fetchMock.mockImplementation(async (url: string) => {
        const sp = q(url);
        if (sp.get("userId") === "A") {
          if (sp.get("cursor") === "cA") { await heldA.p; return page(["A-late"], null); }
          return page(["A1"], "cA");
        }
        await heldB.p;
        return page(["B1"], null);
      });
      const { result, rerender } = probe({ u: "A" });
      await waitFor(() => expect(ids(result)).toEqual(["A1"]));
      await act(async () => { result.current.loadMore(); });
      expect(result.current.feed.loading).toBe(true);
      rerender({ u: "B" });
      await flush();
      expect(ids(result)).toEqual([]);
      expect(result.current.feed.loading).toBe(false);     // A's in-flight page is not B's
      await act(async () => { heldA.open(); await heldA.p; });
      await flush();
      expect(ids(result)).toEqual([]);
      expect(result.current.feed.cursor).toBe(null);
      await act(async () => { heldB.open(); await heldB.p; });
      await waitFor(() => expect(ids(result)).toEqual(["B1"]));
    });

    it("a loadMore issued in the same commit as the switch uses no cursor from the previous user", async () => {
      fetchMock.mockImplementation(async (url: string) =>
        q(url).get("userId") === "A" ? page(["A1"], "cA") : page(["B1"], null));
      // The consumer's effect runs right after the hook's own effect, before any re-render.
      const { result, rerender } = renderHook(({ u }: { u: string }) => {
        const r = useCommunity(u, "track");
        React.useEffect(() => { if (u === "B") r.loadMore(); }, [u]);  // eslint-disable-line react-hooks/exhaustive-deps
        return r;
      }, { initialProps: { u: "A" } });
      await waitFor(() => expect(ids(result)).toEqual(["A1"]));
      rerender({ u: "B" });
      await waitFor(() => expect(ids(result)).toEqual(["B1"]));
      const bCursors = feedCalls().filter(c => q(c[0]).get("userId") === "B").map(c => q(c[0]).get("cursor"));
      expect(bCursors.length).toBeGreaterThan(0);
      expect(bCursors.every(c => c === null)).toBe(true);
    });
  });

  it("two refreshes: the first settling leaves refreshing true until the second settles", async () => {
    const r1 = gate();
    const r2 = gate();
    let n = 0;
    fetchMock.mockImplementation(async (url: string) => {
      if (!String(url).includes("/api/community/feed")) return { ok: false, status: 404, json: async () => ({}) };
      const mine = n++;
      if (mine === 1) { await r1.p; return page(["r1"], null); }
      if (mine === 2) { await r2.p; return page(["r2"], null); }
      return page(["a1"], null);
    });
    const { result } = renderHook(() => useCommunity("me", "track"));
    await waitFor(() => expect(ids(result)).toEqual(["a1"]));
    let p1!: Promise<void>;
    let p2!: Promise<void>;
    await act(async () => { p1 = result.current.refresh(); });
    await act(async () => { p2 = result.current.refresh(); });
    expect(result.current.feed.refreshing).toBe(true);
    await act(async () => { r1.open(); await p1; });
    expect(result.current.feed.refreshing).toBe(true);    // the newer refresh is still running
    expect(ids(result)).toEqual(["a1"]);                   // and the older result was dropped
    await act(async () => { r2.open(); await p2; });
    expect(result.current.feed.refreshing).toBe(false);
    expect(ids(result)).toEqual(["r2"]);
  });

  describe("failed refresh", () => {
    it("an empty feed whose refresh failed stops paginating (no end-reached loop) and refresh retries", async () => {
      let fail = true;
      fetchMock.mockImplementation(async () =>
        fail ? { ok: false, status: 500, json: async () => ({}) } : page(["a1"], null));
      const { result } = renderHook(() => useCommunity("me", "track"));
      await waitFor(() => expect(result.current.feed.refreshing).toBe(false));
      expect(ids(result)).toEqual([]);
      expect(result.current.feed.hasMore).toBe(false);
      const before = feedCalls().length;
      await act(async () => { result.current.loadMore(); });
      expect(feedCalls().length).toBe(before);
      fail = false;
      await act(async () => { await result.current.refresh(); });
      expect(ids(result)).toEqual(["a1"]);
    });

    it("a failed refresh of a populated feed keeps its posts and its pagination", async () => {
      let fail = false;
      fetchMock.mockImplementation(async () =>
        fail ? { ok: false, status: 500, json: async () => ({}) } : page(["a1"], "c1"));
      const { result } = renderHook(() => useCommunity("me", "track"));
      await waitFor(() => expect(ids(result)).toEqual(["a1"]));
      fail = true;
      await act(async () => { await result.current.refresh(); });
      expect(ids(result)).toEqual(["a1"]);
      expect(result.current.feed.hasMore).toBe(true);
    });
  });

  it("a page of only duplicates whose cursor advanced does not stop pagination", async () => {
    fetchMock.mockImplementation(async (url: string) => {
      const c = q(url).get("cursor");
      if (c === null) return page(["a1"], "c1");
      if (c === "c1") return page(["a1"], "c2");   // nothing new, but the cursor moved
      return page(["b1"], null);
    });
    const { result } = renderHook(() => useCommunity("me", "track"));
    await waitFor(() => expect(ids(result)).toEqual(["a1"]));
    await act(async () => { result.current.loadMore(); });
    await waitFor(() => expect(result.current.feed.cursor).toBe("c2"));
    expect(result.current.feed.hasMore).toBe(true);
    await act(async () => { result.current.loadMore(); });
    await waitFor(() => expect(ids(result)).toEqual(["a1", "b1"]));
  });
});
