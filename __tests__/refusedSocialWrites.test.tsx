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
import { RefusalToasts, REFUSAL_TOAST_COALESCE_MS } from "../src/components/RefusalToasts";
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

describe("RefusalToasts", () => {
  it("shows the neutral toast for a refused DM and a refused follow", () => {
    render(<RefusalToasts />);
    publishWriteRefusal({ id: "1", endpoint: "/api/dms/send", status: 403 });
    publishWriteRefusal({ id: "2", endpoint: "/api/users/follow", status: 404 });
    expect(showToastMock).toHaveBeenNthCalledWith(1, REFUSAL_MESSAGES.dm, "warning");
    expect(showToastMock).toHaveBeenNthCalledWith(2, REFUSAL_MESSAGES.follow, "warning");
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
    expect(showToastMock).toHaveBeenCalledWith(REFUSAL_MESSAGES.dm, "warning");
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
    const spy = jest.spyOn(q, "_saveQueue").mockImplementation((epoch: number) => {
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
    expect(showToastMock).toHaveBeenCalledWith(REFUSAL_MESSAGES.follow, "warning");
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
});
