/**
 * Several saves of one note: slow, failed, on a page that is closed, and in two
 * tabs. The real careerData and careerCache run. A tab is a copy of both on the
 * storage and the locks that all tabs share; only those, encryption and the
 * network are faked. What must hold: the newest text the learner pressed Save on
 * is the latest note on the account, and it is what a page shows on return.
 */
const mockStore = new Map<string, string>();
let mockStorageFull = false;
let mockStorageBroken = false;
jest.mock("react-native", () => ({ Platform: { OS: "web" } }));
jest.mock("@react-native-async-storage/async-storage", () => ({
  __esModule: true,
  default: {
    getItem: async (key: string) => mockStore.get(key) ?? null,
    setItem: async (key: string, value: string) => {
      if (mockStorageBroken) throw new Error("broken");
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
interface Tab { cache: Cache; data: Data; save: (body: string, on?: string) => Promise<string>; shows: (on?: string) => Promise<string | undefined>; close: () => void }
interface Post { path: string; body: string; on: string; auth: string; answer: () => Promise<void>; lose: () => Promise<void>; answerLost: () => Promise<void>; reply: (status: number, json?: unknown) => Promise<void> }

const settle = async () => { for (let i = 0; i < 25; i += 1) await new Promise((r) => setTimeout(r, 0)); };
let rows: { id?: string; on: string; body: string }[] = [];
let posts: Post[] = [];
let online = true;
/** Answer every request at once, instead of when the test says so. */
let atOnce = false;
/** What the list of notes answers instead of the list. */
let noList: (() => Response | Promise<Response>) | null = null;
let lookUps = 0;
const onAccount = (on = "p-1") => rows.filter((row) => row.on === on).map((row) => row.body);

const reply = (status: number, json: unknown): Response => ({ ok: status < 300, status, json: async () => json }) as unknown as Response;
const real = (data: unknown) => reply(200, { success: true, data: { status: "real", data } });

function serve(url: string, init: RequestInit = {}): Promise<Response> {
  if (!online) return Promise.reject(new TypeError("Network request failed"));
  const auth = (init.headers as Record<string, string> | undefined)?.Authorization ?? "";
  if (init.method !== "POST") {
    if (init.method === "DELETE") {
      rows = rows.filter((row) => row.id !== url.split("/").pop());
      return Promise.resolve(real(null));
    }
    lookUps += 1;
    if (noList) return Promise.resolve(noList());
    const on = new URL(url).searchParams.get("entity_id");
    const listed = rows.map((row, index) => ({ id: `n-${index}`, ...row, entityType: "programme", entityId: row.on, updatedAt: "" }));
    return Promise.resolve(real(listed.filter((row) => !on || row.on === on).reverse()));
  }
  const { id, body, entityId: on } = JSON.parse(String(init.body));
  const store = () => {
    if (id) { // an edit makes the note the latest
      const row = { ...rows.find((other) => other.id === id)!, body };
      rows = [...rows.filter((other) => other.id !== id), row];
    } else if (url.endsWith("/notes")) rows.push({ on, body });
    return real({ body });
  };
  if (atOnce) return Promise.resolve(store());
  return new Promise<Response>((resolve, reject) => {
    const drop = () => reject(new TypeError("Network request failed"));
    init.signal?.addEventListener("abort", drop);
    posts.push({
      path: url.replace("https://example.invalid", ""), body, on, auth,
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
    data,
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
  mockStorageFull = mockStorageBroken = false; mockToken = jwt("u1");
  rows = []; posts = []; online = true; atOnce = false; noList = null; lookUps = 0;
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

  it("does not drop a text that another tab saved after it", async () => {
    const [one, two] = [await openTab(), await openTab()];
    mockStorageFull = true;
    const direct = one.save("a long text that does not fit");
    await settle();
    mockStorageFull = false;
    const later = two.save("later");
    await settle();
    expect(posts).toHaveLength(1);
    atOnce = true;
    await posts[0].answer();
    expect(await Promise.all([direct, later])).toEqual(["real", "real"]);
    expect(onAccount()).toEqual(["a long text that does not fit", "later"]);
  });

  it("does not send the older one after it either when the device cannot even remove that", async () => {
    const tab = await openTab();
    online = false;
    await tab.save("older");
    online = true;
    atOnce = true;
    mockStorageBroken = true;
    expect(await tab.save("newer")).toBe("real");
    await tab.cache.flushQueue();
    expect(onAccount()).toEqual(["newer"]);
    mockStorageBroken = false;
    await tab.cache.flushQueue();
    expect(await tab.cache.pendingWrites()).toBe(0); // removed once it can be
    expect(await tab.save("older")).toBe("real"); // unless it is saved again
    expect(onAccount()).toEqual(["newer", "older"]);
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

describe("the account does not say whether a note arrived", () => {
  const GATEWAY = () => reply(504, {});
  const unclear = async (tab: Tab, on = "p-1") => (await tab.cache.queuedNote("programme", on))?.unclear;
  /** The server stores it, and answers with an error. */
  const storedButFailed = async (post: Post, status = 504) => { rows.push({ on: post.on, body: post.body }); await post.reply(status); };

  it.each([
    ["an error", GATEWAY],
    ["notes that are not available", () => reply(200, { success: true, data: { status: "coming_soon", data: null } })],
    ["no readable answer", () => reply(200, "gateway")],
  ])("one press stores one note, however often the queue runs, when the list gives %s", async (_name, answer) => {
    const tab = await openTab();
    const saving = tab.save("mine");
    await settle();
    noList = answer;
    await storedButFailed(posts[0]);
    expect(await saving).toBe("pending");
    expect(await unclear(tab)).toBe("yes");
    await tab.cache.flushQueue();
    expect(await unclear(tab)).toBe("yes");
    await tab.cache.flushQueue();
    expect(await unclear(tab)).toBe("long"); // the learner is told now
    await tab.cache.flushQueue();
    const pressed = tab.save("mine"); // by hand too
    expect(await pressed).toBe("pending");
    expect(posts).toHaveLength(1);
    expect(await tab.shows()).toBe("mine");

    noList = null;
    await tab.cache.flushQueue();
    expect(onAccount()).toEqual(["mine"]);
    expect(posts).toHaveLength(1);
    expect(await tab.cache.pendingWrites()).toBe(0);
  });

  it("is sent once the list shows that it did not arrive, and is no longer called unclear", async () => {
    const tab = await openTab();
    const saving = tab.save("mine");
    await settle();
    noList = GATEWAY;
    await posts[0].reply(503);
    await saving;
    await tab.cache.flushQueue();
    await tab.cache.flushQueue();
    noList = null;
    const pass = tab.cache.flushQueue();
    await settle();
    expect(posts).toHaveLength(2);
    expect(await unclear(tab)).toBeUndefined();
    await posts[1].reply(503); // counted from the start again
    await pass;
    expect(await unclear(tab)).toBe("yes");
    atOnce = true;
    await tab.cache.flushQueue();
    expect(onAccount()).toEqual(["mine"]);
  });

  it("nor when this device is too full to remember that it was tried", async () => {
    const tab = await openTab();
    await tab.cache.queueNote({ entityType: "programme", entityId: "p-1", body: "mine" });
    mockStorageFull = true;
    const pass = tab.cache.flushQueue();
    await settle();
    await storedButFailed(posts[0]);
    await pass;
    await tab.cache.flushQueue();
    expect(posts).toHaveLength(1);
    expect(await tab.cache.pendingWrites()).toBe(0);
  });

  describe("while the account is being looked at", () => {
    const looking = async () => {
      const tab = await openTab();
      online = false;
      await tab.save("mine");
      online = true;
      let answer!: () => void;
      noList = () => new Promise((resolve) => { answer = () => resolve(real([])); });
      const pass = tab.cache.flushQueue();
      await settle();
      return { tab, pass, answer: async () => { noList = null; answer(); await settle(); } };
    };

    it("signing out sends nothing afterwards", async () => {
      const { tab, pass, answer } = await looking();
      mockToken = null;
      await tab.cache.setCareerCacheIdentity(null);
      await answer();
      await pass;
      expect(posts).toHaveLength(0);
    });

    it("nor does another account whose sign-in took over while the first one's queue is kept", async () => {
      const { tab, pass, answer } = await looking();
      mockToken = jwt("u2");
      await tab.cache.setCareerCacheIdentity("u2");
      await answer();
      await pass;
      expect(posts).toHaveLength(0);
    });

    it("a newer text takes its place", async () => {
      const { tab, pass, answer } = await looking();
      const newer = tab.save("newer");
      await settle();
      await answer();
      expect(posts.map((post) => post.body)).toEqual(["newer"]);
      await posts[0].answer();
      await pass;
      expect(await newer).toBe("real");
      expect(onAccount()).toEqual(["newer"]);
    });
  });

  it("a changed text is a new note, and goes at once", async () => {
    const tab = await openTab();
    const saving = tab.save("mine");
    await settle();
    noList = GATEWAY;
    await storedButFailed(posts[0]);
    await saving;
    atOnce = true;
    expect(await tab.save("changed")).toBe("real");
    expect(onAccount()).toEqual(["mine", "changed"]);
  });

  it("after a look that asks for a new sign-in, other notes are not looked for in vain", async () => {
    const tab = await openTab();
    online = false;
    for (const on of ["p-1", "p-2"]) await tab.save("note", on);
    online = true;
    noList = () => reply(401, {});
    lookUps = 0;
    await tab.cache.flushQueue();
    expect([lookUps, posts.length]).toEqual([1, 0]);
  });

  it.each([401, 403])("a look that is answered with %s asks for a new sign-in, and sends nothing", async (status) => {
    const tab = await openTab();
    const saving = tab.save("mine");
    await settle();
    noList = () => reply(status, {});
    await posts[0].answerLost();
    expect(await saving).toBe("locked");
    expect(posts).toHaveLength(1);
    noList = null;
    await tab.cache.flushQueue();
    expect(onAccount()).toEqual(["mine"]);
  });
});

describe("the same words pressed again after they arrived, before the page knew", () => {
  it("adds nothing while a later note is slow", async () => {
    const tab = await openTab();
    online = false;
    await tab.save("once");
    await tab.save("other", "p-2");
    online = true;
    let heard = 0;
    const { id } = (await tab.cache.queuedNote("programme", "p-1"))!;
    tab.cache.onWriteSettled((which, outcome) => { if (which === id && outcome.sent) heard += 1; });
    const pass = tab.cache.flushQueue();
    await settle();
    await posts[0].answer();
    expect([heard, posts.length]).toEqual([1, 2]); // while the other one is on its way
    const again = tab.save("once");
    await settle();
    await posts[1].answer();
    await pass;
    expect(await again).toBe("real");
    expect(posts.map((post) => post.body)).toEqual(["once", "other"]);
    expect(onAccount()).toEqual(["once"]);
  });

  it("adds nothing when another tab sent it", async () => {
    const [one, two] = [await openTab(), await openTab()];
    online = false;
    await one.save("once");
    online = true;
    atOnce = true;
    expect(await two.shows()).toBe("once"); // as waiting
    await one.cache.flushQueue();
    expect(await two.save("once")).toBe("real");
    expect(onAccount()).toEqual(["once"]);
  });

  it("adds nothing when this device cannot keep it, and sends nothing when the account does not say", async () => {
    const tab = await openTab();
    mockStorageFull = true;
    const first = tab.save("mine");
    await settle();
    await posts[0].answerLost();
    expect(await first).toBe("coming_soon");
    noList = () => reply(503, {});
    expect(await tab.save("mine")).toBe("coming_soon");
    noList = null;
    expect(await tab.save("mine")).toBe("real");
    expect(posts).toHaveLength(1);
  });

  it("an older text that waits is not sent after a newer one that was sent directly and found there", async () => {
    const tab = await openTab();
    online = false;
    await tab.save("older");
    online = true;
    mockStorageFull = true;
    const text = "a newer and longer text that does not fit any more";
    const first = tab.save(text);
    await settle();
    await posts[0].answerLost();
    expect(await first).toBe("coming_soon");
    expect(await tab.save(text)).toBe("real");
    mockStorageFull = false;
    await tab.cache.flushQueue();
    expect(onAccount()).toEqual([text]);
  });

  it("is sent when the account's latest note is another one by now", async () => {
    const tab = await openTab();
    atOnce = true;
    await tab.save("mine");
    rows.push({ on: "p-1", body: "from another device" });
    await tab.save("mine");
    expect(onAccount()).toEqual(["mine", "from another device", "mine"]);
  });

  it("a refused note is not looked for: the server said that it has it not", async () => {
    const tab = await openTab();
    const first = tab.save("mine");
    await settle();
    await posts[0].reply(422);
    expect(await first).toBe("error");
    atOnce = true;
    expect(await tab.save("mine")).toBe("real");
    expect(lookUps).toBe(0);
  });
});

describe("a change that fails does not hold up a note on another item", () => {
  const removal = { endpoint: "/api/career/plans", method: "POST" as const, body: { body: "another change" } };
  const paths = () => posts.map((post) => post.path.split("/").pop()).sort();
  const sent = (path: string) => posts.find((post) => post.path.endsWith(path))!;

  it.each([401, 403, 408, 429, "no answer"])("another change ahead of it: %s", async (failure) => {
    const tab = await openTab();
    await tab.cache.queueWrite(removal);
    const saving = tab.save("mine");
    await settle();
    expect(paths()).toEqual(["notes", "plans"]); // does not even wait for its answer
    await (failure === "no answer" ? sent("plans").lose() : sent("plans").reply(failure as number));
    await sent("notes").answer();
    expect(await saving).toBe("real");
    expect(await tab.cache.pendingWrites()).toBe(1);
  });

  it("nor does a note that gets no answer hold up another change", async () => {
    const tab = await openTab();
    await tab.cache.queueWrite(removal);
    const saving = tab.save("mine");
    await settle();
    await sent("plans").answer();
    expect(await tab.cache.pendingWrites()).toBe(1); // the note, still on its way
    await sent("notes").answer();
    expect(await saving).toBe("real");
  });

  it.each([408, 503, "no answer"])("another note ahead of it: %s", async (failure) => {
    const tab = await openTab();
    online = false;
    await tab.save("first", "p-0");
    online = true;
    const saving = tab.save("mine");
    await settle();
    await (failure === "no answer" ? posts[0].lose() : posts[0].reply(failure as number));
    expect(posts.map((post) => post.body)).toEqual(["first", "mine"]);
    await posts[1].answer();
    expect(await saving).toBe("real");
  });

  it.each([[401, "locked"], [403, "locked"], [429, "pending"]])("after a %s no other note is tried in vain, the press is answered, and other changes go", async (status, answer) => {
    const tab = await openTab();
    online = false;
    await tab.save("first", "p-0");
    await tab.cache.queueWrite(removal);
    online = true;
    const saving = tab.save("mine");
    await settle();
    await sent("notes").reply(status);
    expect(paths()).toEqual(["notes", "plans"]);
    expect(await saving).toBe(answer);
  });

  /** What a save answers while something else is still on its way. */
  const already = (saving: Promise<string>) => Promise.race([saving, settle().then(() => "no answer yet")]);

  it.each([408, 503])("a press that ends with %s is answered at once, while a change behind it is slow", async (status) => {
    const tab = await openTab();
    await tab.cache.queueWrite(removal);
    const saving = tab.save("mine");
    await settle();
    await sent("notes").reply(status);
    expect(paths()).toEqual(["notes", "plans"]);
    expect(await already(saving)).toBe("pending");
  });

  it("so is one whose text was replaced before its turn", async () => {
    const tab = await openTab();
    online = false;
    await tab.save("first", "p-0");
    await tab.cache.queueWrite(removal);
    online = true;
    const older = tab.save("older");
    await settle();
    void tab.save("newer");
    await settle();
    await sent("notes").answer();
    expect(paths()).toEqual(["notes", "notes", "plans"]);
    expect(posts.at(-1)!.body).toBe("newer");
    expect(await already(older)).toBe("pending");
  });

  it.each(["in the same tab", "in another tab"])("a note pressed while another change is being sent goes at once, %s", async (where) => {
    const tab = await openTab();
    await tab.cache.queueWrite(removal);
    void tab.cache.flushQueue();
    await settle();
    expect(paths()).toEqual(["plans"]);
    const page = where === "in the same tab" ? tab : await openTab();
    const saving = page.save("mine");
    await settle();
    expect(paths()).toEqual(["notes", "plans"]);
    await sent("notes").answer();
    expect(await already(saving)).toBe("real");
    expect(onAccount()).toEqual(["mine"]);
    expect(await tab.cache.pendingWrites()).toBe(1);
    // Pressed again, it is still one at a time and the newest last.
    const next = [page.save("second"), page.save("third")];
    await settle();
    await posts.at(-1)!.answer();
    expect(posts.filter((post) => post.path.endsWith("notes")).map((post) => post.body)).toEqual(["mine", "third"]);
    expect(await already(next[1])).toBe("real");
    expect(await already(next[0])).toBe("pending");
  });

  it("a change that is sent directly waits for a pass of another tab, of each kind", async () => {
    const [tab, other] = [await openTab(), await openTab()];
    for (const start of [() => tab.save("mine"), () => tab.cache.queueWrite(removal).then(() => tab.cache.flushQueue())]) {
      void start();
      await settle();
      const direct = jest.fn(async () => "sent");
      const turn = other.cache.takeTurn(null, direct);
      await settle();
      expect(direct).not.toHaveBeenCalled();
      await posts.at(-1)!.answer();
      expect(await turn).toBe("sent");
    }
  });

  it("a change pressed while a note is slow goes at once too", async () => {
    const tab = await openTab();
    const saving = tab.save("mine");
    await settle();
    await tab.cache.queueWrite(removal);
    void tab.cache.flushQueue();
    await settle();
    expect(paths()).toEqual(["notes", "plans"]);
    await sent("plans").answer();
    expect(await tab.cache.pendingWrites()).toBe(1);
    await sent("notes").answer();
    expect(await saving).toBe("real");
  });

  it("a note that this device cannot keep goes after what is being sent, and before what is pressed later", async () => {
    const tab = await openTab();
    await tab.cache.queueWrite(removal);
    void tab.cache.flushQueue();
    await settle();
    mockStorageFull = true;
    const saving = tab.save("a longer note than fits");
    await settle();
    mockStorageFull = false;
    const later = (await openTab()).save("newest");
    await settle();
    expect(paths()).toEqual(["plans"]);
    await sent("plans").answer();
    expect(posts.at(-1)!.body).toBe("a longer note than fits");
    await posts.at(-1)!.answer();
    expect(await saving).toBe("real");
    await posts.at(-1)!.answer();
    expect(await later).toBe("real");
    expect(onAccount()).toEqual(["a longer note than fits", "newest"]);
  });

  it("nor an edit after a note that another tab is sending", async () => {
    const tab = await openTab();
    await tab.cache.queueWrite(removal);
    void tab.save("mine");
    await settle();
    expect(paths()).toEqual(["notes", "plans"]);
    rows = [{ id: "n-1", on: "p-1", body: "stored" }];
    const page = await openTab();
    await page.data.careerData.getAllNotes();
    const editing = page.data.careerData.updateNote("n-1", "edited").then((answer) => answer.status);
    await settle();
    await sent("notes").answer();
    expect(posts.at(-1)!.body).toBe("edited");
    await posts.at(-1)!.answer();
    expect(await already(editing)).toBe("real");
    expect(onAccount()).toEqual(["mine", "edited"]);
  });

  it("nor does another change hold up an edit after a waiting note", async () => {
    const tab = await openTab();
    await tab.cache.queueWrite(removal);
    void tab.cache.flushQueue();
    await settle();
    online = false;
    await tab.save("waiting");
    online = true;
    rows = [{ id: "n-1", on: "p-1", body: "stored" }];
    // From a page that did not queue it.
    const page = await openTab();
    await page.data.careerData.getAllNotes();
    const editing = page.data.careerData.updateNote("n-1", "edited").then((answer) => answer.status);
    await settle();
    expect(posts.at(-1)!.body).toBe("waiting");
    await posts.at(-1)!.answer();
    expect(posts.at(-1)!.body).toBe("edited");
    await posts.at(-1)!.answer();
    expect(await already(editing)).toBe("real");
    expect(onAccount()).toEqual(["waiting", "edited"]);
  });

  it("two notes without an answer mean the connection: the others wait", async () => {
    const tab = await openTab();
    online = false;
    for (const on of ["p-1", "p-2", "p-3"]) await tab.save("note", on);
    online = true;
    const pass = tab.cache.flushQueue();
    await settle();
    await posts[0].lose();
    await posts[1].lose();
    await pass;
    expect(posts).toHaveLength(2);
  });

  it("one that takes too long is not sent again at once, as the server may still be storing it", async () => {
    const real = global.setTimeout;
    let late: (() => void) | undefined;
    const spy = jest.spyOn(global, "setTimeout").mockImplementation(((run: () => void, ms?: number) => {
      if (ms === 30_000) { late = run; return 0; }
      return real(run, ms);
    }) as typeof setTimeout);
    try {
      const tab = await openTab();
      const saving = tab.save("mine");
      await settle();
      late!();
      expect(await saving).toBe("pending");
      await settle();
      expect([posts.length, lookUps]).toEqual([1, 0]);
      expect(await unclearOf(tab)).toBe("yes");
      await posts[0].answer(); // stored late
      await tab.cache.flushQueue();
      expect(onAccount()).toEqual(["mine"]);
      expect(posts).toHaveLength(1);
    } finally { spy.mockRestore(); }
  });
  const unclearOf = async (tab: Tab) => (await tab.cache.queuedNote("programme", "p-1"))?.unclear;
});

describe("a change in My World while a note on that item still waits", () => {
  const opened = async () => {
    const tab = await openTab();
    await tab.data.careerData.getAllNotes(); // the page
    return tab;
  };
  const waits = async (tab: Tab, body: string) => { online = false; await tab.save(body); online = true; };

  it("the waiting text goes first, and the edit stays the latest", async () => {
    rows = [{ id: "n-1", on: "p-1", body: "old" }];
    const tab = await opened();
    await waits(tab, "waiting");
    atOnce = true;
    expect((await tab.data.careerData.updateNote("n-1", "edited")).status).toBe("real");
    await tab.cache.flushQueue();
    expect(onAccount()).toEqual(["waiting", "edited"]);
  });

  it("the edit is not made while the waiting text cannot be sent, and says why", async () => {
    rows = [{ id: "n-1", on: "p-1", body: "old" }];
    const tab = await opened();
    await waits(tab, "waiting");
    noList = () => reply(503, {});
    atOnce = true;
    const result = await tab.data.careerData.updateNote("n-1", "edited");
    expect(result.meta?.notice).toMatch(/still waiting to be sent, so this change wasn't saved/);
    expect(onAccount()).toEqual(["old"]);
    expect(await tab.shows()).toBe("waiting");
  });

  it("a text saved on the item's page after the edit was pressed does not stop the edit", async () => {
    rows = [{ id: "n-1", on: "p-1", body: "old" }];
    const tab = await opened();
    await waits(tab, "waiting");
    const editing = tab.data.careerData.updateNote("n-1", "edited");
    await settle();
    const saving = tab.save("newest");
    await settle();
    atOnce = true;
    await posts[0].reply(503);
    expect((await editing).status).toBe("real");
    expect(await saving).toBe("real");
  });

  it.each(["edited", "deleted"])("one that did arrive does not come back after its note is %s", async (change) => {
    const tab = await openTab();
    const saving = tab.save("mine");
    await settle();
    rows.push({ id: "n-1", on: "p-1", body: "mine" });
    await posts[0].reply(504);
    await saving;
    await tab.data.careerData.getAllNotes();
    noList = () => reply(503, {});
    atOnce = true;
    const { updateNote, deleteNote } = tab.data.careerData;
    expect((await (change === "edited" ? updateNote("n-1", "edited") : deleteNote("n-1"))).status).toBe("real");
    noList = null;
    await tab.cache.flushQueue();
    expect(onAccount()).toEqual(change === "edited" ? ["edited"] : []);
  });

  it("it waits on when the edit itself fails, and a deletion of another note is made", async () => {
    const tab = await openTab();
    const saving = tab.save("mine");
    await settle();
    rows.push({ id: "n-0", on: "p-1", body: "another" }, { id: "n-1", on: "p-1", body: "mine" });
    await posts[0].reply(504);
    await saving;
    await tab.data.careerData.getAllNotes();
    noList = () => reply(503, {});
    const editing = tab.data.careerData.updateNote("n-1", "edited");
    await settle();
    await posts[1].reply(500);
    expect((await editing).status).toBe("coming_soon");
    const again = tab.data.careerData.updateNote("n-1", "edited");
    await settle();
    await posts[2].reply(200, { success: true, data: { status: "coming_soon", data: null } });
    expect((await again).status).toBe("coming_soon");
    expect(await tab.shows()).toBe("mine");
    expect((await tab.data.careerData.deleteNote("n-0")).status).toBe("real");
    expect(onAccount()).toEqual(["mine"]);
    expect(await tab.shows()).toBe("mine");
  });

  it("a deletion does not wait for a waiting text of other words", async () => {
    rows = [{ id: "n-1", on: "p-1", body: "old" }];
    const tab = await opened();
    await waits(tab, "waiting");
    expect((await tab.data.careerData.deleteNote("n-1")).status).toBe("real");
    expect(posts).toHaveLength(0);
    expect(await tab.shows()).toBe("waiting");
  });

  it("no copy is made of a waiting text that an older note already has, before that one is changed", async () => {
    rows = [{ id: "n-1", on: "p-1", body: "mine" }, { id: "n-2", on: "p-1", body: "from another device" }];
    const tab = await opened();
    await waits(tab, "mine");
    atOnce = true;
    expect((await tab.data.careerData.updateNote("n-1", "edited")).status).toBe("real");
    await tab.cache.flushQueue();
    expect(onAccount()).toEqual(["from another device", "edited"]);
  });

  it("nothing read from one account is known to the next", async () => {
    rows = [{ id: "n-1", on: "p-1", body: "old" }];
    const tab = await opened();
    expect(tab.cache.readNote("n-1")).toMatchObject({ body: "old", entityId: "p-1" });
    expect(tab.cache.sameNoteAgain({ entityType: "programme", entityId: "p-1", body: "mine" })).toBe(false);
    await tab.cache.setCareerCacheIdentity(null);
    expect(tab.cache.readNote("n-1")).toBeUndefined();
    expect(tab.cache.sameNoteAgain({ entityType: "programme", entityId: "p-1", body: "mine" })).toBe(false);
  });
});
