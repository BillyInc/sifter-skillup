/** Saved plans: what the My plans screens show, as plain values (no UI, no network). */
import type { Router } from "expo-router";
import type { CareerPlan, PlanStartingContext, SavedPlan } from "../types/careerPlan";
import { exploreNav } from "./exploreNav";
import { PLAN_STATE_LABEL } from "./planModel";

type Nav = Pick<Router, "push" | "replace" | "back">;

/** "22 Dec 2026" in the reader's own format, or null when there is no usable date. */
export function planDate(iso: string | null, withTime = false): string | null {
  const at = iso ? new Date(iso) : null;
  if (!at || Number.isNaN(at.getTime())) return null;
  return at.toLocaleString(undefined, {
    day: "numeric",
    month: "short",
    year: "numeric",
    ...(withTime ? { hour: "numeric", minute: "2-digit" } : {}),
  });
}

export const LIST_LABEL = { capabilities: "What I already use", toExplore: "What I want to explore" } as const;

const listed = (items: readonly string[]) => items.join(", ") || "Nothing added";

/** The starting details as label and value lines. Only what is there. */
export function contextLines(context: PlanStartingContext): { label: string; value: string }[] {
  const { programme, currentRole, capabilities } = context;
  return [
    ...(programme ? [{ label: "Programme", value: programme.name }] : []),
    ...(programme?.schoolName ? [{ label: "School", value: programme.schoolName }] : []),
    ...(currentRole ? [{ label: "Current role", value: currentRole }] : []),
    ...(capabilities.length ? [{ label: LIST_LABEL.capabilities, value: listed(capabilities) }] : []),
  ];
}

export interface VersionRow {
  label: string;
  yours: string;
  saved: string;
}

/** Where two versions of one plan differ, for the person to choose between. */
export function versionRows(yours: CareerPlan, saved: CareerPlan): VersionRow[] {
  const values = (plan: CareerPlan): [string, string][] => [
    ["Title", plan.title],
    ["Status", PLAN_STATE_LABEL[plan.state]],
    ["Programme", plan.startingContext.programme?.name ?? "None"],
    ["School", plan.startingContext.programme?.schoolName ?? "None"],
    ["Current role", plan.startingContext.currentRole ?? "None"],
    [LIST_LABEL.capabilities, listed(plan.startingContext.capabilities)],
    [LIST_LABEL.toExplore, listed(plan.toExplore)],
  ];
  const theirs = values(saved);
  return values(yours)
    .map(([label, value], i) => ({ label, yours: value, saved: theirs[i][1] }))
    .filter((row) => row.yours !== row.saved);
}

/**
 * How to open a plan's target, or null when it must not be a link: only a
 * target the server has just found and shown to students is one. A role name
 * can hold "/", "?" or "#", so ids are encoded here.
 */
export function openTarget(entry: SavedPlan, router: Nav): (() => void) | null {
  const target = entry.plan.target;
  if (!target || entry.targetStatus.status !== "available") return null;
  const id = encodeURIComponent(target.id);
  if (target.kind === "role") {
    const context = { domainId: target.domainId ?? undefined, areaId: target.areaId ?? undefined };
    return () => exploreNav.role(router, id, context);
  }
  if (target.kind === "domain") return () => exploreNav.domain(router, id);
  const domainId = target.domainId;
  return domainId
    ? () => exploreNav.subgroup(router, domainId, target.id)
    : () => exploreNav.subgroupDirect(router, target.id);
}

/** An area can get a new id when the catalogue is rebuilt; its field stays put. */
export function openParentField(entry: SavedPlan, router: Nav): (() => void) | null {
  const target = entry.plan.target;
  if (target?.kind !== "subgroup" || !target.domainId || entry.targetStatus.status !== "unavailable") return null;
  const id = encodeURIComponent(target.domainId);
  return () => exploreNav.domain(router, id);
}
