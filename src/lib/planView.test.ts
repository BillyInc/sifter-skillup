import { areaTarget, contextLines, fieldTarget, openParentField, openTarget, planDate, roleTarget, versionRows } from "./planView";
import { readPlanEntry } from "./planModel";
import type { PlanTarget, PlanTargetStatus, SavedPlan } from "../types/careerPlan";

const AREA = "3b1c0c1e-6f0e-4d0b-9f55-1f3f0f2f7a10";
function saved(target: Partial<PlanTarget> | null, status: PlanTargetStatus = "available"): SavedPlan {
  const entry = readPlanEntry({
    id: "p1", revision: 1, createdAt: null, updatedAt: null,
    plan: {
      schemaVersion: 1, kind: "career_transition", title: "Plan", state: "active",
      startingContext: { userType: "professional", capturedAt: null, programme: null, currentRole: "Accountant", capabilities: ["Excel"] },
      target: target && { kind: "role", id: "D001|x", label: "X", domainId: null, areaId: null, ...target },
      toExplore: ["SQL"],
    },
    targetStatus: { status, currentLabel: null },
  });
  if (!entry?.readable) throw new Error("bad fixture");
  return entry;
}
function pushed(open: (router: never) => (() => void) | null) {
  const router = { push: jest.fn(), replace: jest.fn(), back: jest.fn() };
  open(router as never)?.();
  expect(router.replace).not.toHaveBeenCalled();
  return router.push.mock.calls.map(([href]) => href);
}

it("opens a role with its id encoded and its area kept", () => {
  expect(pushed((r) => openTarget(saved({ id: "D001|UI/UX? designer #1" }), r))).toEqual([
    "/(tabs)/explore/role/D001%7CUI%2FUX%3F%20designer%20%231",
  ]);
  expect(pushed((r) => openTarget(saved({ id: "D078|Analyst", domainId: "D078", areaId: "area-1" }), r))).toEqual([
    "/(tabs)/explore/role/D078%7CAnalyst?domain_id=D078&area_id=area-1",
  ]);
});

it("opens a field, and an area inside its field when that is known", () => {
  expect(pushed((r) => openTarget(saved({ kind: "domain", id: "D001" }), r))).toEqual(["/(tabs)/explore/domain/D001"]);
  expect(pushed((r) => openTarget(saved({ kind: "subgroup", id: AREA, domainId: "D001" }), r))).toEqual([`/(tabs)/explore/domain/D001/subgroup/${AREA}`]);
  expect(pushed((r) => openTarget(saved({ kind: "subgroup", id: AREA }), r))).toEqual([`/(tabs)/explore/subgroup/${AREA}`]);
});

it("links only to a target that was just found", () => {
  for (const status of ["unavailable", "unknown", "none"] as const) {
    expect(openTarget(saved({}, status), {} as never)).toBeNull();
  }
  expect(openTarget(saved(null), {} as never)).toBeNull();
});

it("offers the field of an area that is gone, and nothing for other targets", () => {
  expect(pushed((r) => openParentField(saved({ kind: "subgroup", id: AREA, domainId: "D001" }, "unavailable"), r))).toEqual(["/(tabs)/explore/domain/D001"]);
  expect(openParentField(saved({ kind: "subgroup", id: AREA, domainId: "D001" }, "unknown"), {} as never)).toBeNull();
  expect(openParentField(saved({ domainId: "D001" }, "unavailable"), {} as never)).toBeNull();
});

it("lists only the starting details that exist", () => {
  expect(contextLines(saved(null).plan.startingContext)).toEqual([
    { label: "Current job", value: "Accountant" },
    { label: "What I already use", value: "Excel" },
  ]);
});

it("shows where two versions differ, and nothing else", () => {
  const plan = saved(null).plan;
  expect(versionRows(plan, plan)).toEqual([]);
  expect(versionRows({ ...plan, state: "paused" }, { ...plan, toExplore: [] })).toEqual([
    { label: "Status", yours: "Paused", saved: "Active" },
    { label: "What I want to explore", yours: "SQL", saved: "Nothing added" },
  ]);
});

it("gives no date rather than a wrong one", () => {
  expect(planDate(null)).toBeNull();
  expect(planDate("soon")).toBeNull();
  expect(planDate("2026-12-22T10:00:00Z")).toMatch(/2026/);
});

describe("a target from the page it was chosen on", () => {
  it("a D078 role needs the area it was opened from, in the catalogue's own form", () => {
    const role = { key: "D078|example role", name: "example role" };
    expect(roleTarget(role)).toBeNull();
    expect(roleTarget(role, "area:d078-example-area")).toEqual({ kind: "role", id: role.key, label: "example role", domainId: "D078", areaId: "D078:example-area" });
    expect(areaTarget("D078", "area:d078-example-area", "Example area").id).toBe("D078:example-area");
  });
  it("any other role takes its own area, not one that is only in the address", () => {
    const role = { key: "D001|example role", name: "example role", subgroupId: AREA };
    expect(roleTarget(role)!.areaId).toBeNull();
    expect(roleTarget(role, AREA)!.areaId).toBe(AREA);
    expect(roleTarget(role, "22222222-2222-4222-8222-222222222222")!.areaId).toBeNull();
  });
  it("fields and areas name their field", () => {
    expect(fieldTarget("D001", "Example field")).toEqual({ kind: "domain", id: "D001", label: "Example field", domainId: "D001", areaId: null });
    expect(areaTarget("D001", AREA, "Example area")).toEqual({ kind: "subgroup", id: AREA, label: "Example area", domainId: "D001", areaId: null });
  });
});

it("compares targets by what they are, not by how a page words them", () => {
  const plan = saved({ id: "D001|a", label: "A role" }).plan;
  expect(versionRows({ ...plan, target: { ...plan.target!, label: "a role" } }, plan)).toEqual([]);
  expect(versionRows({ ...plan, target: null }, plan)).toEqual([{ label: "Target", yours: "No target yet", saved: "A role" }]);
});

const targetRow = (yours: Partial<PlanTarget>, theirs: Partial<PlanTarget>) => {
  const plan = saved({ label: "A role", ...theirs }).plan;
  const rows = versionRows({ ...plan, target: { ...plan.target!, ...yours } }, plan);
  expect(rows.map((row) => row.label)).toEqual(["Target"]);
  return [rows[0].yours, rows[0].saved];
};

describe("two different targets with one name", () => {
  const D078 = { id: "D078|a", domainId: "D078" };
  it("name their Social Sciences areas as the catalogue does", () => {
    expect(targetRow({ label: "a role", areaId: "D078:psychology-social-behaviour" }, { ...D078, areaId: "D078:sociology-social-anthropology" })).toEqual([
      "a role (in Social Behaviour and Interaction)",
      "A role (in Sociology and Social Anthropology)",
    ]);
  });
  it("do not turn the id of an unknown area into a name", () => {
    expect(targetRow({ areaId: "D078:new-area" }, { ...D078, areaId: "D078:sociology-social-anthropology" })).toEqual([
      "A role (in a specialisation of this field)",
      "A role (in Sociology and Social Anthropology)",
    ]);
    expect(targetRow({ areaId: "D078:new-area" }, { ...D078, areaId: "D078:newer-area" })).toEqual(["A role (in a different specialisation)", "A role"]);
  });
  it("say when only one has an area, and do not call that another field", () => {
    expect(targetRow({ areaId: null }, { id: "D001|a", areaId: AREA })).toEqual(["A role (no specialisation chosen)", "A role (in a specialisation of this field)"]);
    expect(targetRow({ areaId: AREA }, { id: "D001|a", areaId: null })).toEqual(["A role (in a specialisation of this field)", "A role (no specialisation chosen)"]);
  });
  it("say when the field, the kind or the entry itself differs", () => {
    expect(targetRow({ id: "D002|a" }, { id: "D001|a" })).toEqual(["A role (in a different field)", "A role"]);
    expect(targetRow({ id: "D001|A Role" }, { id: "D001|a role" })).toEqual(["A role (a different role)", "A role"]);
    expect(targetRow({ kind: "domain", id: "D001" }, { id: "D001|a" })).toEqual(["A role (field)", "A role (role)"]);
  });
  it("leave names that already differ alone", () => {
    expect(targetRow({ label: "B role", areaId: "D078:psychology-social-behaviour" }, { ...D078, areaId: "D078:sociology-social-anthropology" })).toEqual(["B role", "A role"]);
  });
});
