/**
 * @jest-environment jsdom
 */
/**
 * My plans on the web, with the real plansData and planModel on top of a small
 * stateful server. Only the network, the session token and the router are fake.
 */
import React, { act } from "react";

jest.mock("react-native", () => jest.requireActual("react-native-web"));
jest.mock("@expo/vector-icons", () => ({ Feather: () => null }));
const mockPush = jest.fn();
let mockFocus: (() => void) | undefined;
let mockBlur: (() => void) | undefined;
jest.mock("expo-router", () => {
  const React = jest.requireActual("react");
  const router = { push: (...a: unknown[]) => mockPush(...a), replace: jest.fn(), back: jest.fn() };
  return {
    useRouter: () => router,
    useFocusEffect: (effect: () => void | (() => void)) => {
      React.useEffect(() => {
        let stop = effect();
        mockBlur = () => {
          stop?.();
          stop = undefined;
        };
        mockFocus = () => {
          mockBlur?.();
          stop = effect();
        };
        return () => mockBlur?.();
      }, [effect]);
    },
  };
});
let mockUser: { id: string; auth_provider: string } | null;
jest.mock("@/hooks/useAuth", () => ({ useAuth: () => ({ user: mockUser }) }));
const mockRequest = jest.fn();
let mockToken: string;
jest.mock("@/lib/api", () => ({
  API: { getToken: async () => mockToken },
  request: (...a: unknown[]) => mockRequest(...a),
}));

import AsyncStorage from "@react-native-async-storage/async-storage";
import { ApiError } from "@/lib/errors";
import { clearPlanEdit } from "@/lib/planEditDraft";
import { writeProfessional } from "@/lib/professionalStack";
import { click, flush, mount, q, qa, type, type Mounted } from "../../components/onboarding/domTestHarness";
import { FORMER_NOTE, PROFILE_FAILED, PlansSection, TYPE_UNKNOWN } from "./PlansSection";

const token = (id: string) => `h.${Buffer.from(JSON.stringify({ user_id: id, sub: id })).toString("base64url")}.s`;
const ID = (n: number) => `00000000-0000-4000-8000-00000000000${n}`;
type Row = { id: string; revision: number; plan: any; targetStatus: any; createdAt: string; updatedAt: string } & Record<string, any>;

function row(n: number, over: Record<string, any> = {}, rest: Record<string, any> = {}): Row {
  return {
    id: ID(n), revision: 1, createdAt: "2026-12-20T10:00:00Z", updatedAt: "2026-12-21T10:00:00Z",
    plan: {
      schemaVersion: 1, kind: "career_transition", title: `Plan ${n}`, state: "active",
      startingContext: { userType: "professional", capturedAt: "2026-12-20T10:00:00Z", programme: null, currentRole: "Accountant", capabilities: ["Excel"] },
      target: { kind: "role", id: "D001|Data analyst", label: "Data analyst", domainId: "D001", areaId: null },
      toExplore: ["SQL"], ...over,
    },
    targetStatus: { status: "available", currentLabel: null }, ...rest,
  } as Row;
}

let server: { profile: unknown; rows: any[]; fail: Record<string, () => unknown>; calls: string[] };
const real = (data: unknown) => ({ status: "real", data, meta: null });
async function serve(path: string, init: RequestInit = {}) {
  const method = init.method ?? "GET";
  server.calls.push(`${method} ${path}`);
  const plans = path.startsWith("/api/career/plans");
  const fail = server.fail[plans ? method : "profile"];
  if (fail) {
    const answer = fail();
    if (answer !== undefined) return answer;
  }
  if (path === "/api/student/starting-point") return real(server.profile);
  if (path === "/api/career/domains") return server.fail.catalogue ? server.fail.catalogue() : real(CATALOGUE);
  if (path.startsWith("/api/career/v2/domains/") || path.startsWith("/api/career/domains/")) return server.fail.field ? server.fail.field() : real(DOMAINS[path.includes("D078") ? "D078" : "D001"]);
  if (method === "GET") return real(structuredClone(server.rows));
  const id = path.split("/").pop();
  const at = server.rows.findIndex((r) => r.id === id);
  if (method === "DELETE") {
    if (at >= 0) server.rows.splice(at, 1);
    return real({ deleted: true });
  }
  if (at < 0) throw new ApiError("Plan not found.", 404);
  const { revision, changes } = JSON.parse(String(init.body));
  const now = server.rows[at];
  if (now.revision !== revision) throw new ApiError("This plan was changed somewhere else. Reload it before saving.", 409);
  const next = { ...now, revision: revision + 1, plan: { ...now.plan, ...changes }, updatedAt: "2026-12-22T10:00:00Z" };
  server.rows.splice(at, 1);
  server.rows.unshift(next);
  return real(structuredClone(next));
}
const AREA = "11111111-1111-4111-8111-111111111111";
const CATALOGUE = [{ cluster: "Example", domains: [{ id: "D001", name: "Example field" }, { id: "D078", name: "Social Sciences" }] }];
const DOMAINS: Record<string, unknown> = {
  D001: {
    id: "D001", name: "Example field", clusters: [], institutionType: [], foundationSkills: [],
    subgroups: [{ id: AREA, name: "Example area", clusterSkills: [] }],
    roles: [{ key: "D001|first role", name: "first role", subgroupId: AREA }, { key: "D001|second role", name: "second role", subgroupId: null }],
  },
  D078: {
    id: "D078", name: "Social Sciences", clusters: [], institutionType: [], foundationSkills: [], roles: [],
    subgroups: [{ id: "D078:example-area", name: "Reviewed area", clusterSkills: [], isCurrentAreaOfSpecialization: true, areaRoleOptions: [{ key: "D078|area role", name: "area role", guidanceAvailable: true }] }],
  },
};
const planCalls = () => server.calls.filter((c) => c.includes("/plans"));

let view: Mounted;
const body = () => document.body;
const text = () => body().textContent ?? "";
const button = (name: string) => {
  const found = qa(body(), "[role='button'],[role='link'],button,a").find((b) => (b.getAttribute("aria-label") ?? b.textContent) === name);
  if (!found) throw new Error(`no button "${name}" in: ${qa(body(), "[role='button']").map((b) => b.getAttribute("aria-label")).join(" | ")}`);
  return found;
};
const has = (name: string) => qa(body(), "[role='button'],[role='link'],button,a").some((b) => (b.getAttribute("aria-label") ?? b.textContent) === name);
const press = async (name: string) => {
  click(button(name));
  await flush(50);
};
const openCard = async (title: string) => {
  click(qa(body(), "[aria-expanded]").find((b) => b.getAttribute("aria-label")?.startsWith(`${title}.`))!);
  await flush();
};
const input = (label: string) => q(body(), `input[aria-label="${label}"]`) as HTMLInputElement;
const start = async () => {
  view = mount(<PlansSection />);
  await flush(50);
};
const refocus = async () => {
  act(() => mockFocus?.());
  await flush(50);
};

beforeEach(async () => {
  await AsyncStorage.clear();
  clearPlanEdit();
  mockPush.mockReset();
  mockRequest.mockReset().mockImplementation(serve);
  mockUser = { id: "u1", auth_provider: "email" };
  mockToken = token("u1");
  server = { profile: { userType: "professional" }, rows: [], fail: {}, calls: [] };
});
afterEach(() => view?.unmount());

describe("who sees it", () => {
  it.each(["js1", "js2", "js3", "something_new"])("shows nothing to %s and asks for no plans", async (userType) => {
    server.profile = { userType };
    server.rows = [row(1)];
    await start();
    expect(view.container.innerHTML).toBe("");
    expect(planCalls()).toEqual([]);
  });
  it("shows nothing to a guest and sends nothing at all", async () => {
    mockUser = { id: "u1", auth_provider: "guest" };
    await start();
    expect(view.container.innerHTML).toBe("");
    expect(server.calls).toEqual([]);
  });
  it("shows nothing when no starting point is saved", async () => {
    server.profile = null;
    await start();
    expect(view.container.innerHTML).toBe("");
    expect(planCalls()).toEqual([]);
  });
  it("shows nothing when the server has no plans endpoint", async () => {
    server.fail.GET = () => { throw new ApiError("Not Found", 404); };
    await start();
    expect(view.container.innerHTML).toBe("");
  });
  it("says that a first profile read failed, without mentioning plans, and recovers", async () => {
    server.rows = [row(1)];
    server.fail.profile = () => { throw new ApiError("x", 503); };
    await start();
    expect(q(body(), "[role='alert']")!.textContent).toBe(TYPE_UNKNOWN);
    expect(body().innerHTML).not.toMatch(/plan/i);
    expect(planCalls()).toEqual([]);
    server.fail = {};
    await press("Try again: load my profile");
    expect(text()).toContain("Plan 1");
    expect(text()).not.toContain(TYPE_UNKNOWN);
  });
  it.each(["js1", "student"])("takes that message away once the type is known to be %s", async (userType) => {
    server.fail.profile = () => { throw new ApiError("x", 503); };
    await start();
    server.fail = {};
    server.profile = { userType };
    await press("Try again: load my profile");
    expect(view.container.innerHTML).toBe("");
  });
  it("shows nothing when the session is someone else's from the start", async () => {
    mockToken = token("u2");
    await start();
    expect(view.container.innerHTML).toBe("");
    expect(server.calls).toEqual([]);
  });
  it("uses the type kept on this device when the profile cannot be read", async () => {
    await start();
    view.unmount();
    server.fail = { profile: () => { throw new ApiError("x", 503); }, GET: () => { throw new ApiError("x", 503); } };
    await start();
    expect(q(body(), "[role='alert']")!.textContent).toBe("Plans are temporarily unavailable. Try again.");
  });
  it("keeps the plans with a message when the type can no longer be read", async () => {
    server.rows = [row(1)];
    await start();
    server.fail.profile = () => { throw new ApiError("x", 503); };
    await AsyncStorage.clear();
    await refocus();
    expect(text()).toContain("Plan 1");
    expect(text()).toContain(PROFILE_FAILED);
  });
});

describe("someone who was a graduate or professional", () => {
  const FORMER = ["senior_secondary", "ss3_secondary", "jamb", "student", "skilled_worker"];
  it.each(FORMER)("%s with no plans: one request and nothing on screen", async (userType) => {
    server.profile = { userType };
    await start();
    expect(view.container.innerHTML).toBe("");
    expect(planCalls()).toEqual(["GET /api/career/plans"]);
  });
  it("announces nothing while the list is still loading", async () => {
    server.profile = { userType: "student" };
    server.fail.GET = () => new Promise(() => undefined);
    await start();
    expect(planCalls()).toHaveLength(1);
    expect(view.container.innerHTML).toBe("");
  });
  it("can read and delete, and nothing else", async () => {
    await writeProfessional("u1", { professionalStack: { role: "Auditor", items: [] } });
    server.profile = { userType: "student" };
    server.rows = [row(1), row(2, { state: "closed" })];
    await start();
    expect(text()).toContain(FORMER_NOTE);
    await openCard("Plan 1");
    await press("Show closed plans (1)");
    await openCard("Plan 2");
    const names = qa(body(), "[role='button']").map((b) => b.getAttribute("aria-label") ?? "").filter((n) => !/^Plan \d\.|closed plans/.test(n));
    expect(names).toEqual(["Delete Plan 1", "Delete Plan 2"]);
    expect(text()).not.toContain("Your current details are different");
    for (const n of [1, 2]) {
      await press(`Delete Plan ${n}`);
      await press("Delete plan");
    }
    expect(server.rows).toEqual([]);
    expect(text()).toContain("Plan deleted.");
    expect(text()).not.toMatch(/No plans yet|You saved these/);
    await refocus();
    expect(view.container.innerHTML).toBe("");
  });
  it("a failed read says so and recovers", async () => {
    server.profile = { userType: "student" };
    server.fail.GET = () => { throw new TypeError("network"); };
    await start();
    expect(q(body(), "[role='alert']")!.textContent).toContain("We could not reach Sifter.");
    server.fail = {};
    await press("Try again: My plans");
    expect(view.container.innerHTML).toBe("");
  });
  it("loses editing as soon as the changed type is known", async () => {
    server.rows = [row(1)];
    await start();
    await openCard("Plan 1");
    expect(has("Edit Plan 1")).toBe(true);
    server.profile = { userType: "student" };
    await refocus();
    expect(has("Edit Plan 1")).toBe(false);
    expect(has("Delete Plan 1")).toBe(true);
  });
});

describe("list", () => {
  it("groups active, paused and unreadable plans, with closed ones behind a button", async () => {
    server.rows = [row(1, { state: "paused" }), row(2), row(3, { state: "closed" }), { id: ID(4), unreadable: true, reason: "damaged" }, { id: ID(5), unreadable: true, reason: "newer_version" }];
    await start();
    expect(qa(body(), "[aria-expanded]").map((b) => b.getAttribute("aria-label")!.split(" · ")[0])).toEqual(["Plan 2. Active", "Plan 1. Paused"]);
    expect(text()).toContain("This plan cannot be read. You can delete it.");
    expect(text()).toContain("Reload the page to open this plan.");
    expect(text()).not.toContain("Update the app");
    expect(text()).not.toContain("Plan 3");
    await press("Show closed plans (1)");
    expect(text()).toContain("Plan 3");
  });
  it("a failed read is a message with Try again, never an empty list", async () => {
    server.fail.GET = () => { throw new ApiError("<b>down</b>", 503); };
    await start();
    expect(q(body(), "[role='alert']")!.textContent).toBe("Plans are temporarily unavailable. Try again.");
    expect(text()).not.toMatch(/No plans yet|down|this device|offline/i);
    server.fail = {};
    server.rows = [row(1)];
    await press("Try again: My plans");
    expect(text()).toContain("Plan 1");
    expect(q(body(), "[role='alert']")).toBeNull();
  });
  it("keeps the plans on screen when a later read fails, but not when the session changed", async () => {
    server.rows = [row(1)];
    await start();
    server.fail.GET = () => { throw new TypeError("network"); };
    await refocus();
    expect(text()).toContain("Plan 1");
    expect(text()).toContain("We could not reach Sifter.");
    mockToken = token("u2");
    await refocus();
    expect(text()).not.toContain("Plan 1");
    expect(q(body(), "[role='alert']")).not.toBeNull();
  });
  it("a list read that began before a change does not undo it", async () => {
    server.rows = [row(1)];
    await start();
    await openCard("Plan 1");
    const old = real(structuredClone(server.rows));
    let answer: (v: unknown) => void = () => undefined;
    server.fail.GET = () => new Promise((resolve) => { answer = resolve; });
    await refocus();
    await press("Pause: Plan 1");
    answer(old);
    await flush(50);
    expect(text()).toContain("Paused · ");
    expect(text()).not.toContain("Active · ");
  });
  it("shows another account none of the first one's plans", async () => {
    server.rows = [row(1)];
    await start();
    mockUser = { id: "u2", auth_provider: "email" };
    mockToken = token("u2");
    server.rows = [];
    view.rerender(<PlansSection />);
    expect(text()).not.toContain("Plan 1");
    await flush(50);
    expect(text()).toContain("No plans yetOpen a role or field and choose Save as a plan.");
  });
  it("renders plan text as text", async () => {
    const html = "<img src=x onerror=alert(1)>";
    server.rows = [row(1, { title: html, toExplore: ["<b>SQL</b>"], target: { kind: "domain", id: "D001", label: html, domainId: null, areaId: null } })];
    await start();
    await openCard(html);
    expect(text()).toContain(html);
    expect(q(body(), "img, b")).toBeNull();
  });
});

describe("target", () => {
  const withTarget = async (targetStatus: object, target?: object) => {
    server.rows = [row(1, target ? { target } : {}, { targetStatus })];
    await start();
    await openCard("Plan 1");
  };
  it("opens an available target", async () => {
    await withTarget({ status: "available", currentLabel: "Data analyst (junior)" });
    expect(text()).toContain("Saved as Data analyst");
    await press("Open Data analyst (junior)");
    expect(mockPush).toHaveBeenCalledWith("/(tabs)/explore/role/D001%7CData%20analyst?domain_id=D001");
  });
  it("never links an unavailable target", async () => {
    await withTarget({ status: "unavailable", currentLabel: null });
    expect(text()).toContain("This is no longer in the catalogue.");
    expect(q(body(), "[role='link'],a")).toBeNull();
  });
  it("does not call an unchecked target removed, and checks again", async () => {
    await withTarget({ status: "unknown", currentLabel: null });
    expect(text()).toContain("We could not check this target.");
    expect(text()).not.toContain("no longer");
    expect(q(body(), "[role='link'],a")).toBeNull();
    server.rows[0].targetStatus.status = "available";
    await press("Check again: Data analyst");
    expect(has("Open Data analyst")).toBe(true);
  });
});

describe("choosing a target", () => {
  const sent = () => mockRequest.mock.calls.filter(([, init]) => init?.method === "PATCH").map(([, init]) => JSON.parse(init.body).changes);
  const choosing = async (over: object, status: string, button: string) => {
    server.rows = [row(1, over, { targetStatus: { status, currentLabel: null } })];
    await start();
    await openCard("Plan 1");
    await press(`${button}: Plan 1`);
  };
  it("a plan without a target takes a field", async () => {
    await choosing({ target: null }, "none", "Choose a target");
    expect(text()).toContain("No target yet");
    type(input("Find a field"), "zzz");
    expect(text()).toContain("No field has that in its name.");
    type(input("Find a field"), "exam");
    expect(has("Social Sciences")).toBe(false);
    await press("Example field");
    await press("Use this field: Example field");
    expect(sent()).toEqual([{ target: { kind: "domain", id: "D001", label: "Example field", domainId: "D001", areaId: null } }]);
    expect(q(body(), "[role='dialog']")).toBeNull();
    expect(text()).toContain("Target saved.");
    expect(document.activeElement?.getAttribute("aria-label")).toMatch(/^Plan 1\./);
  });
  it("a target that is gone can be replaced with an area or a role in it", async () => {
    await choosing({}, "unavailable", "Choose another target");
    await press("Example field");
    await press("Example Area");
    expect(has("Use this role: Second Role")).toBe(false);
    await press("Use this role: First Role");
    expect(sent()).toEqual([{ target: { kind: "role", id: "D001|first role", label: "first role", domainId: "D001", areaId: AREA } }]);
  });
  it("a D078 role is offered only inside its area, and takes that area", async () => {
    await choosing({}, "available", "Change target");
    await press("Social Sciences");
    expect(text()).toContain("Open an area to see its roles.");
    await press("Reviewed Area");
    await press("Use this role: Area Role");
    expect(sent()).toEqual([{ target: { kind: "role", id: "D078|area role", label: "area role", domainId: "D078", areaId: "D078:example-area" } }]);
  });
  it("finds a hyphenated field or role typed with a space, and the other way round", async () => {
    const field = { ...(DOMAINS.D001 as object), id: "D002", name: "Co-pilot training", subgroups: [], roles: [{ key: "D002|co-pilot", name: "co-pilot", subgroupId: null }, { key: "D002|flight planner", name: "flight planner", subgroupId: null }] };
    server.fail.catalogue = () => real([{ cluster: "Example", domains: [{ id: "D002", name: "Co-pilot training" }, { id: "D001", name: "Example field" }] }]);
    server.fail.field = () => real(field);
    await choosing({ target: null }, "none", "Choose a target");
    for (const typed of ["Co Pilot", "co-pilot", " CO  pi"]) {
      type(input("Find a field"), typed);
      expect(has("Co-pilot training")).toBe(true);
      expect(has("Example field")).toBe(false);
    }
    await press("Co-pilot training");
    for (const [typed, found, other] of [["Co Pilot", "Co Pilot", "Flight Planner"], ["co-pilot", "Co Pilot", "Flight Planner"], ["flight-planner", "Flight Planner", "Co Pilot"]]) {
      type(input("Find a role"), typed);
      expect(has(`Use this role: ${found}`)).toBe(true);
      expect(has(`Use this role: ${other}`)).toBe(false);
    }
    type(input("Find a role"), "Co Pilot");
    await press("Use this role: Co Pilot");
    expect(sent()).toEqual([{ target: { kind: "role", id: "D002|co-pilot", label: "co-pilot", domainId: "D002", areaId: null } }]);
  });
  it("can be removed", async () => {
    await choosing({}, "unavailable", "Choose another target");
    await press("Remove the target");
    expect(sent()).toEqual([{ target: null }]);
    expect(text()).toContain("Target removed.");
  });
  it("a catalogue that cannot be read says so and can be tried again", async () => {
    server.fail.catalogue = () => { throw new ApiError("x", 503); };
    await choosing({ target: null }, "none", "Choose a target");
    expect(text()).toContain("We could not load the catalogue. Try again.");
    server.fail = {};
    await press("Try again");
    expect(has("Example field")).toBe(true);
  });
  it("a slow answer for a field that was left does not replace the one now open", async () => {
    await choosing({ target: null }, "none", "Choose a target");
    let late!: () => void;
    server.fail.field = () => new Promise((done) => { late = () => done(real(DOMAINS.D078)); });
    await press("Social Sciences");
    await press("Back to all fields");
    server.fail = {};
    await press("Example field");
    late();
    await flush(50);
    expect(has("Example Area")).toBe(true);
    expect(has("Reviewed Area")).toBe(false);
    await press("Use this field: Example field");
    expect(sent()[0].target).toMatchObject({ id: "D001", label: "Example field" });
  });
  it("a refused target stays on the card with what to do", async () => {
    await choosing({ target: null }, "none", "Choose a target");
    server.fail.PATCH = () => { throw new ApiError("That target is not in the catalogue. Choose another one.", 422); };
    await press("Example field");
    await press("Use this field: Example field");
    expect(q(body(), "[role='alert']")!.textContent).toBe("That target is not in the catalogue. Choose another one.");
    expect(has("Choose a target: Plan 1")).toBe(true);
  });
  it("shows both targets when the plan was changed elsewhere", async () => {
    await choosing({}, "available", "Change target");
    server.rows[0] = { ...server.rows[0], revision: 5, plan: { ...server.rows[0].plan, target: null } };
    await press("Example field");
    await press("Use this field: Example field");
    expect(text()).toContain("Your version: Example field");
    expect(text()).toContain("Saved version: No target yet");
  });
  it("is not offered on a closed plan or to someone who has changed type", async () => {
    server.rows = [row(1, { state: "closed", target: null })];
    await start();
    await press("Show closed plans (1)");
    await openCard("Plan 1");
    expect(has("Choose a target: Plan 1")).toBe(false);
    server.profile = { userType: "student" };
    server.rows[0].plan.state = "active";
    await refocus();
    expect(text()).toContain("No target yet");
    expect(has("Choose a target: Plan 1")).toBe(false);
  });
});

describe("state", () => {
  it("pauses, closes and reopens; a closed plan has no Edit", async () => {
    server.rows = [row(1)];
    await start();
    await openCard("Plan 1");
    await press("Pause: Plan 1");
    expect(text()).toContain("Plan paused.");
    expect(document.activeElement?.getAttribute("aria-label")).toMatch(/^Plan 1\. Paused/);
    await press("Close plan: Plan 1");
    expect(server.rows[0].plan.state).toBe("closed");
    expect(has("Edit Plan 1")).toBe(false);
    expect(document.activeElement?.getAttribute("aria-label")).toMatch(/^Plan 1\. Closed/);
    await press("Reopen: Plan 1");
    expect(server.rows[0].plan.state).toBe("active");
    expect(has("Edit Plan 1")).toBe(true);
  });
  it("ignores presses while a change is being saved", async () => {
    server.rows = [row(1)];
    await start();
    await openCard("Plan 1");
    let answer: (v: unknown) => void = () => undefined;
    server.fail.PATCH = () => new Promise((resolve) => { answer = resolve; });
    await press("Pause: Plan 1");
    await press("Pause: Plan 1");
    await press("Edit Plan 1");
    expect(server.calls.filter((c) => c.startsWith("PATCH"))).toHaveLength(1);
    expect(q(body(), "[role='dialog']")).toBeNull();
    answer(real(row(1, { state: "paused" }, { revision: 2 })));
    await flush(50);
    await press("Edit Plan 1");
    expect(q(body(), "[role='dialog']")).not.toBeNull();
  });
  it("retries an unconfirmed change with the same request", async () => {
    server.rows = [row(1)];
    await start();
    await openCard("Plan 1");
    server.fail.PATCH = () => { throw new TypeError("network"); };
    await press("Pause: Plan 1");
    expect(text()).toContain("We could not confirm that this change was saved. Try again.");
    server.fail = {};
    await press("Try again: Plan 1");
    const sent = mockRequest.mock.calls.filter(([, init]) => init?.method === "PATCH").map(([, init]) => init.body);
    expect(sent).toHaveLength(2);
    expect(sent[1]).toBe(sent[0]);
    expect(text()).toContain("Plan paused.");
  });
  it("asks which version to keep when the plan changed elsewhere", async () => {
    server.rows = [row(1)];
    await start();
    await openCard("Plan 1");
    server.rows[0] = { ...server.rows[0], revision: 5, plan: { ...server.rows[0].plan, title: "Renamed elsewhere" } };
    await press("Pause: Plan 1");
    expect(text()).toContain("Your version: Paused");
    expect(text()).toContain("Saved version: Active");
    expect(server.rows[0].plan.state).toBe("active");
    await press("Keep my version");
    expect(server.rows[0].plan).toMatchObject({ state: "paused", title: "Renamed elsewhere" });
  });
  it("closed elsewhere, then paused here: says Paused, not reopened, and saves it", async () => {
    server.rows = [row(1)];
    await start();
    await openCard("Plan 1");
    server.rows[0] = { ...server.rows[0], revision: 5, plan: { ...server.rows[0].plan, state: "closed" } };
    await press("Pause: Plan 1");
    expect(text()).toContain("Your version: Paused");
    expect(text()).not.toContain("makes the plan active again");
    await press("Keep my version");
    expect(server.rows[0].plan.state).toBe("paused");
  });
  it("closed elsewhere, then details changed here: says it reopens, and does", async () => {
    await writeProfessional("u1", { professionalStack: { role: "Auditor", items: [] } });
    server.rows = [row(1)];
    await start();
    await openCard("Plan 1");
    server.rows[0] = { ...server.rows[0], revision: 5, plan: { ...server.rows[0].plan, state: "closed" } };
    await press("Use my current details: Plan 1");
    expect(text()).toContain("Your version: Active");
    expect(text()).toContain("Keeping yours makes the plan active again.");
    await press("Keep my version");
    expect(server.rows[0].plan).toMatchObject({ state: "active", startingContext: { currentRole: "Auditor" } });
    expect(q(body(), "[role='alert']")).toBeNull();
  });
  it("takes the plans off the screen when the session ends during a change", async () => {
    server.rows = [row(1)];
    await start();
    await openCard("Plan 1");
    server.fail.PATCH = () => { mockToken = token("u2"); };
    await press("Pause: Plan 1");
    expect(text()).toContain("Your session changed in another tab");
    expect(text()).not.toContain("Plan 1");
    expect(document.activeElement?.textContent).toBe("My plans");
  });
  it("drops a plan that was deleted elsewhere", async () => {
    server.rows = [row(1)];
    await start();
    await openCard("Plan 1");
    server.rows = [];
    await press("Pause: Plan 1");
    expect(text()).toContain("This plan had already been deleted.");
    expect(text()).toContain("No plans yet");
  });
});

describe("edit", () => {
  const edit = async () => {
    server.rows = [row(1)];
    await start();
    await openCard("Plan 1");
    await press("Edit Plan 1");
  };
  it("sends only what changed, with text still in a box added", async () => {
    await edit();
    expect(q(body(), "[role='dialog']")!.getAttribute("aria-label")).toBe("Edit plan");
    expect(document.activeElement?.textContent).toBe("Edit plan");
    type(input("Title"), "New title");
    await press("Remove SQL");
    type(input("What I want to explore: new item"), "Python");
    await press("Save changes");
    const init = mockRequest.mock.calls.find(([, i]) => i?.method === "PATCH")![1];
    expect(JSON.parse(init.body)).toEqual({ revision: 1, changes: { title: "New title", toExplore: ["Python"] } });
    expect(text()).toContain("Plan saved.");
    expect(text()).toContain("New title");
  });
  it("refuses contact details, duplicates and one item in both lists, keeping the text", async () => {
    await edit();
    const box = "What I already use: new item";
    for (const [typed, message] of [
      ["me@example.com", "What you already use cannot include phone numbers, email addresses or links."],
      ["excel", "That is already in the list."],
      ["sql", "An item cannot be both something you use and something to explore."],
    ]) {
      type(input(box), typed);
      await press("Add to What I already use");
      expect(text()).toContain(message);
      expect(input(box).value).toBe(typed);
    }
    await press("Save changes");
    expect(server.calls.some((c) => c.startsWith("PATCH"))).toBe(false);
  });
  it("keeps what was typed after a failure and saves it on Try again", async () => {
    await edit();
    type(input("Title"), "Kept title");
    server.fail.PATCH = () => { throw new ApiError("x", 503); };
    await press("Save changes");
    expect(text()).toContain("We could not confirm that this was saved.");
    expect(input("Title").value).toBe("Kept title");
    server.fail = {};
    await press("Try again");
    expect(server.rows[0].plan.title).toBe("Kept title");
  });
  it("keep mine: writes only the edited fields over the newer version", async () => {
    await edit();
    type(input("Title"), "Mine");
    const now = server.rows[0];
    server.rows[0] = { ...now, revision: 7, plan: { ...now.plan, title: "Theirs", toExplore: ["R"], startingContext: { ...now.plan.startingContext, currentRole: "Auditor" } } };
    await press("Save changes");
    expect(text()).toContain("Your version: Mine");
    expect(text()).toContain("Saved version: Theirs");
    expect(server.rows[0].plan.title).toBe("Theirs");
    await press("Keep my version");
    expect(server.rows[0]).toMatchObject({ revision: 8, plan: { title: "Mine", toExplore: ["R"], startingContext: { currentRole: "Auditor" } } });
  });
  it("use saved: writes nothing and shows the newer version", async () => {
    await edit();
    type(input("Title"), "Mine");
    server.rows[0] = { ...server.rows[0], revision: 7, plan: { ...server.rows[0].plan, title: "Theirs" } };
    await press("Save changes");
    await press("Use the saved version");
    expect(server.rows[0].revision).toBe(7);
    expect(text()).toContain("Theirs");
    expect(text()).not.toContain("Mine");
  });
  it("keep mine reopens a plan closed elsewhere, and says so first", async () => {
    await edit();
    type(input("Title"), "Mine");
    server.rows[0] = { ...server.rows[0], revision: 7, plan: { ...server.rows[0].plan, state: "closed" } };
    await press("Save changes");
    expect(text()).toContain("Keeping yours makes the plan active again.");
    await press("Keep my version");
    expect(server.rows[0].plan).toMatchObject({ title: "Mine", state: "active" });
  });
  it("Escape asks before dropping changes", async () => {
    await edit();
    type(input("Title"), "Unsaved");
    act(() => void document.dispatchEvent(new KeyboardEvent("keyup", { key: "Escape", bubbles: true })));
    await flush();
    expect(text()).toContain("Leave without saving?");
    await press("Keep editing");
    expect(document.activeElement?.textContent).toBe("Edit plan");
    expect(input("Title").value).toBe("Unsaved");
    expect(server.calls.some((c) => c.startsWith("PATCH"))).toBe(false);
  });
  it("Cancel after an unclear answer does not say the changes were not saved", async () => {
    await edit();
    type(input("Title"), "Maybe");
    server.fail.PATCH = () => { throw new TypeError("network"); };
    await press("Save changes");
    await press("Cancel");
    expect(text()).toContain("We could not confirm whether your changes were saved.");
    expect(text()).not.toMatch(/has not been saved|Leave without saving/);
    const reads = planCalls().length;
    await press("Leave");
    expect(planCalls().length).toBe(reads + 1);
  });
  it("keep mine, unclear answer: Try again repeats the same request", async () => {
    await edit();
    type(input("Title"), "Mine");
    server.rows[0] = { ...server.rows[0], revision: 7, plan: { ...server.rows[0].plan, title: "Theirs" } };
    await press("Save changes");
    server.fail.PATCH = () => { throw new TypeError("network"); };
    await press("Keep my version");
    server.fail = {};
    await press("Try again");
    const sent = mockRequest.mock.calls.filter(([, i]) => i?.method === "PATCH").map(([, i]) => i.body);
    expect(sent).toHaveLength(3);
    expect(JSON.parse(sent[1]).revision).toBe(7);
    expect(sent[2]).toBe(sent[1]);
    expect(server.rows[0]).toMatchObject({ revision: 8, plan: { title: "Mine" } });
  });
  it("going to another page hides the dialog, and coming back shows it with the text", async () => {
    await edit();
    type(input("Title"), "Half done");
    act(() => mockBlur?.());
    await flush();
    expect(q(body(), "[role='dialog'], [aria-modal='true']")).toBeNull();
    await refocus();
    expect(q(body(), "[role='dialog']")).not.toBeNull();
    expect(input("Title").value).toBe("Half done");
  });
  it("browser Back removes the screen; returning opens the edit again with everything typed", async () => {
    await edit();
    type(input("Title"), "Half done");
    await press("Remove SQL");
    type(input("What I want to explore: new item"), "Fig");
    view.unmount();
    expect(q(document, "[aria-modal='true']")).toBeNull();
    await start();
    expect(q(body(), "[role='dialog']")).not.toBeNull();
    expect(input("Title").value).toBe("Half done");
    expect(input("What I want to explore: new item").value).toBe("Fig");
    expect(has("Remove SQL")).toBe(false);
    await press("Save changes");
    expect(server.rows[0].plan).toMatchObject({ title: "Half done", toExplore: ["Fig"] });
    view.unmount();
    await start();
    expect(q(body(), "[role='dialog']")).toBeNull();
    expect(JSON.stringify(await AsyncStorage.multiGet(await AsyncStorage.getAllKeys()))).not.toContain("Half done");
  });
  it("an edit that was undone does not come back", async () => {
    await edit();
    type(input("Title"), "Changed");
    type(input("Title"), "Plan 1");
    view.unmount();
    await start();
    expect(q(body(), "[role='dialog']")).toBeNull();
  });
  it("leaving while a save is on its way does not claim it was not saved", async () => {
    await edit();
    type(input("Title"), "On its way");
    server.fail.PATCH = () => new Promise(() => undefined);
    await press("Save changes");
    view.unmount();
    await start();
    await press("Cancel");
    expect(text()).toContain("We could not confirm whether your changes were saved.");
    await press("Leave");
    view.unmount();
    await start();
    expect(q(body(), "[role='dialog']")).toBeNull();
  });
  it("never opens one account's edit for another", async () => {
    await edit();
    type(input("Title"), "Private");
    view.unmount();
    mockUser = { id: "u2", auth_provider: "email" };
    mockToken = token("u2");
    await start();
    expect(q(body(), "[role='dialog']")).toBeNull();
    view.unmount();
    mockUser = { id: "u1", auth_provider: "email" };
    mockToken = token("u1");
    await start();
    expect(q(body(), "[role='dialog']")).toBeNull();
  });
  it("the browser asks before a reload only while there are unsaved changes", async () => {
    const asks = () => !window.dispatchEvent(new Event("beforeunload", { cancelable: true }));
    await edit();
    expect(asks()).toBe(false);
    type(input("Title"), "Changed");
    expect(asks()).toBe(true);
    await press("Save changes");
    expect(asks()).toBe(false);
  });
  it("a session that ended closes the dialog and takes the plans away", async () => {
    await edit();
    type(input("Title"), "Private");
    server.fail.PATCH = () => { mockToken = token("u2"); };
    await press("Save changes");
    expect(text()).toContain("Your session changed in another tab");
    expect(q(body(), "[role='dialog']")).toBeNull();
    expect(text()).not.toMatch(/Plan 1|Private/);
  });
  it("says when the plan was deleted elsewhere and offers no further save", async () => {
    await edit();
    type(input("Title"), "Late");
    server.rows = [];
    await press("Save changes");
    expect(text()).toContain("This plan was deleted. What you typed has not been saved.");
    expect(input("Title").value).toBe("Late");
    expect(has("Try again")).toBe(false);
    await press("Close");
    expect(text()).toContain("No plans yet");
  });
});

describe("delete", () => {
  it("asks first, starts on the safe choice, and moves focus to the heading after", async () => {
    server.rows = [row(1), { id: ID(4), unreadable: true, reason: "damaged" }];
    await start();
    await press("Delete this unreadable plan");
    expect(document.activeElement?.getAttribute("aria-label")).toBe("Keep plan");
    await press("Keep plan");
    expect(server.rows).toHaveLength(2);
    await press("Delete this unreadable plan");
    await press("Delete plan");
    expect(server.rows.map((r) => r.id)).toEqual([ID(1)]);
    expect(text()).toContain("Plan deleted.");
    expect(document.activeElement?.textContent).toBe("My plans");
  });
  it("a failure stays in the dialog with Try again", async () => {
    server.rows = [row(1)];
    await start();
    await openCard("Plan 1");
    server.fail.DELETE = () => { throw new TypeError("network"); };
    await press("Delete Plan 1");
    await press("Delete plan");
    expect(text()).toContain("We could not confirm that this plan was deleted. Try again.");
    server.fail = {};
    await press("Try again");
    expect(server.rows).toEqual([]);
  });
});

it("a session that ended during a delete takes the plans away", async () => {
  server.rows = [row(1)];
  await start();
  await openCard("Plan 1");
  await press("Delete Plan 1");
  server.fail.DELETE = () => { mockToken = token("u2"); };
  await press("Delete plan");
  expect(q(body(), "[role='dialog']")).toBeNull();
  expect(text()).not.toContain("Plan 1");
  expect(text()).toContain("Your session changed in another tab");
});

describe("current details", () => {
  it("lists everything that will be copied, then copies exactly that", async () => {
    await writeProfessional("u1", { professionalStack: { role: "Auditor", items: ["Excel", "Power BI"] } });
    server.rows = [row(1)];
    await start();
    await openCard("Plan 1");
    expect(text()).toContain("Your current details are different from the ones in this plan.");
    expect(text()).toContain("What I already use: Excel, Power BI");
    await press("Use my current details: Plan 1");
    expect(server.rows[0].plan.startingContext).toMatchObject({ currentRole: "Auditor", capabilities: ["Excel", "Power BI"] });
    expect(text()).not.toContain("Your current details are different");
  });
  it("Keep saved details changes nothing and stops the note", async () => {
    await writeProfessional("u1", { professionalStack: { role: "Auditor", items: [] } });
    server.rows = [row(1)];
    await start();
    await openCard("Plan 1");
    await press("Keep saved details: Plan 1");
    expect(text()).not.toContain("Your current details are different");
    expect(server.calls.some((c) => c.startsWith("PATCH"))).toBe(false);
    await refocus();
    expect(text()).not.toContain("Your current details are different");
    // Details that change again are a new question.
    await writeProfessional("u1", { professionalStack: { role: "Controller", items: [] } });
    await refocus();
    expect(text()).toContain("Your current details are different");
  });
  it("explains when current details cannot be used, with no button", async () => {
    await writeProfessional("u1", { professionalStack: { role: "Auditor", items: ["SQL"] } });
    server.rows = [row(1)];
    await start();
    await openCard("Plan 1");
    expect(text()).toContain("An item cannot be both something you use and something to explore.");
    expect(has("Use my current details: Plan 1")).toBe(false);
  });
  it("claims nothing without a stack on this device, or for a closed plan", async () => {
    server.rows = [row(1)];
    await start();
    await openCard("Plan 1");
    expect(text()).not.toContain("Your current details are different");
    await writeProfessional("u1", { professionalStack: { role: "Auditor", items: [] } });
    server.rows = [row(1, { state: "closed" })];
    await refocus();
    await press("Show closed plans (1)");
    expect(text()).toContain("Accountant");
    expect(text()).not.toContain("Your current details are different");
  });
  it("a graduate's programme change keeps the skills in the plan", async () => {
    server.profile = { userType: "graduate", programmeName: "Statistics", schoolName: "New University" };
    server.rows = [row(1, {
      kind: "graduate_programme",
      startingContext: { userType: "graduate", capturedAt: null, programme: { jambProgrammeId: null, name: "Economics", schoolId: null, schoolName: "Old University" }, currentRole: null, capabilities: ["Excel"] },
    })];
    await start();
    await openCard("Plan 1");
    await press("Use my current details: Plan 1");
    expect(server.rows[0].plan.startingContext).toMatchObject({ programme: { name: "Statistics", schoolName: "New University" }, capabilities: ["Excel"] });
  });
});

it("copy makes no promise, comparison or offline claim, and names My World's plans plainly", async () => {
  await writeProfessional("u1", { professionalStack: { role: "Auditor", items: ["Excel"] } });
  server.rows = [row(1), row(2, { state: "paused", target: null }), row(3, { state: "closed" }), { id: ID(4), unreadable: true, reason: "damaged" }];
  await start();
  for (const title of ["Plan 1", "Plan 2"]) await openCard(title);
  await press("Show closed plans (1)");
  await openCard("Plan 3");
  await press("Edit Plan 1");
  const all = text().split("This is your own plan. It does not promise a job, promotion or pay.").join("");
  expect(all).not.toMatch(/%|percent|score|match|\bgap|readiness|transferable|missing|guarantee|promise|salary|likely|offline|this device/i);
});
