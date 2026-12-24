/**
 * The plan and every message describe only choices the learner made that are
 * really unsaved, and what the page shows. Generated orders of choosing,
 * taking back, pressing a step and trying again, against a small fake account
 * that fails in the ways a real one does. careerData and its queue are real.
 */
import { guidanceRow } from "@/lib/testing/guidanceServer";
let mockParams: Record<string, string> = {};
let mockPathname = "/explore/domain-guidance";
jest.mock("react-native/Libraries/Utilities/useWindowDimensions", () => ({ __esModule: true, default: () => ({ width: 390, height: 900, scale: 1, fontScale: 1 }) }));
jest.mock("@/theme/motion", () => ({ useReducedMotion: () => true }));
jest.mock("@/hooks/useAuth", () => ({ useAuth: () => ({ user: { id: "u1", auth_provider: "email" } }) }));
jest.mock("expo-router", () => ({
  useLocalSearchParams: () => mockParams,
  usePathname: () => mockPathname,
  useSegments: () => [],
  useRouter: () => ({ push: jest.fn(), replace: jest.fn(), back: jest.fn(), canGoBack: () => false }),
}));
jest.mock("expo-secure-store", () => require("@/lib/testing/staleTabHarness").secureStoreMock);
jest.mock("@/lib/deviceId", () => ({ getOrCreateDeviceId: jest.fn().mockResolvedValue("device-1") }));
jest.mock("@/lib/config", () => ({ API_BASE: "https://example.invalid" }));
jest.mock("@/lib/exploreNav", () => ({ ADMIN_EXPLORE_BASE: "/admin", useExploreNav: () => ({ base: "/explore", domain: jest.fn(), programme: jest.fn() }) }));
jest.mock("expo-clipboard", () => ({ setStringAsync: jest.fn() }));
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

import React from "react";
import { Text } from "react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react-native";
import { ThemeProvider } from "@/theme";
import { PATH_SET_ASIDE_NOTICE } from "@/lib/careerData";
import { flushQueue, setCareerCacheIdentity } from "@/lib/careerCache";
import { cancelPendingOnboardingDraft } from "@/lib/onboardingDraft";
import { jwt, resetHarness } from "@/lib/testing/staleTabHarness";
import { PersistentLearningPlanDockProvider, usePersistentLearningPlanDock } from "@/components/careerIntelligence/PersistentLearningPlanDock";
import GuidedFieldSelectionScreen from "./GuidedFieldSelectionScreen";

type Server = "up" | "refused" | "read fails" | "write fails" | "reply lost" | "offline";
type Path = Record<string, any>;
const FIELDS = ["D001", "D002"];
const PATHS = ["/api/student/guidance-path", "/api/provisioning/students/stu-1/guidance-path"];
let server: Server = "up";
let row = guidanceRow();
let listed: string[] = FIELDS;
/** A save waits here for its answer. */
let slow: Promise<void> | null = null;
/** What the account can have, as far as anyone without a clear answer can know: its last clear answer, and what was sent since. */
let possible: Path[] = [];

const respond = (status: number, body: unknown) => ({ ok: status < 400, status, headers: { get: () => null }, text: async () => JSON.stringify(body), json: async () => body }) as unknown as Response;
async function handle(url: string, init: RequestInit = {}): Promise<Response> {
  const path = String(url).replace("https://example.invalid", "").split("?")[0];
  if (PATHS.includes(path)) {
    const student = path === PATHS[1];
    if (server === "offline") throw new TypeError("Network request failed");
    if (init.method === "PUT") {
      if (slow) await slow;
      const { path: sent, ...save } = JSON.parse(String(init.body));
      if (server === "refused") return respond(403, { detail: "no" });
      if (server === "write fails" || server === "reply lost") possible.push(sent);
      if (server === "write fails") return respond(503, { detail: "x" });
      if (!row.save(sent, save)) return respond(409, { detail: "changed" });
      if (server === "reply lost") return respond(503, { detail: "x" });
      possible = [row.stored];
    } else if (server === "read fails") return respond(503, { detail: "x" });
    return respond(200, { success: true, data: student ? row.read() : { status: "real", data: row.read() } });
  }
  let data: unknown = null;
  if (path === "/api/career/domains") data = [{ domains: listed.map((id) => ({ id })) }];
  else if (path.startsWith("/api/career/domains/")) {
    const id = path.split("/").pop()!;
    data = {
      id, name: `Field ${id}`, clusters: [], institutionType: [], eliteDomain: false, foundationSkills: [],
      tools: { distinctive: [], common: [] }, gatewayCertifications: [], roleHintCertifications: [], subgroups: [], roles: [],
    };
  }
  return respond(200, { success: true, data: { status: "real", data } });
}

const settle = async (turns = 10) => { for (let i = 0; i < turns; i += 1) await act(async () => { await new Promise((r) => setTimeout(r, 0)); }); };
const press = async (target: Parameters<typeof fireEvent.press>[0]) => { fireEvent.press(target); await settle(); };
const hidden = { id: "D050", name: "Unlisted" };
const START: Record<string, Path> = {
  "nothing saved": {},
  "a field the page lists": { domains: [{ id: "D001", name: "Field D001", intent: "primary", sequence: 1 }] },
  // As the field's own page saves it: no number and no primary mark.
  "a field the page does not list": { domains: [hidden] },
  "both": { domains: [{ ...hidden, intent: "primary", sequence: 1 }, { id: "D001", name: "Field D001", intent: "secondary", sequence: 2 }] },
};

const realFetch = global.fetch;
// Hundreds of renders: kept warnings about each would fill the memory.
beforeAll(() => { jest.spyOn(console, "error").mockImplementation(() => undefined); jest.spyOn(console, "warn").mockImplementation(() => undefined); });
afterAll(() => { jest.restoreAllMocks(); global.fetch = realFetch; });

/** Draw the page again, after `mockParams` or `mockPathname` changed. */
let reload = async () => undefined as void;
/** Leave the page and open it again. */
let visits = 0;
const comeBack = async () => { visits += 1; await reload(); };
async function open(start: Path, student = false, extra: React.ReactNode = null) {
  cleanup();
  server = "up";
  listed = FIELDS;
  slow = null;
  mockPathname = "/explore/domain-guidance";
  mockParams = student ? { guidance_student_id: "stu-1" } : {};
  row = guidanceRow(JSON.parse(JSON.stringify(start)));
  possible = [row.stored];
  cancelPendingOnboardingDraft();
  resetHarness(jwt("u1"));
  global.fetch = handle as typeof fetch; // the harness puts its own there
  await setCareerCacheIdentity(null);
  await AsyncStorage.clear();
  await setCareerCacheIdentity("u1");
  const tree = () => <ThemeProvider><PersistentLearningPlanDockProvider><GuidedFieldSelectionScreen key={visits} />{extra}</PersistentLearningPlanDockProvider></ThemeProvider>;
  const view = render(tree());
  await settle();
  reload = async () => { view.rerender(tree()); await settle(); };
}

const has = (path: Path, id: string) => (path.domains ?? []).some((entry: { id: string }) => entry.id === id);
const plan = () => screen.queryByLabelText(/Open learning plan tray/)?.props.accessibilityLabel as string | undefined;
const retry = () => screen.queryByRole("button", { name: "Try saving your choices again" });
const SAYS_UNSAVED = /[Nn]ot saved|Nothing was saved|Could not|will save when|will sync|Sign in again/;
/** Everything on the page that says so. */
const saysUnsaved = () => [...screen.queryAllByText(SAYS_UNSAVED).map((node) => String(node.props.children)), ...(SAYS_UNSAVED.test(plan() ?? "") ? [plan()] : []), ...(retry() ? ["Try again"] : [])];

/** The buttons of the two fields, in the order the page lists them. */
const fieldButton = (id: string) => screen.getAllByText(/^(Remove|Add secondary)$/)[FIELDS.indexOf(id)];

const ACTIONS = ["D001", "D002", "step"] as const;
/** The account was not the one this device last read, so the learner chooses in My World: see the setAside tests. */
const setAside = () => screen.queryAllByText(PATH_SET_ASIDE_NOTICE).length > 0;
type Move = readonly [(typeof ACTIONS)[number], Server];

async function check(start: string, moves: Move[], student: boolean) {
  await open(START[start], student);
  let page = FIELDS.filter((id) => has(START[start], id));
  const done: string[] = [];
  const verify = () => {
    const at = `${student ? "admin" : "learner"}, ${start}: ${done.join(", ")}`;
    const differs = (path: Path) => FIELDS.some((id) => has(path, id) !== page.includes(id));
    const label = plan();
    const says = saysUnsaved();
    expect([at, "listed", screen.queryAllByText("Remove").length]).toEqual([at, "listed", page.length]);
    // Everything unsaved is said, and nothing else is.
    if (differs(row.stored)) expect([at, says]).toEqual([at, expect.arrayContaining([expect.any(String)])]);
    else if (!possible.some(differs)) expect([at, says]).toEqual([at, []]);
    // The plan is there for a choice on the page, or because losing one is unsaved.
    if (page.length) expect([at, label]).toEqual([at, expect.stringContaining(`with ${page.length} selected`)]);
    else expect([at, label]).toEqual([at, label && says.length ? "Not saved yet. Open learning plan tray for Your learning plan" : undefined]);
    if (/^Not saved yet/.test(label ?? "") || retry()) expect([at, says]).not.toEqual([at, []]);
    if (!page.length) expect([at, screen.queryAllByText(/^Saved to/).length]).toEqual([at, 0]);
  };
  for (const [action, how] of moves) {
    server = how;
    done.push(`${action} (${how})`);
    if (action === "step") await press(screen.getAllByText("Domains")[1]);
    else {
      await press(fieldButton(action));
      page = page.includes(action) ? page.filter((id) => id !== action) : [...page, action];
    }
    if (setAside()) return;
    if (how === "offline") possible.push({ domains: page.map((id) => ({ id })) });
    verify();
  }
  server = "up";
  done.push("then up");
  await act(async () => { await flushQueue(); });
  await settle();
  if (setAside()) return;
  const again = retry();
  if (again) await press(again);
  verify();
  expect([done, saysUnsaved()]).toEqual([done, []]);
  expect([done, has(row.stored, "D050")]).toEqual([done, has(START[start], "D050")]);
  // The saved route has no field that was taken away either.
  const saved = (row.stored.learningPlanSnapshot?.stacks ?? []).map((stack: Path) => stack.route.domainId);
  expect([done, saved.filter((id: string) => !page.includes(id))]).toEqual([done, []]);
}

const FAILURES: Server[] = ["read fails", "write fails", "reply lost"];
const pairs = ACTIONS.flatMap((first) => (["up", ...FAILURES, "offline"] as Server[]).flatMap((before) =>
  ACTIONS.flatMap((second) => (["up", "read fails", "reply lost", "offline"] as Server[]).map((after): Move[] => [[first, before], [second, after]]))))
  // The second field adds nothing to a first move, and neither does a pair in which all went well.
  .filter(([a, b]) => a[0] !== "D002" && !(a[1] === "up" && b[1] === "up"));

describe("the plan and the messages say what is unsaved, and nothing else", () => {
  it.each(["nothing saved", "a field the page does not list"])("after every pair of moves, with %s", async (start) => {
    for (const moves of pairs) await check(start, moves, false);
  }, 120_000);

  it.each(Object.keys(START))("after longer orders, with %s", async (start) => {
    let seed = 459;
    const pick = <T,>(from: readonly T[]) => { seed = (seed * 1103515245 + 12345) % 2147483648; return from[Math.floor(seed / 65536) % from.length]; };
    for (let round = 0; round < 16; round += 1) {
      const student = round % 4 === 3;
      // A refused save that was waiting is set aside, and the page goes back to the account's path: see offlineSaveLands.
      const servers: Server[] = ["up", ...FAILURES, round % 2 ? "refused" : "offline"];
      await check(start, Array.from({ length: 5 }, () => [pick(ACTIONS), pick(servers)] as const), student);
    }
  }, 120_000);
});

const step = (name: string) => press(screen.getAllByText(name)[1]);
const LISTED = START["a field the page lists"];
const READY = { programme: { id: "law", name: "Law" }, university: { id: "u", name: "Test University" } };
/** The dock, to put another page's plan in it. */
let dock: ReturnType<typeof usePersistentLearningPlanDock>;
const Dock = () => { dock = usePersistentLearningPlanDock(); return null; };
const OTHER_PLAN = "The plan of another page";
const dockOther = () => act(async () => dock!.register(() => <Text>{OTHER_PLAN}</Text>, "other"));

it.each([["the learner", false], ["an admin", true]])("a choice the server refused and that was taken back is not unsaved (%s)", async (_who, student) => {
  await open({}, student);
  server = "refused";
  await press(fieldButton("D001"));
  expect(saysUnsaved()).not.toEqual([]);
  await press(fieldButton("D001"));
  expect(saysUnsaved()).toEqual([]);
  expect(plan()).toBeUndefined();
});

it("a refused second try does not prove that the first one never arrived", async () => {
  await open({});
  server = "reply lost";
  await press(fieldButton("D001"));
  server = "refused";
  await press(retry()!);
  server = "read fails";
  await press(fieldButton("D001"));
  expect(has(row.stored, "D001")).toBe(true);
  expect(saysUnsaved()).not.toEqual([]);
});

it("a review that did not save, with no field on the page, shows no plan and leaves another page's alone", async () => {
  await open({ ...READY, domains: [hidden] }, false, <Dock />);
  await press(fieldButton("D001"));
  await press(fieldButton("D001"));
  expect(plan()).toBeUndefined();
  await step("Review");
  server = "read fails";
  await press(screen.getByText("Complete review"));
  expect(screen.getByText("Your review is not saved yet.")).toBeTruthy();
  expect(plan()).toBeUndefined();
  server = "up";
  await press(retry()!);
  await dockOther();
  server = "read fails";
  await step("Domains");
  await step("Review");
  await press(screen.getByText("Complete review"));
  expect(screen.getByText(OTHER_PLAN)).toBeTruthy();
});

it("a saved role that is no longer offered is not an unsaved choice", async () => {
  await open({ ...LISTED, ...READY, roles: [{ id: "old", name: "Old", domainId: "D078", subgroupId: "retired" }] });
  listed = [...FIELDS, "D078"];
  await AsyncStorage.clear();
  mockParams = { snapshot_id: "none" };
  await reload();
  expect(screen.getAllByText("Add secondary")).toHaveLength(2);
  await step("Review");
  server = "read fails";
  await press(screen.getByText("Complete review"));
  expect(screen.getByText("Your review is not saved yet.")).toBeTruthy();
});

it("a route that cannot be read leaves no plan beside the error", async () => {
  await open(LISTED, true);
  server = "read fails";
  await press(fieldButton("D002"));
  expect(plan()).toMatch(/^Not saved yet/);
  mockParams = { ...mockParams, snapshot_id: "other" };
  await reload();
  expect(screen.queryByText("Remove")).toBeNull();
  expect(plan()).toBeUndefined();
});

it.each<Server>(["up", "write fails"])("a save still under way says nothing about the route opened since (%s)", async (how) => {
  await open(LISTED, true);
  let answer = () => undefined as void;
  slow = new Promise((done) => { answer = done; });
  server = how;
  await press(fieldButton("D002"));
  mockParams = { ...mockParams, snapshot_id: "other" };
  await reload();
  expect(screen.getAllByText("Remove")).toHaveLength(1);
  await act(async () => answer());
  await settle();
  server = "read fails";
  await step("Domains");
  expect(saysUnsaved()).toEqual([]);
});

it("a choice that was not saved is not claimed for the route opened since", async () => {
  await open(LISTED, true);
  server = "read fails";
  await press(fieldButton("D002"));
  server = "up";
  mockParams = { ...mockParams, snapshot_id: "other" };
  await reload();
  expect(screen.getAllByText("Remove")).toHaveLength(1);
  expect(saysUnsaved()).toEqual([]);
});

it("opening another saved route keeps the plan while it loads, then drops what belonged to the first one", async () => {
  await open(LISTED, true);
  server = "read fails";
  await press(fieldButton("D002"));
  const before = plan();
  expect(before).toMatch(/^Not saved yet\. .*with 2 selected/);
  let answer = () => undefined as void;
  global.fetch = ((url: string, init?: RequestInit) => new Promise((done) => { const last = answer; answer = () => { last(); done(handle(url, init)); }; })) as typeof fetch;
  mockParams = { ...mockParams, snapshot_id: "other" };
  await AsyncStorage.clear(); // no copy on this device answers first
  await reload();
  expect(plan()).toBe(before);
  server = "up";
  listed = []; // and no field can be shown
  for (let i = 0; i < 6; i += 1) { await act(async () => answer()); await settle(4); }
  expect(plan()).toBeUndefined();
  expect(saysUnsaved()).toEqual([]);
});

it("a held choice that has arrived is not called unsaved when a later step fails", async () => {
  await open({});
  await press(fieldButton("D001"));
  server = "offline";
  await press(fieldButton("D002"));
  expect(saysUnsaved()).not.toEqual([]);
  server = "up";
  await act(async () => { await flushQueue(); });
  await settle();
  expect(has(row.stored, "D002")).toBe(true);
  server = "read fails";
  await step("Domains");
  expect(saysUnsaved()).toEqual([]);
});

it("changing the primary field and changing it back leaves nothing unsaved", async () => {
  await open(START.both);
  await press(fieldButton("D002"));
  await press(screen.getAllByText("Make primary")[0]);
  server = "read fails";
  await press(screen.getAllByText("Make primary")[0]);
  expect(saysUnsaved()).not.toEqual([]);
  await press(screen.getAllByText("Make primary")[0]);
  expect(saysUnsaved()).toEqual([]);
});

it("a learning item the page leaves out by itself is not an unsaved choice", async () => {
  const old = { id: "x", name: "No longer offered", contextLevel: "domain", contextKey: "D001", itemType: "tool", itemKey: "x", domainId: "D001" };
  await open({ ...LISTED, learningFocus: [old] });
  server = "read fails";
  await step("Domains");
  expect(saysUnsaved()).toEqual([]);
  await press(fieldButton("D002"));
  await press(fieldButton("D002"));
  expect(saysUnsaved()).toEqual([]);
});

it("a review that did not save is named as such, and choices with it when they are unsaved too", async () => {
  await open({ ...LISTED, ...READY });
  await step("Review");
  server = "read fails";
  await press(screen.getByText("Complete review"));
  expect(screen.getByText("Your review is not saved yet.")).toBeTruthy();
  expect(screen.queryByText("Your last choices are not saved yet.")).toBeNull();
  await step("Domains");
  await press(fieldButton("D002"));
  await step("Review");
  await press(screen.getByText("Complete review"));
  expect(screen.getByText("Your last choices are not saved yet.")).toBeTruthy();
});

it("a save that fails late does not take the dock from the page in front, and the plan is right again on coming back", async () => {
  await open(LISTED, false, <Dock />);
  const waiting: (() => void)[] = [];
  global.fetch = (() => new Promise((done) => { waiting.push(() => done(respond(503, { detail: "x" }))); })) as typeof fetch;
  await press(fieldButton("D001"));
  mockPathname = "/explore/domain/D078";
  await reload();
  await dockOther();
  await act(async () => waiting.forEach((fail) => fail()));
  await settle();
  expect(screen.getByText(OTHER_PLAN)).toBeTruthy();
  mockPathname = "/explore/domain-guidance";
  await reload();
  expect(screen.queryByText(OTHER_PLAN)).toBeNull();
  expect(plan()).toMatch(/^Not saved yet\./);
});

it("a plan the page put in the dock is back there after another page's, without any change here", async () => {
  await open(LISTED, false, <Dock />);
  mockPathname = "/explore/domain/D078";
  await reload();
  await dockOther();
  expect(screen.getByText(OTHER_PLAN)).toBeTruthy();
  mockPathname = "/explore/domain-guidance";
  await reload();
  expect(screen.queryByText(OTHER_PLAN)).toBeNull();
  expect(plan()).toMatch(/with 1 selected/);
});

it("a choice that waits on this device is still said to wait on the next visit, until it has arrived", async () => {
  await open(LISTED);
  server = "offline";
  await press(fieldButton("D002"));
  expect(saysUnsaved()).not.toEqual([]);
  await comeBack();
  expect(screen.getAllByText("Remove")).toHaveLength(2);
  expect(saysUnsaved()).not.toEqual([]);
  await step("Domains");
  expect(saysUnsaved()).not.toEqual([]);
  for (const how of ["read fails", "write fails"] as const) {
    server = how;
    await step("Domains");
    expect(saysUnsaved()).not.toEqual([]);
  }
  server = "up";
  await act(async () => { await flushQueue(); });
  await settle();
  expect(has(row.stored, "D002")).toBe(true);
  expect(saysUnsaved()).toEqual([]);
  server = "offline";
  await step("Domains");
  expect(saysUnsaved()).toEqual([]);
  await comeBack();
  await step("Domains");
  expect(saysUnsaved()).toEqual([]); // only a step waits
});

it("on the next visit the message goes once the waiting choice arrives, or a new choice is saved", async () => {
  const visit = async () => {
    await open(LISTED);
    server = "offline";
    await press(fieldButton("D002"));
    await comeBack();
    expect(saysUnsaved()).not.toEqual([]);
    server = "up";
  };
  await visit();
  await act(async () => { await flushQueue(); });
  await settle();
  expect(has(row.stored, "D002")).toBe(true);
  expect(saysUnsaved()).toEqual([]);
  await visit();
  await press(fieldButton("D001"));
  expect(has(row.stored, "D001")).toBe(false);
  expect(saysUnsaved()).toEqual([]);
  server = "offline";
  await step("Domains");
  expect(saysUnsaved()).toEqual([]);
});

it("after the waiting choice was set aside, a step on the account's own path says nothing is unsaved", async () => {
  await open(LISTED);
  server = "offline";
  await press(fieldButton("D002"));
  await comeBack();
  // Changed on another device since, so the learner has to choose.
  row.save({ ...LISTED, notes: ["another device"] });
  row.updatedAt = "2026-12-01T11:00:00+00:00";
  server = "up";
  await act(async () => { await flushQueue(); });
  await settle();
  expect(setAside()).toBe(true);
  await step("Domains");
  expect(screen.getAllByText("Remove")).toHaveLength(1);
  server = "offline";
  await step("Domains");
  expect(saysUnsaved()).toEqual([]);
});

it("a school's page for a student says nothing about choices of its own account that wait on this device", async () => {
  await open(LISTED);
  server = "offline";
  await press(fieldButton("D002"));
  await comeBack();
  expect(saysUnsaved()).not.toEqual([]);
  server = "up";
  mockParams = { guidance_student_id: "stu-1" };
  await reload();
  expect(screen.getAllByText("Remove")).toHaveLength(1);
  expect(saysUnsaved()).toEqual([]);
});

it("taking Social Sciences away leaves none of its route behind, beside a field the page does not list", async () => {
  const context = { domains: [hidden, { id: "D078", name: "Social Sciences" }] };
  const d078 = { d078SelectionsByRoute: { "p::D078": { methodIds: ["m"] } }, d078RouteStackIds: ["d078-route-1"], d078ActiveStackId: "d078-route-1", d078RouteKey: "p::D078" };
  const route = { snapshotId: "one", dataVersion: "guided-experience-d078-v1", stacks: [], ...d078, reportPathContext: context };
  await open({ ...context, learningPlanSnapshot: route });
  listed = ["D001", "D078"];
  await AsyncStorage.clear();
  mockParams = { snapshot_id: "none" };
  await reload();
  // Another choice keeps it.
  await press(screen.getAllByText("Add secondary")[0]);
  expect(row.stored.learningPlanSnapshot).toMatchObject(d078);
  await press(screen.getAllByText("Remove")[0]);
  expect(row.stored.learningPlanSnapshot).toMatchObject(d078);
  await press(screen.getByText("Remove"));
  expect(row.stored.domains).toEqual([expect.objectContaining({ id: "D050" })]);
  expect(Object.keys(row.stored.learningPlanSnapshot ?? {}).filter((key) => key.startsWith("d078"))).toEqual([]);
});

it("a save that was still reading when another route was opened leaves no unsaved choice there", async () => {
  await open(LISTED, true);
  let read = () => undefined as void;
  const answer = global.fetch;
  global.fetch = (async (url: string, init?: RequestInit) => {
    if (String(url).includes("guidance-path") && init?.method !== "PUT" && !read.length) await new Promise<void>((done) => { read = () => done(); });
    return answer(url, init);
  }) as typeof fetch;
  await press(fieldButton("D002"));
  const release = read;
  global.fetch = answer;
  mockParams = { ...mockParams, snapshot_id: "other" };
  await reload();
  server = "write fails";
  await act(async () => release());
  await settle();
  server = "read fails";
  await step("Domains");
  expect(saysUnsaved()).toEqual([]);
});
