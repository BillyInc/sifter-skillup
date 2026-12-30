/**
 * Saved career plans (`/api/career/plans`), format version 1.
 *
 * A plan holds the person's own words and one catalogue target. There is
 * deliberately no field for a score, match, readiness, deadline or likelihood.
 * Every string here is plain text: render it in a text node, never as HTML.
 */
export type PlanUserType = "graduate" | "professional";
export type PlanKind = "graduate_programme" | "graduate_skills" | "role_growth" | "career_transition";
export type PlanState = "active" | "paused" | "closed";
export type PlanTargetKind = "role" | "domain" | "subgroup";

export interface PlanProgramme {
  jambProgrammeId: string | null;
  name: string;
  schoolId: string | null;
  schoolName: string | null;
}

/** What the person started from, copied when the plan was saved. */
export interface PlanStartingContext {
  userType: PlanUserType;
  /** Written by the server. */
  capturedAt: string | null;
  programme: PlanProgramme | null;
  currentRole: string | null;
  /** What they say they already use. Never merged with `toExplore`. */
  capabilities: string[];
}

export interface PlanTarget {
  kind: PlanTargetKind;
  id: string;
  /** The catalogue's name when saved. Written by the server. */
  label: string | null;
  domainId: string | null;
  /** Required for D078 roles; optional context for any other role. */
  areaId: string | null;
}

export interface CareerPlan {
  schemaVersion: 1;
  kind: PlanKind;
  title: string;
  state: PlanState;
  startingContext: PlanStartingContext;
  target: PlanTarget | null;
  /** What they want to learn. */
  toExplore: string[];
}

export type PlanChanges = Partial<
  Pick<CareerPlan, "title" | "state" | "startingContext" | "target" | "toExplore">
>;

/**
 * - available: found and visible; `currentLabel` is set when it was renamed.
 * - unavailable: no longer in the catalogue. Keep the saved name, do not link.
 * - unknown: the check failed. Never describe the target as removed.
 * - none: no target chosen yet.
 */
export type PlanTargetStatus = "available" | "unavailable" | "unknown" | "none";

export interface SavedPlan {
  readable: true;
  id: string;
  revision: number;
  createdAt: string | null;
  updatedAt: string | null;
  plan: CareerPlan;
  targetStatus: { status: PlanTargetStatus; currentLabel: string | null };
}

/** A stored plan this app cannot show. It can still be deleted. */
export interface UnreadablePlan {
  readable: false;
  id: string;
  /** newer_version: updating the app will open it. damaged: it will not. */
  reason: "damaged" | "newer_version";
}

export type PlanEntry = SavedPlan | UnreadablePlan;
