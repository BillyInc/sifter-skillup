/** Saved plans: what the My plans screens show, as plain values (no UI, no network). */
import type { Router } from "expo-router";
import type { CareerPlan, PlanStartingContext, PlanTarget, SavedPlan } from "../types/careerPlan";
import { domainIdFromRoleKey } from "./backFallback";
import { formatCareerLabel } from "./careerLabels";
import { D078_AREA_NAMES } from "./d078AreaNames";
import { exploreNav } from "./exploreNav";
import { PLAN_STATE_LABEL, planUuid } from "./planModel";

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
    ...(currentRole ? [{ label: "Current job", value: currentRole }] : []),
    ...(capabilities.length ? [{ label: LIST_LABEL.capabilities, value: listed(capabilities) }] : []),
  ];
}

export const NO_TARGET = "No target yet";

const sameTarget = (a: PlanTarget | null, b: PlanTarget | null) =>
  a?.kind === b?.kind && a?.id === b?.id && (a?.areaId ?? null) === (b?.areaId ?? null);

const KIND_NAME: Record<PlanTarget["kind"], string> = { domain: "field", subgroup: "specialisation", role: "job" };
const fieldOf = (target: PlanTarget) =>
  target.kind === "domain" ? target.id : target.kind === "role" ? domainIdFromRoleKey(target.id) ?? target.domainId : target.domainId;
/** A plan holds an area's id and not its name, so most areas cannot be named here. */
const areaOf = ({ areaId }: PlanTarget) => {
  if (!areaId) return "no specialisation chosen";
  const name = D078_AREA_NAMES.get(areaId);
  return name ? `in ${name}` : "in a specialisation of this field";
};

/**
 * The two targets in words. Two different targets can have one name, such as a
 * role that is in two areas: then each also says what sets it apart.
 */
function targetTexts(yours: PlanTarget | null, saved: PlanTarget | null): [string, string] {
  const name = (target: PlanTarget | null) => target?.label ?? (target ? "Saved target" : NO_TARGET);
  // The catalogue may word the same target differently from the page it was chosen on.
  if (sameTarget(yours, saved)) return [name(saved), name(saved)];
  const names: [string, string] = [name(yours), name(saved)];
  if (!yours || !saved || formatCareerLabel(names[0]) !== formatCareerLabel(names[1])) return names;
  const add = (mine: string, theirs?: string): [string, string] => [`${names[0]} (${mine})`, theirs ? `${names[1]} (${theirs})` : names[1]];
  if (yours.kind !== saved.kind) return add(KIND_NAME[yours.kind], KIND_NAME[saved.kind]);
  if (fieldOf(yours) !== fieldOf(saved)) return add("in a different field");
  if (yours.kind !== "role" || yours.id !== saved.id) return add(`a different ${KIND_NAME[yours.kind]}`);
  const areas = [areaOf(yours), areaOf(saved)];
  return areas[0] === areas[1] ? add("in a different specialisation") : add(areas[0], areas[1]);
}

export interface VersionRow {
  label: string;
  yours: string;
  saved: string;
}

/** Where two versions of one plan differ, for the person to choose between. */
export function versionRows(yours: CareerPlan, saved: CareerPlan): VersionRow[] {
  const [yourTarget, savedTarget] = targetTexts(yours.target, saved.target);
  const values = (plan: CareerPlan, target: string): [string, string][] => [
    ["Title", plan.title],
    ["Status", PLAN_STATE_LABEL[plan.state]],
    ["Programme", plan.startingContext.programme?.name ?? "None"],
    ["School", plan.startingContext.programme?.schoolName ?? "None"],
    ["Current job", plan.startingContext.currentRole ?? "None"],
    ["Target", target],
    [LIST_LABEL.capabilities, listed(plan.startingContext.capabilities)],
    [LIST_LABEL.toExplore, listed(plan.toExplore)],
  ];
  const theirs = values(saved, savedTarget);
  return values(yours, yourTarget)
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

// ─── A target from the page or list it was chosen on ─────────────

export function fieldTarget(id: string, label: string): PlanTarget {
  return { kind: "domain", id, label, domainId: id, areaId: null };
}

/** Old links hold the D078 graph's own name for an area. */
const d078Area = (id: string) => id.replace(/^area:d078-/, "D078:");

export function areaTarget(domainId: string, id: string, label: string): PlanTarget {
  return { kind: "subgroup", id: domainId === "D078" ? d078Area(id) : id, label, domainId, areaId: null };
}

/**
 * A D078 role is only reviewed inside an area, so it always takes the one it
 * was opened from; without it there is no target to save. Any other role takes
 * its own area, never one that only came from the page's address.
 */
export function roleTarget(
  role: { key: string; name: string; subgroupId?: string | null },
  openedFromArea?: string | null,
): PlanTarget | null {
  const isD078 = role.key.startsWith("D078|");
  if (isD078 && !openedFromArea) return null;
  const areaId = isD078 ? d078Area(openedFromArea as string) : openedFromArea && openedFromArea === role.subgroupId ? planUuid(role.subgroupId) : null;
  return { kind: "role", id: role.key, label: role.name, domainId: domainIdFromRoleKey(role.key), areaId };
}
