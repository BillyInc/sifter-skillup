import type { ProvisionDraft } from "../types/institution";

export type ProvisioningMode = "school" | "jamb";
export type StudentsTab = "add" | "roster";

/** The only values `/admin/students` honours for ?tab and ?mode. */
export const STUDENTS_TABS: readonly StudentsTab[] = ["add", "roster"];
export const STUDENTS_MODES: readonly ProvisioningMode[] = ["school", "jamb"];

function single(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

/**
 * Route-local, allow-listed read of the students route params. Anything else
 * (unknown values, repeated params beyond the first, other keys) is ignored
 * and falls back to the default, so no arbitrary param reaches the screen.
 */
export function parseStudentsRouteParams(params: { tab?: string | string[]; mode?: string | string[] }): {
  tab: StudentsTab;
  mode: ProvisioningMode;
  hasMode: boolean;
} {
  const tab = single(params.tab);
  const mode = single(params.mode);
  const validMode = STUDENTS_MODES.find((m) => m === mode);
  return {
    tab: STUDENTS_TABS.find((t) => t === tab) ?? "add",
    mode: validMode ?? "school",
    hasMode: validMode !== undefined,
  };
}

/** The saved organisation type is authoritative; route hints are only fallback. */
export function provisioningModeFor(
  organizationType: string | null | undefined,
  routeMode: ProvisioningMode,
): ProvisioningMode {
  if (organizationType === "secondary_school") return "school";
  if (organizationType === "tutorial_centre" || organizationType === "jamb_cafe") return "jamb";
  return routeMode;
}

const LOCAL_DRAFT_PREFIX = "local-draft-";

/** A row typed on this device that the server has no draft for yet. */
export const isLocalDraftId = (id: string) => id.startsWith(LOCAL_DRAFT_PREFIX);
export const newLocalDraftId = () => `${LOCAL_DRAFT_PREFIX}${Date.now()}-${Math.random().toString(36).slice(2)}`;

type TickRow = { id: string; fullName?: string | null };
const isNamed = (draft: TickRow) => Boolean(draft.fullName?.trim());

/**
 * Is this row's box ticked? What the person chose always stands. Until then a
 * row typed by hand is ticked once it has a name; a row read from a document
 * waits for someone to check it.
 */
export function isDraftTicked(draft: TickRow, selected: Record<string, boolean>): boolean {
  return selected[draft.id] ?? (isLocalDraftId(draft.id) && isNamed(draft));
}

/**
 * The rows that Create makes accounts for: ticked, named, and still in the
 * list. A single named row has no box, so it is always the choice.
 */
export function selectedProvisioningDraftIds<T extends TickRow>(
  drafts: T[],
  selected: Record<string, boolean>,
): string[] {
  const boxes = provisioningDraftsNeedTicks(drafts);
  return drafts
    .filter((draft) => isNamed(draft) && (!boxes || isDraftTicked(draft, selected)))
    .map((draft) => draft.id);
}

export function provisioningDraftsNeedTicks(drafts: unknown[]) {
  return drafts.length > 1;
}

/** Records on each row what is about to be sent, in case the reply is lost. */
export function markSent(drafts: ProvisionDraft[], ids: ReadonlySet<string>): ProvisionDraft[] {
  return drafts.map((draft) => (ids.has(draft.id)
    ? { ...draft, sentAs: { name: (draft.fullName ?? "").trim(), studentType: draft.studentType ?? null } }
    : draft));
}

export function clearSent(drafts: ProvisionDraft[], ids: ReadonlySet<string>): ProvisionDraft[] {
  return drafts.map((draft) => {
    if (!ids.has(draft.id) || !draft.sentAs) return draft;
    const { sentAs: _sentAs, ...rest } = draft;
    return rest;
  });
}

/**
 * Pairs rows whose sending had no answer with the drafts the server turns out
 * to hold, one to one, so that trying again does not stage a student twice.
 * Returns the local id -> server draft pairs.
 */
export function matchSentDrafts(drafts: ProvisionDraft[], onServer: ProvisionDraft[]): Map<string, ProvisionDraft> {
  const known = new Set(drafts.map((draft) => draft.id));
  const free = onServer.filter((draft) => !known.has(draft.id));
  const pairs = new Map<string, ProvisionDraft>();
  for (const draft of drafts) {
    const sent = draft.sentAs;
    if (!isLocalDraftId(draft.id) || !sent) continue;
    // A draft can come back without its class; the name then decides.
    const at = free.findIndex((candidate) =>
      (candidate.fullName ?? "").trim() === sent.name
      && (!candidate.studentType || !sent.studentType || candidate.studentType === sent.studentType));
    if (at >= 0) pairs.set(draft.id, free.splice(at, 1)[0]);
  }
  return pairs;
}

/** Puts the server's ids on paired rows. What was typed since stays. */
export function adoptSentDrafts(drafts: ProvisionDraft[], pairs: ReadonlyMap<string, Pick<ProvisionDraft, "id">>): ProvisionDraft[] {
  return drafts.map((draft) => {
    const pair = pairs.get(draft.id);
    if (!pair) return draft;
    const { sentAs: _sentAs, ...rest } = draft;
    return { ...rest, id: pair.id };
  });
}

/** Moves the ticks of rows that changed id. A row that was sent had been ticked. */
export function moveTicks(selected: Record<string, boolean>, ids: Iterable<[string, string]>): Record<string, boolean> {
  const next = { ...selected };
  for (const [from, to] of ids) {
    next[to] = next[from] ?? true;
    delete next[from];
  }
  return next;
}
