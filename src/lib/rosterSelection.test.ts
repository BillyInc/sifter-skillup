import type { RosterStudent } from "../types/institution";
import {
  describeBatchRemovalError,
  groupByStage,
  isRemovableRow,
  selectionInView,
  selectionStateFor,
  summariseSelection,
  toggleRows,
  toggleStudent,
  viewCounts,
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
    expect(s).toEqual({ selected: 3, removable: 1, protectedCount: 2, removableIds: ["a"] });
  });
  it("ignores ids that are not in view", () => {
    expect(summariseSelection(shown, ["zzz"])).toEqual({ selected: 0, removable: 0, protectedCount: 0, removableIds: [] });
  });
  it("counts the rows in view with the roster claim rule", () => {
    expect(viewCounts(shown)).toEqual({ total: 4, notClaimed: 3, claimed: 1, guidanceSaved: 1 });
    expect(viewCounts([])).toEqual({ total: 0, notClaimed: 0, claimed: 0, guidanceSaved: 0 });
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
