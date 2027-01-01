/**
 * Saved career plans: pure rules (no storage, no network).
 *
 * `cleanPlan` mirrors backend/career_plans.py so a person sees a problem before
 * pressing Save. The server's answer is still the one that counts. Both are run
 * against backend/tests/fixtures/career_plan_cases.json, so they cannot drift.
 */
import type {
  CareerPlan,
  PlanChanges,
  PlanEntry,
  PlanKind,
  PlanProgramme,
  PlanStartingContext,
  PlanState,
  PlanTarget,
  PlanTargetKind,
  PlanTargetStatus,
  PlanUserType,
  SavedPlan,
} from "../types/careerPlan";
import type { StartingPointProfile } from "../types/onboarding";
import { graduateProgramme } from "./graduateHome";
import { looksLikeProfessionalContactDetail } from "./professionalStack";
import type { ProfessionalStack } from "./professionalStack";

export const PLAN_SCHEMA_VERSION = 1;
export const MAX_PLANS = 20;
export const MAX_PLAN_TITLE = 80;
export const MAX_PLAN_ROLE = 60;
export const MAX_PLAN_ITEMS = 12;
export const MAX_PLAN_ITEM = 40;
const MAX_NAME = 200;
const MAX_TARGET_ID = 200;

export const PLAN_KIND_USER_TYPE: Record<PlanKind, PlanUserType> = {
  graduate_programme: "graduate",
  graduate_skills: "graduate",
  role_growth: "professional",
  career_transition: "professional",
};

export const PLAN_KIND_LABEL: Record<PlanKind, string> = {
  graduate_programme: "Start from my programme",
  graduate_skills: "Start from my skills",
  role_growth: "Grow in my current job",
  career_transition: "Explore a transition",
};

export const PLAN_STATE_LABEL: Record<PlanState, string> = {
  active: "Active",
  paused: "Paused",
  closed: "Closed",
};

/** Shown on every plan. */
export const PLAN_NOTE = "This is your own plan. It does not promise a job, promotion or pay.";

export const PLAN_TARGET_NOTE: Record<Exclude<PlanTargetStatus, "available">, string> = {
  unavailable: "This is no longer in the catalogue.",
  unknown: "We could not check this target.",
  none: "Choose a target",
};

export const PLAN_UNREADABLE_NOTE = {
  newer_version: "Update the app to open this plan.",
  damaged: "This plan cannot be read. You can delete it.",
} as const;

/** On the website, where a newer version arrives by reloading. */
export const PLAN_NEWER_WEB_NOTE = "Reload the page to open this plan.";

/** True whether the person's details changed or they edited the plan's own list. */
export const PLAN_CONTEXT_CHANGED_NOTE = "Your current details are different from the ones in this plan.";

// ─── Text ────────────────────────────────────────────────────────

/** Python's `\s`, which differs from JavaScript's at the edges. */
const SPACE = /[\t-\r\x1c-\x20\x85\xa0\u1680\u2000-\u200a\u2028\u2029\u202f\u205f\u3000]+/g;

const normalise = (text: string) => text.normalize("NFKC").replace(SPACE, " ").trim();
/** Close to Python's casefold ("ß" and "SS" are the same word). */
const fold = (text: string) => text.toUpperCase().toLowerCase();
const length = (text: string) => [...text].length;
const hasControl = (text: string) => /\p{C}/u.test(text);

/**
 * The one contact rule for plans. It must equal the rule `_text` uses in
 * backend/career_plans.py, the professional rule: it allows tool names such as
 * "ASP.NET". Plans belong to graduates and professionals only.
 */
const looksLikePlanContactDetail = looksLikeProfessionalContactDetail;

export type PlanProblem =
  | "empty"
  | "too_long"
  | "contact"
  | "characters"
  | "too_many"
  | "in_both_lists"
  | "start_missing"
  | "area_missing"
  | "unsupported"
  | "newer_version";

export type PlanField = "title" | "currentRole" | "capabilities" | "toExplore" | "programme" | "target" | "plan";

class Refused extends Error {
  constructor(readonly problem: PlanProblem, readonly field: PlanField) {
    super(problem);
  }
}

const refuse = (problem: PlanProblem, field: PlanField = "plan"): never => {
  throw new Refused(problem, field);
};

function text(raw: unknown, field: PlanField, limit: number, contact: boolean): string {
  if (typeof raw !== "string") return refuse("unsupported", field);
  const value = normalise(raw);
  if (!value) return refuse("empty", field);
  if (length(value) > limit) return refuse("too_long", field);
  if (hasControl(value)) return refuse("characters", field);
  if (contact && looksLikePlanContactDetail(value)) return refuse("contact", field);
  return value;
}

function items(raw: unknown, field: PlanField, contact: boolean): string[] {
  if (!Array.isArray(raw)) return refuse("unsupported", field);
  const seen = new Map<string, string>();
  for (const value of raw) {
    const item = text(value, field, MAX_PLAN_ITEM, contact);
    if (!seen.has(fold(item))) seen.set(fold(item), item);
    if (seen.size > MAX_PLAN_ITEMS) refuse("too_many", field);
  }
  return [...seen.values()];
}

type Raw = Record<string, unknown>;
const isRaw = (value: unknown): value is Raw =>
  typeof value === "object" && value !== null && !Array.isArray(value);

function object(raw: unknown, field: PlanField, allowed: readonly string[]): Raw {
  if (!isRaw(raw) || Object.keys(raw).some((key) => !allowed.includes(key))) return refuse("unsupported", field);
  return raw;
}

function choice<T extends string>(raw: unknown, allowed: readonly T[], field: PlanField = "plan"): T {
  return allowed.includes(raw as T) ? (raw as T) : refuse("unsupported", field);
}

const UUID = /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i;

export const planUuid = (value: unknown): string | null =>
  typeof value === "string" && UUID.test(value) ? value.toLowerCase() : null;

const optionalUuid = (raw: unknown, field: PlanField): string | null =>
  raw == null ? null : planUuid(raw) ?? refuse("unsupported", field);

// ─── Plan ────────────────────────────────────────────────────────

function context(raw: unknown, contact: boolean): PlanStartingContext {
  const value = object(raw, "plan", ["userType", "capturedAt", "programme", "currentRole", "capabilities"]);
  const userType = choice(value.userType, ["graduate", "professional"] as const);
  let programme: PlanProgramme | null = null;
  if (value.programme != null) {
    const p = object(value.programme, "programme", ["jambProgrammeId", "name", "schoolId", "schoolName"]);
    programme = {
      jambProgrammeId: optionalUuid(p.jambProgrammeId, "programme"),
      name: text(p.name, "programme", MAX_NAME, contact),
      schoolId: optionalUuid(p.schoolId, "programme"),
      schoolName: p.schoolName == null ? null : text(p.schoolName, "programme", MAX_NAME, contact),
    };
  }
  if (value.currentRole != null && userType !== "professional") refuse("unsupported", "currentRole");
  return {
    userType,
    capturedAt: value.capturedAt == null ? null : text(value.capturedAt, "plan", 40, false),
    programme,
    currentRole: value.currentRole == null ? null : text(value.currentRole, "currentRole", MAX_PLAN_ROLE, contact),
    capabilities: items(value.capabilities === undefined ? [] : value.capabilities, "capabilities", contact),
  };
}

function targetOf(raw: unknown): PlanTarget | null {
  if (raw == null) return null;
  const value = object(raw, "target", ["kind", "id", "label", "domainId", "areaId"]);
  const kind = choice(value.kind, ["role", "domain", "subgroup"] as const, "target");
  const ident = (id: unknown): string | null => {
    if (id == null) return null;
    if (typeof id !== "string" || !id || id !== id.trim() || length(id) > MAX_TARGET_ID || hasControl(id)) {
      return refuse("unsupported", "target");
    }
    return id;
  };
  const target: PlanTarget = {
    kind,
    id: ident(value.id) ?? refuse("unsupported", "target"),
    label: value.label == null ? null : text(value.label, "target", MAX_NAME, false),
    domainId: ident(value.domainId),
    areaId: ident(value.areaId),
  };
  if (kind !== "role" && target.areaId) refuse("unsupported", "target");
  if (kind === "role") {
    if (!target.id.startsWith("D078|")) target.areaId = optionalUuid(target.areaId, "target");
    else if (!target.areaId) refuse("area_missing", "target");
  }
  if (kind === "domain" && target.domainId && target.domainId !== target.id) refuse("unsupported", "target");
  return target;
}

export type PlanResult =
  | { ok: true; plan: CareerPlan }
  | { ok: false; problem: PlanProblem; field: PlanField };

/**
 * The plan in its one saved shape, or what to correct. Nothing is dropped
 * silently. `contact: false` is for plans read back, so that a later change to
 * the contact rule cannot make a saved plan unreadable.
 */
export function cleanPlan(raw: unknown, { contact = true }: { contact?: boolean } = {}): PlanResult {
  try {
    const version = isRaw(raw) ? raw.schemaVersion : undefined;
    if (typeof version === "number" && Number.isInteger(version) && version > PLAN_SCHEMA_VERSION) refuse("newer_version");
    if (version !== PLAN_SCHEMA_VERSION) refuse("unsupported");
    const value = object(raw, "plan", ["schemaVersion", "kind", "title", "state", "startingContext", "target", "toExplore"]);
    const kind = choice(value.kind, Object.keys(PLAN_KIND_USER_TYPE) as PlanKind[]);
    const plan: CareerPlan = {
      schemaVersion: 1,
      kind,
      title: text(value.title, "title", MAX_PLAN_TITLE, contact),
      state: value.state === undefined ? "active" : choice(value.state, ["active", "paused", "closed"] as const),
      startingContext: context(value.startingContext, contact),
      target: targetOf(value.target),
      toExplore: items(value.toExplore === undefined ? [] : value.toExplore, "toExplore", contact),
    };
    const start = plan.startingContext;
    if (start.userType !== PLAN_KIND_USER_TYPE[kind]) refuse("unsupported");
    if (kind === "graduate_programme" && !start.programme) refuse("start_missing", "programme");
    if (kind === "graduate_skills" && !start.capabilities.length) refuse("start_missing", "capabilities");
    if (kind === "role_growth" && !start.currentRole) refuse("start_missing", "currentRole");
    if (kind === "career_transition" && !start.currentRole && !start.capabilities.length) {
      refuse("start_missing", "currentRole");
    }
    const have = new Set(start.capabilities.map(fold));
    if (plan.toExplore.some((item) => have.has(fold(item)))) refuse("in_both_lists", "toExplore");
    return { ok: true, plan };
  } catch (cause) {
    if (cause instanceof Refused) return { ok: false, problem: cause.problem, field: cause.field };
    throw cause;
  }
}

const FIELD_LABEL: Record<PlanField, string> = {
  title: "The title",
  currentRole: "Your current job",
  capabilities: "What you already use",
  toExplore: "What you want to explore",
  programme: "Your programme",
  target: "The target",
  plan: "This plan",
};

/** Plain wording for a problem. It never repeats what the person typed. */
export function planProblemMessage(problem: PlanProblem, field: PlanField): string {
  const name = FIELD_LABEL[field];
  switch (problem) {
    case "empty":
      return `${name} cannot be empty.`;
    case "too_long": {
      const limit = { title: MAX_PLAN_TITLE, currentRole: MAX_PLAN_ROLE, capabilities: MAX_PLAN_ITEM, toExplore: MAX_PLAN_ITEM }[
        field as "title"
      ];
      if (!limit) return `${name} is too long. Shorten some of the text.`;
      return field === "capabilities" || field === "toExplore"
        ? `${name}: each item can be up to ${limit} characters.`
        : `${name} can be up to ${limit} characters.`;
    }
    case "contact":
      return `${name} cannot include phone numbers, email addresses or links.`;
    case "characters":
      return `${name} has characters we cannot use.`;
    case "too_many":
      return `${name} can have up to ${MAX_PLAN_ITEMS} items.`;
    case "in_both_lists":
      return "An item cannot be both something you use and something to explore.";
    case "start_missing":
      if (field === "programme") return "Add the programme this plan starts from.";
      if (field === "capabilities") return "Add at least one skill this plan starts from.";
      return "Add your current job, or at least one skill if you are exploring a transition.";
    case "area_missing":
      return "Choose a connected specialisation for this job.";
    case "newer_version":
      return PLAN_UNREADABLE_NOTE.newer_version;
    default:
      return `${name} has something we cannot save. Check it and try again.`;
  }
}

const withoutServerFields = (plan: CareerPlan) => ({
  ...plan,
  startingContext: { ...plan.startingContext, capturedAt: null },
  target: plan.target && { ...plan.target, label: null },
});

/** Equal apart from what the server writes (snapshot date and target name). */
export function samePlanContent(a: CareerPlan, b: CareerPlan): boolean {
  // Both sides come from cleanPlan, which always builds keys in one order.
  return JSON.stringify(withoutServerFields(a)) === JSON.stringify(withoutServerFields(b));
}

/** `plan` with an edit applied and checked as a whole. An undefined field is not an edit. */
export function applyPlanChanges(plan: CareerPlan, changes: PlanChanges): PlanResult {
  const edits = Object.fromEntries(Object.entries(changes).filter(([, value]) => value !== undefined));
  return cleanPlan({ ...plan, ...edits });
}

// ─── The two lists while they are being typed ────────────────────

export type ListField = "capabilities" | "toExplore";
export type PlanLists = Record<ListField, string[]>;

/** `lists` with `text` added to one of them, or the reason it cannot be. */
function withItem(lists: PlanLists, field: ListField, text: string): { lists: PlanLists } | { problem: string } {
  const wanted = { ...lists, [field]: [...lists[field], text] };
  // Valid apart from the lists, so any problem found is about them.
  const checked = newPlan({
    kind: "career_transition",
    title: "-",
    startingContext: { userType: "professional", capturedAt: null, programme: null, currentRole: "-", capabilities: wanted.capabilities },
    toExplore: wanted.toExplore,
  });
  if (!checked.ok) {
    return checked.field === field || checked.problem === "in_both_lists"
      ? { problem: planProblemMessage(checked.problem, checked.field) }
      : { lists: { ...lists, [field]: [...lists[field], text.trim()] } }; // the other list is wrong: Save says what
  }
  const cleaned = field === "capabilities" ? checked.plan.startingContext.capabilities : checked.plan.toExplore;
  return cleaned.length === lists[field].length ? { problem: "That is already in the list." } : { lists: { ...lists, [field]: cleaned } };
}

/**
 * Add what is typed in the given "new item" boxes. Text that cannot be added
 * stays in its box, with the reason.
 */
export function addTypedItems(lists: PlanLists, typed: Record<ListField, string>, fields: readonly ListField[]) {
  const out = { lists, typed: { ...typed }, problems: {} as Partial<Record<ListField, string>> };
  for (const field of fields) {
    if (!typed[field].trim()) continue;
    const result = withItem(out.lists, field, typed[field]);
    if ("problem" in result) out.problems[field] = result.problem;
    else {
      out.lists = result.lists;
      out.typed[field] = "";
    }
  }
  return out;
}

// ─── Reading what the server sent ────────────────────────────────

/** One row of the list, or null when it has no usable id. Never throws. */
export function readPlanEntry(raw: unknown): PlanEntry | null {
  const row = isRaw(raw) ? raw : {};
  if (typeof row.id !== "string" || !row.id) return null;
  const id = row.id;
  if (row.unreadable) {
    return { readable: false, id, reason: row.reason === "newer_version" ? "newer_version" : "damaged" };
  }
  const result = cleanPlan(row.plan, { contact: false });
  const revision = row.revision;
  if (!result.ok || typeof revision !== "number" || !Number.isInteger(revision) || revision < 1) {
    return { readable: false, id, reason: !result.ok && result.problem === "newer_version" ? "newer_version" : "damaged" };
  }
  const found = isRaw(row.targetStatus) ? row.targetStatus : {};
  const known: readonly unknown[] = ["available", "unavailable"];
  const status: PlanTargetStatus = !result.plan.target
    ? "none"
    : known.includes(found.status) ? (found.status as PlanTargetStatus) : "unknown";
  return {
    readable: true,
    id,
    revision,
    createdAt: typeof row.createdAt === "string" ? row.createdAt : null,
    updatedAt: typeof row.updatedAt === "string" ? row.updatedAt : null,
    plan: result.plan,
    targetStatus: { status, currentLabel: typeof found.currentLabel === "string" ? found.currentLabel : null },
  };
}

export interface PlanGroups {
  active: SavedPlan[];
  paused: SavedPlan[];
  closed: SavedPlan[];
  unreadable: Extract<PlanEntry, { readable: false }>[];
}

/** Grouped for display. The server's order (newest change first) is kept. */
export function groupPlans(entries: readonly PlanEntry[]): PlanGroups {
  const groups: PlanGroups = { active: [], paused: [], closed: [], unreadable: [] };
  for (const entry of entries) {
    if (entry.readable) groups[entry.plan.state].push(entry);
    else groups.unreadable.push(entry);
  }
  return groups;
}

// ─── Building a plan ─────────────────────────────────────────────

/** Who may save a plan, from the saved starting point. */
export function planUserType(profile: Pick<StartingPointProfile, "userType"> | null | undefined): PlanUserType | null {
  return profile?.userType === "graduate" || profile?.userType === "professional" ? profile.userType : null;
}

const FORMER_TYPES: readonly unknown[] = ["senior_secondary", "ss3_secondary", "jamb", "student", "skilled_worker"];

/**
 * A type that cannot save plans but may have some from before it changed. Never
 * JS1-JS3, and never a type this app does not know.
 */
export function mayHaveFormerPlans(profile: Pick<StartingPointProfile, "userType"> | null | undefined): boolean {
  return FORMER_TYPES.includes(profile?.userType);
}

/** The completed programme exactly as the graduate saved it. */
export function graduateContext(
  profile: StartingPointProfile | null | undefined,
  capabilities: readonly string[] = [],
): PlanStartingContext {
  const { programme, university } = graduateProgramme(profile);
  return {
    userType: "graduate",
    capturedAt: null,
    programme: programme
      ? {
          jambProgrammeId: planUuid(profile?.intendedJambProgrammeId),
          name: programme,
          schoolId: planUuid(profile?.preferredSchoolId),
          schoolName: university,
        }
      : null,
    currentRole: null,
    capabilities: [...capabilities],
  };
}

/** The part of the device-only stack the person agreed to copy. */
export function professionalContext(stack: ProfessionalStack | null | undefined): PlanStartingContext {
  return {
    userType: "professional",
    capturedAt: null,
    programme: null,
    currentRole: stack?.role ?? null,
    capabilities: [...(stack?.items ?? [])],
  };
}

export function newPlan(input: {
  kind: PlanKind;
  title: string;
  startingContext: PlanStartingContext;
  target?: { kind: PlanTargetKind; id: string; label?: string | null; domainId?: string | null; areaId?: string | null } | null;
  toExplore?: readonly string[];
}): PlanResult {
  return cleanPlan({
    schemaVersion: PLAN_SCHEMA_VERSION,
    kind: input.kind,
    title: input.title,
    state: "active",
    startingContext: input.startingContext,
    target: input.target ?? null,
    toExplore: [...(input.toExplore ?? [])],
  });
}

// ─── Has the starting point changed? ─────────────────────────────

export type ContextDifference = { field: "programme" | "school" | "currentRole" | "capabilities"; saved: string; current: string | null };

const sameName = (a: string | null, b: string | null) => fold(normalise(a ?? "")) === fold(normalise(b ?? ""));

/**
 * What differs between the saved snapshot and today's details; empty means
 * nothing to report. Only a saved detail that has since changed or gone counts.
 * Something the plan never held is not a change: the person may have removed it
 * from the save form on purpose. `today` null means today's details are not
 * known (for example no stack on this device), so no difference is claimed.
 */
export function contextDifferences(saved: PlanStartingContext, today: PlanStartingContext | null): ContextDifference[] {
  if (!today || today.userType !== saved.userType) return [];
  const out: ContextDifference[] = [];
  const was = saved.programme;
  const now = today.programme;
  if (was) {
    const sameProgramme = was.jambProgrammeId && now?.jambProgrammeId
      ? was.jambProgrammeId === now.jambProgrammeId
      : sameName(was.name, now?.name ?? null);
    if (!sameProgramme) out.push({ field: "programme", saved: was.name, current: now?.name ?? null });
    const sameSchool = was.schoolId && now?.schoolId ? was.schoolId === now.schoolId : sameName(was.schoolName, now?.schoolName ?? null);
    if (was.schoolName && !sameSchool) out.push({ field: "school", saved: was.schoolName, current: now?.schoolName ?? null });
  }
  if (saved.userType === "professional") {
    if (saved.currentRole && !sameName(saved.currentRole, today.currentRole)) {
      out.push({ field: "currentRole", saved: saved.currentRole, current: today.currentRole });
    }
    const have = new Set(today.capabilities.map((item) => fold(normalise(item))));
    if (saved.capabilities.some((item) => !have.has(fold(normalise(item))))) {
      out.push({ field: "capabilities", saved: saved.capabilities.join(", "), current: today.capabilities.join(", ") || null });
    }
  }
  return out;
}
