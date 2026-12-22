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

import AsyncStorage from "@react-native-async-storage/async-storage";
import { careerData } from "./careerData";
import { flushQueue, getCachedStale, pendingWrites, setCareerCacheIdentity } from "./careerCache";
import { harness, jwt } from "@/lib/testing/staleTabHarness";

const QUEUE_KEY = "@sifter_career_write_queue_v2_u1_device-1";
const HOUR = 3_600_000;
type Call = { method: string; path: string; who: string; body: Record<string, any> | null };
type Saved = { id: string; entityType: string; entityId: string };
const server = {
  down: false,
  clock: 0, // server time minus device time
  dateHeader: false,
  path: null as { path: unknown; updatedAt: string } | null,
  saved: [] as Saved[],
  calls: [] as Call[],
  /** Answers instead of the server; return undefined to let it through. */
  intercept: null as ((call: Call) => Promise<Response | undefined> | Response | undefined) | null,
};
const now = () => Date.now() + server.clock;
const respond = (data: unknown, status = 200, success = status < 400) =>
  ({
    ok: status < 400,
    status,
    headers: { get: (name: string) => (name === "Date" && server.dateHeader ? new Date(now()).toUTCString() : null) },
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
const puts = () => server.calls.filter((c) => c.method === "PUT").map((c) => c.body?.path.programme.name);
const settle = () => new Promise((r) => setTimeout(r, 0));
const tick = () => new Promise((r) => setTimeout(r, 5));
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
  Object.assign(server, { down: false, clock: 0, dateHeader: false, path: null, saved: [], calls: [], intercept: null });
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

  it("does not replay over a path saved elsewhere since, and shows that one", async () => {
    server.down = true;
    await save("OLD");
    await tick();
    server.down = false;
    server.path = { path: { programme: { name: "OTHER DEVICE" } }, updatedAt: new Date().toISOString() };
    server.calls = [];
    await flushQueue();
    expect(puts()).toEqual([]);
    expect(await pendingWrites()).toBe(0);
    expect(await cachedPath()).toBe("OTHER DEVICE");
  });

  it("entries queued by an older build: sends only the last, and only if the server's is not newer", async () => {
    const t = Date.now();
    await queueLegacy([{ name: "L1", createdAt: t - 3000 }, { name: "L2", createdAt: t - 2000 }]);
    server.path = { path: { programme: { name: "SERVER" } }, updatedAt: new Date(t - 1000).toISOString() };
    await flushQueue();
    expect(puts()).toEqual([]);
    expect(onServer()).toBe("SERVER");
    expect(await pendingWrites()).toBe(0);

    await queueLegacy([{ name: "L1", createdAt: t - 3000 }, { name: "L2", createdAt: t - 500 }]);
    await flushQueue();
    expect(puts()).toEqual(["L2"]);
    expect(await pendingWrites()).toBe(0);

    // Nothing on the server to compare with: still only the last.
    server.path = null;
    server.calls = [];
    await queueLegacy([{ name: "L1", createdAt: t - 3000 }, { name: "L2", createdAt: t - 500 }]);
    await flushQueue();
    expect(puts()).toEqual(["L2"]);
  });

  it("allows for a wrong device clock when the server's time is readable", async () => {
    server.dateHeader = true;
    server.clock = -HOUR; // the device runs an hour fast
    await queueLegacy([{ name: "OLD", createdAt: Date.now() - 10 * 60_000 }]);
    server.path = { path: { programme: { name: "NEW" } }, updatedAt: new Date(now() - 60_000).toISOString() };
    await flushQueue();
    expect(puts()).toEqual([]);
    expect(onServer()).toBe("NEW");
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

  it("an older save that fails late does not come back after a newer one", async () => {
    const gate = deferred<void>();
    server.intercept = async (call) => {
      if (call.body?.path?.programme.name === "SLOW") await gate.promise;
      return undefined;
    };
    const slow = save("SLOW");
    await tick();
    await save("NEW");
    gate.reject(new TypeError("Network request failed"));
    expect((await slow).status).toBe("real");
    expect(await pendingWrites()).toBe(0);
    expect(await cachedPath()).toBe("NEW");

    // The same, when the newer one had to be queued too.
    const gate2 = deferred<void>();
    server.intercept = async (call) => {
      if (call.body?.path?.programme.name === "SLOW 2") await gate2.promise;
      if (call.body?.path?.programme.name === "NEW 2") throw new TypeError("Network request failed");
      return undefined;
    };
    const slow2 = save("SLOW 2");
    await tick();
    expect((await save("NEW 2")).status).toBe("pending");
    gate2.reject(new TypeError("Network request failed"));
    expect((await slow2).status).toBe("pending");
    server.intercept = null;
    await flushQueue();
    expect(onServer()).toBe("NEW 2");
  });

  it("an older save that succeeds late leaves a newer queued one waiting", async () => {
    const gate = deferred<void>();
    server.intercept = async (call) => {
      if (call.body?.path?.programme.name === "SLOW") await gate.promise;
      else if (call.method === "PUT") throw new TypeError("Network request failed");
      return undefined;
    };
    const slow = save("SLOW");
    await tick();
    await save("NEW");
    gate.resolve();
    await slow;
    expect(await cachedPath()).toBe("NEW");
    server.intercept = null;
    // By time alone the server's SLOW looks newer than NEW.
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
});
