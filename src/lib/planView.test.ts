import { contextLines, openParentField, openTarget, planDate, versionRows } from "./planView";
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
    { label: "Current role", value: "Accountant" },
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
