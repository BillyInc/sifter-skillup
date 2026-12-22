import cases from "../../backend/tests/fixtures/career_plan_cases.json";
import type { StartingPointProfile } from "../types/onboarding";
import * as model from "./planModel";
import {
  cleanPlan,
  contextDifferences,
  graduateContext,
  groupPlans,
  newPlan,
  planProblemMessage,
  planUserType,
  professionalContext,
  readPlanEntry,
  samePlanContent,
} from "./planModel";
import { PLAN_CONFLICT_MESSAGE, PLAN_FAILURE_MESSAGE, PLAN_UNCONFIRMED_MESSAGE } from "./plansData";

jest.mock("./api", () => ({ request: jest.fn(), API: { getToken: jest.fn() } }));
jest.mock("./careerCache", () => ({ getCachedStale: jest.fn(), setCached: jest.fn() }));

const good = cases.accepted[0].plan;
const row = (over: object = {}) => ({
  id: "p1", revision: 2, createdAt: "a", updatedAt: "b", plan: good,
  targetStatus: { status: "available", currentLabel: null }, ...over,
});

describe("cleanPlan agrees with the server", () => {
  it.each(cases.accepted.map((c) => [c.name, c] as const))("accepts: %s", (_name, c) => {
    const result = cleanPlan(c.plan);
    expect(result).toMatchObject({ ok: true });
    if (result.ok) expect(result.plan).toMatchObject(c.saved);
  });
  it.each(cases.refused.map((c) => [c.name, c.plan] as const))("refuses: %s", (_name, plan) => {
    expect(cleanPlan(plan)).toMatchObject({ ok: false });
  });
  it("says what to correct without repeating the text", () => {
    const result = cleanPlan({ ...good, title: "me@secret.com" });
    expect(result).toEqual({ ok: false, problem: "contact", field: "title" });
    expect(planProblemMessage("contact", "title")).toBe("The title cannot include phone numbers, email addresses or links.");
    expect(planProblemMessage("too_long", "toExplore")).toContain("each item can be up to 40 characters");
    expect(planProblemMessage("too_long", "programme")).not.toContain("undefined");
  });
  it("accepts tool names that look like links, as the server does", () => {
    expect(cleanPlan({ ...good, title: "Move to ASP.NET" }).ok).toBe(true);
    expect(cleanPlan({ ...good, title: "see mysite.net" })).toMatchObject({ ok: false, problem: "contact" });
  });
  it("keeps a saved plan readable when the contact rule would now refuse it", () => {
    expect(cleanPlan({ ...good, title: "me@x.com" }, { contact: false }).ok).toBe(true);
  });
});

describe("readPlanEntry", () => {
  it("reads a plan", () => {
    expect(readPlanEntry(row())).toMatchObject({ readable: true, id: "p1", revision: 2, targetStatus: { status: "available" } });
  });
  it("tells damaged from newer", () => {
    const reason = (r: object) => (readPlanEntry(r) as { reason?: string }).reason;
    expect(reason({ id: "x", unreadable: true, reason: "damaged" })).toBe("damaged");
    expect(reason({ id: "x", unreadable: true, reason: "newer_version" })).toBe("newer_version");
    expect(reason({ id: "x", unreadable: true, reason: "other" })).toBe("damaged");
    expect(reason(row({ plan: { ...good, schemaVersion: 2, extra: {} } }))).toBe("newer_version");
    expect(reason(row({ plan: null }))).toBe("damaged");
    for (const revision of ["2", 0, -1, 1.5]) expect(reason(row({ revision }))).toBe("damaged");
  });
  it("reads a saved plan that the contact rule would refuse today", () => {
    expect(readPlanEntry(row({ plan: { ...good, title: "me@x.com" } }))).toMatchObject({ readable: true, plan: { title: "me@x.com" } });
  });
  it("tells removed, unchecked and missing targets apart", () => {
    const status = (r: object) => {
      const entry = readPlanEntry(r);
      return entry?.readable ? entry.targetStatus.status : null;
    };
    expect(status(row({ targetStatus: { status: "unavailable" } }))).toBe("unavailable");
    expect(status(row({ targetStatus: { status: "unknown" } }))).toBe("unknown");
    expect(status(row({ targetStatus: { status: "something new" } }))).toBe("unknown");
    expect(status(row({ targetStatus: undefined }))).toBe("unknown");
    expect(status(row({ plan: { ...good, target: null }, targetStatus: { status: "none" } }))).toBe("none");
  });
  it("has nothing to show for a row without an id", () => {
    for (const bad of [null, "x", {}, { id: 1 }]) expect(readPlanEntry(bad)).toBeNull();
  });
});

it("groups plans by state and keeps the server's order", () => {
  const entries = [
    readPlanEntry(row({ id: "a", plan: { ...good, state: "closed" } })), readPlanEntry(row({ id: "b" })),
    readPlanEntry({ id: "c", unreadable: true }), readPlanEntry(row({ id: "d" })),
  ].map((e) => e!);
  const groups = groupPlans(entries);
  expect([groups.active, groups.paused, groups.closed, groups.unreadable].map((g) => g.map((e) => e.id))).toEqual([["b", "d"], [], ["a"], ["c"]]);
});

describe("building a plan", () => {
  const profile = {
    userType: "graduate", schoolName: " Example University ", programmeName: "Law",
    intendedJambProgrammeId: "0A1C0C1E-6F0E-4D0B-9F55-1F3F0F2F7A11", preferredSchoolId: "legacy-id",
  } as StartingPointProfile;

  it("copies the saved programme and only real ids", () => {
    const result = newPlan({ kind: "graduate_programme", title: "Law", startingContext: graduateContext(profile) });
    expect(result).toMatchObject({ ok: true, plan: { state: "active", target: null, startingContext: { programme: {
      jambProgrammeId: "0a1c0c1e-6f0e-4d0b-9f55-1f3f0f2f7a11", name: "Law", schoolId: null, schoolName: "Example University" } } } });
    expect(graduateContext({ userType: "graduate" } as StartingPointProfile).programme).toBeNull();
  });
  it("never turns wanting to learn something into having it", () => {
    const start = professionalContext({ role: "Accountant", items: ["Excel"] });
    const result = newPlan({ kind: "role_growth", title: "Grow", startingContext: start, toExplore: ["SQL"] });
    expect(result).toMatchObject({ ok: true, plan: { startingContext: { capabilities: ["Excel"] }, toExplore: ["SQL"] } });
    expect(newPlan({ kind: "role_growth", title: "Grow", startingContext: start, toExplore: ["excel"] })).toMatchObject({ problem: "in_both_lists" });
  });
  it("is only for graduates and professionals", () => {
    const type = (userType: string) => planUserType({ userType } as StartingPointProfile);
    expect(["graduate", "professional", "js1", "js3", "jamb", "undergraduate"].map(type)).toEqual(["graduate", "professional", null, null, null, null]);
    expect(planUserType(null)).toBeNull();
  });
});

it("samePlanContent ignores only what the server writes", () => {
  const plan = (over: object = {}) => {
    const result = cleanPlan({ ...good, ...over });
    if (!result.ok) throw new Error(result.problem);
    return result.plan;
  };
  expect(samePlanContent(plan(), plan({ target: { ...good.target, label: "Renamed" }, startingContext: { ...good.startingContext, capturedAt: "x" } }))).toBe(true);
  expect(samePlanContent(plan(), plan({ title: "Other" }))).toBe(false);
  expect(samePlanContent(plan(), plan({ target: null }))).toBe(false);
});

describe("contextDifferences", () => {
  const start = (role: string | undefined, ...items: string[]) => professionalContext({ role, items });
  it("reports a saved detail that changed or went", () => {
    expect(contextDifferences(start("Accountant", "Excel"), start("Auditor", "Excel"))).toEqual([{ field: "currentRole", saved: "Accountant", current: "Auditor" }]);
    expect(contextDifferences(start("Accountant", "Excel"), start(undefined, "Excel"))).toEqual([{ field: "currentRole", saved: "Accountant", current: null }]);
    expect(contextDifferences(start("Accountant", "Excel", "SQL"), start("Accountant", "SQL"))).toEqual([{ field: "capabilities", saved: "Excel, SQL", current: "SQL" }]);
  });
  it("claims nothing when nothing saved has changed or today is not known", () => {
    expect(contextDifferences(start("Accountant", "Excel"), start("ACCOUNTANT", "excel", "Python"))).toEqual([]);
    expect(contextDifferences(start(undefined, "Excel"), start("Auditor", "Excel"))).toEqual([]);
    expect(contextDifferences(start("Accountant"), null)).toEqual([]);
    expect(contextDifferences(start("Accountant"), graduateContext(null))).toEqual([]);
  });
  it("compares programmes by id, or by name when an id is missing", () => {
    const at = (programme: object) => ({ ...graduateContext(null), programme: { jambProgrammeId: null, name: "Law", schoolId: null, schoolName: "A", ...programme } });
    expect(contextDifferences(at({ jambProgrammeId: "1" }), at({ jambProgrammeId: "1", name: "Law (LLB)" }))).toEqual([]);
    expect(contextDifferences(at({ jambProgrammeId: "1" }), at({ jambProgrammeId: "2" }))).toHaveLength(1);
    expect(contextDifferences(at({}), at({ name: "law" }))).toEqual([]);
    expect(contextDifferences(at({}), at({ schoolName: "B" }))).toEqual([{ field: "school", saved: "A", current: "B" }]);
    expect(contextDifferences(at({}), graduateContext(null)).map((d) => d.field)).toEqual(["programme", "school"]);
  });
});

it("wording makes no promise, comparison or score", () => {
  expect(model.PLAN_NOTE).toBe("This is your own plan. It does not promise a job, promotion or pay.");
  const fields = ["title", "currentRole", "capabilities", "toExplore", "programme", "target", "plan"] as const;
  const problems = ["empty", "too_long", "contact", "characters", "too_many", "in_both_lists", "start_missing", "area_missing", "unsupported", "newer_version"] as const;
  const copy = [
    ...[model.PLAN_KIND_LABEL, model.PLAN_STATE_LABEL, model.PLAN_TARGET_NOTE, model.PLAN_UNREADABLE_NOTE, PLAN_FAILURE_MESSAGE].flatMap((o) => Object.values(o)),
    ...fields.flatMap((f) => problems.map((p) => planProblemMessage(p, f))),
    model.PLAN_CONTEXT_CHANGED_NOTE, PLAN_CONFLICT_MESSAGE, PLAN_UNCONFIRMED_MESSAGE,
  ];
  expect(copy.length).toBeGreaterThan(80);
  for (const line of copy) {
    expect(line).not.toMatch(/%|percent|score|match|gap|\bready|readiness|transferable|missing|guarantee|promise|salary|likely|complete|undefined/i);
  }
});
