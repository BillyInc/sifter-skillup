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

import AsyncStorage from "@react-native-async-storage/async-storage";
import {
  dropRefusedWrite, flushQueue, getCachedStale, onQueueFlushed, pendingWrites, queueGuidancePath, queueNote, queueWrite, queuedNote, refusedNote,
  setCached, setCareerCacheIdentity, takeTurn,
} from "./careerCache";
import { API } from "./api";
import { jwt } from "@/lib/testing/staleTabHarness";

/** Offline notes: sent once, by their owner only, and never dropped unseen. */
const getToken = API.getToken as jest.Mock;
const fetchMock = () => global.fetch as jest.Mock;
const note = (body: string, entityId = "o1") => ({ entityType: "opportunity", entityId, body });
const sentBodies = () => fetchMock().mock.calls.filter((c) => c[1].body).map((c) => JSON.parse(c[1].body).body);
const reply = (status: number, json: unknown = { success: true, data: { status: "real" } }) =>
  ({ ok: status < 300, status, json: async () => json }) as Response;
function deferred<T>() {
  let resolve!: (v: T) => void;
  const promise = new Promise<T>((r) => { resolve = r; });
  return { promise, resolve };
}
const settle = () => new Promise((r) => setTimeout(r, 0));

beforeEach(async () => {
  await setCareerCacheIdentity(null);
  mockStorage.clear();
  await setCareerCacheIdentity("u1");
  getToken.mockReset().mockResolvedValue(jwt("u1"));
  // The list of notes, which is looked at before one is sent again, is empty.
  global.fetch = jest.fn(async (_url: string, init: RequestInit) =>
    reply(200, { success: true, data: { status: "real", data: init.method === "GET" ? [] : null } })) as unknown as typeof fetch;
});

describe.each([
  ["a note on an item", "/api/career/notes", note("mine")],
  ["another change", "/api/career/plans", { body: "mine" }],
])("a change that is sent directly, where there are no browser locks, and %s", (_name, endpoint, body) => {
  const queue = () => queueWrite({ endpoint, method: "POST", body });

  it("goes after the pass under way", async () => {
    const answer = deferred<Response>();
    fetchMock().mockImplementationOnce(() => answer.promise);
    await queue();
    const pass = flushQueue();
    for (let i = 0; i < 20; i += 1) await settle();
    expect(fetchMock()).toHaveBeenCalledTimes(1);
    const direct = jest.fn(async () => "sent");
    const turn = takeTurn(null, direct);
    for (let i = 0; i < 20; i += 1) await settle();
    expect(direct).not.toHaveBeenCalled();
    answer.resolve(reply(200));
    await pass;
    expect(await turn).toBe("sent");
  });

  it("goes before a later pass", async () => {
    const direct = deferred<string>();
    const turn = takeTurn(null, () => direct.promise);
    await queue();
    const pass = flushQueue();
    for (let i = 0; i < 20; i += 1) await settle();
    expect(sentBodies()).toEqual([]);
    direct.resolve("sent");
    await turn;
    await pass;
    expect(sentBodies()).toEqual(["mine"]);
  });
});

describe("sending", () => {
  it("overlapping flushes send a note once, and all of them wait for it", async () => {
    await queueNote(note("a"));
    const gate = deferred<Response>();
    fetchMock().mockReturnValueOnce(gate.promise);
    const passes = [flushQueue(), flushQueue()];
    await settle();
    passes.push(flushQueue(), flushQueue());
    await settle();
    expect(fetchMock()).toHaveBeenCalledTimes(1);
    gate.resolve(reply(200));
    await Promise.all(passes);
    expect(fetchMock()).toHaveBeenCalledTimes(1);
    expect(await pendingWrites()).toBe(0);
  });

  it("a flush asked for during another one covers a note queued since", async () => {
    await queueNote(note("a"));
    const gate = deferred<Response>();
    fetchMock().mockReturnValueOnce(gate.promise);
    const first = flushQueue();
    await settle();
    await queueNote(note("b", "o2"));
    const second = flushQueue();
    gate.resolve(reply(200));
    await Promise.all([first, second]);
    expect(sentBodies()).toEqual(["a", "b"]);
  });

  it("forgets a sent note before starting on the next, in case the page closes", async () => {
    await queueNote(note("a"));
    await queueNote(note("b", "o2"));
    const gate = deferred<Response>();
    fetchMock().mockResolvedValueOnce(reply(200)).mockReturnValueOnce(gate.promise);
    const pass = flushQueue();
    while (fetchMock().mock.calls.length < 2) await settle();
    const left = [await queuedNote("opportunity", "o1"), await queuedNote("opportunity", "o2")];
    gate.resolve(reply(200));
    await pass;
    expect(left.map((item) => item?.body)).toEqual([undefined, "b"]);
  });

  it("tells listeners which notes were sent, only after they left the queue", async () => {
    const { id } = await queueNote(note("a"));
    const seen: string[][] = [];
    const stop = onQueueFlushed((ids) => { seen.push([...ids]); });
    fetchMock().mockRejectedValueOnce(new TypeError("offline"));
    await flushQueue();
    expect(seen.length).toBeGreaterThan(0); // told also when nothing was sent
    expect(seen.flat()).toEqual([]);
    await flushQueue();
    stop();
    await flushQueue();
    expect(seen.flat()).toEqual([id]);
  });

  it("uses a lock shared by all tabs on web", async () => {
    const request = jest.fn((_name: string, run: () => Promise<unknown>) => run());
    const before = Object.getOwnPropertyDescriptor(globalThis, "navigator");
    Object.defineProperty(globalThis, "navigator", { configurable: true, value: { locks: { request } } });
    try {
      await queueNote(note("a"));
      await flushQueue();
    } finally {
      if (before) Object.defineProperty(globalThis, "navigator", before);
      else delete (globalThis as { navigator?: unknown }).navigator;
    }
    const names = request.mock.calls.map((c) => c[0]);
    expect(names).toContain("sifter-career-queue-flush");
    expect(names).toContain("sifter-career-queue-flush-notes");
    expect(names).toContain("sifter-career-queue-store");
  });

  it.each([
    ["the server is busy", reply(429), {}],
    ["the session has ended", reply(401), {}],
    ["the server fails", reply(503), { unclear: "yes" }],
  ])("keeps the note, and does not report it sent, when %s", async (_name, response, more) => {
    const { id } = await queueNote(note("a"));
    fetchMock().mockResolvedValueOnce(response);
    const seen: string[] = [];
    const stop = onQueueFlushed((ids) => { seen.push(...ids); });
    await flushQueue();
    expect(seen).toEqual([]);
    expect(await queuedNote("opportunity", "o1")).toEqual({ id, body: "a", ...more });
    await flushQueue();
    stop();
    expect(seen).toEqual([id]);
  });

  it.each([
    ["the server says it was not stored", reply(200, { success: false, message: "Could not save that note." })],
    ["notes are unavailable", reply(200, { success: true, data: { status: "coming_soon" } })],
    ["the note is refused", reply(400)],
  ])("keeps the text but stops sending it when %s, until it is saved again", async (_name, response) => {
    const { id } = await queueNote(note("a"));
    fetchMock().mockResolvedValueOnce(response);
    const seen: { sent: string[]; refused: string[] } = { sent: [], refused: [] };
    const stop = onQueueFlushed((sent, refused) => { seen.sent.push(...sent); seen.refused.push(...refused); });
    await flushQueue();
    stop();
    expect(seen).toEqual({ sent: [], refused: [id] });
    expect(await queuedNote("opportunity", "o1")).toEqual({ id, body: "a", refused: true });
    expect(await refusedNote("opportunity", "o1")).toEqual({ id, body: "a", refused: true });
    expect(await pendingWrites()).toBe(0);
    await flushQueue();
    await flushQueue();
    expect(fetchMock()).toHaveBeenCalledTimes(1);

    await queueNote(note("a")); // "Try again"
    expect(await refusedNote("opportunity", "o1")).toBeNull();
    await flushQueue();
    expect(sentBodies()).toEqual(["a", "a"]);
    expect(await queuedNote("opportunity", "o1")).toBeNull();
  });

  it("forgets a refused note only when asked, and never one still waiting", async () => {
    const waiting = await queueNote({ entityType: "global", body: "w" });
    await dropRefusedWrite(waiting.id);
    expect(await pendingWrites()).toBe(1);
    fetchMock().mockResolvedValueOnce(reply(400));
    await flushQueue();
    expect(await refusedNote("global")).toEqual({ id: waiting.id, body: "w", refused: true });
    await dropRefusedWrite(waiting.id);
    expect(await refusedNote("global")).toBeNull();
  });

  it("a saved item is not dropped because the server is busy", async () => {
    await queueWrite({ endpoint: "/api/career/saved", method: "POST", body: { entityId: "x" } });
    fetchMock().mockResolvedValueOnce(reply(429));
    await flushQueue();
    expect(await pendingWrites()).toBe(1);
  });

  it("a refused note does not block the next one", async () => {
    await queueNote(note("bad"));
    await queueNote(note("good", "o2"));
    fetchMock().mockResolvedValueOnce(reply(400));
    await flushQueue();
    expect(sentBodies()).toEqual(["bad", "good"]);
    expect(await queuedNote("opportunity", "o2")).toBeNull();
  });
});

describe("queueing", () => {
  it("a newer save for the same item replaces the waiting one; other items and general notes are left alone", async () => {
    await queueNote(note("first"));
    await queueNote(note("other", "o2"));
    await queueNote({ entityType: "global", body: "g1" });
    await queueNote({ entityType: "global", body: "g2" });
    await queueNote(note("second"));
    expect((await queuedNote("opportunity", "o1"))?.body).toBe("second");
    await flushQueue();
    expect(sentBodies()).toHaveLength(4);
    // Each kind in its own order; notes on items and the rest do not wait for each other.
    expect(sentBodies().filter((body) => !body.startsWith("g"))).toEqual(["other", "second"]);
    expect(sentBodies().filter((body) => body.startsWith("g"))).toEqual(["g1", "g2"]);
  });

  it("saving the same text again keeps the waiting note", async () => {
    const first = await queueNote(note("same"));
    const again = await queueNote(note("same"));
    expect(again.id).toBe(first.id);
    expect(await pendingWrites()).toBe(1);
  });

  it("does not show an update to an existing note as this item's new note", async () => {
    await queueWrite({ endpoint: "/api/career/notes", method: "POST", body: { ...note("edit"), id: "n1" } });
    expect(await queuedNote("opportunity", "o1")).toBeNull();
  });
});

describe("changing account", () => {
  it("a note kept by a 'continue later' sign-out is sent when its owner returns, never as a guest", async () => {
    await queueNote(note("mine"));
    await setCareerCacheIdentity(null, { keepStored: true });
    await setCareerCacheIdentity("guest", { dropOthers: false });
    getToken.mockResolvedValue(jwt("guest"));
    expect(await queuedNote("opportunity", "o1")).toBeNull();
    await flushQueue();
    expect(fetchMock()).not.toHaveBeenCalled();
    const own = jwt("u1");
    getToken.mockResolvedValue(own);
    await setCareerCacheIdentity("u1", { dropOthers: true });
    await flushQueue();
    expect(sentBodies()).toEqual(["mine"]);
    expect(fetchMock().mock.calls[0][1].headers.Authorization).toBe(`Bearer ${own}`);
  });

  it("another full account signing in removes what was left behind, and keeps its own", async () => {
    await queueNote(note("mine"));
    await setCached("saved_items", { a: 1 }, 1000);
    await setCareerCacheIdentity(null, { keepStored: true });
    expect([...mockStorage.keys()].some((k) => k.includes("u1"))).toBe(true);
    await setCareerCacheIdentity("u2");
    await setCached("saved_items", { b: 2 }, 1000);
    await setCareerCacheIdentity("u2", { dropOthers: true });
    expect([...mockStorage.keys()].filter((k) => k.includes("u1"))).toEqual([]);
    expect(await getCachedStale("saved_items")).toEqual({ b: 2 });
  });

  it("an ordinary sign-out still removes everything", async () => {
    await queueNote(note("mine"));
    await setCareerCacheIdentity(null);
    expect([...mockStorage.keys()].filter((k) => k.includes("u1"))).toEqual([]);
  });

  it("a full sign-out also removes the notes other accounts left on this device", async () => {
    await queueNote(note("mine"));
    await setCached("saved_items", { a: 1 }, 1000);
    await setCareerCacheIdentity(null, { keepStored: true });
    await setCareerCacheIdentity("u2");
    await queueNote(note("theirs"));
    expect([...mockStorage.keys()].some((k) => k.includes("u1"))).toBe(true);
    await setCareerCacheIdentity(null);
    expect([...mockStorage.keys()].filter((k) => /u1|u2/.test(k))).toEqual([]);
  });

  it("a note sent while its owner signs out is not kept and sent a second time", async () => {
    await queueNote(note("mine"));
    const gate = deferred<Response>();
    fetchMock().mockReturnValueOnce(gate.promise);
    const pass = flushQueue();
    await settle();
    await setCareerCacheIdentity(null, { keepStored: true });
    await setCareerCacheIdentity("guest");
    gate.resolve(reply(200));
    await pass;
    await setCareerCacheIdentity("u1");
    await flushQueue();
    expect(fetchMock()).toHaveBeenCalledTimes(1);
  });
});

it("a write is never put in, or taken out of, the queue of whoever signs in while it is being queued", async () => {
  await queueNote(note("mine"));
  await setCareerCacheIdentity(null, { keepStored: true });
  await setCareerCacheIdentity("u2");
  await queueNote(note("theirs"));
  await setCareerCacheIdentity(null, { keepStored: true });
  for (const write of [
    () => queueNote(note("late")),
    () => queueWrite({ endpoint: "/api/career/saved", method: "POST", body: { entityType: "role", entityId: "r" } }),
    () => queueGuidancePath(null, { path: {} }),
  ]) {
    await setCareerCacheIdentity("u1");
    // The queue has been asked for, and is not read yet.
    const gate = deferred<void>();
    const asked = deferred<void>();
    (AsyncStorage.getItem as jest.Mock).mockImplementationOnce(async (key: string) => { asked.resolve(); await gate.promise; return mockStorage.get(key) ?? null; });
    const writing = write();
    await asked.promise;
    await setCareerCacheIdentity(null, { keepStored: true });
    await setCareerCacheIdentity("u2");
    gate.resolve();
    await expect(writing).rejects.toThrow("CAREER_ACCOUNT_CHANGED");
    expect(await pendingWrites()).toBe(1);
    expect((await queuedNote("opportunity", "o1"))?.body).toBe("theirs");
    await setCareerCacheIdentity(null, { keepStored: true });
  }
  await setCareerCacheIdentity("u1");
  expect((await queuedNote("opportunity", "o1"))?.body).toBe("mine");
});

it("a write from before writes had an owner is not sent for whoever signs in meanwhile", async () => {
  await queueNote(note("first"));
  await queueNote(note("second", "o2"));
  const [key] = [...mockStorage.keys()].filter((name) => name.includes("write_queue"));
  const envelope = JSON.parse(mockStorage.get(key)!);
  const ops = JSON.parse(Buffer.from(envelope.combined, "base64").toString()).map(({ ownerUserId: _owner, ...op }: { ownerUserId: string }) => op);
  mockStorage.set(key, JSON.stringify({ ...envelope, combined: Buffer.from(JSON.stringify(ops)).toString("base64") }));
  const gate = deferred<Response>();
  fetchMock().mockReturnValueOnce(gate.promise);
  const flushing = flushQueue();
  while (!fetchMock().mock.calls.length) await settle();
  await setCareerCacheIdentity(null, { keepStored: true });
  getToken.mockResolvedValue(jwt("u2"));
  await setCareerCacheIdentity("u2");
  gate.resolve(reply(200));
  await flushing;
  expect(sentBodies()).toEqual(["first"]);
});
