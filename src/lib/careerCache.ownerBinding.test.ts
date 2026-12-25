const mockStorage = new Map<string, string>();

jest.mock("react-native", () => ({ Platform: { OS: "web" } }));
jest.mock("@react-native-async-storage/async-storage", () => {
  const backend = {
    getItem: jest.fn(async (key: string) => mockStorage.get(key) ?? null),
    setItem: jest.fn(async (key: string, value: string) => { mockStorage.set(key, value); }),
    removeItem: jest.fn(async (key: string) => { mockStorage.delete(key); }),
    getAllKeys: jest.fn(async () => [...mockStorage.keys()]),
    multiRemove: jest.fn(async (keys: string[]) => { keys.forEach((key) => mockStorage.delete(key)); }),
  };
  return { __esModule: true, default: backend };
});
jest.mock("expo-secure-store", () => ({
  getItemAsync: jest.fn(), setItemAsync: jest.fn(), deleteItemAsync: jest.fn(),
}));
jest.mock("expo-crypto", () => {
  class Key {
    static generate = jest.fn(async () => new Key());
    static import = jest.fn(() => new Key());
    encoded = jest.fn(async () => "test-key");
  }
  class Sealed {
    static fromCombined = jest.fn((value: string) => value);
  }
  return {
    AESEncryptionKey: Key,
    AESKeySize: { AES256: 256 },
    AESSealedData: Sealed,
    aesEncryptAsync: jest.fn(async (value: Uint8Array) => ({
      combined: async () => Buffer.from(value).toString("base64"),
    })),
    aesDecryptAsync: jest.fn(async (value: string) => Buffer.from(value, "base64")),
  };
});
jest.mock("@craftzdog/react-native-buffer", () => ({ Buffer: require("buffer").Buffer }));
jest.mock("./api", () => ({
  API_BASE: "https://example.invalid",
  API: { getToken: jest.fn() },
}));
jest.mock("./deviceId", () => ({ getOrCreateDeviceId: jest.fn().mockResolvedValue("device-1") }));

import { clearQueue, flushQueue, pendingWrites, queueWrite, setCareerCacheIdentity } from "./careerCache";
import { API } from "./api";
import * as onboardingDraft from "./onboardingDraft";
import { jwt } from "@/lib/testing/staleTabHarness";

/**
 * Every queued write is bound to the account that made it. At flush the stored
 * token must belong to that account (checkedWriteHeaders) or the item is not
 * sent; see LEGACY_KEEP_PREFIXES for items queued before owners were recorded.
 */
const getToken = API.getToken as jest.Mock;
const fetchMock = () => global.fetch as jest.Mock;
const QUEUE_KEY = "@sifter_career_write_queue_v2_u1_device-1";
// A guidance path is only sent after reading the server's; that read is not a write.
const writes = () => fetchMock().mock.calls.filter((c) => c[1].method !== "GET");
const sentPaths = () => writes().map((c) => String(c[0]).replace("https://example.invalid", ""));
const sentAuth = () => writes().map((c) => c[1].headers.Authorization);

type Item = { id: string; endpoint: string; method: string; body?: unknown; createdAt: number; ownerUserId?: string };
function readQueue(): Item[] {
  const raw = mockStorage.get(QUEUE_KEY);
  if (!raw) return [];
  return JSON.parse(Buffer.from(JSON.parse(raw).combined, "base64").toString("utf8"));
}
/** Write items exactly as an older build did: no ownerUserId field. */
function writeLegacy(items: Array<Omit<Item, "ownerUserId">>) {
  const combined = Buffer.from(JSON.stringify(items), "utf8").toString("base64");
  mockStorage.set(QUEUE_KEY, JSON.stringify({ version: 1, combined }));
}
const legacy = (id: string, endpoint: string, method = "POST", body: unknown = { n: id }) => ({ id, endpoint, method, body, createdAt: 1 });

const WRITES: Array<[string, string, string]> = [
  ["a saved item", "/api/career/saved", "POST"],
  ["removing a saved item", "/api/career/saved/s1", "DELETE"],
  ["a note", "/api/career/notes", "POST"],
  ["the guidance path", "/api/student/guidance-path", "PUT"],
];

describe("queued writes are replayed only for their owner", () => {
  beforeEach(async () => {
    mockStorage.clear();
    await setCareerCacheIdentity("u1");
    await clearQueue();
    jest.clearAllMocks();
    global.fetch = jest.fn().mockResolvedValue({
      ok: true, status: 200, json: async () => ({ success: true, data: { status: "real", data: null } }),
    } as Response) as typeof fetch;
  });

  describe("owner stamping", () => {
    it("stamps the career-cache identity when the caller gives no owner", async () => {
      await queueWrite({ endpoint: "/api/career/saved", method: "POST", body: { entityId: "x" } });
      expect(readQueue().map((i) => i.ownerUserId)).toEqual(["u1"]);
    });
    it("keeps an explicit owner", async () => {
      await queueWrite({ endpoint: "/api/career/saved", method: "POST", body: {}, ownerUserId: "u9" });
      expect(readQueue().map((i) => i.ownerUserId)).toEqual(["u9"]);
    });
    it("refuses to queue with no identity", async () => {
      await setCareerCacheIdentity(null);
      await expect(queueWrite({ endpoint: "/api/career/saved", method: "POST" })).rejects.toThrow("CAREER_CACHE_IDENTITY_REQUIRED");
    });
  });

  describe.each(WRITES)("%s", (_label, endpoint, method) => {
    it("queued under u1 and flushed while the stored token is u2's: sends nothing and keeps it, then replays it for u1", async () => {
      getToken.mockResolvedValue(jwt("u2"));
      const queued = await queueWrite({ endpoint, method: method as "POST", body: { a: 1 } });
      await expect(flushQueue()).resolves.toBe(0);
      expect(fetchMock()).not.toHaveBeenCalled();
      expect(readQueue().map((i) => [i.id, i.ownerUserId])).toEqual([[queued.id, "u1"]]);
      const t1 = jwt("u1");
      getToken.mockResolvedValue(t1);
      await expect(flushQueue()).resolves.toBe(1);
      expect(sentAuth()).toEqual([`Bearer ${t1}`]);
    });
    it("queued under u1 and flushed under u1's token: sent with that token, unchanged payload and endpoint, idempotency key = item id", async () => {
      const t1 = jwt("u1");
      getToken.mockResolvedValue(t1);
      const queued = await queueWrite({ endpoint, method: method as "POST", body: { a: 1 } });
      await expect(flushQueue()).resolves.toBe(1);
      const [url, init] = writes()[0];
      expect(url).toBe(`https://example.invalid${endpoint}`);
      expect(init.method).toBe(method);
      expect(init.body).toBe(JSON.stringify({ a: 1 }));
      expect(init.headers.Authorization).toBe(`Bearer ${t1}`);
      expect(init.headers["Idempotency-Key"]).toBe(queued.id);
      expect(init.headers["X-Device-Id"]).toBe("device-1");
      expect(await pendingWrites()).toBe(0);
    });
    it("legacy (no owner): stays queued and is not sent while the stored token is u2's", async () => {
      getToken.mockResolvedValue(jwt("u2"));
      writeLegacy([legacy("l1", endpoint, method)]);
      await expect(flushQueue()).resolves.toBe(0);
      expect(fetchMock()).not.toHaveBeenCalled();
      expect(readQueue().map((i) => i.id)).toEqual(["l1"]);
    });
    it("legacy (no owner): replayed once the stored session is u1's, under that token, with its original id as the idempotency key", async () => {
      getToken.mockResolvedValue(jwt("u2"));
      writeLegacy([legacy("l1", endpoint, method)]);
      await flushQueue();
      const t1 = jwt("u1");
      getToken.mockResolvedValue(t1);
      await expect(flushQueue()).resolves.toBe(1);
      expect(writes()).toHaveLength(1);
      expect(fetchMock().mock.calls.every((c) => c[1].headers.Authorization === `Bearer ${t1}`)).toBe(true);
      expect(writes()[0][1].headers["Idempotency-Key"]).toBe("l1");
      expect(await pendingWrites()).toBe(0);
    });
  });

  it("sends the token that was checked for the owner, not one read separately before the pass", async () => {
    const first = jwt("u1", 1);
    const checked = jwt("u1", 2);
    getToken.mockResolvedValueOnce(first).mockResolvedValue(checked);
    await queueWrite({ endpoint: "/api/career/saved", method: "POST", body: {} });
    await flushQueue();
    expect(sentAuth()).toEqual([`Bearer ${checked}`]);
  });

  describe("legacy items with no recoverable value", () => {
    it.each([
      ["a learning-interest event", "/api/analytics/learning-interest/event"],
      ["an unrecognised endpoint", "/api/something/else"],
      ["a look-alike prefix", "/api/career/savedness"],
    ])("%s is dropped, not sent, even under u1's token", async (_l, endpoint) => {
      getToken.mockResolvedValue(jwt("u1"));
      writeLegacy([legacy("l1", endpoint)]);
      await expect(flushQueue()).resolves.toBe(0);
      expect(fetchMock()).not.toHaveBeenCalled();
      expect(await pendingWrites()).toBe(0);
    });
    it("a legacy grades write is kept like other user data", async () => {
      getToken.mockResolvedValue(jwt("u2"));
      writeLegacy([legacy("g1", "/api/student/subject-grades", "PUT")]);
      await flushQueue();
      expect(fetchMock()).not.toHaveBeenCalled();
      expect(readQueue().map((i) => i.id)).toEqual(["g1"]);
    });
  });

  describe("order and mixed queues", () => {
    it("replays in queue order under the owner's token, mixing legacy and stamped items", async () => {
      const t1 = jwt("u1");
      getToken.mockResolvedValue(t1);
      writeLegacy([legacy("l1", "/api/career/saved"), legacy("l2", "/api/career/notes")]);
      await queueWrite({ endpoint: "/api/student/guidance-path", method: "PUT", body: {} });
      await queueWrite({ endpoint: "/api/career/saved/s1", method: "DELETE" });
      await expect(flushQueue()).resolves.toBe(4);
      expect(sentPaths()).toEqual(["/api/career/saved", "/api/career/notes", "/api/student/guidance-path", "/api/career/saved/s1"]);
      expect(new Set(sentAuth())).toEqual(new Set([`Bearer ${t1}`]));
      expect(writes().map((c) => c[1].headers["Idempotency-Key"]).slice(0, 2)).toEqual(["l1", "l2"]);
    });
    it("an unrecognised legacy item in the middle is dropped without disturbing the order of the rest", async () => {
      getToken.mockResolvedValue(jwt("u1"));
      writeLegacy([legacy("l1", "/api/career/saved"), legacy("l2", "/api/other"), legacy("l3", "/api/career/notes")]);
      await expect(flushQueue()).resolves.toBe(2);
      expect(sentPaths()).toEqual(["/api/career/saved", "/api/career/notes"]);
    });
    it("a transport failure stops the pass and keeps the failed item and everything after it, in order", async () => {
      getToken.mockResolvedValue(jwt("u1"));
      await queueWrite({ endpoint: "/api/a", method: "POST" });
      await queueWrite({ endpoint: "/api/b", method: "POST" });
      await queueWrite({ endpoint: "/api/c", method: "POST" });
      global.fetch = jest.fn()
        .mockResolvedValueOnce({ ok: true, status: 200 } as Response)
        .mockRejectedValueOnce(new TypeError("Network request failed")) as typeof fetch;
      await expect(flushQueue()).resolves.toBe(1);
      expect(readQueue().map((i) => i.endpoint)).toEqual(["/api/b", "/api/c"]);
    });
    it("a kept item of another owner does not stop later items, and stays queued", async () => {
      getToken.mockResolvedValue(jwt("u1"));
      await queueWrite({ endpoint: "/api/career/saved", method: "POST", body: {}, ownerUserId: "u2" });
      await queueWrite({ endpoint: "/api/career/notes", method: "POST", body: {}, ownerUserId: "u1" });
      await expect(flushQueue()).resolves.toBe(1);
      expect(sentPaths()).toEqual(["/api/career/notes"]);
      expect(readQueue().map((i) => i.endpoint)).toEqual(["/api/career/saved"]);
    });
    it("stamped analytics events and unrecognised endpoints of another owner are dropped, never sent", async () => {
      getToken.mockResolvedValue(jwt("u2"));
      await queueWrite({ endpoint: "/api/analytics/learning-interest/event", method: "POST", body: {}, ownerUserId: "u1" });
      await queueWrite({ endpoint: "/api/something/else", method: "POST", body: {}, ownerUserId: "u1" });
      await flushQueue();
      expect(fetchMock()).not.toHaveBeenCalled();
      expect(await pendingWrites()).toBe(0);
    });
  });

  describe("an unexpected failure of the owner check", () => {
    it("keeps a stamped item and a legacy item queued, sends neither, and does not abort the pass", async () => {
      getToken.mockResolvedValue(jwt("u1"));
      writeLegacy([legacy("l1", "/api/career/saved")]);
      await queueWrite({ endpoint: "/api/career/notes", method: "POST", body: {} });
      await queueWrite({ endpoint: "/api/student/guidance-path", method: "PUT", body: {} });
      const spy = jest.spyOn(onboardingDraft, "checkedWriteHeaders")
        .mockRejectedValueOnce(new Error("boom"))
        .mockRejectedValueOnce(new Error("boom"));
      await expect(flushQueue()).resolves.toBe(1);
      spy.mockRestore();
      expect(sentPaths()).toEqual(["/api/student/guidance-path"]);
      expect(readQueue().map((i) => i.endpoint)).toEqual(["/api/career/saved", "/api/career/notes"]);
    });
  });

  describe("a failed owner check holds back later items of the same family", () => {
    it("a transient check failure on a saved add keeps it and does not replay the later saved removal ahead of it", async () => {
      getToken.mockResolvedValue(jwt("u1"));
      await queueWrite({ endpoint: "/api/career/saved", method: "POST", body: { entityId: "x" } });
      await queueWrite({ endpoint: "/api/career/saved/s1", method: "DELETE" });
      await queueWrite({ endpoint: "/api/career/notes", method: "POST", body: {} });
      const spy = jest.spyOn(onboardingDraft, "checkedWriteHeaders").mockRejectedValueOnce(new Error("boom"));
      await expect(flushQueue()).resolves.toBe(1);
      spy.mockRestore();
      expect(sentPaths()).toEqual(["/api/career/notes"]);
      expect(readQueue().map((i) => i.endpoint)).toEqual(["/api/career/saved", "/api/career/saved/s1"]);
      await expect(flushQueue()).resolves.toBe(2);
      expect(sentPaths().slice(1)).toEqual(["/api/career/saved", "/api/career/saved/s1"]);
    });
    it("with no session to check against, a kept item still holds back later items of its family", async () => {
      getToken.mockResolvedValue(jwt("u1"));
      await queueWrite({ endpoint: "/api/career/saved", method: "POST", body: { entityId: "x" } });
      await queueWrite({ endpoint: "/api/career/saved/s1", method: "DELETE" });
      await queueWrite({ endpoint: "/api/career/notes", method: "POST", body: {} });
      const spy = jest.spyOn(onboardingDraft, "checkedWriteHeaders").mockResolvedValueOnce(undefined);
      await expect(flushQueue()).resolves.toBe(1);
      spy.mockRestore();
      expect(sentPaths()).toEqual(["/api/career/notes"]);
      expect(readQueue().map((i) => i.endpoint)).toEqual(["/api/career/saved", "/api/career/saved/s1"]);
    });
    it("another owner's items of the same family are not held back", async () => {
      getToken.mockResolvedValue(jwt("u1"));
      await queueWrite({ endpoint: "/api/career/saved", method: "POST", body: {}, ownerUserId: "u2" });
      await queueWrite({ endpoint: "/api/career/saved", method: "POST", body: {}, ownerUserId: "u1" });
      await expect(flushQueue()).resolves.toBe(1);
      expect(readQueue().map((i) => i.ownerUserId)).toEqual(["u2"]);
    });
  });

  describe("a full queue evicts the least valuable writes first", () => {
    it("drops the oldest analytics/unrecognised item before user data, and keeps order", async () => {
      const items = Array.from({ length: 1000 }, (_, i) => legacy(`i${i}`, i === 0 ? "/api/career/saved" : i === 1 ? "/api/career/notes" : "/api/other"));
      writeLegacy(items);
      const added = await queueWrite({ endpoint: "/api/student/guidance-path", method: "PUT", body: {} });
      expect(added.queued).toBe(true);
      const ids = readQueue().map((i) => i.id);
      expect(ids).toHaveLength(1000);
      expect(ids.slice(0, 2)).toEqual(["i0", "i1"]); // user data kept although oldest
      expect(ids).not.toContain("i2"); // the oldest non-valuable went
      expect(ids[ids.length - 1]).toBe(added.id);
      expect(ids.slice(2, 5)).toEqual(["i3", "i4", "i5"]);
    });
    it("evicts user data only when nothing else is left", async () => {
      writeLegacy(Array.from({ length: 1000 }, (_, i) => legacy(`i${i}`, "/api/career/saved")));
      await queueWrite({ endpoint: "/api/career/notes", method: "POST", body: {} });
      const ids = readQueue().map((i) => i.id);
      expect(ids).toHaveLength(1000);
      expect(ids).not.toContain("i0");
      expect(ids[0]).toBe("i1");
    });
    it("a new analytics write into a queue full of user data is the one evicted, and queueWrite says so", async () => {
      writeLegacy(Array.from({ length: 1000 }, (_, i) => legacy(`i${i}`, "/api/career/saved")));
      const result = await queueWrite({ endpoint: "/api/other", method: "POST", body: {} });
      expect(result.queued).toBe(false);
      const ids = readQueue().map((i) => i.id);
      expect(ids).toHaveLength(1000);
      expect(ids[0]).toBe("i0");
    });
  });
});
