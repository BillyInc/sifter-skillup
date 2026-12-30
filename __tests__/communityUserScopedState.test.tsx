/**
 * Privacy: every piece of per-user community state (feed, notifications,
 * blocked/muted ids, search, DM threads) belongs to one signed-in user. No
 * render may show another user's data after a user switch or sign-out, and an
 * async result or optimistic rollback issued for user A must never be applied
 * to user B (or to A's later session). Every test records EVERY render, in
 * plain and StrictMode.
 *
 * Fixture naming: data owned by user U carries the prefix "U:". The post
 * "shared-post" and the author "shared" exist in every user's feed with
 * per-user values, so a rollback applied to the wrong user is visible as a
 * changed value, not only as a foreign id.
 */
import React from "react";
import { renderHook, act, waitFor } from "@testing-library/react-native";
import { impactAsync } from "expo-haptics";

import { useCommunity, useDMs } from "../src/hooks/useCommunity";

const mockWrites: { endpoint: string; resolve: (r: any) => void }[] = [];
jest.mock("../src/lib/offlineQueue", () => ({
  offlineWrite: (endpoint: string) =>
    new Promise(resolve => { mockWrites.push({ endpoint, resolve }); }),
}));
jest.mock("../src/lib/api", () => ({
  API_BASE: "http://api.test",
  API: { getToken: jest.fn(async () => `tok-${(global as any).__tokenUser}`) },
}));
// A stubbed realtime client: every channel and its handlers are recorded, so a
// test can capture a handler and fire it later (after a user switch), the way a
// late websocket event would arrive.
interface MockChannel { name: string; removed: boolean; handlers: { table: string; cb: (p: any) => void }[] }
const mockChannels: MockChannel[] = [];
const mockSupabase = {
  channel: (name: string) => {
    const ch: MockChannel = { name, removed: false, handlers: [] };
    mockChannels.push(ch);
    const api: any = {
      __ch: ch,
      on: (_type: string, filter: any, cb: (p: any) => void) => { ch.handlers.push({ table: filter.table, cb }); return api; },
      subscribe: () => api,
    };
    return api;
  },
  removeChannel: (api: any) => { api.__ch.removed = true; },
};
jest.mock("../src/lib/supabase", () => ({
  supabase: {
    channel: (...a: any[]) => (mockSupabase.channel as any)(...a),
    removeChannel: (...a: any[]) => (mockSupabase.removeChannel as any)(...a),
  },
}));
jest.mock("expo-haptics", () => ({
  impactAsync: jest.fn(),
  notificationAsync: jest.fn(),
  ImpactFeedbackStyle: { Light: "light" },
  NotificationFeedbackType: { Success: "success" },
}));

const NOT_QUEUED = { queued: false, reason: "no_profile" };
const QUEUED = { queued: true, id: "w1" };

// ── Fake server ───────────────────────────────────────────────────────────────

const holds: Record<string, { p: Promise<void>; open: () => void }> = {};
const hold = (key: string) => {
  let open!: () => void;
  const p = new Promise<void>(r => { open = r; });
  holds[key] = { p, open };
  return holds[key];
};
const fetchMock = jest.fn();
const requests: string[] = [];

const mkPost = (id: string, authorId: string, extra: any = {}) => ({
  id,
  author: { id: authorId, name: authorId, avatar: "x", isFollowing: false },
  content: id,
  reactions: {},
  comments: 0,
  quotes: 0,
  isBookmarked: false,
  hashtags: [],
  mentions: [],
  createdAt: "2026-01-01T00:00:00Z",
  ...extra,
});

/** B's own values on the shared post differ from A's, so a wrong rollback shows. */
const feedFor = (u: string) => [
  mkPost(`${u}:p1`, `${u}:a1`),
  mkPost("shared-post", "shared", u === "B"
    ? {
        reactions: { "🏆": 1 },
        myReaction: "🏆",
        isBookmarked: true,
        author: { id: "shared", name: "shared", avatar: "x", isFollowing: true },
        poll: { question: "q", options: [{ id: "o1", text: "a", votes: 1 }, { id: "o2", text: "b", votes: 4 }], totalVotes: 5, votedId: "o2" },
      }
    : { poll: { question: "q", options: [{ id: "o1", text: "a", votes: 0 }, { id: "o2", text: "b", votes: 0 }], totalVotes: 0 } }),
];

const notifsFor = (u: string) => [
  { id: `${u}:n1`, type: "follow", actor: { id: `${u}:x`, name: "x", avatar: "" }, isRead: false, createdAt: "2026-01-01T00:00:00Z" },
  { id: `${u}:n2`, type: "follow", actor: { id: `${u}:y`, name: "y", avatar: "" }, isRead: false, createdAt: "2026-01-01T00:00:00Z" },
];

beforeEach(() => {
  jest.clearAllMocks();
  mockWrites.length = 0;
  mockChannels.length = 0;
  requests.length = 0;
  for (const k of Object.keys(holds)) delete holds[k];
  fetchMock.mockReset();
  fetchMock.mockImplementation(async (url: string, init: any) => {
    const u = new URL(String(url));
    requests.push(`${u.pathname}${u.search}`);
    const user = u.searchParams.get("userId") ?? String(init?.headers?.Authorization ?? "").replace("Bearer tok-", "");
    let key = "";
    let body: any = {};
    if (u.pathname === "/api/community/feed") { key = `feed:${user}`; body = { posts: feedFor(user), has_more: false }; }
    else if (u.pathname === "/api/notifications") { key = `notif:${user}`; body = { notifications: notifsFor(user) }; }
    else if (u.pathname === "/api/community/search") { key = `search:${user}:${u.searchParams.get("q")}`; body = { posts: [mkPost(`${user}:s-${u.searchParams.get("q")}`, `${user}:a1`)] }; }
    else if (u.pathname === "/api/dms/threads") {
      key = `threads:${user}`;
      body = { threads: [{ id: holds[key] ? `${user}:stale` : `${user}:t1`, participant: { id: `${user}:peer`, name: "p", avatar: "" }, lastMessage: `${user}:hello`, lastAt: "x", unread: 1 }] };
    } else if (u.pathname === "/api/community/trending") { body = { topics: [] }; }
    if (holds[key]) await holds[key].p;
    return { ok: true, status: 200, json: async () => body };
  });
  (global as any).fetch = fetchMock;
  (global as any).__tokenUser = "";
});

// ── Recording harness ─────────────────────────────────────────────────────────

interface Snap { u: string; strings: string[]; feedIds: string[]; unread: number; shared: any }
let snaps: Snap[] = [];

function useBoth(u: string) {
  (global as any).__tokenUser = u;
  const c = useCommunity(u, "track");
  const d = useDMs(u);
  const shared = c.feed.posts.find(p => p.id === "shared-post");
  snaps.push({
    u,
    feedIds: c.feed.posts.map(p => p.id),
    unread: c.unreadCount,
    shared,
    strings: [
      ...c.feed.posts.flatMap(p => [p.id, p.author.id]),
      ...c.notifications.flatMap(n => [n.id, n.actor.id]),
      ...Array.from(c.blockedIds), ...Array.from(c.mutedIds),
      c.searchQuery, ...c.searchResults.map(p => p.id),
      ...d.threads.flatMap(t => [t.id, t.participant.id, t.lastMessage]),
    ],
  });
  return { c, d };
}

/** No render for user U may contain data prefixed for a different user. */
function expectNoCrossUserData() {
  const leaks: string[] = [];
  for (const s of snaps) {
    for (const str of s.strings) {
      const m = /^([AB]):/.exec(str);
      if (m && m[1] !== s.u) leaks.push(`render for "${s.u}" showed "${str}"`);
    }
    if (s.u === "A" && s.shared && s.shared.myReaction === "🏆") leaks.push("A shows B's reaction");
    if (s.u === "B" && s.shared && s.shared.myReaction !== "🏆") leaks.push(`B's shared post lost its own reaction: ${s.shared.myReaction}`);
    if (s.u === "" && (s.feedIds.length || s.unread || s.strings.filter(Boolean).length)) leaks.push("signed-out render has data");
  }
  expect(leaks).toEqual([]);
}

const flush = async () => { await act(async () => { for (let i = 0; i < 6; i++) await Promise.resolve(); }); };

type Mode = "plain" | "strict";
const setup = (mode: Mode, first = "A") => {
  snaps = [];
  const wrapper = mode === "strict"
    ? ({ children }: any) => <React.StrictMode>{children}</React.StrictMode>
    : undefined;
  return renderHook(({ u }: { u: string }) => useBoth(u), { initialProps: { u: first }, wrapper });
};
const loaded = async (r: any, u: string) => {
  await waitFor(() => expect(r.result.current.c.feed.posts.map((p: any) => p.id)).toContain(`${u}:p1`));
  await waitFor(() => expect(r.result.current.c.notifications.length).toBe(2));
};
/** The newest handler for a table on the channel `name`; the caller keeps it past a user switch. */
const handlerOf = (name: string, table: string) => {
  const ch = [...mockChannels].reverse().find(c => c.name === name);
  const h = ch?.handlers.find(x => x.table === table);
  if (!h) throw new Error(`no ${table} handler on ${name}`);
  return h.cb;
};
const fire = async (cb: (p: any) => void, record: any) => { await act(async () => { cb({ new: record }); }); };
const sharedOf = (r: any) => r.result.current.c.feed.posts.find((p: any) => p.id === "shared-post");

describe.each<Mode>(["plain", "strict"])("community user-scoped state (%s)", mode => {
  it("switching A -> B -> signed out -> A never renders another user's data; sign-out refetches nothing", async () => {
    const r = setup(mode);
    await loaded(r, "A");
    await act(async () => { r.result.current.c.setSearchQuery("A:query"); });
    await act(async () => { r.result.current.c.blockUser("A:a1").catch(() => {}); });
    await act(async () => { await r.result.current.d.loadThreads(); });
    expect(r.result.current.d.threads.map((t: any) => t.id)).toEqual(["A:t1"]);
    mockWrites.splice(0).forEach(w => w.resolve(QUEUED));

    r.rerender({ u: "B" });
    expect(r.result.current.c.notifications).toEqual([]);   // at once, before any B fetch lands
    expect(r.result.current.d.threads).toEqual([]);
    expect(r.result.current.c.searchQuery).toBe("");
    expect(Array.from(r.result.current.c.blockedIds)).toEqual([]);
    await loaded(r, "B");

    const before = requests.length;
    r.rerender({ u: "" });
    await flush();
    expect(r.result.current.c.feed.posts).toEqual([]);
    expect(r.result.current.c.notifications).toEqual([]);
    expect(r.result.current.c.unreadCount).toBe(0);
    expect(r.result.current.d.threads).toEqual([]);
    await act(async () => { await r.result.current.d.loadThreads(); });
    await act(async () => { await r.result.current.c.refresh(); });
    // Only the user-independent trending poll may be requested while signed out.
    expect(requests.slice(before).filter(x => !x.startsWith("/api/community/trending"))).toEqual([]);

    r.rerender({ u: "A" });
    expect(r.result.current.c.notifications).toEqual([]);     // not A's old session
    expect(Array.from(r.result.current.c.blockedIds)).toEqual([]);
    expect(r.result.current.d.threads).toEqual([]);
    await loaded(r, "A");
    expectNoCrossUserData();
  });

  describe("rollback issued for A, landing after switching to B, never touches B", () => {
    type Case = { name: string; act: (c: any) => Promise<unknown>; check: (r: any) => void };
    const cases: Case[] = [
      { name: "react", act: c => c.react("shared-post", "🔥"), check: r => {
          expect(sharedOf(r).myReaction).toBe("🏆"); expect(sharedOf(r).reactions).toEqual({ "🏆": 1 }); } },
      { name: "votePoll", act: c => c.votePoll("shared-post", "o1"), check: r => {
          expect(sharedOf(r).poll.votedId).toBe("o2"); expect(sharedOf(r).poll.totalVotes).toBe(5); } },
      { name: "bookmark", act: c => c.bookmark("shared-post"), check: r => {
          expect(sharedOf(r).isBookmarked).toBe(true); } },
      { name: "blockUser", act: c => c.blockUser("A:a1"), check: r => {
          expect(r.result.current.c.feed.posts.map((p: any) => p.id)).toEqual(["B:p1", "shared-post"]);
          expect(Array.from(r.result.current.c.blockedIds)).toEqual(["B:x"]); } },
      { name: "muteUser", act: c => c.muteUser("A:a1"), check: r => {
          expect(r.result.current.c.feed.posts.map((p: any) => p.id)).toEqual(["B:p1", "shared-post"]);
          expect(Array.from(r.result.current.c.mutedIds)).toEqual(["B:x"]); } },
      { name: "markNotificationsRead", act: c => c.markNotificationsRead(), check: r => {
          expect(r.result.current.c.notifications.map((n: any) => n.id)).toEqual(["B:n1", "B:n2"]);
          expect(r.result.current.c.notifications.every((n: any) => !n.isRead)).toBe(true);
          expect(r.result.current.c.unreadCount).toBe(2); } },
      { name: "followUser", act: c => c.followUser("shared", false), check: r => {
          expect(sharedOf(r).author.isFollowing).toBe(true); } },
      { name: "submitPost", act: c => c.submitPost({ content: "A:hello" }), check: r => {
          expect(r.result.current.c.feed.posts.map((p: any) => p.id)).toEqual(["B:p1", "shared-post"]); } },
    ];

    it.each(cases)("$name", async ({ name, act: doAct, check }) => {
      const r = setup(mode);
      await loaded(r, "A");
      let outcome: Promise<unknown> = Promise.resolve();
      await act(async () => { outcome = doAct(r.result.current.c).catch(e => e); });
      const w = mockWrites.splice(0);
      expect(w).toHaveLength(1);

      r.rerender({ u: "B" });
      await loaded(r, "B");
      // B's own, successful change of the same kind, which A's rollback must not undo.
      if (name === "blockUser" || name === "muteUser") {
        let own: Promise<unknown> = Promise.resolve();
        await act(async () => {
          own = name === "blockUser" ? r.result.current.c.blockUser("B:x") : r.result.current.c.muteUser("B:x");
        });
        const bw = mockWrites.splice(0);
        await act(async () => { bw.forEach(x => x.resolve(QUEUED)); await own; });
      }
      const feedBefore = JSON.stringify(r.result.current.c.feed.posts);

      await act(async () => { w[0].resolve(NOT_QUEUED); await outcome; });
      await flush();
      check(r);
      if (!["blockUser", "muteUser", "submitPost"].includes(name)) {
        expect(JSON.stringify(r.result.current.c.feed.posts)).toBe(feedBefore);
      }
      expectNoCrossUserData();
    });

    it("a block rollback for A's earlier session does not undo the same block made in A's new session", async () => {
      const r = setup(mode);
      await loaded(r, "A");
      let outcome: Promise<unknown> = Promise.resolve();
      await act(async () => { outcome = r.result.current.c.blockUser("A:a1").catch((e: any) => e); });
      const w = mockWrites.splice(0);
      r.rerender({ u: "" });
      r.rerender({ u: "A" });
      await loaded(r, "A");
      let own: Promise<unknown> = Promise.resolve();
      await act(async () => { own = r.result.current.c.blockUser("A:a1"); });
      await act(async () => { mockWrites.splice(0).forEach(x => x.resolve(QUEUED)); await own; });
      expect(Array.from(r.result.current.c.blockedIds)).toEqual(["A:a1"]);
      await act(async () => { w[0].resolve(NOT_QUEUED); await outcome; });
      await flush();
      expect(Array.from(r.result.current.c.blockedIds)).toEqual(["A:a1"]);
    });

    it("a rollback for A also drops when A signs back in (new session)", async () => {
      const r = setup(mode);
      await loaded(r, "A");
      let outcome: Promise<unknown> = Promise.resolve();
      await act(async () => { outcome = r.result.current.c.react("shared-post", "🔥").catch((e: any) => e); });
      const w = mockWrites.splice(0);
      r.rerender({ u: "" });
      r.rerender({ u: "A" });
      await loaded(r, "A");
      await act(async () => { r.result.current.c.react("shared-post", "🏆"); });  // A's new action, held
      const optimistic = sharedOf(r).myReaction;
      expect(optimistic).toBe("🏆");
      await act(async () => { w[0].resolve(NOT_QUEUED); await outcome; });
      await flush();
      expect(sharedOf(r).myReaction).toBe("🏆");   // the old session's rollback did not undo it
    });
  });

  describe("stale async results are dropped", () => {
    it("notifications fetched for A that land after the switch to B", async () => {
      const h = hold("notif:A");
      const r = setup(mode);
      await waitFor(() => expect(r.result.current.c.feed.posts.length).toBe(2));
      r.rerender({ u: "B" });
      await loaded(r, "B");
      await act(async () => { h.open(); await h.p; });
      await flush();
      expect(r.result.current.c.notifications.map((n: any) => n.id)).toEqual(["B:n1", "B:n2"]);
      expectNoCrossUserData();
    });

    it("notifications from A's earlier session do not land after A -> signed out -> A", async () => {
      const h = hold("notif:A");
      const r = setup(mode);
      await waitFor(() => expect(r.result.current.c.feed.posts.length).toBe(2));
      r.rerender({ u: "" });
      await flush();
      delete holds["notif:A"];
      r.rerender({ u: "A" });
      await loaded(r, "A");
      const ids = r.result.current.c.notifications.map((n: any) => n.id);
      await act(async () => { h.open(); await h.p; });
      await flush();
      expect(r.result.current.c.notifications.map((n: any) => n.id)).toEqual(ids);
    });

    it("a search for A that lands after the switch to B, and never sets B's loading flag", async () => {
      const h = hold("search:A:cats");
      const r = setup(mode);
      await loaded(r, "A");
      await act(async () => { r.result.current.c.search("cats"); });
      expect(r.result.current.c.searchLoading).toBe(true);
      r.rerender({ u: "B" });
      expect(r.result.current.c.searchLoading).toBe(false);
      await loaded(r, "B");
      await act(async () => { h.open(); await h.p; });
      await flush();
      expect(r.result.current.c.searchResults).toEqual([]);
      expect(r.result.current.c.searchLoading).toBe(false);
      expectNoCrossUserData();
    });

    it("an older search of the same user cannot overwrite a newer one", async () => {
      const h = hold("search:A:first");
      const r = setup(mode);
      await loaded(r, "A");
      await act(async () => { r.result.current.c.search("first"); });
      await act(async () => { await r.result.current.c.search("second"); });
      expect(r.result.current.c.searchResults.map((p: any) => p.id)).toEqual(["A:s-second"]);
      await act(async () => { h.open(); await h.p; });
      await flush();
      expect(r.result.current.c.searchResults.map((p: any) => p.id)).toEqual(["A:s-second"]);
      expect(r.result.current.c.searchLoading).toBe(false);
    });

    it("a search from A's earlier session does not land after A -> signed out -> A", async () => {
      const h = hold("search:A:cats");
      const r = setup(mode);
      await loaded(r, "A");
      await act(async () => { r.result.current.c.search("cats"); });
      r.rerender({ u: "" });
      r.rerender({ u: "A" });
      await loaded(r, "A");
      await act(async () => { h.open(); await h.p; });
      await flush();
      expect(r.result.current.c.searchResults).toEqual([]);
      expect(r.result.current.c.searchLoading).toBe(false);
    });

    it("an empty query cancels a search still in flight", async () => {
      const h = hold("search:A:first");
      const r = setup(mode);
      await loaded(r, "A");
      await act(async () => { r.result.current.c.search("first"); });
      await act(async () => { await r.result.current.c.search("  "); });
      await act(async () => { h.open(); await h.p; });
      await flush();
      expect(r.result.current.c.searchResults).toEqual([]);
    });
  });

  describe("realtime events that fire after the owner changed are dropped", () => {
    const lateInsert = (id: string, authorId = "A:z") => mkPost(id, authorId);

    it("a late posts INSERT from A does not reach B, nor a post by someone B blocked", async () => {
      const r = setup(mode);
      await loaded(r, "A");
      const old = handlerOf("community:feed:A", "posts");
      r.rerender({ u: "B" });
      await loaded(r, "B");
      let own: Promise<unknown> = Promise.resolve();
      await act(async () => { own = r.result.current.c.blockUser("B:blocked"); });
      await act(async () => { mockWrites.splice(0).forEach(x => x.resolve(QUEUED)); await own; });
      // A's closure knows nothing of B's block list: only the scope can stop this.
      await fire(old, lateInsert("A:rt", "B:blocked"));
      await fire(old, lateInsert("A:rt2"));
      await flush();
      expect(r.result.current.c.feed.posts.map((p: any) => p.id)).toEqual(["B:p1", "shared-post"]);
      expectNoCrossUserData();
    });

    it("a late post_reactions UPDATE from A does not change B's post", async () => {
      const r = setup(mode);
      await loaded(r, "A");
      const old = handlerOf("community:feed:A", "post_reactions");
      r.rerender({ u: "B" });
      await loaded(r, "B");
      const before = JSON.stringify(r.result.current.c.feed.posts);
      await fire(old, { post_id: "shared-post", reaction_type: "🔥", count: 9 });
      await flush();
      expect(JSON.stringify(r.result.current.c.feed.posts)).toBe(before);
      expect(sharedOf(r).reactions).toEqual({ "🏆": 1 });
      expectNoCrossUserData();
    });

    it("events from A's earlier session are dropped after A -> signed out -> A; the new subscription still applies", async () => {
      const r = setup(mode);
      await loaded(r, "A");
      const oldPost = handlerOf("community:feed:A", "posts");
      const oldReact = handlerOf("community:feed:A", "post_reactions");
      r.rerender({ u: "" });
      r.rerender({ u: "A" });
      await loaded(r, "A");
      await fire(oldPost, lateInsert("A:old-session"));
      await fire(oldReact, { post_id: "shared-post", reaction_type: "🔥", count: 9 });
      await flush();
      expect(r.result.current.c.feed.posts.map((p: any) => p.id)).toEqual(["A:p1", "shared-post"]);
      expect(sharedOf(r).reactions).toEqual({});
      // Control: the live subscription is not over-blocked.
      await fire(handlerOf("community:feed:A", "posts"), lateInsert("A:live"));
      await fire(handlerOf("community:feed:A", "post_reactions"), { post_id: "shared-post", reaction_type: "🔥", count: 2 });
      expect(r.result.current.c.feed.posts.map((p: any) => p.id)).toEqual(["A:live", "A:p1", "shared-post"]);
      expect(sharedOf(r).reactions).toEqual({ "🔥": 2 });
    });

    it("keeps applying events after the feed mode changes", async () => {
      const r = setup(mode);
      await loaded(r, "A");
      await act(async () => { r.result.current.c.setFeedMode("discover"); });
      await loaded(r, "A");
      await fire(handlerOf("community:feed:A", "posts"), lateInsert("A:after-mode"));
      expect(r.result.current.c.feed.posts.map((p: any) => p.id)).toContain("A:after-mode");
    });

    it("a late notification from A does not reach B and does not buzz B's device", async () => {
      const r = setup(mode);
      await loaded(r, "A");
      const old = handlerOf("notifications:A", "notifications");
      r.rerender({ u: "B" });
      await loaded(r, "B");
      const haptics = impactAsync as jest.Mock;
      haptics.mockClear();
      await fire(old, notifsFor("A")[0]);
      await flush();
      expect(r.result.current.c.notifications.map((n: any) => n.id)).toEqual(["B:n1", "B:n2"]);
      expect(r.result.current.c.unreadCount).toBe(2);
      expect(haptics).not.toHaveBeenCalled();
      expectNoCrossUserData();
    });

    it("a late notification from A's earlier session is dropped after A -> signed out -> A; a live one applies and buzzes once", async () => {
      const r = setup(mode);
      await loaded(r, "A");
      const old = handlerOf("notifications:A", "notifications");
      r.rerender({ u: "" });
      r.rerender({ u: "A" });
      await loaded(r, "A");
      const haptics = impactAsync as jest.Mock;
      haptics.mockClear();
      await fire(old, { ...notifsFor("A")[0], id: "A:old-session" });
      expect(r.result.current.c.notifications.map((n: any) => n.id)).toEqual(["A:n1", "A:n2"]);
      expect(haptics).not.toHaveBeenCalled();
      await fire(handlerOf("notifications:A", "notifications"), { ...notifsFor("A")[0], id: "A:live" });
      expect(r.result.current.c.notifications.map((n: any) => n.id)).toEqual(["A:live", "A:n1", "A:n2"]);
      expect(haptics).toHaveBeenCalledTimes(1);
    });
  });

  describe("mute/block rollbacks", () => {
    it.each(["blockUser", "muteUser"] as const)("%s: A's rollback of the SAME id does not undo B's own repeat of it", async name => {
      const r = setup(mode);
      await loaded(r, "A");
      let outcome: Promise<unknown> = Promise.resolve();
      await act(async () => { outcome = r.result.current.c[name]("shared").catch((e: any) => e); });
      const w = mockWrites.splice(0);
      r.rerender({ u: "B" });
      await loaded(r, "B");
      let own: Promise<unknown> = Promise.resolve();
      await act(async () => { own = r.result.current.c[name]("shared"); });
      await act(async () => { mockWrites.splice(0).forEach(x => x.resolve(QUEUED)); await own; });
      const ids = () => Array.from(name === "blockUser" ? r.result.current.c.blockedIds : r.result.current.c.mutedIds);
      expect(ids()).toEqual(["shared"]);
      await act(async () => { w[0].resolve(NOT_QUEUED); await outcome; });
      await flush();
      expect(ids()).toEqual(["shared"]);
      expect(r.result.current.c.feed.posts.map((p: any) => p.id)).toEqual(["B:p1"]);
    });

    it.each(["blockUser", "muteUser"] as const)("%s: an id that was already in the set survives a refused repeat", async name => {
      const r = setup(mode);
      await loaded(r, "A");
      const ids = () => Array.from(name === "blockUser" ? r.result.current.c.blockedIds : r.result.current.c.mutedIds);
      let first: Promise<unknown> = Promise.resolve();
      await act(async () => { first = r.result.current.c[name]("A:a1"); });
      await act(async () => { mockWrites.splice(0).forEach(x => x.resolve(QUEUED)); await first; });
      expect(ids()).toEqual(["A:a1"]);
      let again: Promise<unknown> = Promise.resolve();
      await act(async () => { again = r.result.current.c[name]("A:a1").catch((e: any) => e); });
      await act(async () => { mockWrites.splice(0).forEach(x => x.resolve(NOT_QUEUED)); await again; });
      await flush();
      expect(ids()).toEqual(["A:a1"]);
    });
  });

  describe("markNotificationsRead refusal", () => {
    it("restores only the flags of the notifications it marked; one that arrived meanwhile keeps its live state", async () => {
      const r = setup(mode);
      await loaded(r, "A");
      const live = handlerOf("notifications:A", "notifications");
      await fire(live, { ...notifsFor("A")[0], id: "A:n0", isRead: true });
      const unreadBefore = r.result.current.c.unreadCount;
      let outcome: Promise<unknown> = Promise.resolve();
      await act(async () => { outcome = r.result.current.c.markNotificationsRead().catch((e: any) => e); });
      const w = mockWrites.splice(0);
      expect(r.result.current.c.unreadCount).toBe(0);
      await fire(live, { ...notifsFor("A")[0], id: "A:n3", isRead: false });   // arrives during the await
      expect(r.result.current.c.unreadCount).toBe(1);
      await act(async () => { w[0].resolve(NOT_QUEUED); await outcome; });
      await flush();
      const byId = Object.fromEntries(r.result.current.c.notifications.map((n: any) => [n.id, n.isRead]));
      expect(byId).toEqual({ "A:n3": false, "A:n0": true, "A:n1": false, "A:n2": false });
      expect(r.result.current.c.notifications.map((n: any) => n.id)).toEqual(["A:n3", "A:n0", "A:n1", "A:n2"]);
      expect(r.result.current.c.unreadCount).toBe(3);
      expect(unreadBefore).toBe(3);
    });
  });

  describe("an older request cannot clear the loading flag of a newer one", () => {
    it("search", async () => {
      const h1 = hold("search:A:first");
      const r = setup(mode);
      await loaded(r, "A");
      await act(async () => { r.result.current.c.search("first"); });
      const h2 = hold("search:A:second");
      await act(async () => { r.result.current.c.search("second"); });
      await act(async () => { h1.open(); await h1.p; });
      await flush();
      expect(r.result.current.c.searchLoading).toBe(true);     // "second" is still in flight
      expect(r.result.current.c.searchResults).toEqual([]);
      await act(async () => { h2.open(); await h2.p; });
      await flush();
      expect(r.result.current.c.searchLoading).toBe(false);
      expect(r.result.current.c.searchResults.map((p: any) => p.id)).toEqual(["A:s-second"]);
    });

    it("DM threads", async () => {
      const h1 = hold("threads:A");
      const r = setup(mode);
      await loaded(r, "A");
      await act(async () => { r.result.current.d.loadThreads(); });
      const h2 = hold("threads:A");
      await act(async () => { r.result.current.d.loadThreads(); });
      await act(async () => { h1.open(); await h1.p; });
      await flush();
      expect(r.result.current.d.loading).toBe(true);           // the second request is still in flight
      await act(async () => { h2.open(); await h2.p; });
      await flush();
      expect(r.result.current.d.loading).toBe(false);
      expect(r.result.current.d.threads.map((t: any) => t.id)).toEqual(["A:stale"]);
    });
  });

  it("signed out: search requests nothing", async () => {
    const r = setup(mode, "");
    await flush();
    const before = requests.length;
    await act(async () => { await r.result.current.c.search("cats"); });
    expect(requests.slice(before)).toEqual([]);
    expect(r.result.current.c.searchLoading).toBe(false);
  });

  describe("DM threads", () => {
    it("A's threads response landing after the switch to B is dropped; B's own load shows only B's", async () => {
      const h = hold("threads:A");
      const r = setup(mode);
      await loaded(r, "A");
      await act(async () => { r.result.current.d.loadThreads(); });
      expect(r.result.current.d.loading).toBe(true);
      r.rerender({ u: "B" });
      expect(r.result.current.d.loading).toBe(false);
      await loaded(r, "B");
      await act(async () => { await r.result.current.d.loadThreads(); });
      expect(r.result.current.d.threads.map((t: any) => t.id)).toEqual(["B:t1"]);
      await act(async () => { h.open(); await h.p; });
      await flush();
      expect(r.result.current.d.threads.map((t: any) => t.id)).toEqual(["B:t1"]);
      expect(r.result.current.d.loading).toBe(false);
      expectNoCrossUserData();
    });

    it("a late A response after A -> signed out is dropped and sign-out empties the threads", async () => {
      const h = hold("threads:A");
      const r = setup(mode);
      await loaded(r, "A");
      await act(async () => { r.result.current.d.loadThreads(); });
      r.rerender({ u: "" });
      await act(async () => { h.open(); await h.p; });
      await flush();
      expect(r.result.current.d.threads).toEqual([]);
      expect(r.result.current.d.loading).toBe(false);
      expectNoCrossUserData();
    });

    it("a threads response from A's earlier session does not land after A -> signed out -> A", async () => {
      const h = hold("threads:A");
      const r = setup(mode);
      await loaded(r, "A");
      await act(async () => { r.result.current.d.loadThreads(); });
      r.rerender({ u: "" });
      r.rerender({ u: "A" });
      await loaded(r, "A");
      await act(async () => { h.open(); await h.p; });
      await flush();
      expect(r.result.current.d.threads).toEqual([]);
      expect(r.result.current.d.loading).toBe(false);
    });

    it("an older threads request cannot overwrite a newer one for the same user", async () => {
      const h = hold("threads:A");
      const r = setup(mode);
      await loaded(r, "A");
      await act(async () => { r.result.current.d.loadThreads(); });
      delete holds["threads:A"];
      await act(async () => { await r.result.current.d.loadThreads(); });
      expect(r.result.current.d.loading).toBe(false);
      await act(async () => { h.open(); await h.p; });
      await flush();
      expect(r.result.current.d.threads.map((t: any) => t.id)).toEqual(["A:t1"]);
    });
  });
});
