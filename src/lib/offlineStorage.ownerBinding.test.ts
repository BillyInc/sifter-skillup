/**
 * The device sync queue (useResume, NotificationSettingsScreen) is bound to the
 * account that made each write. Drain sends an item only under its owner's own
 * token (checkedWriteHeaders); a mismatch keeps it, untouched, until that
 * account is signed in again. Owner-less (legacy) items belong to the queue's
 * recorded account, or to nobody (never sent).
 */
const mockStorage = new Map<string, string>();
jest.mock("@react-native-async-storage/async-storage", () => ({
  __esModule: true,
  default: {
    getItem: async (k: string) => (mockStorage.has(k) ? mockStorage.get(k)! : null),
    setItem: async (k: string, v: string) => void mockStorage.set(k, v),
    removeItem: async (k: string) => void mockStorage.delete(k),
  },
}));
jest.mock("@react-native-community/netinfo", () => ({ __esModule: true, default: { addEventListener: jest.fn(), fetch: jest.fn() } }));
jest.mock("expo-secure-store", () => require("@/lib/testing/staleTabHarness").secureStoreMock);
jest.mock("@/lib/deviceId", () => ({ DEVICE_ID_KEY: "k", getOrCreateDeviceId: jest.fn().mockResolvedValue("device-1") }));
jest.mock("@/lib/config", () => ({ API_BASE: "https://example.invalid" }));

import { drainSyncQueue, enqueueWrite, saveProgressLocally, switchLocalUser } from "./offlineStorage";
import { harness, jwt } from "@/lib/testing/staleTabHarness";

const QUEUE_KEY = "ss_sync_queue_v2";
type Item = { id: string; endpoint: string; method: string; body: unknown; priority: string; createdAt: string; attempts: number; ownerUserId?: string };
const queue = (): Item[] => JSON.parse(mockStorage.get(QUEUE_KEY) ?? "[]");
const getToken = async () => harness.token;
let status: "ok" | "retry" = "ok";
let calls: Array<{ auth: string; ids: string[]; device: string; endpoints: string[] }> = [];

function legacy(id: string, endpoint = "/api/users/last-position", createdAt = "2026-01-01T00:00:00.000Z"): Item {
  return { id, endpoint, method: "POST", body: { id }, priority: "normal", createdAt, attempts: 0 };
}
const writeQueue = (items: Item[]) => mockStorage.set(QUEUE_KEY, JSON.stringify(items));

describe("offline sync queue is bound to its owner", () => {
  beforeEach(async () => {
    mockStorage.clear();
    harness.token = jwt("u1");
    harness.swapAfterRead = null;
    status = "ok";
    calls = [];
    global.fetch = (async (url: string, init: RequestInit) => {
      const h = init.headers as Record<string, string>;
      const body = JSON.parse(String(init.body));
      calls.push({ auth: h.Authorization, ids: body.items.map((i: { id: string }) => i.id), device: h["X-Device-Id"], endpoints: body.items.map((i: { endpoint: string }) => i.endpoint) });
      return {
        ok: true, status: 200, headers: { get: () => "application/json" },
        text: async () => JSON.stringify({ success: true, data: { results: body.items.map((i: { id: string }) => ({ id: i.id, status: status === "ok" ? "ok" : "retry" })) } }),
        json: async () => ({ success: true, data: { results: body.items.map((i: { id: string }) => ({ id: i.id, status: status === "ok" ? "ok" : "retry" })) } }),
      } as unknown as Response;
    }) as typeof fetch;
    await saveProgressLocally({ userId: "u1" });
  });

  describe("enqueueWrite stamps the owner", () => {
    it("uses the explicit acting user", async () => {
      await enqueueWrite("/api/notifications/token", "POST", { token: "t" }, "normal", "u9");
      expect(queue().map((i) => i.ownerUserId)).toEqual(["u9"]);
    });
    it("falls back to the queue's recorded account", async () => {
      await enqueueWrite("/api/notifications/prefs", "PUT", {}, "normal");
      expect(queue().map((i) => i.ownerUserId)).toEqual(["u1"]);
    });
    it.each([
      ["/api/notifications/token", "POST"],
      ["/api/notifications/prefs", "PUT"],
      ["/api/users/last-position", "POST"],
    ])("refuses %s with no acting user and no recorded account, storing nothing", async (endpoint, method) => {
      mockStorage.clear();
      await expect(enqueueWrite(endpoint, method as "POST", {}, "normal")).resolves.toBe("refused_no_owner");
      expect(queue()).toHaveLength(0);
    });
    it("reports 'queued' when it stored the write", async () => {
      await expect(enqueueWrite("/api/notifications/prefs", "PUT", {}, "normal", "u1")).resolves.toBe("queued");
    });
  });

  describe.each([
    ["last-position", "/api/users/last-position", "POST"],
    ["clearing the position", "/api/users/last-position", "DELETE"],
    ["the notification token", "/api/notifications/token", "POST"],
    ["notification prefs", "/api/notifications/prefs", "PUT"],
  ])("%s", (_l, endpoint, method) => {
    it("queued under u1 and drained while the stored token is u2's: nothing is sent, the item is kept untouched", async () => {
      await enqueueWrite(endpoint, method as "POST", { a: 1 }, "normal", "u1");
      const before = JSON.stringify(queue());
      harness.token = jwt("u2");
      await drainSyncQueue("https://example.invalid", getToken);
      expect(calls).toHaveLength(0);
      expect(JSON.stringify(queue())).toBe(before);
    });
    it("is sent under u1's own token with its payload, endpoint and device id unchanged, then removed", async () => {
      await enqueueWrite(endpoint, method as "POST", { a: 1 }, "normal", "u1");
      const t1 = jwt("u1");
      harness.token = t1;
      await drainSyncQueue("https://example.invalid", getToken);
      expect(calls).toHaveLength(1);
      expect(calls[0]).toMatchObject({ auth: `Bearer ${t1}`, device: "device-1", endpoints: [endpoint] });
      expect(queue()).toHaveLength(0);
    });
    it("kept while another account is signed in, then replayed once its owner is back", async () => {
      await enqueueWrite(endpoint, method as "POST", { a: 1 }, "normal", "u1");
      harness.token = jwt("u2");
      await drainSyncQueue("https://example.invalid", getToken);
      harness.token = jwt("u1");
      await drainSyncQueue("https://example.invalid", getToken);
      expect(calls).toHaveLength(1);
      expect(queue()).toHaveLength(0);
    });
  });

  describe("owners never mix in a drain", () => {
    it("with u1's and u2's items queued, only the signed-in owner's items are sent; the other's stay", async () => {
      writeQueue([
        { ...legacy("a"), ownerUserId: "u1" },
        { ...legacy("b"), ownerUserId: "u2" },
        { ...legacy("c"), ownerUserId: "u1" },
      ]);
      harness.token = jwt("u2");
      await drainSyncQueue("https://example.invalid", getToken);
      expect(calls.map((c) => c.ids)).toEqual([["b"]]);
      expect(queue().map((i) => i.id)).toEqual(["a", "c"]);
      harness.token = jwt("u1");
      await drainSyncQueue("https://example.invalid", getToken);
      expect(calls.map((c) => c.ids)).toEqual([["b"], ["a", "c"]]);
      expect(queue()).toHaveLength(0);
    });
    it("sends the token that was checked, not one read separately", async () => {
      await enqueueWrite("/api/notifications/prefs", "PUT", {}, "normal", "u1");
      const first = jwt("u1", 1);
      const checked = jwt("u1", 2);
      harness.token = checked; // what the owner check reads; the passed reader returns an older one
      await drainSyncQueue("https://example.invalid", async () => first);
      expect(calls[0].auth).toBe(`Bearer ${checked}`);
    });
  });

  describe("legacy (owner-less) items", () => {
    it("belong to the queue's recorded account: kept and unsent under another account's token", async () => {
      writeQueue([legacy("l1")]);
      harness.token = jwt("u2");
      await drainSyncQueue("https://example.invalid", getToken);
      expect(calls).toHaveLength(0);
      expect(queue().map((i) => i.id)).toEqual(["l1"]);
    });
    it("are replayed under the recorded account's own token", async () => {
      writeQueue([legacy("l1")]);
      const t1 = jwt("u1");
      harness.token = t1;
      await drainSyncQueue("https://example.invalid", getToken);
      expect(calls).toEqual([{ auth: `Bearer ${t1}`, ids: ["l1"], device: "device-1", endpoints: ["/api/users/last-position"] }]);
      expect(queue()).toHaveLength(0);
    });
    it("with no recorded account have no owner: never sent under any token, kept untouched", async () => {
      mockStorage.clear();
      writeQueue([legacy("l1")]);
      await drainSyncQueue("https://example.invalid", getToken);
      harness.token = jwt("u2");
      await drainSyncQueue("https://example.invalid", getToken);
      expect(calls).toHaveLength(0);
      expect(queue().map((i) => i.id)).toEqual(["l1"]);
    });
  });

  describe("queue bookkeeping is unchanged", () => {
    it("retry results stay queued with attempts incremented, order and ids kept", async () => {
      writeQueue([{ ...legacy("a"), ownerUserId: "u1" }, { ...legacy("b", undefined, "2026-01-02T00:00:00.000Z"), ownerUserId: "u1" }]);
      status = "retry";
      await drainSyncQueue("https://example.invalid", getToken);
      expect(queue().map((i) => [i.id, i.attempts])).toEqual([["a", 1], ["b", 1]]);
    });
    it("a write queued while the drain request is in flight is not lost", async () => {
      writeQueue([{ ...legacy("a"), ownerUserId: "u1" }]);
      const realFetch = global.fetch;
      global.fetch = (async (...args: Parameters<typeof fetch>) => {
        await enqueueWrite("/api/notifications/prefs", "PUT", { late: true }, "normal", "u1");
        return realFetch(...args);
      }) as typeof fetch;
      await drainSyncQueue("https://example.invalid", getToken);
      expect(queue().map((i) => i.endpoint)).toEqual(["/api/notifications/prefs"]);
    });
  });

  describe("enqueue and drain never overwrite each other", () => {
    it("a write enqueued between the drain's re-read and its write survives", async () => {
      writeQueue([{ ...legacy("a"), ownerUserId: "u1" }]);
      const realGet = (await import("@react-native-async-storage/async-storage")).default.getItem;
      const storage = (await import("@react-native-async-storage/async-storage")).default as unknown as { getItem: (k: string) => Promise<string | null> };
      let armed = false;
      let pending: Promise<unknown> | undefined;
      const realFetch = global.fetch;
      global.fetch = (async (...args: Parameters<typeof fetch>) => { const r = await realFetch(...args); armed = true; return r; }) as typeof fetch;
      storage.getItem = async (k: string) => {
        const value = await realGet(k);
        if (armed && k === QUEUE_KEY && !pending) {
          armed = false;
          pending = enqueueWrite("/api/notifications/prefs", "PUT", { late: true }, "normal", "u1");
          await new Promise((r) => setTimeout(r, 15)); // the enqueue gets its turn before the drain writes
        }
        return value;
      };
      try {
        await drainSyncQueue("https://example.invalid", getToken);
        await pending;
      } finally {
        storage.getItem = realGet;
      }
      expect(queue().map((i) => i.endpoint)).toEqual(["/api/notifications/prefs"]);
    });
  });

  describe("a transport failure part-way through", () => {
    it("keeps what earlier owner groups already got back and keeps the failed group", async () => {
      // Opaque tokens bind on first sight, so two owners can both pass the check here.
      writeQueue([{ ...legacy("a"), ownerUserId: "m2a" }, { ...legacy("b"), ownerUserId: "m2b" }]);
      harness.token = "opaque-m2-token";
      const realFetch = global.fetch;
      let n = 0;
      global.fetch = (async (...args: Parameters<typeof fetch>) => {
        n += 1;
        if (n === 2) throw new TypeError("Network request failed");
        return realFetch(...args);
      }) as typeof fetch;
      await expect(drainSyncQueue("https://example.invalid", getToken)).resolves.toBeUndefined();
      expect(calls.map((c) => c.ids)).toEqual([["a"]]);
      expect(queue().map((i) => i.id)).toEqual(["b"]);
    });
    it("a non-ok response keeps its group untouched", async () => {
      writeQueue([{ ...legacy("a"), ownerUserId: "u1" }]);
      global.fetch = (async () => ({ ok: false, status: 500 })) as unknown as typeof fetch;
      await drainSyncQueue("https://example.invalid", getToken);
      expect(queue().map((i) => i.id)).toEqual(["a"]);
    });
  });

  describe("a full queue evicts the least valuable normal items first", () => {
    it("keeps older user data and the order of what remains", async () => {
      const items = Array.from({ length: 1500 }, (_, i) => ({
        ...legacy(`i${i}`, i === 0 ? "/api/career/saved" : "/api/other", new Date(2026, 0, 1, 0, 0, i).toISOString()),
        ownerUserId: "u1",
      }));
      writeQueue(items);
      await enqueueWrite("/api/notifications/prefs", "PUT", {}, "normal", "u1");
      const ids = queue().map((i) => i.id);
      expect(ids).toHaveLength(1500);
      expect(ids[0]).toBe("i0");
      expect(ids).not.toContain("i1");
      expect(ids.slice(1, 4)).toEqual(["i2", "i3", "i4"]);
    });
  });

  describe("trimming never evicts higher-priority items", () => {
    it("with 1501 normal items and several high-priority ones, every high-priority item survives", async () => {
      const normal = Array.from({ length: 1500 }, (_, i) => ({ ...legacy(`n${i}`, "/api/other", new Date(2026, 0, 1, 0, 0, i).toISOString()), ownerUserId: "u1" }));
      const high = ["h1", "h2", "h3"].map((id) => ({ ...legacy(id, "/api/users/last-position", "2026-01-01T00:00:00.000Z"), priority: "high", ownerUserId: "u1" }));
      writeQueue([...high, ...normal]);
      await enqueueWrite("/api/notifications/prefs", "PUT", {}, "normal", "u1"); // the 1501st normal item
      const ids = queue().map((i) => i.id);
      expect(ids.filter((id) => id.startsWith("h"))).toEqual(["h1", "h2", "h3"]);
      expect(ids.filter((id) => id.startsWith("n"))).toHaveLength(1499);
      expect(ids).not.toContain("n0");
    });
  });

  describe("switching the local user and an in-flight enqueue", () => {
    it("cannot resurrect the previous account's item after the queue is removed", async () => {
      await enqueueWrite("/api/notifications/prefs", "PUT", {}, "normal", "u1");
      const storage = (await import("@react-native-async-storage/async-storage")).default as unknown as { getItem: (k: string) => Promise<string | null> };
      const realGet = storage.getItem;
      let armed = true;
      let switching: Promise<void> | undefined;
      storage.getItem = async (k: string) => {
        const value = await realGet(k);
        if (armed && k === QUEUE_KEY) {
          armed = false;
          switching = switchLocalUser("u2");
          await new Promise((r) => setTimeout(r, 15)); // the switch gets its turn before the enqueue writes
        }
        return value;
      };
      try {
        await enqueueWrite("/api/users/last-position", "POST", { late: true }, "high", "u1");
        await switching;
      } finally {
        storage.getItem = realGet;
      }
      expect(queue()).toHaveLength(0);
    });
  });
});
