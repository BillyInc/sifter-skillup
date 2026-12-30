import type { RosterStudent } from "../types/institution";
import {
  REMOVAL_BATCH_LIMIT,
  describeBatchRemovalError,
  describeRemovalResult,
  displayOrder,
  groupByStage,
  isRemovableRow,
  selectionInView,
  selectionStateFor,
  summariseSelection,
  toggleRows,
  toggleStudent,
  selectionPresentIn,
  viewCounts,
  withoutIds,
} from "./rosterSelection";

const row = (id: string, over: Partial<RosterStudent> = {}): RosterStudent => ({
  userId: id,
  fullName: `S ${id}`,
  provenance: "provisioned",
  claimState: "unclaimed",
  visible: true,
  hasConsent: false,
  guidanceComplete: false,
  studentClass: "SS3",
  ...over,
});
const stageOf = (s: RosterStudent) => s.studentClass;

describe("isRemovableRow (mirrors the server deletion gate)", () => {
  it("accepts only provisioned + unclaimed + no saved guidance", () => {
    expect(isRemovableRow(row("a"))).toBe(true);
    expect(isRemovableRow(row("a", { provenance: "self" }))).toBe(false);
    expect(isRemovableRow(row("a", { claimState: "claimed" }))).toBe(false);
    expect(isRemovableRow(row("a", { claimState: null }))).toBe(false);
    expect(isRemovableRow(row("a", { guidanceComplete: true }))).toBe(false);
  });
});

describe("selectionInView", () => {
  it("drops ids that are hidden or gone, de-duplicates, keeps view order", () => {
    const shown = [row("a"), row("b"), row("c")];
    expect(selectionInView(["c", "x", "a", "a"], shown)).toEqual(["a", "c"]);
    expect(selectionInView([], shown)).toEqual([]);
    expect(selectionInView(["a"], [])).toEqual([]);
  });
});

describe("select all / toggle", () => {
  const rows = [row("a"), row("b"), row("c")];
  it("reports none / some / all (empty is none)", () => {
    expect(selectionStateFor(rows, [])).toBe("none");
    expect(selectionStateFor(rows, ["a"])).toBe("some");
    expect(selectionStateFor(rows, ["a", "b", "c"])).toBe("all");
    expect(selectionStateFor([], ["a"])).toBe("none");
  });
  it("toggleRows selects all, then clears exactly those rows", () => {
    expect(toggleRows(["a"], rows).sort()).toEqual(["a", "b", "c"]);
    expect(toggleRows(["a", "b", "c"], rows)).toEqual([]);
    expect(toggleRows(["x", "a", "b", "c"], rows)).toEqual(["x"]);
    expect(toggleRows(["a"], [])).toEqual(["a"]);
  });
  it("toggleStudent adds and removes one id", () => {
    expect(toggleStudent(["a"], "b")).toEqual(["a", "b"]);
    expect(toggleStudent(["a", "b"], "a")).toEqual(["b"]);
  });
});

describe("groupByStage", () => {
  it("groups by the displayed stage, numeric order, not-recorded last", () => {
    const g = groupByStage([row("a", { studentClass: "SS10" }), row("b", { studentClass: "SS2" }), row("c", { studentClass: null }), row("d", { studentClass: "SS2" })], stageOf);
    expect(g.map((x) => [x.label, x.students.map((s) => s.userId)])).toEqual([
      ["SS2", ["b", "d"]],
      ["SS10", ["a"]],
      ["Stage not recorded yet", ["c"]],
    ]);
  });
});

describe("summariseSelection / viewCounts", () => {
  const shown = [row("a"), row("b", { claimState: "claimed" }), row("c", { guidanceComplete: true }), row("d")];
  it("splits the selection into removable and protected, and only lists removable ids", () => {
    const s = summariseSelection(shown, ["a", "b", "c"]);
    expect(s).toEqual({ selected: 3, removable: 1, protectedCount: 2, removableIds: ["a"], batchIds: ["a"], deferred: 0 });
  });
  it("ignores ids that are not in view", () => {
    expect(summariseSelection(shown, ["zzz"])).toEqual({ selected: 0, removable: 0, protectedCount: 0, removableIds: [], batchIds: [], deferred: 0 });
  });
  it("counts the rows in view with the roster claim rule", () => {
    expect(viewCounts(shown)).toEqual({ total: 4, notClaimed: 3, claimed: 1, guidanceSaved: 1 });
    expect(viewCounts([])).toEqual({ total: 0, notClaimed: 0, claimed: 0, guidanceSaved: 0 });
  });
});

describe("removal batch cap", () => {
  const many = Array.from({ length: REMOVAL_BATCH_LIMIT + 7 }, (_, i) => row(`r${String(i).padStart(3, "0")}`));
  it("is 50", () => expect(REMOVAL_BATCH_LIMIT).toBe(50));
  it("sends the first 50 in view order and defers the rest", () => {
    const s = summariseSelection(many, many.map((r) => r.userId).reverse());
    expect(s.removable).toBe(57);
    expect(s.batchIds).toHaveLength(50);
    expect(s.batchIds[0]).toBe("r000");
    expect(s.batchIds[49]).toBe("r049");
    expect(s.deferred).toBe(7);
  });
  it("exactly 50 defers nothing", () => {
    expect(summariseSelection(many.slice(0, 50), many.slice(0, 50).map((r) => r.userId)).deferred).toBe(0);
  });
  it("withoutIds keeps the not-yet-removed ids; selectionPresentIn drops ghosts", () => {
    expect(withoutIds(["a", "b", "c"], ["a", "c"])).toEqual(["b"]);
    expect(selectionPresentIn(["a", "x", "b"], [row("a"), row("b")])).toEqual(["a", "b"]);
  });
});

describe("displayOrder and the cap follow the displayed order", () => {
  // Roster order alternates SS3 / SS2; the workspace lists SS2 first.
  const alt = Array.from({ length: 60 }, (_, i) => row(`m${String(i).padStart(2, "0")}`, { studentClass: i % 2 === 0 ? "SS3" : "SS2" }));
  it("lists groups in group order, each student once", () => {
    const shown = displayOrder([...alt, alt[0], alt[1]], stageOf);
    expect(shown).toHaveLength(60);
    expect(shown.slice(0, 3).map((r) => r.userId)).toEqual(["m01", "m03", "m05"]);
    expect(shown[30].userId).toBe("m00");
  });
  it("keeps roster order when there is a single group", () => {
    expect(displayOrder([row("b"), row("a")], stageOf).map((r) => r.userId)).toEqual(["b", "a"]);
  });
  it("the first 50 removable are the first 50 DISPLAYED, not the first 50 in roster order", () => {
    const shown = displayOrder(alt, stageOf);
    const s = summariseSelection(shown, alt.map((r) => r.userId));
    expect(s.batchIds).toEqual(shown.slice(0, 50).map((r) => r.userId));
    expect(s.batchIds[0]).toBe("m01");
    expect(s.deferred).toBe(10);
  });
  it.each([
    [0, 0, 0],
    [1, 1, 0],
    [50, 50, 0],
    [51, 50, 1],
  ])("%i removable rows across two groups -> batch %i, deferred %i", (n, batch, deferred) => {
    const rows = Array.from({ length: n }, (_, i) => row(`r${String(i).padStart(3, "0")}`, { studentClass: i % 2 ? "SS2" : "SS3" }));
    const shown = displayOrder(rows, stageOf);
    const s = summariseSelection(shown, rows.map((r) => r.userId));
    expect(s.batchIds).toHaveLength(batch);
    expect(s.deferred).toBe(deferred);
  });
  it("duplicate rows count once", () => {
    const shown = displayOrder([row("a"), row("a"), row("b")], stageOf);
    expect(summariseSelection(shown, ["a", "b"]).removable).toBe(2);
    expect(viewCounts(shown).total).toBe(2);
  });
});

describe("describeRemovalResult", () => {
  it("reports a normal count", () => {
    expect(describeRemovalResult(2, 2)).toEqual({ message: "Removed 2 student accounts.", refresh: true });
    expect(describeRemovalResult(1, 1).message).toBe("Removed 1 student account.");
  });
  it("never says Removed 0 when the count is missing", () => {
    const o = describeRemovalResult(null, 3);
    expect(o.message).not.toMatch(/Removed 0/);
    expect(o.message).toMatch(/cannot confirm/i);
  });
  it("flags a count that differs from the request", () => {
    expect(describeRemovalResult(1, 3).message).toMatch(/1 student account removed of 3 requested/);
  });
});

describe("describeBatchRemovalError", () => {
  it("404 and 409 say nothing was removed and refresh", () => {
    for (const status of [404, 409]) {
      const o = describeBatchRemovalError({ status });
      expect(o.refresh).toBe(true);
      expect(o.message).toMatch(/nothing was removed/i);
    }
  });
  it("403 does not refresh; unknown failures do not claim an outcome and never echo server text", () => {
    expect(describeBatchRemovalError({ status: 403 }).refresh).toBe(false);
    const o = describeBatchRemovalError(new Error("SELECT secret FROM users"));
    expect(o.refresh).toBe(true);
    expect(o.message).not.toMatch(/secret|SELECT/);
    expect(o.message).toMatch(/cannot confirm/i);
  });
});
