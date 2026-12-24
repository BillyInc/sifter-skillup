/**
 * Several saves of one note: slow, failed, on a page that is closed, and in two
 * tabs. The real careerData and careerCache run. A tab is a copy of both on the
 * storage and the locks that all tabs share; only those, encryption and the
 * network are faked. What must hold: the newest text the learner pressed Save on
 * is the latest note on the account, and it is what a page shows on return.
 */
const mockStore = new Map<string, string>();
let mockStorageFull = false;
jest.mock("react-native", () => ({ Platform: { OS: "web" } }));
jest.mock("@react-native-async-storage/async-storage", () => ({
  __esModule: true,
  default: {
    getItem: async (key: string) => mockStore.get(key) ?? null,
    setItem: async (key: string, value: string) => {
      if (mockStorageFull && key.includes("write_queue") && value.length > (mockStore.get(key)?.length ?? 0)) throw new Error("QuotaExceededError");
      mockStore.set(key, value);
    },
    removeItem: async (key: string) => { mockStore.delete(key); },
    getAllKeys: async () => [...mockStore.keys()],
    multiRemove: async (keys: string[]) => { keys.forEach((key) => mockStore.delete(key)); },
  },
}));
let mockToken: string | null = null;
jest.mock("./api", () => {
  const { ApiError } = jest.requireActual("./errors");
  return {
    API_BASE: "https://example.invalid",
    API: { getToken: async () => mockToken },
    request: async (path: string, init: RequestInit = {}) => {
      const res = await fetch(`https://example.invalid${path}`, init);
      const reply = await res.json();
      if (!res.ok || !reply.success) throw new ApiError("no", res.status);
      return reply.data;
    },
  };
});
jest.mock("expo-secure-store", () => ({}));
jest.mock("expo-crypto", () => {
  class Key {
    static generate = async () => new Key();
    static import = () => new Key();
    encoded = async () => "k";
  }
  return {
    AESEncryptionKey: Key,
    AESKeySize: { AES256: 256 },
    AESSealedData: { fromCombined: (value: string) => value },
    aesEncryptAsync: async (value: Uint8Array) => ({ combined: async () => Buffer.from(value).toString("base64") }),
    aesDecryptAsync: async (value: string) => Buffer.from(value, "base64"),
  };
});
jest.mock("@craftzdog/react-native-buffer", () => ({ Buffer: require("buffer").Buffer }));
jest.mock("./deviceId", () => ({ getOrCreateDeviceId: async () => "device-1" }));

import { jwt } from "@/lib/testing/staleTabHarness";

type Cache = typeof import("./careerCache");
type Data = typeof import("./careerData");
interface Tab { cache: Cache; save: (body: string, on?: string) => Promise<string>; shows: (on?: string) => Promise<string | undefined>; close: () => void }
interface Post { body: string; on: string; auth: string; answer: () => Promise<void>; lose: () => Promise<void>; answerLost: () => Promise<void>; reply: (status: number, json?: unknown) => Promise<void> }

const settle = async () => { for (let i = 0; i < 25; i += 1) await new Promise((r) => setTimeout(r, 0)); };
let rows: { on: string; body: string }[] = [];
let posts: Post[] = [];
let online = true;
/** Answer every request at once, instead of when the test says so. */
let atOnce = false;
const onAccount = (on = "p-1") => rows.filter((row) => row.on === on).map((row) => row.body);

const reply = (status: number, json: unknown): Response => ({ ok: status < 300, status, json: async () => json }) as unknown as Response;
const real = (data: unknown) => reply(200, { success: true, data: { status: "real", data } });

function serve(url: string, init: RequestInit = {}): Promise<Response> {
  if (!online) return Promise.reject(new TypeError("Network request failed"));
  const auth = (init.headers as Record<string, string> | undefined)?.Authorization ?? "";
  if (init.method !== "POST") {
    const on = new URL(url).searchParams.get("entity_id");
    return Promise.resolve(real(rows.filter((row) => row.on === on).reverse()));
  }
  const { body, entityId: on } = JSON.parse(String(init.body));
  const store = () => { rows.push({ on, body }); return real({ body }); };
  if (atOnce) return Promise.resolve(store());
  return new Promise<Response>((resolve, reject) => {
    const drop = () => reject(new TypeError("Network request failed"));
    posts.push({
      body, on, auth,
      answer: async () => { resolve(store()); await settle(); },
      lose: async () => { drop(); await settle(); },
      answerLost: async () => { store(); drop(); await settle(); },
      reply: async (status, json = {}) => { resolve(reply(status, json)); await settle(); },
    });
  });
}

/** Locks as browsers have them: closing a page lets go of what it holds. */
let letGo: () => void = () => undefined;
let closing = new Promise<void>((resolve) => { letGo = resolve; });
const tails = new Map<string, Promise<unknown>>();
const locks = {
  request: (name: string, run: () => Promise<unknown>) => {
    const mine = (tails.get(name) ?? Promise.resolve()).then(() => Promise.race([run(), closing]));
    tails.set(name, mine.catch(() => undefined));
    return mine;
  },
};

async function openTab(user = "u1"): Promise<Tab> {
  let cache!: Cache;
  let data!: Data;
  jest.isolateModules(() => {
    cache = require("./careerCache");
    data = require("./careerData");
  });
  await cache.setCareerCacheIdentity(user);
  return {
    cache,
    save: async (body, on = "p-1") => (await data.careerData.upsertNote("programme", on, body)).status,
    // What a page shows when it opens (see NotesWidget).
    shows: async (on = "p-1") =>
      cache.noteBeingSaved("programme", on)?.body
      ?? (await cache.queuedNote("programme", on))?.body
      ?? (await data.careerData.getNotes("programme", on)).data?.[0]?.body,
    close: () => { letGo(); closing = new Promise<void>((resolve) => { letGo = resolve; }); },
  };
}

const before = Object.getOwnPropertyDescriptor(globalThis, "navigator");
beforeAll(() => {
  (globalThis as { window?: unknown }).window ??= { addEventListener: () => undefined, removeEventListener: () => undefined };
  Object.defineProperty(globalThis, "navigator", { configurable: true, value: { locks } });
});
afterAll(() => { if (before) Object.defineProperty(globalThis, "navigator", before); });
beforeEach(() => {
  mockStore.clear(); tails.clear();
  mockStorageFull = false; mockToken = jwt("u1");
  rows = []; posts = []; online = true; atOnce = false;
  global.fetch = serve as typeof fetch;
});

// Requests without an answer would keep their timers.
afterEach(async () => { online = false; for (const post of posts) await post.lose(); });

it("a slow older save that is lost does not follow or replace a newer one", async () => {
  const tab = await openTab();
  const older = tab.save("older");
  await settle();
  const newer = tab.save("newer"); // from the page the learner came back to
  await settle();
  expect(posts.map((post) => post.body)).toEqual(["older"]); // one at a time
  expect(await tab.shows()).toBe("newer");
  await posts[0].lose();
  expect(posts.map((post) => post.body)).toEqual(["older", "newer"]);
  await posts[1].answer();
  expect(await Promise.all([older, newer])).toEqual(["pending", "real"]);
  await tab.cache.flushQueue();
  expect(onAccount()).toEqual(["newer"]);
  expect(posts).toHaveLength(2);
});

it("a connection that fails for a moment is tried again at once, and only then does the note wait", async () => {
  const tab = await openTab();
  const saving = tab.save("mine");
  await settle();
  await posts[0].lose();
  expect(posts).toHaveLength(2);
  await posts[1].lose();
  expect(await saving).toBe("pending");
  expect(posts).toHaveLength(2);
  expect(await tab.shows()).toBe("mine");
});

it("a note that was replaced while others were being sent is not sent at all", async () => {
  const tab = await openTab();
  online = false;
  await tab.save("other", "p-0");
  await tab.save("older");
  online = true;
  const pass = tab.cache.flushQueue();
  await settle();
  const newer = tab.save("newer");
  await settle();
  expect(posts.map((post) => post.body)).toEqual(["other"]);
  await posts[0].answer();
  await pass;
  expect(posts.map((post) => post.body)).toEqual(["other", "newer"]);
  await posts[1].answer();
  expect(await newer).toBe("real");
  expect(onAccount()).toEqual(["newer"]);
});

it("the older save arrives, then the newer one, and the newest shows", async () => {
  const tab = await openTab();
  const saves = [tab.save("older")];
  await settle();
  saves.push(tab.save("newer"));
  await settle();
  await posts[0].answer();
  await posts[1].answer();
  expect(await Promise.all(saves)).toEqual(["real", "real"]);
  expect(onAccount()).toEqual(["older", "newer"]);
  expect(await tab.shows()).toBe("newer");
});

describe("the page closes before the answer", () => {
  it("A held, B and C saved, A answered, closed while B or C is sent: C is kept and sent last", async () => {
    const tab = await openTab();
    void tab.save("A");
    await settle();
    void tab.save("B");
    await settle();
    void tab.save("C");
    await settle();
    await posts[0].answer();
    expect(posts.map((post) => post.body)).toEqual(["A", "C"]); // B was never the newest when its turn came
    tab.close();

    const next = await openTab();
    expect(await next.shows()).toBe("C");
    atOnce = true;
    await next.cache.flushQueue();
    expect(onAccount()).toEqual(["A", "C"]);
    expect(await next.shows()).toBe("C");
  });

  it("A held, B saved, A's connection drops, closed while the next is sent: B is kept", async () => {
    const tab = await openTab();
    void tab.save("A");
    await settle();
    void tab.save("B");
    await settle();
    await posts[0].lose();
    tab.close();
    const next = await openTab();
    expect(await next.shows()).toBe("B");
    atOnce = true;
    await next.cache.flushQueue();
    expect(onAccount()).toEqual(["B"]);
  });

  it("a first save is not lost either, and a newer text saved after the reload wins", async () => {
    const tab = await openTab();
    void tab.save("A");
    await settle();
    tab.close();
    const next = await openTab();
    expect(await next.shows()).toBe("A");
    const saving = next.save("B");
    await settle();
    expect(posts.map((post) => post.body)).toEqual(["A", "B"]);
    await posts[1].answer();
    expect(await saving).toBe("real");
    await next.cache.flushQueue();
    expect(onAccount()).toEqual(["B"]);
  });
});

it("two tabs: the older text of one never follows the newer text of the other", async () => {
  const [one, two] = [await openTab(), await openTab()];
  const older = one.save("older");
  await settle();
  const newer = two.save("newer");
  await settle();
  expect(await one.shows()).toBe("older"); // its own save still runs
  expect(posts).toHaveLength(1);
  await posts[0].lose();
  await posts[1].answer();
  expect(await Promise.all([older, newer])).toEqual(["pending", "real"]);
  await Promise.all([one.cache.flushQueue(), two.cache.flushQueue()]);
  expect(onAccount()).toEqual(["newer"]);
  expect([await one.shows(), await two.shows()]).toEqual(["newer", "newer"]);
});

it("the same text saved again, in either tab, is sent once", async () => {
  const [one, two] = [await openTab(), await openTab()];
  const saves = [one.save("same"), one.save("same"), two.save("same")];
  await settle();
  await posts[0].answer();
  await Promise.all(saves);
  expect(posts).toHaveLength(1);
  expect(onAccount()).toEqual(["same"]);
});

it("a note that arrived although its answer was lost is not added a second time", async () => {
  const tab = await openTab();
  const saving = tab.save("mine");
  await settle();
  await posts[0].answerLost();
  expect(await saving).toBe("real"); // the second try sees it there
  expect(posts).toHaveLength(1);
  expect(onAccount()).toEqual(["mine"]);
  expect(await tab.cache.pendingWrites()).toBe(0);
});

it("one that did not arrive is sent again, also when the account has the same older text further back", async () => {
  rows = [{ on: "p-1", body: "mine" }, { on: "p-1", body: "other" }];
  const tab = await openTab();
  void tab.save("mine");
  await settle();
  atOnce = true;
  await posts[0].lose();
  expect(onAccount()).toEqual(["mine", "other", "mine"]);
});

it("other notes do not wait for one the server fails on", async () => {
  const tab = await openTab();
  const [a, b] = [tab.save("a", "p-1"), tab.save("b", "p-2")];
  await settle();
  await posts[0].reply(502);
  await posts.find((post) => post.on === "p-2")!.answer();
  expect([await a, await b]).toEqual(["pending", "real"]);
  expect(onAccount("p-2")).toEqual(["b"]);
});

it.each([401, 403])("answers that the learner has to sign in again after a %s, and keeps the text", async (status) => {
  const tab = await openTab();
  const saving = tab.save("mine");
  await settle();
  await posts[0].reply(status);
  expect(await saving).toBe("locked");
  expect(await tab.shows()).toBe("mine");
});

describe("a device that cannot keep the newer note", () => {
  it("sends it directly, after the older one, which is not sent again", async () => {
    const tab = await openTab();
    void tab.save("older");
    await settle();
    mockStorageFull = true;
    const newer = tab.save("a newer and longer text that does not fit any more");
    await settle();
    expect(posts).toHaveLength(1);
    await posts[0].lose();
    await posts[1].answer();
    expect(await newer).toBe("real");
    mockStorageFull = false;
    await tab.cache.flushQueue();
    await settle();
    expect(posts).toHaveLength(2);
    expect(onAccount()).toEqual(["a newer and longer text that does not fit any more"]);
  });

  it("says so when that fails too", async () => {
    mockStorageFull = true;
    const tab = await openTab();
    online = false;
    expect(await tab.save("mine")).toBe("coming_soon");
    online = true;
    const refused = tab.save("mine");
    await settle();
    await posts[0].reply(422);
    expect(await refused).toBe("error");
  });
});

it("signing out keeps nothing of it, and nothing is sent afterwards, also to the next learner", async () => {
  const tab = await openTab();
  const older = tab.save("older");
  await settle();
  const newer = tab.save("newer");
  await settle();
  expect(await tab.cache.unsentWork()).toMatchObject({ notes: 1 });
  mockToken = null;
  await tab.cache.setCareerCacheIdentity(null);
  expect([...mockStore.keys()].filter((key) => key.includes("career"))).toEqual([]);
  await posts[0].lose();
  expect(await Promise.all([older, newer])).toEqual(["coming_soon", "coming_soon"]);
  mockToken = jwt("u2");
  await tab.cache.setCareerCacheIdentity("u2");
  expect(await tab.shows()).toBeUndefined();
  await tab.cache.flushQueue();
  mockToken = jwt("u1");
  await tab.cache.setCareerCacheIdentity("u1");
  expect(tab.cache.noteBeingSaved("programme", "p-1")).toBeUndefined();
  await tab.cache.flushQueue();
  expect(posts).toHaveLength(1);
  expect(rows).toEqual([]);
});

it("a save that still runs at sign-out is not shown to whoever signs in next, or after signing in again", async () => {
  const tab = await openTab();
  void tab.save("mine");
  await settle();
  for (const user of [null, "u2", null, "u1"]) {
    mockToken = user && jwt(user);
    await tab.cache.setCareerCacheIdentity(user);
    expect(tab.cache.noteBeingSaved("programme", "p-1")).toBeUndefined();
    if (user) expect(await tab.shows()).toBeUndefined();
  }
  void tab.save("again");
  await settle();
  await posts[0].answer();
  expect(tab.cache.noteBeingSaved("programme", "p-1")?.body).toBe("again");
});
