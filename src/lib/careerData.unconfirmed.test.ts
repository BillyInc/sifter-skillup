/**
 * What the question before a sign-out names, and what is left afterwards. The
 * real careerCache, careerData and sign-out steps run; only fetch and the key
 * store are faked.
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
let mockEncryptTicks = 0;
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
    aesEncryptAsync: async (v: Uint8Array, key: Key) => {
      for (let i = 0; i < mockEncryptTicks; i += 1) await new Promise((r) => setImmediate(r));
      return { combined: async () => `${key.name}:${Buffer.from(v).toString("base64")}` };
    },
    aesDecryptAsync: async (v: string, key: Key) => {
      const [name, text] = v.split(":");
      if (name !== key.name) throw new Error("wrong key");
      return Buffer.from(text, "base64");
    },
  };
});
jest.mock("@craftzdog/react-native-buffer", () => ({ Buffer: require("buffer").Buffer }));

import AsyncStorage from "@react-native-async-storage/async-storage";
import { flushQueue, onSavesChanged, setCareerCacheIdentity, unsentWork } from "./careerCache";
import { careerData } from "./careerData";
import { changeGuidancePath } from "./guidanceSave";
import { completeSignIn, completeSignOut, prepareSignIn } from "./sessionLifecycle";
import { harness, jwt, resetHarness, writes, wrote } from "./testing/staleTabHarness";

const settle = async () => { for (let i = 0; i < 20; i += 1) await new Promise((r) => setTimeout(r, 0)); };
const signIn = async (id: string) => {
  await prepareSignIn({ id, auth_provider: "email" });
  harness.token = jwt(id);
  await completeSignIn({ id, auth_provider: "email" });
};
const signOut = async (userId: string) => {
  harness.token = null;
  await completeSignOut({ userId });
};
/** Everything this device has for career data: queues, copies and keys. */
const left = async () => [
  ...(await AsyncStorage.getAllKeys()).filter((key) => key.includes("career")),
  ...jest.requireMock("expo-secure-store").keys.keys(),
];

const noAnswer = async (): Promise<Response> => { throw new TypeError("Network request failed"); };
const REFUSED = { ok: false, status: 422, headers: { get: () => null }, text: async () => "{}", json: async () => ({}) } as unknown as Response;
type Outcome = boolean | "refused";
/** Requests of these methods get no answer until `release`, which answers or fails them. The first `failing` fail at once. */
function hold(methods: string[], failing = 0) {
  const answer = global.fetch;
  let release!: (arrives: Outcome) => void;
  const gate = new Promise<Outcome>((resolve) => { release = resolve; });
  let toFail = failing;
  global.fetch = (async (url: string, init: RequestInit = {}) => {
    if (!methods.includes(init.method ?? "GET")) return answer(url, init);
    if (toFail) { toFail -= 1; return noAnswer(); }
    const arrives = await gate;
    return arrives === "refused" ? REFUSED : arrives ? answer(url, init) : noAnswer();
  }) as typeof fetch;
  return (arrives: Outcome) => { global.fetch = answer; release(arrives); };
}
const offline = async (write: () => Promise<unknown>) => {
  const answer = global.fetch;
  global.fetch = noAnswer as typeof fetch;
  await write();
  global.fetch = answer;
};

const NONE = { saves: 0, removals: 0, notes: 0, guidance: false };
const choose = (name: string) => () => changeGuidancePath({ userId: "u1", edit: (stored) => ({ path: { ...stored, programme: { id: name, name } } }) });
const CHANGES: [string, () => Promise<unknown>, string, object][] = [
  ["a save", () => careerData.saveItem("programme", "p-1", "Law"), "POST", { saves: 1 }],
  ["a removal", () => careerData.removeSavedItem("row-1"), "DELETE", { removals: 1 }],
  ["a note on an item", () => careerData.upsertNote("programme", "p-1", "mine"), "POST", { notes: 1 }],
  ["a note that belongs to no item", () => careerData.upsertNote("global", undefined, "mine"), "POST", { notes: 1 }],
  ["a guidance choice", choose("p-1"), "PUT", { guidance: true }],
];

beforeEach(async () => {
  mockEncryptTicks = 0;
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

describe.each(CHANGES)("%s", (_name, write, method, counted) => {
  const once = { ...NONE, ...counted };

  it("is named from the press on, until the account has it", async () => {
    const release = hold([method]);
    const result = write();
    expect(await unsentWork()).toEqual(once); // nothing was sent yet
    await settle();
    expect(await unsentWork()).toEqual(once);
    const seen: Promise<unknown>[] = [];
    const stop = onSavesChanged(() => seen.push(unsentWork()));
    release(true);
    await result;
    expect(await seen.at(-1)).toBeNull(); // who listens knows it then
    stop();
  });

  const STATES: [string, () => Promise<[Promise<unknown>, (arrives: Outcome) => void]>][] = [
    ["has no answer", async () => { const release = hold([method]); return [write(), release]; }],
    ["failed once and is being sent again", async () => { const release = hold([method], 1); return [write(), release]; }],
    ["waits here", async () => {
      const release = hold([method], 9);
      await write();
      release(false);
      return [Promise.resolve(), () => undefined];
    }],
    ["waits here and is being sent", async () => {
      const fails = hold([method], 9);
      await write();
      fails(false);
      const release = hold([method]);
      return [flushQueue(), release];
    }],
  ];
  it.each(STATES.flatMap(([state, begin]) => [[state, "fails", begin, false], [state, "arrives", begin, true], [state, "is refused", begin, "refused"]] as const))(
    "that %s is named once, and nothing of it is left after signing out (then it %s)", async (_state, _then, begin, arrives) => {
      const [result, release] = await begin();
      await settle();
      expect(await unsentWork()).toEqual(once);
      await signOut("u1");
      expect(await left()).toEqual([]);
      release(arrives);
      await result;
      await settle();
      expect(await left()).toEqual([]);
      const sent = writes().length;
      await signIn("u1");
      expect(await unsentWork()).toBeNull();
      await flushQueue();
      expect(writes()).toHaveLength(sent);
    });

  it.each([0, 3])("that fails while the learner is being signed out leaves nothing either (encryption takes %i turns)", async (ticks) => {
    mockEncryptTicks = ticks;
    for (let moment = 0; moment < 12; moment += 1) {
      const release = hold([method]);
      const result = write();
      await settle();
      const leaving = signOut("u1");
      for (let i = 0; i < moment; i += 1) await new Promise((r) => setImmediate(r));
      release(false);
      await Promise.all([leaving, result]);
      await settle();
      expect(await left()).toEqual([]);
      await signIn("u1");
    }
  });

  it("that an older page queued after the sign-out goes when that page sees the sign-out", async () => {
    const release = hold([method]);
    const result = write();
    await settle();
    await signOut("u1");
    release(false);
    await result;
    await setCareerCacheIdentity("u1"); // the older page still has the account open
    await offline(write);
    await signOut("u1"); // what useBrowserSessionWatch does when the page is shown
    expect(await left()).toEqual([]);
  });
});

it("a choice is named while the account's path is still being read", async () => {
  const release = hold(["GET"]);
  const result = choose("p-1")();
  await settle();
  expect(await unsentWork()).toEqual({ ...NONE, guidance: true });
  release(true);
  await result;
  expect(wrote("/api/student/guidance-path")).toHaveLength(1);
  expect(await unsentWork()).toBeNull();
});

it("a change that is no choice, and one to a student's path, are not named", async () => {
  const release = hold(["GET"]);
  const results = [
    changeGuidancePath({ userId: "u1", notAChoice: true, edit: () => null }),
    changeGuidancePath({ userId: "u1", studentId: "s-1", edit: () => null }),
  ];
  await settle();
  expect(await unsentWork()).toBeNull();
  release(true);
  await Promise.all(results);
});

it("counts two notes with the same words that belong to no item as two, and two on one item as one", async () => {
  const note = (...on: [Parameters<typeof careerData.upsertNote>[0], string | undefined]) => careerData.upsertNote(...on, "mine");
  await offline(() => note("global", undefined));
  await offline(() => note("programme", "p-1"));
  const release = hold(["POST"]);
  const results = [note("global", undefined), note("programme", "p-1")];
  await settle();
  expect(await unsentWork()).toEqual({ ...NONE, notes: 3 });
  release(true);
  await Promise.all(results);
});

it("an account sees nothing of another one's changes", async () => {
  const release = hold(["POST"]);
  const result = careerData.saveItem("programme", "p-1", "Law");
  await settle();
  await signOut("u1");
  await signIn("u2");
  expect(await unsentWork()).toBeNull();
  release(false);
  await result;
  expect(await unsentWork()).toBeNull();
  expect((await AsyncStorage.getAllKeys()).filter((key) => key.includes("write_queue"))).toEqual([]);
});

describe("a save and a removal of one item: the last press counts", () => {
  const LAW = { id: "row-1", entityType: "programme", entityId: "p-1", createdAt: "2026-01-01T00:00:00Z" };
  let onAccount: object[] = [];
  beforeEach(() => {
    onAccount = [];
    const answer = global.fetch;
    global.fetch = (async (url: string, init: RequestInit = {}) => {
      if (!String(url).includes("/api/career/saved")) return answer(url, init);
      if (init.method === "DELETE") onAccount = [];
      if (init.method === "POST") onAccount = [LAW];
      if (init.method) return answer(url, init);
      const body = { success: true, data: { status: "real", data: onAccount } };
      return { ok: true, status: 200, headers: { get: () => null }, text: async () => JSON.stringify(body), json: async () => body } as unknown as Response;
    }) as typeof fetch;
  });

  it.each([[true, 0], [false, 0], [true, 1], [false, 1]])("saved, then removed before the answer (arrives: %s, failed before: %s)", async (arrives, failing) => {
    const release = hold(["POST"], failing);
    const saving = careerData.saveItem("programme", "p-1", "Law");
    await settle();
    const removing = careerData.removeSavedItem("local_programme_p-1");
    await settle();
    expect(await unsentWork()).toEqual({ ...NONE, removals: 1 });
    release(arrives);
    await Promise.all([saving, removing]);
    await flushQueue();
    expect(onAccount).toEqual([]);
    expect((await careerData.getSavedItems()).data).toEqual([]);
    expect(await unsentWork()).toBeNull();
  });

  const removeThenSave = async (methods: string[]) => {
    onAccount = [LAW];
    await careerData.getSavedItems();
    const release = hold(methods);
    const removing = careerData.removeSavedItem("row-1");
    await settle();
    const saving = careerData.saveItem("programme", "p-1", "Law");
    await settle();
    return { release, done: Promise.all([removing, saving]) };
  };

  it.each([true, false])("removed, then saved before the answer (arrives: %s)", async (arrives) => {
    const { release, done } = await removeThenSave(["POST", "DELETE"]);
    expect(await unsentWork()).toEqual({ ...NONE, saves: 1 });
    release(arrives);
    await done;
    await flushQueue();
    expect(onAccount).toEqual([LAW]);
    expect(await unsentWork()).toBeNull();
  });

  it("both waiting here are one saved item, and removing it twice is one removal", async () => {
    onAccount = [LAW];
    await careerData.getSavedItems();
    await offline(() => careerData.removeSavedItem("row-1"));
    await offline(() => careerData.removeSavedItem("row-1"));
    expect(await unsentWork()).toEqual({ ...NONE, removals: 1 });
    await offline(() => careerData.saveItem("programme", "p-1", "Law"));
    expect(await unsentWork()).toEqual({ ...NONE, saves: 1 });
  });

  it("a save that waited for a removal is not sent for the next account", async () => {
    const { release, done } = await removeThenSave(["DELETE"]);
    await signOut("u1");
    await signIn("u2");
    release(false);
    await done;
    expect(wrote("/api/career/saved")).toEqual([]);
    expect(await unsentWork()).toBeNull();
  });
});

const DIRECT: [string, () => Promise<unknown>, string, string][] = [
  ["a save", CHANGES[0][1], "POST", "/api/career/saved"],
  ["a removal", CHANGES[1][1], "DELETE", "/api/career/saved/row-1"],
  ["a note", CHANGES[2][1], "POST", "/api/career/notes"],
  ["a guidance path", () => careerData.saveGuidancePath({ path: { programme: { id: "p-1" } } }), "PUT", "/api/student/guidance-path"],
  ["deleting an earlier path", () => careerData.deleteGuidanceSnapshot("s-1"), "DELETE", "/api/student/guidance-path/snapshots/s-1"],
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
