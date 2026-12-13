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
 * Queued learning-interest events carry their owner and are replayed only
 * under that owner's token. The queue's other consumers are unchanged.
 */
const EVENT = "/api/analytics/learning-interest/event";
const getToken = API.getToken as jest.Mock;
const fetchMock = () => global.fetch as jest.Mock;

describe("learning-interest events in the offline queue", () => {
  beforeEach(async () => {
    mockStorage.clear();
    await setCareerCacheIdentity("u1");
    await clearQueue();
    jest.clearAllMocks();
    global.fetch = jest.fn().mockResolvedValue({ ok: true, status: 200 } as Response) as typeof fetch;
  });

  it("replays under the owner's own token", async () => {
    const t1 = jwt("u1");
    getToken.mockResolvedValue(t1);
    await queueWrite({ endpoint: EVENT, method: "POST", body: { event_id: "e1" }, ownerUserId: "u1" });
    await expect(flushQueue()).resolves.toBe(1);
    expect(fetchMock()).toHaveBeenCalledTimes(1);
    expect(fetchMock().mock.calls[0][1].headers.Authorization).toBe(`Bearer ${t1}`);
    expect(await pendingWrites()).toBe(0);
  });

  it("replays with the token that was checked, not one read separately", async () => {
    const first = jwt("u1", 1);
    const checked = jwt("u1", 2);
    getToken.mockResolvedValueOnce(first).mockResolvedValue(checked);
    await queueWrite({ endpoint: EVENT, method: "POST", body: { event_id: "e1" }, ownerUserId: "u1" });
    await flushQueue();
    expect(fetchMock().mock.calls[0][1].headers.Authorization).toBe(`Bearer ${checked}`);
  });

  it("queued under u1 then flushed while the stored token is u2's: sends nothing and drops it", async () => {
    getToken.mockResolvedValue(jwt("u2"));
    await queueWrite({ endpoint: EVENT, method: "POST", body: { event_id: "e1" }, ownerUserId: "u1" });
    await flushQueue();
    expect(fetchMock()).not.toHaveBeenCalled();
    expect(await pendingWrites()).toBe(0);
  });

  it("drops a legacy item that has no owner instead of sending it under an unknown token", async () => {
    getToken.mockResolvedValue(jwt("u1"));
    await queueWrite({ endpoint: EVENT, method: "POST", body: { event_id: "legacy" } });
    await flushQueue();
    expect(fetchMock()).not.toHaveBeenCalled();
    expect(await pendingWrites()).toBe(0);
  });

  it("does not change other queued writes: they replay under the stored token, and order is kept", async () => {
    const t2 = jwt("u2");
    getToken.mockResolvedValue(t2);
    await queueWrite({ endpoint: "/api/first", method: "POST", body: {} });
    await queueWrite({ endpoint: EVENT, method: "POST", body: { event_id: "e1" }, ownerUserId: "u1" });
    await queueWrite({ endpoint: "/api/second", method: "POST", body: {} });
    await expect(flushQueue()).resolves.toBe(2);
    const sent = fetchMock().mock.calls.map((c) => [String(c[0]).replace("https://example.invalid", ""), c[1].headers.Authorization]);
    expect(sent).toEqual([["/api/first", `Bearer ${t2}`], ["/api/second", `Bearer ${t2}`]]);
    expect(await pendingWrites()).toBe(0);
  });

  it("an unexpected failure of the owner check keeps that item queued and does not stop the pass or lose consumed items", async () => {
    getToken.mockResolvedValue(jwt("u1"));
    await queueWrite({ endpoint: EVENT, method: "POST", body: { event_id: "e1" }, ownerUserId: "u1" });
    await queueWrite({ endpoint: "/api/other", method: "POST", body: {} });
    await queueWrite({ endpoint: EVENT, method: "POST", body: { event_id: "e2" }, ownerUserId: "u1" });
    const spy = jest.spyOn(onboardingDraft, "checkedWriteHeaders").mockRejectedValueOnce(new Error("boom"));
    await expect(flushQueue()).resolves.toBe(2);
    spy.mockRestore();
    const sent = fetchMock().mock.calls.map((c) => String(c[0]).replace("https://example.invalid", ""));
    expect(sent).toEqual(["/api/other", EVENT]);
    expect(await pendingWrites()).toBe(1);
    // the kept item is retried by the next flush
    await expect(flushQueue()).resolves.toBe(1);
    expect(await pendingWrites()).toBe(0);
  });
});
