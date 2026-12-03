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
import { RefusalToasts } from "../src/components/RefusalToasts";
import {
  REFUSAL_MESSAGES,
  _resetWriteRefusals,
  publishWriteRefusal,
  refusalKind,
  wasWriteRefused,
  watchWriteRefusal,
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
});

describe("RefusalToasts", () => {
  it("shows the neutral toast for a refused DM and a refused follow", () => {
    render(<RefusalToasts />);
    publishWriteRefusal({ id: "1", endpoint: "/api/dms/send", status: 403 });
    publishWriteRefusal({ id: "2", endpoint: "/api/users/follow", status: 404 });
    expect(showToastMock).toHaveBeenNthCalledWith(1, REFUSAL_MESSAGES.dm, "warning");
    expect(showToastMock).toHaveBeenNthCalledWith(2, REFUSAL_MESSAGES.follow, "warning");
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

  it("does not mark a private-account follow request as following", async () => {
    const { result } = await loaded();
    await act(async () => { await result.current.followUser("other", true); });
    expect(isFollowing(result, "p1")).toBe(false);
  });
});
