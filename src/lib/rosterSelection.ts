/**
 * Selection and grouping rules for the student batch workspace (roster tab).
 *
 * Pure functions over the rows the roster endpoint already returned. Nothing
 * here adds a field, changes what the server lets an admin see, or decides a
 * business rule: `isRemovableRow` only mirrors the server's own deletion gate
 * (provisioning_routes._deletion_gate) so the UI never offers an action the
 * server will refuse, and the server still enforces it.
 *
 * Selection is held in memory only. Ids of students are never written to the
 * URL, device storage, resume state or an export.
 */
import type { RosterStudent } from "../types/institution";
import type { MetricDefinitionText } from "./kpiDenominators";
import { STAGE_NOT_SET } from "./rosterFilters";

/**
 * A school-created shell that is still unclaimed and has no saved guidance.
 * Same condition as the server's deletion gate and the pre-existing roster
 * checkbox (provisioned + unclaimed + no chosen direction).
 */
export function isRemovableRow(student: RosterStudent): boolean {
  return student.provenance === "provisioned" && student.claimState === "unclaimed" && !student.guidanceComplete;
}

/**
 * The selection restricted to rows currently in view, in view order, without
 * duplicates. A row hidden by a filter, or gone after a reload, drops out: an
 * action can never reach a student the admin cannot see on screen.
 */
export function selectionInView(selected: readonly string[], shown: readonly RosterStudent[]): string[] {
  const chosen = new Set(selected);
  const out: string[] = [];
  const seen = new Set<string>();
  for (const row of shown) {
    if (chosen.has(row.userId) && !seen.has(row.userId)) {
      seen.add(row.userId);
      out.push(row.userId);
    }
  }
  return out;
}

export type SelectionState = "none" | "some" | "all";

/** State of a "select all" box for `rows` given the (in-view) selection. */
export function selectionStateFor(rows: readonly RosterStudent[], selected: readonly string[]): SelectionState {
  if (!rows.length) return "none";
  const chosen = new Set(selected);
  const count = rows.reduce((n, row) => n + (chosen.has(row.userId) ? 1 : 0), 0);
  if (count === 0) return "none";
  return count === rows.length ? "all" : "some";
}

export function toggleStudent(selected: readonly string[], userId: string): string[] {
  return selected.includes(userId) ? selected.filter((id) => id !== userId) : [...selected, userId];
}

/**
 * Select every row of `rows` unless all of them are already selected, in which
 * case clear exactly those rows. Rows outside `rows` keep their state, so a
 * group box never disturbs the rest of the selection.
 */
export function toggleRows(selected: readonly string[], rows: readonly RosterStudent[]): string[] {
  if (!rows.length) return [...selected];
  const ids = new Set(rows.map((row) => row.userId));
  if (selectionStateFor(rows, selected) === "all") return selected.filter((id) => !ids.has(id));
  const kept = new Set(selected);
  for (const id of ids) kept.add(id);
  return [...kept];
}

export interface StageGroup {
  label: string;
  students: RosterStudent[];
}

type StageOf = (student: RosterStudent) => string | null | undefined;

/**
 * Rows grouped by the stage text the roster already shows (a class such as
 * "SS3", or a provider's O-level / UTME starting point). A group is a view
 * over existing data, not a stored batch: the roster has no batch identifier.
 * Groups are ordered naturally, with rows that carry no stage last.
 */
export function groupByStage(students: readonly RosterStudent[], stageOf: StageOf): StageGroup[] {
  const map = new Map<string, RosterStudent[]>();
  for (const student of students) {
    const label = stageOf(student) || STAGE_NOT_SET;
    const list = map.get(label);
    if (list) list.push(student);
    else map.set(label, [student]);
  }
  return [...map.entries()]
    .map(([label, rows]) => ({ label, students: rows }))
    .sort((a, b) => {
      if (a.label === STAGE_NOT_SET) return 1;
      if (b.label === STAGE_NOT_SET) return -1;
      return a.label.localeCompare(b.label, undefined, { numeric: true });
    });
}

/**
 * Most accounts one removal request may carry. The server has no cap of its own
 * (a very large id list can exceed the database URL limit), so the client sends
 * at most this many per run, in view order, and the rest stay selected.
 */
export const REMOVAL_BATCH_LIMIT = 50;

/**
 * The rows in the exact order the workspace shows them, each student once (by
 * user id). With more than one stage group the groups are listed in group order
 * (see groupByStage); with one, the roster order. The workspace renders this
 * list and the removal cap counts along it, so "the first 50, in the order
 * shown" is literally true.
 */
export function displayOrder(students: readonly RosterStudent[], stageOf: StageOf): RosterStudent[] {
  const seen = new Set<string>();
  const unique: RosterStudent[] = [];
  for (const student of students) {
    if (seen.has(student.userId)) continue;
    seen.add(student.userId);
    unique.push(student);
  }
  const groups = groupByStage(unique, stageOf);
  return groups.length > 1 ? groups.flatMap((g) => g.students) : unique;
}

export interface SelectionSummary {
  /** Selected rows in view. */
  selected: number;
  /** Of those, the ones the server will let the school delete. */
  removable: number;
  /** Of those, claimed or guided accounts that will be left untouched. */
  protectedCount: number;
  /** All removable selected ids, in view order. */
  removableIds: string[];
  /** The first REMOVAL_BATCH_LIMIT of removableIds: the only ids one request may send. */
  batchIds: string[];
  /** Removable selected accounts beyond this run; they stay selected for the next one. */
  deferred: number;
}

export function summariseSelection(shown: readonly RosterStudent[], selected: readonly string[]): SelectionSummary {
  const chosen = new Set(selected);
  const rows = shown.filter((row) => chosen.has(row.userId));
  const removableIds = rows.filter(isRemovableRow).map((row) => row.userId);
  return {
    selected: rows.length,
    removable: removableIds.length,
    protectedCount: rows.length - removableIds.length,
    removableIds,
    batchIds: removableIds.slice(0, REMOVAL_BATCH_LIMIT),
    deferred: Math.max(0, removableIds.length - REMOVAL_BATCH_LIMIT),
  };
}

/** The selection after `removed` accounts were deleted: only those leave it. */
export function withoutIds(selected: readonly string[], removed: readonly string[]): string[] {
  const gone = new Set(removed);
  return selected.filter((id) => !gone.has(id));
}

/** The selection restricted to ids still present in a freshly loaded roster. */
export function selectionPresentIn(selected: readonly string[], students: readonly RosterStudent[]): string[] {
  const present = new Set(students.map((s) => s.userId));
  return selected.filter((id) => present.has(id));
}

export interface ViewCounts {
  total: number;
  notClaimed: number;
  /** Claimed provisioned accounts plus students who signed up themselves or share with you. */
  claimed: number;
  guidanceSaved: number;
}

/** Counts over the rows in view, using the same claim rule as the roster badge. */
export function viewCounts(shown: readonly RosterStudent[]): ViewCounts {
  let notClaimed = 0;
  let guidanceSaved = 0;
  for (const row of shown) {
    if (row.provenance === "provisioned" && row.claimState === "unclaimed") notClaimed += 1;
    if (row.guidanceComplete) guidanceSaved += 1;
  }
  return { total: shown.length, notClaimed, claimed: shown.length - notClaimed, guidanceSaved };
}

export const ROSTER_VIEW_DEFINITION: MetricDefinitionText = {
  title: "Students in this view",
  counts:
    "The students the roster lets you see individually, after the filters you have chosen: accounts you created that are not yet claimed, plus claimed or self-signed students who chose to share their progress with you. Claimed or self-signed counts the second group: every visible student whose account is not a school-managed, unclaimed one.",
  notes:
    "This is not your whole cohort: students who signed up with your school code and have not shared are counted only in the totals above. Guidance saved means a direction has been saved for the student; it does not say how far the student got.",
};

/** What a failed batch removal means for the admin. Never echoes server text. */
/**
 * What a completed request means. A server that omits the count (null) leaves
 * the outcome unknown, so it is never reported as "Removed 0".
 */
export function describeRemovalResult(deleted: number | null, requested: number): { message: string; refresh: boolean } {
  if (deleted === null || !Number.isFinite(deleted)) {
    return {
      message:
        "The server did not say how many accounts were removed, so we cannot confirm the outcome. The list has been refreshed; check it before trying again.",
      refresh: true,
    };
  }
  const noun = `student account${deleted === 1 ? "" : "s"}`;
  return {
    message:
      deleted === requested
        ? `Removed ${deleted} ${noun}.`
        : `The server reported ${deleted} ${noun} removed of ${requested} requested. The list has been refreshed; check it.`,
    refresh: true,
  };
}

export function describeBatchRemovalError(error: unknown): { message: string; refresh: boolean } {
  const status = (error as { status?: number } | null)?.status;
  if (status === 404) {
    return {
      message:
        "One or more of the selected accounts no longer exist, so nothing was removed. The list has been refreshed; check it and try again.",
      refresh: true,
    };
  }
  if (status === 409) {
    return {
      message:
        "One or more of the selected accounts were claimed or guided in the meantime, so nothing was removed. The list has been refreshed; check it and try again.",
      refresh: true,
    };
  }
  if (status === 403) {
    return { message: "Your role cannot remove student accounts for this school.", refresh: false };
  }
  // A network or server failure cannot say whether the batch ran, so do not
  // claim either outcome: refresh and let the list show what is left.
  return {
    message:
      "The request did not complete, so we cannot confirm whether any accounts were removed. The list has been refreshed; check it before trying again.",
    refresh: true,
  };
}
