/**
 * A queued write must never undo a newer one. The real careerData, careerCache
 * and request() run against a small fake server; only storage, crypto and the
 * network are faked.
 */
jest.mock("expo-secure-store", () => require("@/lib/testing/staleTabHarness").secureStoreMock);
jest.mock("@/lib/deviceId", () => ({ getOrCreateDeviceId: jest.fn().mockResolvedValue("device-1") }));
jest.mock("@/lib/config", () => ({ API_BASE: "https://example.invalid" }));
jest.mock("expo-crypto", () => {
  class Key {
    static generate = async () => new Key();
    static import = () => new Key();
    encoded = async () => "k";
  }
  return {
    AESEncryptionKey: Key,
    AESKeySize: { AES256: 256 },
    AESSealedData: { fromCombined: (v: string) => v },
    aesEncryptAsync: async (v: Uint8Array) => ({ combined: async () => Buffer.from(v).toString("base64") }),
    aesDecryptAsync: async (v: string) => Buffer.from(v, "base64"),
  };
});
jest.mock("@craftzdog/react-native-buffer", () => ({ Buffer: require("buffer").Buffer }));

import { readFileSync } from "fs";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { careerData } from "./careerData";
import { dropRefusedWrite, flushQueue, getCachedStale, heldGuidancePath, pendingWrites, queueNote, queueWrite, setCached, setCareerCacheIdentity, unsentWork } from "./careerCache";
import { harness, jwt } from "@/lib/testing/staleTabHarness";

const QUEUE_KEY = "@sifter_career_write_queue_v2_u1_device-1";
const HOUR = 3_600_000;
const SNAPSHOT = "/api/student/guidance-path/snapshots/v1";
type Call = { method: string; path: string; who: string; body: Record<string, any> | null };
type Saved = { id: string; entityType: string; entityId: string };
const server = {
  down: false,
  clock: 0, // server time minus device time
  path: null as { path: unknown; updatedAt: string } | null,
  saved: [] as Saved[],
  calls: [] as Call[],
  /** Answers instead of the server; return undefined to let it through. */
  intercept: null as ((call: Call) => Promise<Response | undefined> | Response | undefined) | null,
};
// Never the same time twice, so two versions never look alike.
let ticks = 0;
const now = () => Date.now() + server.clock + (ticks += 1);
const respond = (data: unknown, status = 200, success = status < 400) =>
  ({
    ok: status < 400,
    status,
    headers: { get: () => null },
    text: async () => JSON.stringify({ success, data }),
    json: async () => ({ success, data }),
  }) as unknown as Response;
const real = (data: unknown) => respond({ status: "real", data });

async function handle(url: string, init: RequestInit = {}): Promise<Response> {
  const path = String(url).replace("https://example.invalid", "");
  const auth = (init.headers as Record<string, string>).Authorization;
  const call: Call = {
    method: init.method ?? "GET",
    path,
    who: JSON.parse(Buffer.from(auth.split(".")[1], "base64").toString()).sub,
    body: init.body ? JSON.parse(String(init.body)) : null,
  };
  server.calls.push(call);
  if (server.down) throw new TypeError("Network request failed");
  const answer = await server.intercept?.(call);
  if (answer) return answer;
  if (path === "/api/student/guidance-path") {
    if (call.method === "PUT") server.path = { path: call.body?.path, updatedAt: new Date(now()).toISOString() };
    return real(server.path);
  }
  if (path === SNAPSHOT) {
    if (server.path) server.path = { ...server.path, updatedAt: new Date(now()).toISOString() };
    return real(server.path);
  }
  if (path === "/api/career/saved" && call.method === "POST") {
    const { entityType, entityId } = call.body as Saved;
    let item = server.saved.find((s) => s.entityType === entityType && s.entityId === entityId);
    if (!item) server.saved.push((item = { id: `s${server.calls.length}`, entityType, entityId }));
    return real(item);
  }
  if (path === "/api/career/saved") return real([...server.saved]);
  if (path.startsWith("/api/career/saved/")) {
    server.saved = server.saved.filter((s) => s.id !== path.split("/").pop());
    return real(null);
  }
  return respond(null, 404);
}

const path = (name: string) => ({ source: "explore" as const, path: { programme: { name } } });
const save = (name: string) => careerData.saveGuidancePath(path(name));
const onServer = () => (server.path?.path as { programme: { name: string } } | undefined)?.programme.name;
const cachedPath = async () => (await getCachedStale<any>("guidance_path"))?.data?.path?.programme?.name;
/** What every screen shows, and builds the next choice on. */
const shown = async () => (await careerData.getGuidancePath()).data?.path.programme?.name;
/** The next read's answer is made now but only arrives when released. */
const slowRead = () => {
  const gate = deferred<void>();
  server.intercept = async (call) => {
    if (call.method !== "GET") return undefined;
    server.intercept = null;
    const answer = real(server.path);
    await gate.promise;
    return answer;
  };
  const read = careerData.getGuidancePath();
  return { gate, read };
};
const puts = () => server.calls.filter((c) => c.method === "PUT").map((c) => c.body?.path.programme.name);
const settle = () => new Promise((r) => setTimeout(r, 0));
const tick = () => new Promise((r) => setTimeout(r, 5));
const held = async () => ((await heldGuidancePath())?.input.path.programme as { name: string } | undefined)?.name;
const elsewhere = (name: string, updatedAt = new Date(now()).toISOString()) => {
  server.path = { path: { programme: { name } }, updatedAt };
};
const offline = async (name: string) => { server.down = true; await save(name); server.down = false; server.calls = []; };
const failOnce = (method: string, afterStoring = false) => {
  server.intercept = (call) => {
    if (call.method !== method) return undefined;
    server.intercept = null;
    if (afterStoring) elsewhere(call.body?.path.programme.name);
    throw new TypeError("Network request failed");
  };
};
/** Entries as an older build stored them: every save queued, no base version. */
const queueLegacy = (items: { name: string; createdAt: number }[]) =>
  AsyncStorage.setItem(QUEUE_KEY, JSON.stringify({
    version: 1,
    combined: Buffer.from(JSON.stringify(items.map(({ name, createdAt }, i) => ({
      id: `l${i}`, endpoint: "/api/student/guidance-path", method: "PUT", body: path(name), createdAt, ownerUserId: "u1",
    })))).toString("base64"),
  }));
function deferred<T>() {
  let resolve!: (v: T) => void;
  let reject!: (e: unknown) => void;
  const promise = new Promise<T>((res, rej) => { resolve = res; reject = rej; });
  return { promise, resolve, reject };
}

beforeAll(() => { global.fetch = handle as typeof fetch; });
beforeEach(async () => {
  await setCareerCacheIdentity(null);
  await AsyncStorage.clear();
  harness.token = jwt("u1");
  await setCareerCacheIdentity("u1");
  Object.assign(server, { down: false, clock: 0, path: null, saved: [], calls: [], intercept: null });
});

describe("guidance path", () => {
  it("failed save, successful save, flush: the newer path stays", async () => {
    server.down = true;
    expect((await save("OLD")).status).toBe("pending");
    server.down = false;
    server.calls = [];
    expect((await save("NEW")).status).toBe("real");
    expect(await pendingWrites()).toBe(0);
    await flushQueue();
    expect(puts()).toEqual(["NEW"]);
    expect(onServer()).toBe("NEW");
    expect(await cachedPath()).toBe("NEW");
  });

  it("a save that is sent again answers with what the server stored, also when this device cannot keep a copy", async () => {
    await save("BEFORE");
    failOnce("PUT");
    const setItem = AsyncStorage.setItem;
    AsyncStorage.setItem = async (key, value) => {
      if (key.includes("guidance_path")) throw new Error("storage is full");
      await setItem(key, value);
    };
    const saved = await save("AFTER").finally(() => { AsyncStorage.setItem = setItem; });
    expect(await cachedPath()).toBe("BEFORE");
    expect(saved).toMatchObject({ status: "real", data: { path: { programme: { name: "AFTER" } }, updatedAt: server.path!.updatedAt } });
  });

  it("keeps only the latest queued path and sends it once, whatever the device clock says", async () => {
    // The device clock is two hours slow: by time alone the server looks newer.
    server.clock = 2 * HOUR;
    await save("BASE");
    server.down = true;
    await save("ONE");
    await save("TWO");
    expect(await pendingWrites()).toBe(1);
    server.down = false;
    server.calls = [];
    await flushQueue();
    await flushQueue();
    expect(puts()).toEqual(["TWO"]);
    expect(onServer()).toBe("TWO");
  });

  it.each([["fast", HOUR], ["slow", -HOUR]])(
    "keeps both when the account's path changed elsewhere, whatever the clock (%s server)",
    async (_name, clock) => {
      await save("BASE");
      await offline("MINE");
      server.clock = clock;
      elsewhere("OTHER DEVICE");
      await flushQueue();
      await flushQueue();
      expect(puts()).toEqual([]);
      expect(onServer()).toBe("OTHER DEVICE");
      expect(await cachedPath()).toBe("OTHER DEVICE");
      expect(await held()).toBe("MINE");
      expect(await pendingWrites()).toBe(0);

      // Saving something else does not throw the kept one away.
      expect((await save("LATER")).status).toBe("real");
      const mine = await heldGuidancePath();
      expect((await careerData.saveGuidancePath(mine!.input as any)).status).toBe("real");
      await dropRefusedWrite(mine!.id);
      expect(onServer()).toBe("MINE");
      expect(await held()).toBeUndefined();
    },
  );

  it("says at once when a path is kept on this device only", async () => {
    await save("BASE");
    elsewhere("OTHER DEVICE", new Date(Date.now() + 5).toISOString());
    failOnce("PUT");
    const result = await save("MINE");
    expect(result.status).toBe("coming_soon");
    expect(result.meta?.notice).toMatch(/Open My World to choose/);
    expect(await held()).toBe("MINE");
  });

  it("keeps the newest path set aside, not an older one", async () => {
    await save("BASE");
    for (const [name, at] of [["ONE", "2030-01-01T00:00:00Z"], ["TWO", "2030-01-02T00:00:00Z"]]) {
      await offline(name);
      elsewhere("OTHER", at);
      await flushQueue();
      expect(await held()).toBe(name);
    }
    server.path = null;
    await flushQueue();
    expect(puts()).toEqual([]);
    await dropRefusedWrite((await heldGuidancePath())!.id);
    expect(await held()).toBeUndefined();
  });

  it("reads the same time written in another way as the same version", async () => {
    server.intercept = (call) => {
      if (call.method !== "PUT") return undefined;
      server.intercept = null;
      server.path = { path: call.body?.path, updatedAt: "2026-12-22T10:00:00.120000+00:00" };
      return real(server.path);
    };
    await save("BASE");
    await offline("MINE");
    server.path!.updatedAt = "2026-12-22T10:00:00.12+00:00";
    await flushQueue();
    expect(onServer()).toBe("MINE");
  });

  it("knows its own earlier save, whose reply was lost", async () => {
    await save("BASE");
    // ONE is stored, but the phone never hears so and then loses its connection.
    server.intercept = (call) => {
      if (call.body?.path?.programme.name === "ONE") elsewhere("ONE");
      throw new TypeError("Network request failed");
    };
    await save("ONE");
    await save("TWO");
    server.intercept = null;
    expect(onServer()).toBe("ONE");
    await flushQueue();
    expect(onServer()).toBe("TWO");
    expect(await held()).toBeUndefined();

    failOnce("PUT", true);
    expect((await save("THREE")).status).toBe("real");
    expect(await held()).toBeUndefined();
    expect(onServer()).toBe("THREE");
  });

  it("a path the server refuses is kept on this device", async () => {
    await offline("MINE");
    server.intercept = (call) => (call.method === "PUT" ? respond(null, 422) : undefined);
    await flushQueue();
    expect(await held()).toBe("MINE");
    expect(await shown()).toBeUndefined();
  });

  it("asks when the account had no path at the time, but has one from elsewhere now", async () => {
    expect(await shown()).toBeUndefined();
    await offline("MINE");
    elsewhere("OTHER DEVICE");
    await flushQueue();
    expect(onServer()).toBe("OTHER DEVICE");
    expect(await held()).toBe("MINE");

    // The next choice is made on the account's path, so it needs no asking.
    expect(await shown()).toBe("OTHER DEVICE");
    await offline("OTHER DEVICE, CHANGED");
    await flushQueue();
    expect(onServer()).toBe("OTHER DEVICE, CHANGED");
    expect(await held()).toBe("MINE");
  });

  // Straight from the server's own list, so a key added there is not forgotten here.
  const source = readFileSync("backend/services/guidance_path.py", "utf8");
  const snapshot = source.slice(source.indexOf("def clean_path("), source.indexOf("def is_resume_checkpoint("));
  const kept = [
    ...[...source.matchAll(/^_(?:SINGLE|LIST|BY_ROUTE)_FIELDS = \(([^)]*)\)/gm)].flatMap((m) => [...m[1].matchAll(/"(\w+)"/g)]),
    ...snapshot.matchAll(/path\.get\("(\w+)"\)/g),
  ].map((m) => m[1]);

  it("reads the server's list of what it keeps", () => {
    expect(kept).toEqual(expect.arrayContaining(["programme", "notes", "roles", "resume", "learningPlanOrderByRoute"]));
  });

  it.each(kept)("is not mistaken for its own earlier save when only %s was changed elsewhere", async (key) => {
    const mine = { source: "explore" as const, path: { programme: { name: "MINE" }, domains: [{ id: "D1", name: "D1" }] } };
    await save("BASE");
    server.intercept = () => { throw new TypeError("Network request failed"); };
    await careerData.saveGuidancePath(mine);
    server.intercept = null;
    elsewhere("MINE");
    server.path!.path = { ...mine.path, [key]: { name: "changed elsewhere" } };
    await flushQueue();
    expect(await held()).toBe("MINE");
    expect(server.path!.path).toHaveProperty([key, "name"], "changed elsewhere");
  });

  it("entries queued by an older build: only the last counts, and it never replaces a path unasked", async () => {
    const t = Date.now();
    const entries = [{ name: "L1", createdAt: t - 3000 }, { name: "L2", createdAt: t - 500 }];
    await queueLegacy(entries);
    elsewhere("SERVER", new Date(t - 1000).toISOString());
    await flushQueue();
    expect(puts()).toEqual([]);
    expect(await held()).toBe("L2");
    expect(await pendingWrites()).toBe(0);

    server.path = null;
    await queueLegacy(entries);
    await flushQueue();
    expect(puts()).toEqual(["L2"]);
    expect(await pendingWrites()).toBe(0);
  });

  it.each([
    ["unavailable", () => respond({ status: "coming_soon", data: null })],
    ["an error", () => respond(null, 500)],
  ])("keeps the queued path when the server's version is %s", async (_name, answer) => {
    server.down = true;
    await save("OLD");
    server.down = false;
    server.calls = [];
    server.intercept = (call) => (call.method === "GET" ? answer() : undefined);
    await flushQueue();
    expect(puts()).toEqual([]);
    expect(await pendingWrites()).toBe(1);
    server.intercept = null;
    await flushQueue();
    expect(onServer()).toBe("OLD");
  });

  it("keeps the queued path when a 200 reply says it was not stored", async () => {
    server.down = true;
    await save("OLD");
    server.down = false;
    server.intercept = (call) => (call.method === "PUT" ? respond(null, 200, false) : undefined);
    await flushQueue();
    expect(await pendingWrites()).toBe(1);
  });

  it("a newer save waits for an older one that is already on its way", async () => {
    server.down = true;
    await save("OLD");
    server.down = false;
    server.calls = [];
    const gate = deferred<void>();
    server.intercept = async (call) => {
      if (call.method === "PUT" && call.body?.path.programme.name === "OLD") await gate.promise;
      return undefined;
    };
    const pass = flushQueue();
    await tick();
    const newer = save("NEW");
    await tick();
    gate.resolve();
    await Promise.all([pass, newer]);
    expect(puts()).toEqual(["OLD", "NEW"]);
    expect(onServer()).toBe("NEW");
    expect(await cachedPath()).toBe("NEW");
  });

  it("a newer save waits for an older one that fails late, and wins", async () => {
    const gate = deferred<void>();
    server.intercept = async (call) => {
      if (call.body?.path?.programme.name === "SLOW") await gate.promise;
      return undefined;
    };
    const slow = save("SLOW");
    await tick();
    const newer = save("NEW");
    await tick();
    expect(puts()).toEqual(["SLOW"]);
    gate.reject(new TypeError("Network request failed"));
    await Promise.all([slow, newer]);
    await flushQueue();
    expect(puts()).toEqual(["SLOW", "NEW"]);
    expect(await cachedPath()).toBe("NEW");
    expect(await pendingWrites()).toBe(0);
    expect(await held()).toBeUndefined();
  });

  it("a newer save that fails after an older one succeeded late is still sent", async () => {
    const gate = deferred<void>();
    server.intercept = async (call) => {
      if (call.body?.path?.programme.name === "SLOW") await gate.promise;
      else throw new TypeError("Network request failed");
      return undefined;
    };
    const slow = save("SLOW");
    await tick();
    const newer = save("NEW");
    gate.resolve();
    await Promise.all([slow, newer]);
    expect(onServer()).toBe("SLOW");
    expect(await shown()).toBe("NEW");
    server.intercept = null;
    await flushQueue();
    expect(onServer()).toBe("NEW");
  });

  it("a path saved offline while the previous one is on its way is still sent", async () => {
    server.down = true;
    await save("OLD");
    server.down = false;
    const gate = deferred<void>();
    server.intercept = async (call) => { if (call.method === "PUT") await gate.promise; return undefined; };
    const pass = flushQueue();
    await tick();
    const newer = save("NEW");
    await tick();
    server.intercept = async (call) => {
      if (call.body?.path?.programme.name === "NEW") throw new TypeError("Network request failed");
      return undefined;
    };
    gate.resolve();
    await Promise.all([pass, newer]);
    expect(onServer()).toBe("OLD");
    expect(await pendingWrites()).toBe(1);
    server.intercept = null;
    await flushQueue();
    expect(onServer()).toBe("NEW");
  });
});

describe("routes and versions in a save", () => {
  const route = (snapshotId: string) => ({ snapshotId, stacks: [] });
  const saveRoute = (id: string, continues: string[], extra = {}) => careerData.saveGuidancePath({
    source: "explore", path: { learningPlanSnapshot: route(id), ...extra }, continuesSnapshotIds: continues, expectedUpdatedAt: server.path?.updatedAt ?? null,
  });
  const sent = () => server.calls.filter((c) => c.method === "PUT").map((c) => c.body!);
  const goOffline = async (...saves: (() => Promise<unknown>)[]) => {
    server.down = true;
    for (const run of saves) await run();
    server.down = false;
    server.calls = [];
  };

  it("sends what the page read back exactly as received", async () => {
    server.path = { path: {}, updatedAt: "2026-12-01T10:00:00.123456+00:00" };
    await saveRoute("a", ["loaded"]);
    expect(sent()[0]).toMatchObject({ expectedUpdatedAt: "2026-12-01T10:00:00.123456+00:00", continuesSnapshotIds: ["loaded"] });
  });

  it("offline: one replay names the loaded route and every unsent save, onto the version it checked", async () => {
    server.path = { path: {}, updatedAt: "2026-12-01T10:00:00.123456+00:00" };
    await careerData.getGuidancePath({ fresh: true });
    await goOffline(
      () => saveRoute("a", ["loaded"]),
      () => saveRoute("b", ["loaded", "a"], { learningPlanSnapshots: [route("b")] }),
      () => saveRoute("c", ["loaded", "a", "b"]),
    );
    await flushQueue();
    expect(sent()).toHaveLength(1);
    expect(sent()[0]).toMatchObject({
      continuesSnapshotIds: ["loaded", "a", "b"],
      expectedUpdatedAt: "2026-12-01T10:00:00.123456+00:00",
      path: { learningPlanSnapshot: { snapshotId: "c" }, learningPlanSnapshots: [{ snapshotId: "b" }] },
    });
  });

  it("offline: waiting versions count towards the 20, so the next question names the right one", async () => {
    const kept = (n: number) => ({ ...route(`v${n}`), keptAs: { snapshotId: `v${n}`, kind: "deliberate" } });
    server.path = { path: { learningPlanSnapshots: Array.from({ length: 20 }, (_, n) => kept(n)) }, updatedAt: "2026-12-01T10:00:00Z" };
    await careerData.getGuidancePath({ fresh: true });
    server.down = true;
    await saveRoute("v20", ["loaded"], { learningPlanSnapshots: [kept(20)] });
    const shown = (await careerData.getGuidancePath({ fresh: true })).data!.path.learningPlanSnapshots!;
    expect(shown.map((entry) => entry.snapshotId)).toEqual(Array.from({ length: 20 }, (_, n) => `v${n + 1}`));
  });

  it("a save that goes through the queue at once answers with the whole path on the account", async () => {
    let first = true;
    server.intercept = (call) => {
      if (call.method !== "PUT") return undefined;
      if (first) { first = false; throw new TypeError("Network request failed"); }
      server.path = { path: { ...call.body!.path, learningPlanSnapshots: [route("older")] }, updatedAt: "2026-12-02T10:00:00Z" };
      return real(server.path);
    };
    expect(await saveRoute("a", [])).toMatchObject({ status: "real", data: { path: { learningPlanSnapshot: route("a"), learningPlanSnapshots: [route("older")] } } });
  });

  it("offline: a waiting route that the next save does not continue goes along as a version", async () => {
    server.path = { path: {}, updatedAt: "2026-12-01T10:00:00Z" };
    await careerData.getGuidancePath({ fresh: true });
    await goOffline(() => saveRoute("a", ["loaded"]), () => saveRoute("other", ["older"]));
    await flushQueue();
    expect(sent()[0].path.learningPlanSnapshots).toEqual([route("a")]);
    expect(sent()[0].continuesSnapshotIds).toEqual(["older"]);
  });

  it("a save the server calls out of date is not stored, queued or called saved", async () => {
    server.intercept = (call) => (call.method === "PUT" ? respond(null, 409) : undefined);
    const result = await saveRoute("a", []);
    expect(result).toMatchObject({ status: "error", outOfDate: true });
    expect(await pendingWrites()).toBe(0);
  });

  it("a replay the server calls out of date looks again, and is set aside if the path changed", async () => {
    elsewhere("Before");
    await careerData.getGuidancePath({ fresh: true });
    await offline("Mine");
    server.intercept = (call) => {
      if (call.method !== "PUT") return undefined;
      server.intercept = null;
      elsewhere("Theirs");
      return respond(null, 409);
    };
    await flushQueue();
    expect(onServer()).toBe("Theirs");
    expect(await held()).toBe("Mine");
  });

  it("stops looking again after a few tries and keeps the path waiting", async () => {
    await offline("Mine");
    server.intercept = (call) => (call.method === "PUT" ? respond(null, 409) : undefined);
    await flushQueue();
    expect(puts().length).toBeLessThanOrEqual(4);
    expect(await pendingWrites()).toBe(1);
    expect(await held()).toBeUndefined();
  });

  it("a read the server cannot answer is an error, never an empty path or the cached one", async () => {
    await save("Mine");
    for (const answer of [() => respond(null, 500), () => respond({ status: "coming_soon", data: null })]) {
      server.intercept = (call) => (call.method === "GET" ? answer() : undefined);
      expect((await careerData.getGuidancePath({ fresh: true })).status).toBe("error");
    }
    server.intercept = null;
    server.down = true; // no connection: this device's own copy, which a save then waits on
    expect(await careerData.getGuidancePath({ fresh: true })).toMatchObject({ status: "real", data: { path: { programme: { name: "Mine" } } } });
  });
});

describe("showing the path that is waiting", () => {
  afterEach(() => jest.restoreAllMocks());
  const dayLater = () => {
    const later = Date.now() + 25 * HOUR;
    jest.spyOn(Date, "now").mockImplementation(() => later);
  };
  const addNote = async () => {
    const path = (await careerData.getGuidancePath()).data!.path;
    return careerData.saveGuidancePath({ source: "explore", path: { ...path, notes: ["added next"] } });
  };

  it("after a day, the next choice still builds on it", async () => {
    await save("BASE");
    await offline("MINE");
    dayLater();
    // Online again, but the server is not taking saves yet.
    server.intercept = (call) => (call.method === "PUT" ? respond(null, 503) : undefined);
    await flushQueue();
    server.calls = [];
    expect(await shown()).toBe("MINE");
    expect(server.calls).toEqual([]); // no waiting for the server to answer first
    server.intercept = null;
    expect((await addNote()).status).toBe("real");
    await flushQueue();
    expect(server.path!.path).toEqual({ programme: { name: "MINE" }, notes: ["added next"] });
    expect(await held()).toBeUndefined();
  });

  it("after a day, a flush running at the same time changes nothing", async () => {
    await save("BASE");
    await offline("MINE");
    dayLater();
    const pass = flushQueue();
    expect(await shown()).toBe("MINE");
    await pass;
    expect(await shown()).toBe("MINE");
    await addNote();
    expect(server.path!.path).toEqual({ programme: { name: "MINE" }, notes: ["added next"] });
  });

  it("a slow read of the account does not hide a path queued meanwhile", async () => {
    await save("BASE");
    dayLater();
    const { gate, read } = slowRead();
    await tick();
    server.down = true;
    await save("MINE");
    server.down = false;
    gate.resolve();
    expect((await read).data?.path.programme?.name).toBe("MINE");
    expect(await shown()).toBe("MINE");
  });

  it.each([
    ["saved", () => save("MINE")],
    ["queued and sent", async () => { await offline("MINE"); await flushQueue(); }],
  ])("a slow read of the account does not bring back the path from before one was %s", async (_name, write) => {
    await save("BASE");
    dayLater();
    const { gate, read } = slowRead();
    await tick();
    await write();
    expect(onServer()).toBe("MINE");
    gate.resolve();
    expect((await read).data?.path.programme?.name).toBe("MINE");
    expect(await cachedPath()).toBe("MINE");
    // Nor does the next offline choice look out of date because of it.
    await offline("NEXT");
    await flushQueue();
    expect(onServer()).toBe("NEXT");
    expect(await held()).toBeUndefined();
  });

  it("a slow read does not make a waiting path look newer than what it was made on", async () => {
    await save("BASE");
    dayLater();
    elsewhere("OTHER DEVICE");
    const { gate, read } = slowRead();
    await tick();
    await offline("MINE");
    gate.resolve();
    await read;
    await offline("MINE, CHANGED");
    await flushQueue();
    expect(onServer()).toBe("OTHER DEVICE");
    expect(await held()).toBe("MINE, CHANGED");
  });

  it("a slow read is not stored for the next account", async () => {
    elsewhere("BASE");
    const { gate, read } = slowRead();
    await tick();
    await setCareerCacheIdentity(null, { keepStored: true });
    harness.token = jwt("u2");
    await setCareerCacheIdentity("u2");
    gate.resolve();
    await read;
    expect(await cachedPath()).toBeUndefined();
  });
});

describe("deleting a saved version while a path is waiting", () => {
  const remove = () => careerData.deleteGuidanceSnapshot("v1");

  it("sends the waiting path first, so deleting cannot make it look out of date", async () => {
    await save("BASE");
    await offline("MINE");
    expect((await remove()).data?.path.programme?.name).toBe("MINE");
    await flushQueue();
    expect(server.calls.filter((c) => c.method !== "GET").map((c) => c.method)).toEqual(["PUT", "DELETE"]);
    expect(onServer()).toBe("MINE");
    expect(await cachedPath()).toBe("MINE");
    expect(await held()).toBeUndefined();
  });

  it("deletes nothing while the path cannot be sent, and keeps showing the path", async () => {
    await save("BASE");
    await offline("MINE");
    server.intercept = (call) => (call.method === "PUT" ? respond(null, 500) : undefined);
    const result = await remove();
    expect(result.meta?.notice).toMatch(/still waiting to be sent/);
    expect(server.calls.some((c) => c.method === "DELETE")).toBe(false);
    expect(await shown()).toBe("MINE");
    server.intercept = null;
    await flushQueue();
    expect(onServer()).toBe("MINE");
  });

  it("a path saved offline during the deletion, or after it, is still sent", async () => {
    await save("BASE");
    const gate = deferred<void>();
    server.intercept = async (call) => {
      if (call.method === "DELETE") await gate.promise;
      else throw new TypeError("Network request failed");
      return undefined;
    };
    const removing = remove();
    await tick();
    const saving = save("MINE");
    await tick();
    gate.resolve();
    expect((await removing).status).toBe("real");
    await saving;
    server.intercept = null;
    await flushQueue();
    expect(onServer()).toBe("MINE");
    expect(await held()).toBeUndefined();
  });

  it("does not put the result in the next account's cache", async () => {
    await save("BASE");
    const gate = deferred<void>();
    server.intercept = async () => { await gate.promise; return undefined; };
    const removing = remove();
    await tick();
    await setCareerCacheIdentity(null, { keepStored: true });
    harness.token = jwt("u2");
    await setCareerCacheIdentity("u2");
    gate.resolve();
    await removing;
    expect(await cachedPath()).toBeUndefined();
  });
});

describe("saved items", () => {
  it("removed offline, then saved again online: the old removal does not delete it", async () => {
    const first = await careerData.saveItem("programme", "p1", "P1");
    server.down = true;
    expect((await careerData.removeSavedItem(first.data!.id)).status).toBe("pending");
    server.down = false;
    const again = await careerData.saveItem("programme", "p1", "P1");
    expect(again.data!.id).toBe(first.data!.id);
    await flushQueue();
    expect(server.saved.map((s) => s.entityId)).toEqual(["p1"]);
    expect(await pendingWrites()).toBe(0);
  });

  it("leaves queued changes to other items alone", async () => {
    const a = await careerData.saveItem("programme", "p1");
    const b = await careerData.saveItem("programme", "p2");
    server.down = true;
    await careerData.removeSavedItem(a.data!.id);
    await careerData.removeSavedItem(b.data!.id);
    await careerData.saveItem("role", "r1");
    server.down = false;
    await careerData.saveItem("programme", "p1");
    await flushQueue();
    expect(server.saved.map((s) => s.entityId).sort()).toEqual(["p1", "r1"]);
  });
});

describe("changing account while a save is running", () => {
  const switchTo = async (id: string) => {
    await setCareerCacheIdentity(null, { keepStored: true });
    harness.token = jwt(id);
    await setCareerCacheIdentity(id);
  };

  it("a path that then fails is not queued or cached for the next account", async () => {
    const gate = deferred<void>();
    server.intercept = async () => { await gate.promise; return undefined; };
    const saving = save("MINE");
    await tick();
    await switchTo("u2");
    gate.reject(new TypeError("Network request failed"));
    expect((await saving).status).toBe("coming_soon");
    expect(await pendingWrites()).toBe(0);
    expect(await cachedPath()).toBeUndefined();
  });

  it("a path that then succeeds clears the author's queue, not the next account's cache", async () => {
    server.down = true;
    await save("OLD");
    server.down = false;
    server.calls = [];
    const gate = deferred<void>();
    server.intercept = async (call) => { if (call.method === "PUT") await gate.promise; return undefined; };
    const saving = save("NEW");
    await tick();
    await switchTo("u2");
    gate.resolve();
    await saving;
    expect(await cachedPath()).toBeUndefined();
    await switchTo("u1");
    expect(await pendingWrites()).toBe(0);
  });

  it("a save that was waiting its turn is not sent as the next account", async () => {
    const item = await careerData.saveItem("programme", "p1");
    server.down = true;
    await careerData.removeSavedItem(item.data!.id);
    server.down = false;
    server.calls = [];
    const gate = deferred<void>();
    server.intercept = async (call) => { if (call.method === "DELETE") await gate.promise; return undefined; };
    const pass = flushQueue();
    await tick();
    const saving = careerData.saveItem("programme", "p1");
    await settle();
    await tick();
    await switchTo("u2");
    gate.resolve();
    await pass;
    expect((await saving).status).toBe("coming_soon");
    expect(server.calls.filter((c) => c.who === "u2")).toEqual([]);
    expect(await pendingWrites()).toBe(0);
  });

  it("a saved item that then fails is not queued or listed for the next account", async () => {
    const gate = deferred<void>();
    server.intercept = async () => { await gate.promise; return undefined; };
    const saving = careerData.saveItem("programme", "p1");
    await tick();
    await switchTo("u2");
    gate.reject(new TypeError("Network request failed"));
    expect((await saving).status).toBe("coming_soon");
    expect(await pendingWrites()).toBe(0);
    expect(await getCachedStale("saved_items")).toBeNull();
  });

  it("a note that then fails is not queued for the next account", async () => {
    const gate = deferred<void>();
    server.intercept = async () => { await gate.promise; return undefined; };
    const saving = careerData.upsertNote("programme", "p1", "mine");
    await tick();
    await switchTo("u2");
    gate.reject(new TypeError("Network request failed"));
    expect((await saving).status).toBe("coming_soon");
    expect(await pendingWrites()).toBe(0);
  });

  it.each([
    ["path", () => save("MINE")],
    ["deleted version", () => careerData.deleteGuidanceSnapshot("v1")],
    ["saved item", () => careerData.saveItem("programme", "p1")],
    ["removed item", () => careerData.removeSavedItem("s1")],
    ["note", () => careerData.upsertNote("programme", "p1", "mine")],
  ])("a %s started just before the switch is not sent as the next account", async (_name, write) => {
    await careerData.saveItem("programme", "p1");
    server.calls = [];
    const writing = write();
    await switchTo("u2");
    await writing;
    expect(server.calls.filter((c) => c.who === "u2")).toEqual([]);
  });
});

describe("what the account holds now", () => {
  const list = async () => (await careerData.getSavedItems()).data?.map((item) => item.entityId);
  const onAccount = (...ids: string[]) => { server.saved = ids.map((id) => ({ id: `s-${id}`, entityType: "role", entityId: id })); };
  const kept = async () => (await getCachedStale<any>("saved_items"))?.data?.map((item: Saved) => item.entityId);
  const reads = () => server.calls.filter((c) => c.method === "GET" && c.path === "/api/career/saved").length;

  it("shows what another device saved and removed, for saved items and for the path", async () => {
    onAccount("old");
    elsewhere("OLD");
    expect(await list()).toEqual(["old"]);
    expect(await shown()).toBe("OLD");
    onAccount("new");
    elsewhere("NEW");
    expect(await list()).toEqual(["new"]);
    expect(await shown()).toBe("NEW");
    expect((await careerData.getSavedItems()).meta?.fromDevice).toBeUndefined();
  });

  it("uses this device's copy only when the account gives no answer, and says so", async () => {
    onAccount("a");
    elsewhere("MINE");
    await list();
    await shown();
    server.down = true;
    const copy = await careerData.getSavedItems();
    expect(copy).toMatchObject({ status: "real", data: [{ entityId: "a" }], meta: { fromDevice: true } });
    expect(copy.meta?.notice).toMatch(/copy kept on this device/);
    expect(await careerData.getGuidancePath()).toMatchObject({ data: { path: { programme: { name: "MINE" } } }, meta: { fromDevice: true } });
    server.down = false;
    for (const answer of [respond(null, 503), respond({ status: "coming_soon", data: null }), respond(null)]) {
      server.intercept = () => answer;
      expect((await careerData.getSavedItems()).meta?.fromDevice).toBe(true);
    }
    for (const status of [401, 403]) {
      server.intercept = () => respond(null, status);
      expect(await careerData.getSavedItems()).toMatchObject({ status: "error", data: null });
      expect(await careerData.getGuidancePath()).toMatchObject({ status: "error", data: null });
    }
    server.intercept = null;
    expect((await careerData.getSavedItems()).meta).toBeUndefined();
  });

  it("without a copy a failed read is an error, not an empty list", async () => {
    server.down = true;
    expect(await careerData.getSavedItems()).toMatchObject({ status: "error", data: null });
    await careerData.removeSavedItem("s-a");
    expect(await careerData.getSavedItems()).toMatchObject({ status: "error", data: null });
  });

  it("gives up on a connection that hangs after a while only when there is a copy", async () => {
    onAccount("a");
    await list();
    const timer = jest.spyOn(global, "setTimeout");
    await list();
    expect(timer.mock.calls.map((c) => c[1])).toContain(15_000);
    timer.mockRestore();
  });

  it("a removal made online leaves no word about waiting to be sent", async () => {
    onAccount("a", "b");
    await list();
    expect((await careerData.removeSavedItem("s-a")).status).toBe("real");
    expect(await careerData.getSavedItems()).toEqual({ status: "real", data: [expect.objectContaining({ entityId: "b" })] });
    server.down = true;
    expect((await careerData.getSavedItems()).meta?.notice).not.toMatch(/keep trying/);
  });

  it("changes made offline are shown, sent, and joined with what another device did", async () => {
    onAccount("a", "b");
    await list();
    server.down = true;
    expect((await careerData.saveItem("role", "mine")).status).toBe("pending");
    expect((await careerData.removeSavedItem("s-a")).status).toBe("pending");
    const offline = await careerData.getSavedItems();
    expect(offline.data?.map((item) => item.entityId)).toEqual(["b", "mine"]);
    expect(offline.meta?.notice).toMatch(/could not be reached/);
    server.down = false;
    onAccount("a", "b", "theirs");
    const state = await careerData.getSavedItems();
    expect(state.data!.map((item) => item.entityId)).toEqual(["b", "theirs", "mine"]);
    expect(state.meta).toBeUndefined();
    expect(state.data!.some((item) => item.id.startsWith("local_"))).toBe(false);
    expect(await pendingWrites()).toBe(0);
  });

  it("changes that still cannot be sent stay in the list, which says so", async () => {
    onAccount("a", "b");
    await list();
    server.down = true;
    await careerData.saveItem("role", "mine");
    await careerData.removeSavedItem("s-a");
    server.down = false;
    server.intercept = (call) => (call.method === "GET" ? undefined : respond(null, 503));
    const state = await careerData.getSavedItems();
    expect(state).toMatchObject({ status: "real", data: [{ entityId: "b" }, { entityId: "mine", id: "local_role_mine" }], meta: { fromDevice: true } });
    expect(state.meta?.notice).toMatch(/only on this device/);
    expect(await pendingWrites()).toBe(2);
    expect(await kept()).toEqual(["b", "mine"]);
    // Once per page view: one read, and one try of each.
    server.calls = [];
    await list();
    expect(server.calls.map((c) => c.method)).toEqual(["GET", "POST", "DELETE"]);
  });

  it("a list read while something is saved here is read again", async () => {
    onAccount("a");
    const gate = deferred<void>();
    server.intercept = async (call) => {
      if (call.method !== "GET") return undefined;
      server.intercept = null;
      const old = real([...server.saved]);
      await gate.promise;
      return old;
    };
    const reading = list();
    await tick();
    await careerData.saveItem("role", "b");
    gate.resolve();
    expect(await reading).toEqual(["a", "b"]);
    expect(await kept()).toEqual(["a", "b"]);
    expect(reads()).toBe(2);
  });

  it("a list read while a waiting save is sent is read again", async () => {
    onAccount("a");
    await list();
    server.down = true;
    await careerData.saveItem("role", "mine");
    server.down = false;
    const gate = deferred<void>();
    server.intercept = async (call) => {
      if (call.method !== "GET") return undefined;
      server.intercept = null;
      const old = real([...server.saved]);
      await gate.promise;
      return old;
    };
    const reading = list();
    await tick();
    await flushQueue();
    gate.resolve();
    expect(await reading).toEqual(["a", "mine"]);
  });

  it("many saved marks on one page ask once", async () => {
    onAccount("a");
    await Promise.all([list(), list(), list()]);
    expect(reads()).toBe(1);
  });

  it("removes an item saved offline, whether it is still waiting or was sent since", async () => {
    server.down = true;
    await careerData.saveItem("role", "x");
    expect(await careerData.removeSavedItem("local_role_x")).toMatchObject({ status: "real" });
    expect(await pendingWrites()).toBe(0);
    expect(await kept()).toEqual([]);

    await careerData.saveItem("role", "y");
    server.down = false;
    await flushQueue();
    expect(server.saved.map((s) => s.entityId)).toEqual(["y"]);
    server.down = true;
    expect((await careerData.removeSavedItem("local_role_y")).status).toBe("error");
    server.down = false;
    expect((await careerData.removeSavedItem("local_role_y")).status).toBe("real");
    expect(server.saved).toEqual([]);
    expect(await list()).toEqual([]);
  });

  it("an answer that arrives after another account signed in is given to nobody", async () => {
    onAccount("ada");
    elsewhere("ADA");
    const gate = deferred<void>();
    server.intercept = async (call) => {
      if (call.who !== "u1") return call.path === "/api/career/saved" ? real([]) : real(null);
      const mine = call.path === "/api/career/saved" ? real([...server.saved]) : real(server.path);
      await gate.promise;
      return mine;
    };
    const adas = [careerData.getSavedItems(), careerData.getGuidancePath()];
    await tick();
    harness.token = jwt("u2");
    await setCareerCacheIdentity("u2");
    // Ben asks while Ada's answers are still on their way.
    const bens = [careerData.getSavedItems(), careerData.getGuidancePath()];
    await tick();
    gate.resolve();
    expect((await Promise.all(adas)).map((s) => s.data)).toEqual([null, null]);
    expect((await Promise.all(bens)).map((s) => s.data)).toEqual([[], null]);
    server.down = true;
    expect(await list()).toEqual([]);
    expect(await shown()).toBeUndefined();
  });

  it("an account that signs in while this device's copy is being changed does not get it", async () => {
    onAccount("ada");
    await list();
    const getItem = AsyncStorage.getItem;
    let saved = false;
    server.intercept = (call) => { saved ||= call.method === "POST"; return undefined; };
    AsyncStorage.getItem = async (key) => {
      const value = await getItem(key);
      if (saved && key.includes("u1_device-1_saved_items")) {
        saved = false;
        harness.token = jwt("u2");
        await setCareerCacheIdentity("u2");
      }
      return value;
    };
    await careerData.saveItem("role", "more").finally(() => { AsyncStorage.getItem = getItem; });
    expect(harness.token).toBe(jwt("u2"));
    expect(await kept()).toBeUndefined();
  });

  it("a page left open for one account does not read with another account's session", async () => {
    onAccount("ben");
    harness.token = jwt("u2"); // signed in from another tab
    expect(await careerData.getSavedItems()).toMatchObject({ status: "error", data: null });
    expect((await careerData.getGuidancePath()).status).toBe("error");
    expect(server.calls).toEqual([]);
    expect(await kept()).toBeUndefined();
  });

  it("asks past the browser's own cache, too", async () => {
    const fetching = jest.spyOn(global, "fetch");
    await list();
    await shown();
    expect(fetching.mock.calls.map((c) => c[1]?.cache)).toEqual(["no-store", "no-store"]);
    fetching.mockRestore();
  });

  it("does not store an answer that is itself the copy", async () => {
    elsewhere("MINE");
    onAccount("a");
    await shown();
    await list();
    const before = [await getCachedStale("guidance_path"), await getCachedStale("saved_items")];
    server.down = true;
    expect((await careerData.getGuidancePath()).meta?.fromDevice).toBe(true);
    expect((await careerData.getSavedItems()).meta?.fromDevice).toBe(true);
    expect([await getCachedStale("guidance_path"), await getCachedStale("saved_items")]).toEqual(before);
  });

  it("shows only this account's waiting changes", async () => {
    onAccount("a");
    await list();
    await queueWrite({ endpoint: SAVED, method: "POST", body: { entityType: "role", entityId: "theirs" }, ownerUserId: "u2" });
    server.down = true;
    expect(await list()).toEqual(["a"]);
  });
});

const SAVED = "/api/career/saved";
describe("a save or removal the account does not accept", () => {
  const list = async () => (await careerData.getSavedItems()).data?.map((item) => item.entityId);
  const onAccount = (...ids: string[]) => { server.saved = ids.map((id) => ({ id: `s-${id}`, entityType: "role", entityId: id })); };
  const held = () => server.saved.map((item) => item.entityId);
  const offlineDo = async (work: () => Promise<unknown>) => { server.down = true; await work(); server.down = false; server.calls = []; };
  /** What the route answers when its insert or delete fails. */
  const notStored = () => respond(null, 200, false);
  const refuse = (match: (call: Call) => boolean, answer: () => Response = notStored) => {
    server.intercept = (call) => (call.method !== "GET" && match(call) ? answer() : undefined);
  };
  const unreadable = () => ({ ...respond(null), json: async () => { throw new SyntaxError("cut off"); } }) as unknown as Response;

  it.each<[string, () => Response]>([
    ["200 with success false", notStored],
    ["200 with another status", () => respond({ status: "coming_soon", data: null })],
    ["200 with a reply that cannot be read", unreadable],
    ["422", () => respond(null, 422)],
  ])("a save made offline stays, is reported, and is sent when it works again: %s", async (_name, answer) => {
    onAccount("a");
    await list();
    await offlineDo(() => careerData.saveItem("role", "mine", "Mine"));
    refuse(() => true, answer);
    for (let visit = 0; visit < 3; visit += 1) {
      const state = await careerData.getSavedItems();
      expect(state).toMatchObject({ status: "real", data: [{ entityId: "a" }, { id: "local_role_mine", label: "Mine" }], meta: { fromDevice: true } });
      expect(state.meta?.notice).toMatch(/only on this device.*not accepted/);
    }
    server.intercept = null;
    expect(await careerData.getSavedItems()).toEqual({ status: "real", data: [expect.anything(), expect.objectContaining({ entityId: "mine" })] });
    expect(held()).toEqual(["a", "mine"]);
    expect(await pendingWrites()).toBe(0);
  });

  it("a removal made offline stays out of the list, is reported, and is sent when it works again", async () => {
    onAccount("a", "b");
    await list();
    await offlineDo(() => careerData.removeSavedItem("s-a"));
    refuse(() => true);
    const state = await careerData.getSavedItems();
    expect(state).toMatchObject({ data: [{ entityId: "b" }], meta: { fromDevice: true } });
    expect(state.data).toHaveLength(1);
    server.intercept = null;
    expect(await list()).toEqual(["b"]);
    expect(held()).toEqual(["b"]);
  });

  it.each([404, 410])("a removal answered %s is done", async (status) => {
    onAccount("a");
    await list();
    await offlineDo(() => careerData.removeSavedItem("s-a"));
    server.saved = [];
    refuse(() => true, () => respond(null, status));
    expect(await careerData.getSavedItems()).toEqual({ status: "real", data: [] });
    expect(await pendingWrites()).toBe(0);
  });

  it("one that is never accepted holds back nothing else, and can be removed", async () => {
    onAccount("a");
    await list();
    await offlineDo(async () => {
      await careerData.saveItem("resource", "never");
      await careerData.saveItem("role", "later");
      await careerData.removeSavedItem("s-a");
    });
    refuse((call) => call.body?.entityId === "never");
    expect(await list()).toEqual(["later", "never"]);
    expect(server.calls.filter((c) => c.body?.entityId === "never")).toHaveLength(1);
    expect(held()).toEqual(["later"]);
    expect(await pendingWrites()).toBe(1);
    // The next page view tries it once more, and asks once.
    server.calls = [];
    await list();
    expect(server.calls.map((c) => c.method)).toEqual(["GET", "POST"]);
    expect((await careerData.removeSavedItem("local_resource_never")).status).toBe("real");
    expect(await careerData.getSavedItems()).toEqual({ status: "real", data: [expect.objectContaining({ entityId: "later" })] });
  });

  it.each([500, 502, 503])("one item the server always answers %s for holds back nothing else", async (status) => {
    onAccount("a");
    await list();
    await offlineDo(async () => {
      await careerData.saveItem("resource", "broken");
      await careerData.saveItem("role", "later");
      await careerData.removeSavedItem("s-a");
      await queueNote({ entityType: "role", entityId: "later", body: "mine" });
    });
    server.intercept = (call) => (call.body?.entityId === "broken" ? respond(null, status) : call.path === "/api/career/notes" ? real({ id: "n1" }) : undefined);
    expect(await list()).toEqual(["later", "broken"]);
    expect(held()).toEqual(["later"]);
    expect(server.calls.filter((c) => c.body?.entityId === "broken")).toHaveLength(1);
    expect(server.calls.filter((c) => c.path === "/api/career/notes")).toHaveLength(1);
    expect(await unsentWork()).toEqual({ saves: 1, removals: 0, notes: 0, guidance: false });
    server.intercept = null;
    expect(await list()).toEqual(["later", "broken"]);
    expect(await unsentWork()).toBeNull();
  });

  it("changed twice, and only the second try accepted: nothing more waits, and nothing is undone later", async () => {
    onAccount("a");
    await list();
    await offlineDo(async () => {
      await careerData.saveItem("role", "b");
      await careerData.saveItem("domain", "b");
      await careerData.saveItem("role", "b");
      await careerData.removeSavedItem("s-a");
      await careerData.removeSavedItem("s-a");
    });
    const tried = new Set<string>();
    server.intercept = (call) => {
      const key = JSON.stringify([call.method, call.path, call.body?.entityType]);
      if (call.method === "GET" || tried.has(key)) return undefined;
      tried.add(key);
      return respond(null, 500);
    };
    await flushQueue();
    // The field was tried once, so it still waits.
    expect(await unsentWork()).toEqual({ saves: 1, removals: 0, notes: 0, guidance: false });
    expect(await pendingWrites()).toBe(1);
  });

  it("a note or a path the server fails on waits, and holds back no saved item and no other note", async () => {
    await offlineDo(async () => {
      await queueNote({ entityType: "role", entityId: "a", body: "first" });
      await queueNote({ entityType: "role", entityId: "b", body: "second" });
      await save("NEW");
      await careerData.saveItem("role", "mine");
    });
    // The list of notes can be read, and has neither.
    server.intercept = (call) => (call.path.startsWith("/api/career/notes?") ? real([])
      : call.method !== "GET" && call.path !== SAVED ? respond(null, 500) : undefined);
    await flushQueue();
    expect(held()).toEqual(["mine"]);
    expect(server.calls.filter((c) => c.path === "/api/career/notes").map((c) => c.body?.body)).toEqual(["first", "second"]);
    expect(await unsentWork()).toEqual({ saves: 0, removals: 0, notes: 2, guidance: true });
  });

  it("removed, then saved again while the server fails on the removal: it stays saved", async () => {
    onAccount("a");
    await list();
    await offlineDo(async () => {
      await careerData.removeSavedItem("s-a");
      await careerData.saveItem("role", "a");
    });
    refuse((call) => call.method === "DELETE", () => respond(null, 500));
    expect(await list()).toEqual(["a"]);
    server.intercept = null;
    expect(await list()).toEqual(["a"]);
    expect(held()).toEqual(["a"]);
  });

  it("an accepted save forgets only the older removal of the same item", async () => {
    onAccount("a", "b");
    await list();
    await offlineDo(async () => {
      await careerData.removeSavedItem("s-a");
      await careerData.removeSavedItem("s-b");
      await careerData.saveItem("role", "a");
    });
    refuse((call) => call.method === "DELETE");
    expect(await list()).toEqual(["a"]);
    expect(await unsentWork()).toMatchObject({ saves: 0, removals: 1 });
    server.intercept = null;
    expect(await list()).toEqual(["a"]);
    expect(held()).toEqual(["a"]);
  });

  it("only a removal is done when the account says the item is not there", async () => {
    onAccount("a");
    await list();
    await offlineDo(async () => {
      await careerData.saveItem("role", "mine");
      await careerData.removeSavedItem("s-a");
    });
    refuse(() => true, () => respond(null, 422));
    await flushQueue();
    expect(await unsentWork()).toMatchObject({ saves: 1, removals: 1 });
    refuse(() => true, () => respond(null, 404));
    await flushQueue();
    expect(await unsentWork()).toMatchObject({ saves: 1, removals: 0 });
  });

  it("removed, then saved again: a removal that was not accepted does not delete it later", async () => {
    onAccount("a");
    await list();
    await offlineDo(async () => {
      await careerData.removeSavedItem("s-a");
      await careerData.saveItem("role", "a");
    });
    refuse((call) => call.method === "DELETE");
    expect(await list()).toEqual(["a"]);
    server.intercept = null;
    expect(await list()).toEqual(["a"]);
    expect(held()).toEqual(["a"]);
    expect(await pendingWrites()).toBe(0);
  });

  it("removing an item that another device saved too also forgets the save waiting here", async () => {
    await list();
    await offlineDo(() => careerData.saveItem("role", "x"));
    refuse((call) => call.method === "POST");
    onAccount("x");
    expect((await careerData.getSavedItems()).data).toMatchObject([{ id: "s-x" }]);
    expect((await careerData.removeSavedItem("s-x")).status).toBe("real");
    server.intercept = null;
    expect(await list()).toEqual([]);
    expect(held()).toEqual([]);
  });

  it("made online, it is an error: nothing is kept, and the list does not change", async () => {
    onAccount("a");
    await list();
    refuse(() => true);
    expect(await careerData.saveItem("role", "mine")).toMatchObject({ status: "error", meta: { notice: "Couldn't save that. Try again." } });
    expect(await careerData.removeSavedItem("s-a")).toMatchObject({ status: "error", meta: { notice: "Couldn't remove that. Try again." } });
    expect(await pendingWrites()).toBe(0);
    expect(await careerData.getSavedItems()).toEqual({ status: "real", data: [expect.objectContaining({ id: "s-a" })] });
  });
});

describe("an account that is slow to answer", () => {
  type State = Awaited<ReturnType<typeof careerData.getSavedItems>>;
  const onAccount = (...ids: string[]) => { server.saved = ids.map((id) => ({ id: `s-${id}`, entityType: "role", entityId: id })); };
  const ids = (state?: { data?: Saved[] | null }) => state?.data?.map((item) => item.entityId);
  let timer: jest.SpyInstance;
  beforeEach(() => {
    // The page gets the copy after 3 seconds; do not wait for them here.
    const wait = global.setTimeout;
    timer = jest.spyOn(global, "setTimeout").mockImplementation(((run: () => void, ms?: number, ...args: []) => wait(run, ms === 3_000 ? 30 : ms, ...args)) as typeof setTimeout);
  });
  afterEach(() => timer.mockRestore());
  /** Requests of this kind get no answer until released. */
  const hang = (matches: (call: Call) => boolean = () => true) => {
    const gate = deferred<void>();
    server.intercept = async (call) => { if (matches(call)) await gate.promise; return undefined; };
    return () => { server.intercept = null; gate.resolve(); };
  };

  it("gives the page this device's copy, says so, and then what the account answers", async () => {
    onAccount("old");
    elsewhere("OLD");
    await careerData.getSavedItems();
    await shown();
    onAccount("new");
    elsewhere("NEW");
    const release = hang();
    const late: State[] = [];
    const latePath = jest.fn();
    const copy = await careerData.getSavedItems({ onLate: (state) => late.push(state) });
    expect(ids(copy)).toEqual(["old"]);
    expect(copy.meta).toMatchObject({ fromDevice: true, notice: expect.stringMatching(/slow to answer.*copy kept on this device/) });
    expect(await careerData.getGuidancePath({ onLate: latePath })).toMatchObject({ data: { path: { programme: { name: "OLD" } } }, meta: { fromDevice: true } });
    expect(late).toEqual([]);
    release();
    await tick();
    expect(late.map(ids)).toEqual([["new"]]);
    expect(late[0].meta).toBeUndefined();
    expect(latePath.mock.calls).toEqual([[expect.objectContaining({ data: expect.objectContaining({ path: { programme: { name: "NEW" } } }) })]]);
  });

  it("answers once, from the account, when that is quick enough", async () => {
    onAccount("a");
    const onLate = jest.fn();
    expect(await careerData.getSavedItems({ onLate })).toEqual({ status: "real", data: [expect.anything()] });
    await new Promise((r) => setTimeout(r, 60));
    expect(onLate).not.toHaveBeenCalled();
  });

  it("without a copy, or without a page to update, it waits for the account", async () => {
    onAccount("a");
    let release = hang();
    const first = careerData.getSavedItems({ onLate: jest.fn() });
    expect(await Promise.race([first, new Promise((r) => setTimeout(r, 80, "waiting"))])).toBe("waiting");
    release();
    expect(ids(await first)).toEqual(["a"]);
    onAccount("b");
    release = hang();
    const second = careerData.getSavedItems();
    expect(await Promise.race([second, new Promise((r) => setTimeout(r, 80, "waiting"))])).toBe("waiting");
    release();
    expect(ids(await second)).toEqual(["b"]);
  });

  it("an item saved or removed a moment ago is in the copy before it has an answer", async () => {
    onAccount("a", "b");
    await careerData.getSavedItems();
    const release = hang((call) => call.method !== "GET");
    const saving = careerData.saveItem("role", "mine", "Mine");
    const removing = careerData.removeSavedItem("s-a");
    server.calls = [];
    const late: State[] = [];
    const copy = await careerData.getSavedItems({ onLate: (state) => late.push(state) });
    expect(copy.data).toMatchObject([{ entityId: "b" }, { id: "local_role_mine", label: "Mine", sending: true }]);
    // The account is asked only once the save has its answer: before that, its list may be the older one.
    expect(server.calls.filter((c) => c.method === "GET")).toEqual([]);
    release();
    await Promise.all([saving, removing]);
    await tick();
    expect(late.map(ids)).toEqual([["b", "mine"]]);
    expect(late[0].meta).toBeUndefined();
    expect(late[0].data!.some((item) => item.sending)).toBe(false);
  });

  it("another account's save or removal without an answer is never in this account's copy", async () => {
    onAccount("shared", "adas");
    // Ada's save does not hold up Ben's list, only his own slow account does.
    let slow = false;
    const release = hang((call) => (call.who === "u1" && call.method !== "GET") || (slow && call.who === "u2"));
    const writing = [careerData.saveItem("role", "adas-secret", "Ada's"), careerData.removeSavedItem("s-shared")];
    await tick();
    harness.token = jwt("u2");
    await setCareerCacheIdentity("u2");
    onAccount("shared");
    // Ben has a copy of his own, with the same item in it, and then the account is slow.
    await setCached("saved_items", { status: "real", data: [{ id: "s-shared", entityType: "role", entityId: "shared", createdAt: "" }] }, HOUR);
    const answer = await careerData.getSavedItems({ onLate: jest.fn() });
    expect(answer.meta?.fromDevice).toBeUndefined();
    expect(ids(answer)).toEqual(["shared"]);
    slow = true;
    const copy = await careerData.getSavedItems({ onLate: jest.fn() });
    expect(copy.meta?.fromDevice).toBe(true);
    expect(ids(copy)).toEqual(["shared"]);
    expect(await unsentWork()).toBeNull();
    release();
    await Promise.all(writing);
    expect(await unsentWork()).toBeNull();
  });

  it("an item removed while its save is on its way stays removed", async () => {
    onAccount("a");
    await careerData.getSavedItems();
    const release = hang((call) => call.method === "POST");
    const saving = careerData.saveItem("role", "mine");
    await tick();
    const removing = careerData.removeSavedItem("local_role_mine");
    await tick();
    release();
    await saving;
    expect((await removing).status).toBe("real");
    expect(server.saved.map((item) => item.entityId)).toEqual(["a"]);
  });

  it("is given to nobody when another account signed in meanwhile", async () => {
    onAccount("ada");
    await careerData.getSavedItems();
    const release = hang();
    const late = jest.fn();
    let answered = false;
    const reading = careerData.getSavedItems({ onLate: late }).then((state) => { answered = true; return state; });
    await tick();
    harness.token = jwt("u2"); // in another tab, before the copy is due
    await new Promise((r) => setTimeout(r, 80));
    expect(answered).toBe(false);
    harness.token = jwt("u1");
    release();
    await reading;

    const releaseAgain = hang();
    expect(ids(await careerData.getSavedItems({ onLate: late }))).toEqual(["ada"]);
    harness.token = jwt("u2");
    await setCareerCacheIdentity("u2");
    releaseAgain();
    await new Promise((r) => setTimeout(r, 20));
    expect(late).not.toHaveBeenCalled();
  });
});

describe("what a sign-out would delete from this device", () => {
  const offlineDo = async (work: () => Promise<unknown>) => { server.down = true; await work(); server.down = false; };
  const route = (id: string, more: Record<string, unknown> = {}) => ({
    snapshotId: id, createdAt: id, updatedAt: id, share: { visibility: "private" },
    stacks: [{ snapshotId: `${id}:D001`, createdAt: id, updatedAt: id, route: { domainId: "D001" }, selectedIds: [] }], ...more,
  });
  const chosen = { programme: { name: "Law" }, domains: [{ id: "D001" }] };
  const put = (path: Record<string, unknown>) => careerData.saveGuidancePath({ source: "explore", path } as never);

  it("is nothing for an account that has everything", async () => {
    await careerData.saveItem("role", "a");
    await put(chosen);
    expect(await unsentWork()).toBeNull();
  });

  it("counts an item once, however often it was changed offline", async () => {
    await offlineDo(async () => {
      await careerData.saveItem("role", "a");
      await careerData.saveItem("role", "a");
      await careerData.saveItem("domain", "a");
      await careerData.removeSavedItem("s-1");
      await careerData.removeSavedItem("s-1");
    });
    expect(await unsentWork()).toEqual({ saves: 2, removals: 1, notes: 0, guidance: false });
  });

  it("counts guidance choices, not the step the learner is on or the marks of a save", async () => {
    server.path = { path: { ...chosen, learningPlanSnapshot: route("one"), resume: { stage: "domains" }, roles: [] }, updatedAt: new Date(now()).toISOString() };
    await careerData.getGuidancePath();
    await offlineDo(() => put({ ...chosen, learningPlanSnapshot: route("two"), resume: { stage: "roles" }, subgroups: [] }));
    expect(await pendingWrites()).toBe(1);
    expect(await unsentWork()).toBeNull();
    // Versions the account has already are nothing new.
    server.path = { path: { ...chosen, learningPlanSnapshot: route("one"), learningPlanSnapshots: [route("old")] }, updatedAt: new Date(now()).toISOString() };
    await careerData.getGuidancePath({ fresh: true });
    await offlineDo(() => put({ ...chosen, learningPlanSnapshot: route("two"), learningPlanSnapshots: [route("old")] }));
    expect(await pendingWrites()).toBe(1);
    expect(await unsentWork()).toBeNull();
    // A finished review adds a version to My World, with the same choices.
    await offlineDo(() => put({ ...chosen, learningPlanSnapshot: route("two"), learningPlanSnapshots: [route("two")] }));
    expect(await unsentWork()).toMatchObject({ guidance: true });
    await offlineDo(() => put({ ...chosen, learningPlanSnapshot: route("three", { d078SelectionsByRoute: { r: { methodIds: ["m"] } } }) }));
    expect(await unsentWork()).toMatchObject({ guidance: true });
    await offlineDo(() => put(chosen));
    expect(await unsentWork()).toMatchObject({ guidance: true }); // it takes the account's route away
  });

  it("counts a path or note that was set aside, and nothing of another account", async () => {
    await offline("MINE");
    elsewhere("THEIRS");
    await offlineDo(() => queueNote({ entityType: "role", entityId: "a", body: "text" }));
    server.intercept = (call) => (call.path === "/api/career/notes" ? respond(null, 422) : undefined);
    await flushQueue();
    server.intercept = null;
    expect(await held()).toBe("MINE");
    await queueWrite({ endpoint: SAVED, method: "POST", body: { entityType: "role", entityId: "theirs" }, ownerUserId: "u2" });
    expect(await unsentWork()).toEqual({ saves: 0, removals: 0, notes: 1, guidance: true });
  });
});
