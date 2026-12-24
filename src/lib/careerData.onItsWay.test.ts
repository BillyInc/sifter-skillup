/**
 * A save that has no answer when its owner signs out. It is not stopped, and
 * if it fails it waits on this device for its owner. The real careerCache,
 * careerData and sign-out steps run; only fetch and the key store are faked.
 */
jest.mock("expo-secure-store", () => {
  const { secureStoreMock } = require("@/lib/testing/staleTabHarness");
  const keys = new Map<string, string>();
  return {
    keys,
    getItemAsync: async (name: string) => (name.includes("career_aes") ? keys.get(name) ?? null : secureStoreMock.getItemAsync()),
    setItemAsync: async (name: string, value: string) => void keys.set(name, value),
    deleteItemAsync: async (name: string) => void keys.delete(name),
  };
});
jest.mock("@/lib/deviceId", () => ({ DEVICE_ID_KEY: "k", getOrCreateDeviceId: jest.fn().mockResolvedValue("device-1") }));
jest.mock("@/lib/config", () => ({ API_BASE: "https://example.invalid" }));
jest.mock("expo-crypto", () => {
  // The name of the key is part of what is stored, so only the same key opens it.
  let made = 0;
  class Key {
    name: string;
    constructor(name: string) { this.name = name; }
    static generate = async () => new Key(`key-${(made += 1)}`);
    static import = async (name: string) => new Key(name);
    encoded = async () => this.name;
  }
  return {
    AESEncryptionKey: Key,
    AESKeySize: { AES256: 256 },
    AESSealedData: { fromCombined: (v: string) => v },
    aesEncryptAsync: async (v: Uint8Array, key: Key) => ({ combined: async () => `${key.name}:${Buffer.from(v).toString("base64")}` }),
    aesDecryptAsync: async (v: string, key: Key) => {
      const [name, text] = v.split(":");
      if (name !== key.name) throw new Error("wrong key");
      return Buffer.from(text, "base64");
    },
  };
});
jest.mock("@craftzdog/react-native-buffer", () => ({ Buffer: require("buffer").Buffer }));

import AsyncStorage from "@react-native-async-storage/async-storage";
import { flushQueue, keepOnSignOut, setCareerCacheIdentity, signOutWork, unsentWork, waitingSavedWrites } from "./careerCache";
import { careerData } from "./careerData";
import { completeSignIn, completeSignOut, prepareSignIn } from "./sessionLifecycle";
import { harness, jwt, resetHarness, wrote } from "./testing/staleTabHarness";

const onTheWay = async () => (await signOutWork()).onItsWay;
const settle = async () => { for (let i = 0; i < 20; i += 1) await new Promise((r) => setTimeout(r, 0)); };
const signIn = async (id: string, auth_provider = "email") => {
  await prepareSignIn({ id, auth_provider });
  harness.token = jwt(id);
  await completeSignIn({ id, auth_provider });
};
const signOut = async (userId: string, options: { guest?: boolean; preserveLocalUserState?: boolean; deleted?: boolean } = {}) => {
  harness.token = null;
  await completeSignOut({ userId, ...options });
};
/** The next request is held until the test lets it fail or answers it. */
function holdNext() {
  const answer = global.fetch;
  let release!: (outcome: "no answer" | number) => void;
  const outcome = new Promise<"no answer" | number>((resolve) => { release = resolve; });
  global.fetch = (async (url: string, init?: RequestInit) => {
    global.fetch = answer;
    const how = await outcome;
    if (how === "no answer") throw new TypeError("Network request failed");
    void url; void init;
    return { ok: false, status: how, headers: { get: () => null }, text: async () => JSON.stringify({ detail: "no" }) } as unknown as Response;
  }) as typeof fetch;
  return release;
}

const WRITES: [string, () => Promise<unknown>, string, string, object][] = [
  ["a save", () => careerData.saveItem("programme", "p-1", "Law"), "POST", "/api/career/saved", { saves: 1 }],
  ["a removal", () => careerData.removeSavedItem("row-1"), "DELETE", "/api/career/saved/row-1", { removals: 1 }],
  ["a note", () => careerData.upsertNote("programme", "p-1", "mine"), "POST", "/api/career/notes", { notes: 1 }],
  ["a guidance path", () => careerData.saveGuidancePath({ path: { programme: { id: "p-1" } } }), "PUT", "/api/student/guidance-path", { guidance: true }],
];
const NONE = { saves: 0, removals: 0, notes: 0, guidance: false };

beforeEach(async () => {
  await setCareerCacheIdentity(null);
  await AsyncStorage.clear();
  jest.requireMock("expo-secure-store").keys.clear();
  resetHarness(null);
  const answer = global.fetch; // the queue reads its replies as JSON
  global.fetch = (async (...args: Parameters<typeof fetch>) => {
    const reply = await answer(...args);
    return { ...reply, json: async () => JSON.parse(await reply.text()) };
  }) as typeof fetch;
  harness.responses.push(["/api/career/", { status: "real", data: { id: "row-1" } }]);
  await signIn("u1");
});

describe.each(WRITES)("%s", (_name, write, method, path, counted) => {
  const arrived = () => wrote(path).filter((r) => r.method === method);

  it("is counted while it has no answer, and not afterwards", async () => {
    const release = holdNext();
    const result = write();
    await settle();
    expect(await onTheWay()).toEqual({ ...NONE, ...counted });
    expect(await unsentWork()).toBeNull();
    release("no answer"); // sent again at once
    await result;
    expect(await onTheWay()).toBeNull();
    expect(arrived()).toHaveLength(1);
  });

  it.each(["no answer", 500, 401] as const)("waits for its owner when it fails after they left (%s)", async (failure) => {
    const release = holdNext();
    const result = write();
    await settle();
    await signOut("u1");
    release(failure);
    await result;
    expect(arrived()).toHaveLength(0);
    await signIn("g1", "guest"); // a guest sees nothing of it
    expect(await unsentWork()).toBeNull();
    await signOut("g1", { guest: true });
    await signIn("u1");
    expect(await unsentWork()).toEqual({ ...NONE, ...counted });
    await flushQueue();
    expect(arrived().map((r) => r.auth)).toEqual([`Bearer ${jwt("u1")}`]);
    expect(await unsentWork()).toBeNull();
  });
});

it.each(WRITES)("%s that the account answers after they left is not kept", async (_name, write, method, path) => {
  const answer = global.fetch;
  let land!: () => void;
  const gate = new Promise<void>((resolve) => { land = resolve; });
  global.fetch = (async (...args: Parameters<typeof fetch>) => { global.fetch = answer; await gate; return answer(...args); }) as typeof fetch;
  const result = write();
  await settle();
  await signOut("u1");
  land();
  await result;
  expect(await queues()).toEqual([]);
  await signIn("u1");
  await flushQueue();
  expect(wrote(path).filter((r) => r.method === method)).toHaveLength(1);
});

const failsAfter = async (between: () => Promise<void>) => {
  const release = holdNext();
  const result = careerData.saveItem("programme", "p-1", "Law");
  await settle();
  await between();
  release("no answer");
  await result;
  await settle();
};
const queues = async () => (await AsyncStorage.getAllKeys()).filter((key) => key.includes("write_queue"));

it("is not kept once another account has signed in", async () => {
  await failsAfter(async () => { await signOut("u1"); await signIn("u2"); });
  expect(await queues()).toEqual([]);
  expect(await unsentWork()).toBeNull();
});

it("is not kept once another account has signed in and left again", async () => {
  await failsAfter(async () => { await signOut("u1"); await signIn("u2"); await signOut("u2"); });
  expect(await queues()).toEqual([]);
});

it("is not kept when another account is signed in on another tab", async () => {
  await failsAfter(async () => {
    await signOut("u1");
    await AsyncStorage.setItem("@levelup_session_profile_v1", JSON.stringify({ id: "u2", auth_provider: "email" }));
  });
  expect(await queues()).toEqual([]);
});

it("is not kept for a deleted account", async () => {
  await failsAfter(() => signOut("u1", { deleted: true }));
  expect(await queues()).toEqual([]);
});

it("is not kept when the account's key was removed some other way", async () => {
  await failsAfter(async () => {
    jest.requireMock("expo-secure-store").keys.clear();
    await signOut("u1", { preserveLocalUserState: true });
  });
  expect(await queues()).toEqual([]);
});

it("counts a second note with the same words", async () => {
  global.fetch = (async () => { throw new TypeError("Network request failed"); }) as typeof fetch;
  await careerData.upsertNote("global", undefined, "mine");
  const release = holdNext();
  const again = careerData.upsertNote("global", undefined, "mine");
  await settle();
  const counted = await onTheWay();
  release("no answer");
  await again;
  expect(counted).toEqual({ ...NONE, notes: 1 });
});

it("is not kept for a guest whose session is over", async () => {
  await signOut("u1");
  await signIn("g1", "guest");
  await failsAfter(() => signOut("g1", { guest: true }));
  expect(await queues()).toEqual([]);
});

it("is kept while a guest uses the device", async () => {
  await failsAfter(async () => { await signOut("u1"); await signIn("g1", "guest"); });
  expect(await unsentWork()).toBeNull();
  await signOut("g1", { guest: true });
  await signIn("u1");
  expect(await waitingSavedWrites()).toHaveLength(1);
});

it("joins what already waits after a sign-out to continue later", async () => {
  const release = holdNext();
  const result = careerData.saveItem("programme", "p-1", "Law");
  await settle();
  const other = holdNext();
  other("no answer");
  global.fetch = (async () => { throw new TypeError("Network request failed"); }) as typeof fetch;
  await careerData.upsertNote("programme", "p-2", "mine");
  await signOut("u1", { preserveLocalUserState: true });
  release("no answer");
  await result;
  await signIn("u1");
  expect(await unsentWork()).toEqual({ ...NONE, saves: 1, notes: 1 });
});

it("goes to the owner who is already back", async () => {
  await failsAfter(async () => { await signOut("u1"); await signIn("u1"); });
  expect(wrote("/api/career/saved").map((r) => r.auth)).toEqual([`Bearer ${jwt("u1")}`]);
  expect(await unsentWork()).toBeNull();
});

it("counts an item that also waits here only once", async () => {
  global.fetch = (async () => { throw new TypeError("Network request failed"); }) as typeof fetch;
  await careerData.saveItem("programme", "p-1", "Law");
  const release = holdNext();
  const again = careerData.saveItem("programme", "p-1", "Law");
  await settle();
  // As the last press: it is kept when that one fails.
  expect(await signOutWork()).toMatchObject({ waits: null, onItsWay: { ...NONE, saves: 1 } });
  await signOut("u1");
  release("no answer");
  await again;
  await signIn("u1");
  expect(await unsentWork()).toEqual({ ...NONE, saves: 1 });
});

/** Requests of these methods get no answer at all until `release`, which lets them fail. */
function hold(...methods: string[]) {
  const answer = global.fetch;
  let release!: () => void;
  const gate = new Promise<void>((resolve) => { release = resolve; });
  global.fetch = (async (url: string, init: RequestInit = {}) => {
    if (!methods.includes(init.method ?? "GET")) return answer(url, init);
    await gate;
    throw new TypeError("Network request failed");
  }) as typeof fetch;
  return () => { global.fetch = answer; release(); };
}
const failNext = () => holdNext()("no answer");
const offline = async (write: () => Promise<unknown>) => {
  const answer = global.fetch;
  global.fetch = (async () => { throw new TypeError("Network request failed"); }) as typeof fetch;
  await write();
  global.fetch = answer;
};

const path = (name: string, more: object = {}) => () => careerData.saveGuidancePath({ path: { programme: { id: name, name }, ...more } } as never);
const paths = () => wrote("/api/student/guidance-path").map((r) => JSON.parse(r.body).path);
const RESENT: [string, () => Promise<unknown>, object][] = [
  ...WRITES.map(([name, write, , , counted]) => [name, write, counted] as [string, () => Promise<unknown>, object]),
  ["a note that belongs to no item", () => careerData.upsertNote("global", undefined, "mine"), { notes: 1 }],
];
describe.each(RESENT)("%s that failed once and is being sent again", (_name, write, counted) => {
  it("waits here, is counted once, and goes with the sign-out as the question says", async () => {
    const release = hold("GET", "POST", "PUT", "DELETE");
    failNext();
    const result = write();
    await settle();
    expect(await signOutWork()).toEqual({ waits: { ...NONE, ...counted }, onItsWay: null, kept: [] });
    await signOut("u1");
    release();
    await result;
    expect(await queues()).toEqual([]);
    await signIn("u1");
    expect(await unsentWork()).toBeNull();
  });
});

it("a path saved while an older one is being sent is one change with it", async () => {
  await offline(path("old"));
  const release = hold("GET", "PUT");
  void flushQueue();
  await settle();
  const newer = path("new")();
  await settle();
  expect(await signOutWork()).toEqual({ waits: { ...NONE, guidance: true }, onItsWay: null, kept: [] });
  await signOut("u1");
  release();
  await newer;
  await signIn("u1");
  expect(await unsentWork()).toBeNull();
});

it("a path that is behind another one is one change with it, and the last one wins", async () => {
  const release = hold("PUT");
  const older = path("old", { learningPlanSnapshot: { snapshotId: "r-1", stacks: [] } })();
  await settle();
  const newer = path("new", { learningPlanSnapshot: { snapshotId: "r-2", stacks: [] } })();
  await settle();
  expect(await signOutWork()).toMatchObject({ waits: null, onItsWay: { ...NONE, guidance: true } });
  await signOut("u1");
  release();
  await Promise.all([older, newer]);
  await signIn("u1");
  await flushQueue();
  expect(paths()).toMatchObject([{ programme: { name: "new" }, learningPlanSnapshots: [{ snapshotId: "r-1" }] }]);
});

it("the same while they stay signed in: the later path takes the route of the one that failed along", async () => {
  const release = hold("PUT");
  const older = path("old", { learningPlanSnapshot: { snapshotId: "r-1", stacks: [] } })();
  await settle();
  const newer = path("new", { learningPlanSnapshot: { snapshotId: "r-2", stacks: [] } })();
  await settle();
  release();
  await Promise.all([older, newer]);
  await flushQueue();
  expect(paths().at(-1)).toMatchObject({ programme: { name: "new" }, learningPlanSnapshots: [{ snapshotId: "r-1" }] });
});

it("a path that was set aside here is another change than the one on its way", async () => {
  await offline(path("mine"));
  const accountHas = harness.responses;
  harness.responses = [["/api/student/guidance-path", { status: "real", data: { path: { programme: { name: "theirs" } }, updatedAt: "2026-01-01T00:00:00Z" } }], ...accountHas];
  await flushQueue(); // changed elsewhere, so it is set aside
  const release = hold("PUT");
  const newer = path("new")();
  await settle();
  expect(await signOutWork()).toMatchObject({ waits: { ...NONE, guidance: true }, onItsWay: { ...NONE, guidance: true } });
  release();
  await newer;
});

it("the last note on an item wins", async () => {
  const release = hold("POST");
  const notes = ["one", "two"].map((text) => careerData.upsertNote("programme", "p-1", text));
  await settle();
  expect(await onTheWay()).toEqual({ ...NONE, notes: 1 });
  await signOut("u1");
  release();
  await Promise.all(notes);
  await signIn("u1");
  await flushQueue();
  expect(wrote("/api/career/notes").map((r) => JSON.parse(r.body).body)).toEqual(["two"]);
});

describe("a save, and the removal of the item before the save has an answer", () => {
  const LAW = { id: "row-1", entityType: "programme", entityId: "p-1", createdAt: "2026-01-01T00:00:00Z" };
  let onAccount: object[] = [];
  /** What the list of the account says; writes are answered as usual. */
  const list = () => {
    const answer = global.fetch;
    global.fetch = (async (url: string, init: RequestInit = {}) => {
      if (init.method === "DELETE") onAccount = [];
      if ((init.method ?? "GET") !== "GET" || !String(url).endsWith("/api/career/saved")) return answer(url, init);
      const body = { success: true, data: { status: "real", data: onAccount } };
      return { ok: true, status: 200, headers: { get: () => null }, text: async () => JSON.stringify(body), json: async () => body } as unknown as Response;
    }) as typeof fetch;
  };
  const both = async () => {
    const saving = careerData.saveItem("programme", "p-1", "Law");
    await settle();
    const removing = careerData.removeSavedItem("local_programme_p-1");
    await settle();
    expect(await signOutWork()).toMatchObject({ waits: null, onItsWay: { ...NONE, removals: 1 } });
    await signOut("u1");
    return () => Promise.all([saving, removing]);
  };
  const sent = () => wrote("/api/career/saved").map((r) => `${r.method} ${r.path}`);
  beforeEach(() => { onAccount = []; list(); });

  it("the save fails after they left: the item does not come back", async () => {
    const release = hold("POST");
    const done = await both();
    release();
    await done();
    await signIn("u1");
    expect(await unsentWork()).toEqual({ ...NONE, removals: 1 });
    expect((await careerData.getSavedItems()).data).toEqual([]);
    expect(sent()).toEqual([]);
    expect(await unsentWork()).toBeNull();
  });

  it("the save failed and is being sent again: the same", async () => {
    const release = hold("POST");
    failNext();
    const done = await both();
    release();
    await done();
    await signIn("u1");
    await flushQueue();
    expect(sent()).toEqual([]);
    expect(await unsentWork()).toBeNull();
  });

  it("the save reaches the account after they left: the item is removed there when they are back", async () => {
    const answer = global.fetch;
    let land!: () => void;
    const gate = new Promise<void>((resolve) => { land = resolve; });
    global.fetch = (async (...args: Parameters<typeof fetch>) => { global.fetch = answer; await gate; onAccount = [LAW]; return answer(...args); }) as typeof fetch;
    const done = await both();
    land();
    await done();
    await signIn("u1");
    expect((await careerData.getSavedItems()).data).toEqual([]);
    expect(sent()).toEqual(["POST /api/career/saved", "DELETE /api/career/saved/row-1"]);
    expect(await unsentWork()).toBeNull();
  });

  it.each(["no answer", "not now"])("while the account's list cannot be read (%s), the removal waits and the item stays out of the list", async (how) => {
    const release = hold("POST");
    const done = await both();
    release();
    await done();
    await signIn("u1");
    onAccount = [LAW];
    const answer = global.fetch;
    let reads = 0;
    global.fetch = (async (url: string, init: RequestInit = {}) => {
      if (!init.method || init.method === "GET") reads += 1;
      if (reads === 2) { // the queue's own look
        if (how === "no answer") throw new TypeError("Network request failed");
        return { ok: true, status: 200, json: async () => ({ success: true, data: { status: "coming_soon", data: null } }) } as unknown as Response;
      }
      return answer(url, init);
    }) as typeof fetch;
    expect((await careerData.getSavedItems()).data).toEqual([]);
    expect(await unsentWork()).toEqual({ ...NONE, removals: 1 });
    global.fetch = answer;
    await flushQueue();
    expect(sent()).toEqual(["DELETE /api/career/saved/row-1"]);
    expect(await unsentWork()).toBeNull();
  });

  it("saved once more when they are back, the item stays", async () => {
    const release = hold("POST");
    const done = await both();
    release();
    await done();
    await signIn("u1");
    expect((await careerData.saveItem("programme", "p-1", "Law")).status).toBe("real");
    onAccount = [LAW];
    await flushQueue();
    expect(sent()).toEqual(["POST /api/career/saved"]);
    expect(await unsentWork()).toBeNull();
  });

  it("saved again before the removal has an answer: it is one saved item, and stays", async () => {
    onAccount = [LAW];
    await careerData.getSavedItems();
    const release = hold("POST", "DELETE");
    const removing = careerData.removeSavedItem("row-1");
    await settle();
    const saving = careerData.saveItem("programme", "p-1", "Law");
    await settle();
    expect(await signOutWork()).toMatchObject({ waits: null, onItsWay: { ...NONE, saves: 1 } });
    await signOut("u1");
    release();
    await Promise.all([removing, saving]);
    await signIn("u1");
    expect(await unsentWork()).toEqual({ ...NONE, saves: 1 });
    await flushQueue();
    expect(sent().at(-1)).toBe("POST /api/career/saved");
    expect(await unsentWork()).toBeNull();
  });

  it("a save that waited for a removal is not sent for the next account", async () => {
    onAccount = [LAW];
    await careerData.getSavedItems();
    const release = hold("DELETE");
    const removing = careerData.removeSavedItem("row-1");
    await settle();
    const saving = careerData.saveItem("programme", "p-1", "Law");
    await settle();
    await signOut("u1");
    await signIn("u2");
    release();
    await Promise.all([removing, saving]);
    expect(sent()).toEqual([]);
    expect(await unsentWork()).toBeNull();
  });
});

describe("a request that fails during the sign-out itself", () => {
  /** The learner read the question, pressed, and the request fails before the sign-out is done. */
  const failsMeanwhile = async (write: () => Promise<unknown>, options: { deleted?: boolean } = {}) => {
    const release = hold("GET", "POST", "PUT", "DELETE");
    const release1 = holdNext();
    const result = write();
    await settle();
    keepOnSignOut((await signOutWork()).kept);
    release1("no answer");
    await settle(); // it waits in the queue now, and is being sent again
    expect(await onTheWay()).toBeNull();
    await signOut("u1", options);
    release();
    await result;
  };

  it.each(WRITES)("%s is kept, as the question said", async (_name, write, method, path, counted) => {
    await failsMeanwhile(write);
    await signIn("u1");
    expect(await unsentWork()).toEqual({ ...NONE, ...counted });
    await flushQueue();
    expect(wrote(path).filter((r) => r.method === method)).toHaveLength(1);
    expect(await unsentWork()).toBeNull();
  });

  it("what already waited goes, as the question said", async () => {
    await offline(() => careerData.upsertNote("programme", "p-2", "mine"));
    await failsMeanwhile(WRITES[0][1]);
    await signIn("u1");
    expect(await unsentWork()).toEqual({ ...NONE, saves: 1 });
  });

  it("nothing is kept of a deleted account", async () => {
    await failsMeanwhile(WRITES[0][1], { deleted: true });
    expect(await queues()).toEqual([]);
  });

  it("nothing is kept once another account signs in, nor at a later sign-out", async () => {
    await failsMeanwhile(WRITES[0][1]);
    await signIn("u2");
    expect(await queues()).toEqual([]);
    await signOut("u2");
    await signIn("u1");
    await failsMeanwhile(WRITES[0][1]);
    await signIn("u1");
    await signOut("u1"); // told now that it goes
    expect(await queues()).toEqual([]);
  });
});

const DIRECT: typeof WRITES = [
  ...WRITES,
  ["deleting an earlier path", () => careerData.deleteGuidanceSnapshot("s-1"), "DELETE", "/api/student/guidance-path/snapshots/s-1", {}],
];
describe("the sign-in that is checked is the one that is sent", () => {
  it.each(DIRECT)("%s", async (_name, write, method, path) => {
    // Another sign-in is stored right after the check has read this one.
    harness.swapAfterRead = jwt("u2");
    await write();
    expect(harness.token).toBe(jwt("u2"));
    const sent = wrote(path).filter((r) => r.method === method);
    expect(sent.map((r) => r.auth)).toEqual([`Bearer ${jwt("u1")}`]);
  });

  it.each(DIRECT)("%s is not sent with another account's sign-in", async (_name, write, _method, path) => {
    harness.token = jwt("u2");
    await write();
    expect(wrote(path)).toEqual([]);
  });
});
