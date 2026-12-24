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
import { flushQueue, setCareerCacheIdentity, unsentWork, waitingSavedWrites, workOnItsWay } from "./careerCache";
import { careerData } from "./careerData";
import { completeSignIn, completeSignOut, prepareSignIn } from "./sessionLifecycle";
import { harness, jwt, resetHarness, wrote } from "./testing/staleTabHarness";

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
    expect(await workOnItsWay()).toEqual({ ...NONE, ...counted });
    expect(await unsentWork()).toBeNull();
    release("no answer"); // sent again at once
    await result;
    expect(await workOnItsWay()).toBeNull();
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
  const counted = await workOnItsWay();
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
  expect(await unsentWork()).toEqual({ ...NONE, saves: 1 });
  expect(await workOnItsWay()).toBeNull();
  release("no answer");
  await again;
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
