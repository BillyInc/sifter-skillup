/**
 * Native app (the web build keeps no copy: see plansData.web.test.ts).
 * The real request(), token check and career cache run here. Only the edges are
 * faked: the stored token, fetch, device storage and the cipher (base64).
 */
const mockStorage = new Map<string, string>();
const mockSecure = new Map<string, string>();

jest.mock("react-native", () => ({ Platform: { OS: "ios" } }));
jest.mock("@react-native-async-storage/async-storage", () => ({
  __esModule: true,
  default: {
    getItem: async (key: string) => mockStorage.get(key) ?? null,
    setItem: async (key: string, value: string) => { mockStorage.set(key, value); },
    removeItem: async (key: string) => { mockStorage.delete(key); },
    getAllKeys: async () => [...mockStorage.keys()],
    multiRemove: async (keys: string[]) => { keys.forEach((key) => mockStorage.delete(key)); },
  },
}));
jest.mock("expo-secure-store", () => {
  const { secureStoreMock } = require("@/lib/testing/staleTabHarness");
  const isToken = (key: string) => key.startsWith("sifter_auth_token");
  return {
    getItemAsync: async (key: string) => (isToken(key) ? secureStoreMock.getItemAsync() : mockSecure.get(key) ?? null),
    setItemAsync: async (key: string, value: string) => { mockSecure.set(key, value); },
    deleteItemAsync: async (key: string) => { mockSecure.delete(key); },
  };
});
jest.mock("expo-crypto", () => {
  class Key {
    static generate = async () => new Key();
    static import = () => new Key();
    encoded = async () => "test-key";
  }
  return {
    AESEncryptionKey: Key,
    AESKeySize: { AES256: 256 },
    AESSealedData: { fromCombined: (value: string) => value },
    aesEncryptAsync: async (value: Uint8Array) => ({ combined: async () => Buffer.from(value).toString("base64") }),
    aesDecryptAsync: async (value: string) => Buffer.from(value, "base64"),
    randomUUID: () => "7b1c0c1e-6f0e-4d0b-9f55-1f3f0f2f7a99",
  };
});
jest.mock("@craftzdog/react-native-buffer", () => ({ Buffer: require("buffer").Buffer }));
jest.mock("./deviceId", () => ({ getOrCreateDeviceId: jest.fn().mockResolvedValue("device-1") }));
jest.mock("./config", () => ({ API_BASE: "https://example.invalid" }));
jest.mock("./logger", () => {
  const logger = { debug: jest.fn(), info: jest.fn(), warn: jest.fn(), error: jest.fn() };
  return { logger, logApiCall: jest.fn() };
});

import { readFileSync } from "fs";
import { join } from "path";
import { harness, jwt } from "@/lib/testing/staleTabHarness";
import type { CareerPlan, SavedPlan } from "../types/careerPlan";
import { pendingWrites, setCareerCacheIdentity, unsentWork } from "./careerCache";
import { clearAllDeviceUserData, isCachedPlansKey } from "./localUserState";
import { logger } from "./logger";
import { cleanPlan, readPlanEntry } from "./planModel";
import { PLANS_CACHE_KEY, PLAN_CONFLICT_MESSAGE, PLAN_FAILURE_MESSAGE, PLAN_UNCONFIRMED_MESSAGE, newPlanId, plansData } from "./plansData";

const ID = "7b1c0c1e-6f0e-4d0b-9f55-1f3f0f2f7a10";
const ID2 = "7b1c0c1e-6f0e-4d0b-9f55-1f3f0f2f7a11";

function planOf(over: object = {}): CareerPlan {
  const result = cleanPlan({
    schemaVersion: 1, kind: "career_transition", title: "Accountant to analyst",
    startingContext: { userType: "professional", currentRole: "Accountant", capabilities: ["Excel"] },
    target: null, toExplore: ["SQL"], ...over,
  });
  if (!result.ok) throw new Error(result.problem);
  return result.plan;
}
const wire = (over: object = {}, revision = 1, id = ID) => ({
  id, revision, createdAt: "2026-12-22T10:00:00Z", updatedAt: "2026-12-22T10:00:00Z", plan: planOf(over),
  targetStatus: { status: "none", currentLabel: null },
});
const base = (over: object = {}, revision = 1) => readPlanEntry(wire(over, revision)) as SavedPlan;

// ─── A scripted server ───────────────────────────────────────────
type Reply = { status?: number; data?: unknown; envelope?: unknown; detail?: string; text?: string } | "lost";
type Sent = { method: string; path: string; auth: string; body: any };
let sent: Sent[] = [];
let replies: (Reply | ((request: Sent) => Reply | Promise<Reply>))[] = [];

beforeEach(async () => {
  mockStorage.clear();
  harness.token = jwt("u1");
  harness.swapAfterRead = null;
  sent = [];
  replies = [];
  await setCareerCacheIdentity(null);
  await setCareerCacheIdentity("u1");
  global.fetch = (async (url: string, init: RequestInit = {}) => {
    const call: Sent = {
      method: init.method ?? "GET", path: String(url).replace("https://example.invalid", ""),
      auth: (init.headers as Record<string, string>).Authorization, body: init.body ? JSON.parse(String(init.body)) : null,
    };
    sent.push(call);
    const next = replies.shift();
    if (!next) throw new Error(`unexpected request ${call.method} ${call.path}`);
    const reply = typeof next === "function" ? await next(call) : next;
    if (reply === "lost") throw new TypeError("Network request failed");
    const status = reply.status ?? 200;
    const json = status < 300
      ? { success: true, data: reply.envelope ?? { status: "real", data: reply.data, meta: null } }
      : { detail: reply.detail };
    return { ok: status < 300, status, headers: { get: () => null }, text: async () => reply.text ?? JSON.stringify(json) } as unknown as Response;
  }) as typeof fetch;
});

afterEach(async () => {
  expect(replies).toEqual([]);
  expect(await pendingWrites()).toBe(0); // no path may use the write queue
});

const planKeys = () => [...mockStorage.keys()].filter(isCachedPlansKey);
const load = async (...rows: unknown[]) => {
  replies.push({ data: rows });
  const result = await plansData.list("u1");
  expect(result).toMatchObject({ ok: true, readOnly: false });
};
const offlineIds = async () => {
  replies.push("lost");
  const result = await plansData.list("u1");
  return result.ok && result.readOnly ? result.plans.map((p) => p.id) : result;
};

describe("list", () => {
  it("returns plans and keeps an encrypted copy for reading offline", async () => {
    await load(wire(), { id: "bad", unreadable: true, reason: "newer_version" });
    expect(sent[0]).toMatchObject({ method: "GET", path: "/api/career/plans", auth: `Bearer ${harness.token}` });
    expect(planKeys()).toHaveLength(1);
    expect([...mockStorage.values()].join()).not.toContain("Accountant");
    expect([...mockStorage.values()].join()).not.toContain("test-key"); // the key is in the secure store
    expect([...mockSecure.values()]).toContain("test-key");
    replies.push("lost");
    const copy = await plansData.list("u1");
    expect(copy).toMatchObject({ ok: true, readOnly: true, loadedAt: expect.any(String), plans: [
      { id: ID, plan: { title: "Accountant to analyst" } }, { id: "bad", readable: false, reason: "newer_version" }] });
  });
  it("shows the copy, marked read-only, when the server fails", async () => {
    await load(wire());
    replies.push({ status: 503, detail: PLAN_FAILURE_MESSAGE.unavailable });
    expect(await plansData.list("u1")).toMatchObject({ ok: true, readOnly: true });
  });
  it.each<[string, Reply, object]>([
    ["no connection", "lost", { reason: "offline" }],
    ["storage failure", { status: 503, detail: "x" }, { reason: "unavailable" }],
    ["a page of HTML", { status: 502, text: "<html><script>alert(1)</script></html>" }, { reason: "unavailable", message: PLAN_FAILURE_MESSAGE.unavailable }],
    ["a captive portal", { text: "<html>Log in</html>" }, { reason: "unavailable" }],
    ["a malformed list", { data: [{ title: "no id" }] }, { reason: "unavailable" }],
    ["no list at all", { data: null }, { reason: "unavailable" }],
    ["guest", { status: 403, detail: "Create an account to save a plan." }, { reason: "guest" }],
    ["ended session", { status: 401, detail: "x" }, { reason: "signed_out" }],
    ["feature not ready", { envelope: { status: "coming_soon", data: null } }, { reason: "hidden" }],
    ["older server", { status: 404, detail: "Not Found" }, { reason: "hidden" }],
  ])("%s is never an empty list", async (_name, reply, expected) => {
    replies.push(reply);
    expect(await plansData.list("u1")).toMatchObject({ ok: false, ...expected });
    expect(planKeys()).toHaveLength(0);
  });
  it("shows no copy once the session has ended", async () => {
    await load(wire());
    replies.push({ status: 401, detail: "x" });
    expect(await plansData.list("u1")).toMatchObject({ ok: false, reason: "signed_out" });
  });
});

describe("owner binding", () => {
  const calls: [string, () => Promise<unknown>][] = [
    ["list", () => plansData.list("u1")],
    ["create", () => plansData.create("u1", ID, planOf())],
    ["update", () => plansData.update("u1", base(), { title: "x" })],
    ["remove", () => plansData.remove("u1", ID)],
  ];
  it.each(calls)("%s sends nothing with another account's token or none", async (_name, call) => {
    await load(wire());
    sent = [];
    harness.token = jwt("u2");
    expect(await call()).toMatchObject({ ok: false, reason: "session_changed" });
    harness.token = null;
    expect(await call()).toMatchObject({ ok: false, reason: "signed_out" });
    expect(sent).toEqual([]);
  });
  it("sends nothing without a user id", async () => {
    expect(await plansData.list(null)).toMatchObject({ reason: "signed_out" });
    expect(await plansData.create(undefined, ID, planOf())).toMatchObject({ reason: "signed_out" });
    expect(sent).toEqual([]);
  });
  it("sends the token that was checked, not one swapped in afterwards", async () => {
    const mine = harness.token;
    harness.swapAfterRead = jwt("u2");
    replies.push({ data: wire() });
    expect(await plansData.create("u1", ID, planOf())).toMatchObject({ reason: "session_changed" });
    expect(sent[0].auth).toBe(`Bearer ${mine}`);
  });
  it.each<[string, () => Reply]>([["an answer", () => ({ data: [wire()] })], ["a failure", () => "lost"]])(
    "discards %s that arrives after an account switch", async (_name, reply) => {
      await load(wire());
      replies.push(async () => {
        harness.token = jwt("u2");
        await setCareerCacheIdentity("u2");
        return reply();
      });
      expect(await plansData.list("u1")).toMatchObject({ ok: false, reason: "session_changed" });
      expect(planKeys()).toEqual([]);
    });
  it("keeps no copy when the session changes just before it is stored", async () => {
    replies.push(() => { harness.swapAfterRead = jwt("u2"); return { data: [wire()] }; });
    await plansData.list("u1");
    expect(harness.token).toBe(jwt("u2"));
    expect(planKeys()).toEqual([]);
  });
  it("shows no copy when the session changes just before it is shown", async () => {
    await load(wire());
    replies.push(() => { harness.swapAfterRead = jwt("u2"); return "lost"; });
    expect(await plansData.list("u1")).toMatchObject({ ok: false, reason: "session_changed" });
  });
  it("does not show a copy that belongs to someone else", async () => {
    await load(wire());
    const [key] = planKeys();
    const sealed = JSON.parse(mockStorage.get(key)!);
    const entry = JSON.parse(Buffer.from(sealed.combined, "base64").toString());
    entry.value.ownerId = "u2";
    mockStorage.set(key, JSON.stringify({ ...sealed, combined: Buffer.from(JSON.stringify(entry)).toString("base64") }));
    replies.push("lost");
    expect(await plansData.list("u1")).toMatchObject({ ok: false, reason: "offline" });
  });
  it("sign-out and an account switch remove the copy", async () => {
    await load(wire());
    await setCareerCacheIdentity(null);
    expect(planKeys()).toEqual([]);
    await setCareerCacheIdentity("u1");
    await load(wire());
    await setCareerCacheIdentity("u2");
    expect(planKeys()).toEqual([]);
  });
  it("sign-out removes copies this tab never opened, and only those", async () => {
    await load(wire());
    const [mine] = planKeys();
    expect(mine.endsWith(`_${PLANS_CACHE_KEY}`)).toBe(true);
    mockStorage.set(mine.replace("u1", "u7"), "sealed");
    mockStorage.set("@sifter_career_cache_v2_u7_device-1_roles", "sealed");
    await clearAllDeviceUserData("u1");
    expect(planKeys()).toEqual([]);
    expect(mockStorage.has("@sifter_career_cache_v2_u7_device-1_roles")).toBe(true);
  });
});

describe("create", () => {
  it("saves with the given id and updates a loaded copy", async () => {
    await load(wire({}, 1, ID2));
    replies.push({ data: wire() });
    expect(await plansData.create("u1", ID.toUpperCase(), planOf())).toMatchObject({ ok: true, entry: { id: ID, revision: 1 } });
    expect(sent[1]).toMatchObject({ method: "POST", path: "/api/career/plans", body: { id: ID, plan: { title: "Accountant to analyst" } } });
    expect(await offlineIds()).toEqual([ID, ID2]);
  });
  it("does not make a partial copy look like the whole list", async () => {
    replies.push({ data: wire() });
    await plansData.create("u1", ID, planOf());
    expect(await offlineIds()).toMatchObject({ ok: false, reason: "offline" });
  });
  it("sends HTML as the text that was typed", async () => {
    const title = "<b>R&D</b> <script>x</script>";
    replies.push((r) => ({ data: { ...wire(), plan: r.body.plan } }));
    expect(await plansData.create("u1", ID, planOf({ title }))).toMatchObject({ entry: { plan: { title } } });
    expect(sent[0].body.plan.title).toBe(title);
  });
  it("a lost answer is not called a save, and the retry reuses the id", async () => {
    replies.push("lost", { data: wire() });
    expect(await plansData.create("u1", ID, planOf())).toEqual({ ok: false, reason: "offline", message: PLAN_UNCONFIRMED_MESSAGE, unconfirmed: true });
    expect(await plansData.create("u1", ID, planOf())).toMatchObject({ ok: true });
    expect(sent[1].body).toEqual(sent[0].body);
  });
  it.each<[string, Reply]>([
    ["storage failure", { status: 503, detail: "Plans are temporarily unavailable. Try again." }],
    ["captive portal", { text: "<html>" }], ["empty answer", { envelope: { status: "error", data: null } }],
    ["another plan", { data: wire({}, 1, ID2) }],
  ])("is unconfirmed after: %s", async (_name, reply) => {
    replies.push(reply);
    expect(await plansData.create("u1", ID, planOf())).toMatchObject({ ok: false, unconfirmed: true, message: PLAN_UNCONFIRMED_MESSAGE });
  });
  it("an edited retry of a plan that was already saved keeps both versions", async () => {
    replies.push({ status: 409, detail: "This plan could not be saved with that id." }, { data: [wire()] });
    expect(await plansData.create("u1", ID, planOf({ title: "New words" }))).toMatchObject({
      ok: false, reason: "saved_differently", saved: { id: ID, plan: { title: "Accountant to analyst" } }, yours: { title: "New words" } });
  });
  it("a repeat that conflicts but is the same plan counts as saved", async () => {
    replies.push({ status: 409, detail: "x" }, { data: [wire()] });
    expect(await plansData.create("u1", ID, planOf())).toMatchObject({ ok: true, entry: { id: ID } });
  });
  it("asks for a new id only when the plan is not in this account", async () => {
    replies.push({ status: 409, detail: "x" }, { data: [] }, { status: 409, detail: "x" }, "lost");
    expect(await plansData.create("u1", ID, planOf())).toMatchObject({ reason: "id_taken" });
    expect(await plansData.create("u1", ID, planOf())).toMatchObject({ unconfirmed: true });
  });
  it("checks the plan before sending it", async () => {
    const result = await plansData.create("u1", ID, { ...planOf(), title: "me@secret.com" });
    expect(result).toMatchObject({ ok: false, reason: "invalid", message: "The title cannot include phone numbers, email addresses or links." });
    expect(sent).toEqual([]);
  });
});

describe("refusals are plain and never quote the server", () => {
  const REFUSALS: [number, string, string][] = [
    [403, "Create an account to save a plan.", "guest"],
    [403, "Saved plans are for graduates and professionals.", "not_eligible"],
    [409, "Your profile has changed. Reload and try again.", "profile_changed"],
    [422, "You can have up to 20 plans. Delete one to add another.", "limit"],
    [422, "That target is not in the catalogue. Choose another one.", "target_unavailable"],
    [422, "That area is not part of this role's field. Choose the role again.", "target_area"],
    [503, "We could not check this target. Try again.", "target_unknown"],
    [422, "<b>startingContext</b> must be an object.", "invalid"],
    [429, "<i>slow down</i>", "unavailable"],
  ];
  it.each(REFUSALS)("%i %s", async (status, detail, reason) => {
    replies.push({ status, detail: `${detail} <i>server</i>` });
    expect(await plansData.create("u1", ID, planOf())).toEqual({ ok: false, reason, message: PLAN_FAILURE_MESSAGE[reason as "guest"] });
  });
  it("names contact details", async () => {
    replies.push({ status: 422, detail: "Title cannot include phone numbers, email addresses or links." });
    expect(await plansData.create("u1", ID, planOf())).toMatchObject({ reason: "invalid", message: expect.stringContaining("Remove phone numbers") });
  });
  it("matches wording the backend really uses", () => {
    const source = ["routes/plans_routes.py", "career_plans.py"]
      .map((f) => readFileSync(join(__dirname, "../../backend", f), "utf8")).join("\n").replace("{cp.MAX_PLANS_PER_USER}", "20");
    for (const [, detail, reason] of REFUSALS) if (!["invalid", "unavailable"].includes(reason)) expect(source).toContain(detail);
    for (const text of ["cannot include phone numbers", "too long to save", "Plan not found"]) expect(source).toContain(text);
  });
});

describe("update", () => {
  it("sends only the edited fields with the revision that was open", async () => {
    await load(wire({}, 3));
    replies.push({ data: wire({ title: "New" }, 4) });
    expect(await plansData.update("u1", base({}, 3), { title: " New " })).toMatchObject({ ok: true, entry: { revision: 4 } });
    expect(sent[1]).toMatchObject({ method: "PATCH", path: `/api/career/plans/${ID}`, body: { revision: 3, changes: { title: "New" } } });
    expect(Object.keys(sent[1].body.changes)).toEqual(["title"]);
    replies.push("lost");
    expect(await plansData.list("u1")).toMatchObject({ plans: [{ revision: 4, plan: { title: "New" } }] });
  });
  it("keeps the person's text on a conflict and writes nothing more", async () => {
    replies.push({ status: 409, detail: "stale" }, { data: [wire({ title: "From my phone" }, 2)] });
    const result = await plansData.update("u1", base(), { title: "From my laptop", toExplore: ["Python"] });
    expect(result).toMatchObject({ ok: false, reason: "conflict", message: PLAN_CONFLICT_MESSAGE,
      current: { revision: 2, plan: { title: "From my phone" } }, yours: { title: "From my laptop", toExplore: ["Python"] } });
    expect(sent.map((s) => s.method)).toEqual(["PATCH", "GET"]);
    // Choosing "mine" saves it on top of the version just shown.
    if (result.ok || result.reason !== "conflict") throw new Error("expected a conflict");
    replies.push({ data: wire({ title: "From my laptop" }, 3) });
    expect(await plansData.update("u1", result.current, result.yours)).toMatchObject({ ok: true });
    expect(sent[2].body).toEqual({ revision: 2, changes: { title: "From my laptop", toExplore: ["Python"] } });
  });
  it("a retry after a lost answer finds its own save", async () => {
    replies.push("lost", { status: 409, detail: "stale" }, { data: [wire({ title: "New" }, 2)] });
    expect(await plansData.update("u1", base(), { title: "New" })).toMatchObject({ ok: false, unconfirmed: true });
    expect(await plansData.update("u1", base(), { title: "New" })).toMatchObject({ ok: true, recovered: true, entry: { revision: 2 } });
    expect(sent.map((s) => s.method)).toEqual(["PATCH", "PATCH", "GET"]);
  });
  it("a partly matching version is still a conflict", async () => {
    replies.push({ status: 409, detail: "stale" }, { data: [wire({ title: "New" }, 2)] });
    expect(await plansData.update("u1", base(), { title: "New", state: "paused" })).toMatchObject({ reason: "conflict", yours: { state: "paused" } });
  });
  it("a conflict that cannot be reloaded is unconfirmed, not lost, even with a copy", async () => {
    await load(wire());
    replies.push({ status: 409, detail: "stale" }, "lost");
    expect(await plansData.update("u1", base(), { title: "New" })).toMatchObject({ ok: false, unconfirmed: true, message: PLAN_UNCONFIRMED_MESSAGE });
  });
  it("a session that changes before the reload is reported as that", async () => {
    replies.push({ status: 409, detail: "stale" }, () => { harness.token = jwt("u2"); return { data: [wire()] }; });
    expect(await plansData.update("u1", base(), { title: "New" })).toMatchObject({ reason: "session_changed", message: PLAN_FAILURE_MESSAGE.session_changed });
  });
  it("tells a deleted plan from an unreadable one", async () => {
    await load(wire());
    replies.push({ status: 404, detail: "Plan not found." });
    expect(await plansData.update("u1", base(), { title: "New" })).toMatchObject({ reason: "not_found" });
    expect(await offlineIds()).toEqual([]);
    replies.push({ status: 409, detail: "x" }, { data: [] });
    expect(await plansData.update("u1", base(), { title: "New" })).toMatchObject({ reason: "not_found" });
    replies.push({ status: 409, detail: "x" }, { data: [{ id: ID, unreadable: true, reason: "newer_version" }] });
    expect(await plansData.update("u1", base(), { title: "New" })).toMatchObject({ reason: "unreadable" });
  });
  it("a closed plan is only reopened", async () => {
    expect(await plansData.update("u1", base({ state: "closed" }), { title: "New" })).toMatchObject({ reason: "closed" });
    expect(sent).toEqual([]);
    replies.push({ data: wire({}, 2) });
    expect(await plansData.update("u1", base({ state: "closed" }), { state: "active" })).toMatchObject({ ok: true });
  });
  it("leaves an undefined field alone and still clears with null or []", async () => {
    const target = { kind: "domain" as const, id: "D001", label: "Finance", domainId: null, areaId: null };
    const open = base({ target, state: "paused" });
    replies.push({ data: wire({ target, state: "paused", title: "New" }, 2) });
    await plansData.update("u1", open, { title: "New", target: undefined, toExplore: undefined, state: undefined, startingContext: undefined });
    expect(sent[0].body.changes).toEqual({ title: "New" });
    replies.push({ data: wire({ state: "paused", toExplore: [] }, 2) });
    await plansData.update("u1", open, { target: null, toExplore: [] });
    expect(sent[1].body.changes).toEqual({ target: null, toExplore: [] });
  });
  it("an undefined state does not reopen a closed plan or count as an edit", async () => {
    expect(await plansData.update("u1", base({ state: "closed" }), { state: undefined, title: "New" })).toMatchObject({ reason: "closed" });
    expect(await plansData.update("u1", base(), { state: undefined })).toMatchObject({ reason: "invalid" });
    expect(sent).toEqual([]);
  });
  it("a conflict hands back only the fields that were edited", async () => {
    replies.push({ status: 409, detail: "stale" }, { data: [wire({ title: "Phone" }, 2)] });
    const result = await plansData.update("u1", base(), { title: "Laptop", target: undefined });
    expect(!result.ok && result.reason === "conflict" && Object.keys(result.yours)).toEqual(["title"]);
  });
  it("refuses an empty or bad edit without sending it", async () => {
    expect(await plansData.update("u1", base(), {})).toMatchObject({ reason: "invalid" });
    expect(await plansData.update("u1", base(), { toExplore: ["excel"] })).toMatchObject({ reason: "invalid" });
    expect(sent).toEqual([]);
  });
});

it.each<[string, () => Promise<unknown>]>([
  ["create", () => plansData.create("u1", ID, planOf())],
  ["update", () => plansData.update("u1", { id: ID, revision: 1, plan: planOf() } as SavedPlan, { title: "New" })],
  ["remove", () => plansData.remove("u1", ID)],
])("a %s is named before a sign-out until it was answered", async (_name, write) => {
  replies.push("lost");
  const result = write();
  expect((await unsentWork())?.others).toEqual(["plan"]);
  await result;
  expect(await unsentWork()).toBeNull();
});

describe("remove", () => {
  it("deletes the plan and its copy", async () => {
    await load(wire(), wire({}, 1, ID2));
    replies.push({ data: { deleted: true } });
    expect(await plansData.remove("u1", ID)).toEqual({ ok: true });
    expect(await offlineIds()).toEqual([ID2]);
  });
  it("does not claim a delete it cannot confirm, and can be repeated", async () => {
    await load(wire());
    replies.push("lost");
    expect(await plansData.remove("u1", ID)).toMatchObject({ ok: false, unconfirmed: true });
    expect(await offlineIds()).toEqual([ID]);
    replies.push({ data: { deleted: true } });
    expect(await plansData.remove("u1", ID)).toEqual({ ok: true });
  });
});

it("a list that started before a delete does not bring the plan back", async () => {
  await load(wire());
  replies.push(async () => {
    replies.unshift({ data: { deleted: true } });
    await plansData.remove("u1", ID);
    return { data: [wire()] };
  });
  await plansData.list("u1");
  expect(await offlineIds()).toEqual([]);
});

it("newPlanId makes a UUID on each platform", () => {
  const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
  expect(newPlanId()).toMatch(uuid);
  expect(newPlanId()).not.toBe(newPlanId());
  const original = Object.getOwnPropertyDescriptor(globalThis, "crypto")!;
  Object.defineProperty(globalThis, "crypto", { configurable: true, value: undefined });
  try {
    expect(newPlanId()).toBe("7b1c0c1e-6f0e-4d0b-9f55-1f3f0f2f7a99");
  } finally {
    Object.defineProperty(globalThis, "crypto", original);
  }
});

it("logs no plan content", async () => {
  replies.push({ data: [wire()] }, { status: 422, detail: "x" }, { status: 409, detail: "x" }, { data: [wire({}, 2)] }, "lost");
  await plansData.list("u1");
  await plansData.create("u1", ID, planOf());
  await plansData.update("u1", base(), { title: "Private words" });
  await plansData.remove("u1", ID);
  const lines = JSON.stringify(Object.values(logger).flatMap((fn) => (fn as jest.Mock).mock?.calls ?? []));
  expect(lines).toContain("/api/career/plans");
  for (const secret of ["Accountant", "Excel", "SQL", "Private words"]) expect(lines).not.toContain(secret);
});
