/**
 * careerData — the single read API every career-intelligence screen calls.
 *
 * Phase 1 ships the CONTRACT and the SEAM, not the data. Every method returns a
 * `coming_soon` (or `locked`) {@link DataState} envelope so screens render their
 * graceful states. When the FastAPI routes + Supabase data land, only the bodies
 * of these methods change (swap the stub for a `request(...)` call) — screens,
 * which consume `DataState<T>`, do not change at all.
 *
 * Strategy reminder: University + NCE come online first; everything else stays
 * `coming_soon`. No mock rows are returned here by design.
 */
import { startingPointBody } from "./professionalStack";
import { withPlainProgrammeNames } from "./programmeName";
import { isUnreachable } from "./networkFailure";
import { HELD_ON_DEVICE, REMOVED_ON_DEVICE, SAVED_ON_DEVICE } from "./heldOnDevice";
import {
  type DataState,
  type Programme,
  type ProgrammeCurriculumContract,
  type Domain,
  type Role,
  type Opportunity,
  type OpportunityFilter,
  type Organisation,
  type Scholarship,
  type ApplicationWindow,
  type SavedItem,
  type Note,
  type NoteEntityType,
  type Subscription,
  type ProgrammeSearchResult,
  type SavedEntityType,
  type SubscriptionTarget,
  type ElitePathwaySummary,
  type ElitePathway,
  type EliteReadinessQuestion,
  type BridgePlan,
  type PhdRoute,
  type CareerChangerPath,
  type QualificationUpgrade,
  type Chartership,
  type AdmissionInsight,
  type DomainV2,
  type DomainStudentOrientation,
  type DomainRoleV2,
  type CareerSearchResult,
  type SearchIntent,
  type SkillDiscoveryResult,
  type JambDomainResult,
  type PivotResult,
  type DomainMatchType,
  type NationalJambFloor,
  type ProgrammeSchoolCutoff,
  type SchoolAggregateFormula,
  type CourseCompetitiveness,
  type AdmissionSnapshotVersion,
  comingSoon,
  error,
  locked,
  pending,
  type MappingFeedback,
  type FeedbackType,
} from "../types/career";
import { API_READ_TIMEOUT_MS, request } from "./api";
import { ApiError } from "./errors";
import {
  beginGuidanceRead,
  beginWrite,
  cancelQueuedSave,
  careerAccount,
  flushQueue,
  flushUntilSettled,
  getCached,
  getCachedStale,
  isCurrentAccount,
  keepGuidanceRead,
  lastKnownGuidance,
  mergeVersions,
  newWriteId,
  newestVersions,
  queueGuidancePath,
  queueNote,
  queueWrite,
  queuedNote,
  readNote,
  rememberNoteSave,
  rememberReadNotes,
  sameNoteAgain,
  savesChanged,
  dropNotes,
  dropRefusedWrite,
  isLatestNote,
  sendAs,
  sendInOrder,
  setCached,
  settleGuidancePath,
  settleSavedItem,
  takeTurn,
  type CareerAccount,
  waitingGuidancePath,
  waitingNoteIds,
  waitingSavedWrites,
  whileChanging,
  whileUnanswered,
} from "./careerCache";
import { SessionChangedError, checkedWriteHeaders } from "./onboardingDraft";
import { cleanNotes, cleanSavedItems, isOnlyOnDevice, localSavedId } from "./personalRows";
import type { StartingPointProfile } from "../types/onboarding";
import {
  sanitizeStudentDataState,
  sanitizeStudentDomain,
  sanitizeStudentProgramme,
  sanitizeStudentRole,
} from "./studentCareerBoundary";

/** Reference data is refreshed daily; writes and account data never use this cache. */
const REFERENCE_TTL_MS = 24 * 60 * 60 * 1000;
const SEARCH_TTL_MS = 7 * 24 * 60 * 60 * 1000;
const DETAIL_TTL_MS = REFERENCE_TTL_MS;
// Career detail routes assemble curriculum, provenance, resources, tools,
// subgroups and role context from several source-backed tables. In local
// Supabase-backed development that fan-out can exceed the generic 30s API
// timeout even though the route eventually returns a complete response.
// Keep the longer budget scoped to these reference-detail reads only.
const CAREER_DETAIL_TIMEOUT_MS = API_READ_TIMEOUT_MS;

/**
 * A write that the SERVER answered (HTTP 4xx/5xx) was rejected, not lost. Only
 * a transport failure (no response at all) may be queued as "saved on this
 * device"; queueing a rejected write would show a false "saved" and replay a
 * request that will keep failing.
 */
function rejectedWrite<T>(cause: unknown, failure: string): DataState<T> | null {
  if (!(cause instanceof ApiError)) return null;
  if (cause.status === 401 || cause.status === 403) {
    return locked<T>("Sign in again to save this.");
  }
  return error<T>(failure);
}

/**
 * The career endpoints answer a failed read with 200, `coming_soon` and
 * "... temporarily unavailable.". That is a failure to retry, not content
 * that is not published.
 */
export const couldNotBeRead = ({ status, meta }: DataState<unknown>): boolean =>
  status === "error" || (status === "coming_soon" && /temporarily unavailable/i.test(meta?.notice ?? ""));

async function liveRead<T>(path: string, failure: string): Promise<DataState<T>> {
  try {
    const result = await request<DataState<T>>(path);
    return couldNotBeRead(result) ? error<T>(failure) : withPlainProgrammeNames(result);
  } catch {
    return error<T>(failure);
  }
}

const NOTES_READ_FAILED = "We could not load your notes. Check your connection and try again.";

const inFlight = new Map<string, Promise<DataState<unknown>>>();

/** Reference data, with programme names as people read them. Copies kept from before are covered too. */
const readThrough = async <T>(...ask: Parameters<typeof readReference<T>>): Promise<DataState<T>> =>
  withPlainProgrammeNames(await readReference<T>(...ask));

async function readReference<T>(
  key: string,
  fetcher: () => Promise<DataState<T>>,
  unavailableMessage: string,
  ttlMs: number = REFERENCE_TTL_MS,
): Promise<DataState<T>> {
  // getCached returns null past the TTL (careerCache.ts), so honouring it here
  // is what makes REFERENCE_TTL_MS / SEARCH_TTL_MS mean anything. This used to
  // read the cache and then fetch regardless, so every career screen hit the
  // network on every mount and the TTLs only governed the outage fallback.
  const cached = await getCached<DataState<T>>(key);
  if (cached) return cached;

  const existing = inFlight.get(key);
  if (existing) return existing as Promise<DataState<T>>;

  // Deferred to a microtask so inFlight is populated before the body can reach
  // its finally, even if fetcher() throws synchronously.
  const pending: Promise<DataState<T>> = Promise.resolve().then(async () => {
    try {
      const result = await fetcher();
      if (result.status === "real") {
        await setCached(key, result, ttlMs);
        return result;
      }
      // Keep a previously verified reference result usable during a transient
      // backend/Supabase outage; never replace it with a developer-facing stub.
      return (await getCachedStale<DataState<T>>(key)) ?? result;
    } catch {
      return (await getCachedStale<DataState<T>>(key)) ?? error<T>(unavailableMessage);
    } finally {
      inFlight.delete(key);
    }
  });

  inFlight.set(key, pending as Promise<DataState<unknown>>);
  return pending;
}

/** What the account itself holds: asked of the server each time, unlike reference data. */
const COPY_NOTICE =
  "Your account could not be reached, so this is the copy kept on this device. It may be out of date. Open this page again when you are online.";
const SLOW_NOTICE =
  "Your account is slow to answer, so this is the copy kept on this device. It may be out of date. It will be updated here if your account answers.";
const NOT_SENT_NOTICE =
  "Some changes here are only on this device, because your account has not accepted them yet. They are sent again each time you open this page.";
/** How long to wait for the account when this device has a copy to show instead. */
const ACCOUNT_READ_TIMEOUT_MS = 15_000;
/** How long a page that can be updated later waits before it gets that copy. */
const SHOW_COPY_AFTER_MS = 3_000;

/** One read at a time per account. Never shared with another account on the same computer. */
function shareRead<T>(key: string, account: CareerAccount | null, read: () => Promise<DataState<T>>): Promise<DataState<T>> {
  const id = `${key}|${account?.namespace ?? ""}`;
  const existing = inFlight.get(id);
  if (existing) return existing as Promise<DataState<T>>;
  const reading = Promise.resolve().then(read).finally(() => { inFlight.delete(id); });
  inFlight.set(id, reading as Promise<DataState<unknown>>);
  return reading;
}

/**
 * Ask the account first. This device's copy (marked `fromDevice`) is the answer
 * only when the account gives none. Only `account` is asked and answered for:
 * if another one is selected or signed in meanwhile, there is no answer.
 */
async function askAccount<T>(
  key: string,
  endpoint: string,
  account: CareerAccount | null,
  unavailableMessage: string,
): Promise<DataState<T>> {
  const failed = error<T>(unavailableMessage);
  let answer: DataState<T> = failed;
  try {
    const headers = await checkedWriteHeaders(account?.userId);
    const hasCopy = Boolean(await getCachedStale(key));
    answer = (await request<DataState<T> | null>(endpoint, {
      cache: "no-store",
      ...(headers ? { headers } : {}),
      ...(hasCopy ? { timeoutMs: ACCOUNT_READ_TIMEOUT_MS } : {}),
    })) ?? failed;
  } catch (cause) {
    // The session is over, or it is someone else's: nothing kept here is shown for it.
    if (cause instanceof SessionChangedError || (cause instanceof ApiError && (cause.status === 401 || cause.status === 403))) return failed;
  }
  const copy = answer.status === "real" ? null : await getCachedStale<DataState<T>>(key);
  if (!isCurrentAccount(account)) return failed;
  return copy ? { ...copy, meta: { ...copy.meta, notice: COPY_NOTICE, fromDevice: true } } : answer;
}

export interface AccountReadOptions<T> {
  /**
   * With this, a slow account is not waited for: the answer is this device's
   * copy after a few seconds, and what the account says is passed here later.
   */
  onLate?: (state: DataState<T>) => void;
}

/** `reading`, or this device's copy when that takes too long. Without a copy it waits. */
function orCopyWhenSlow<T>(
  reading: Promise<DataState<T>>,
  account: CareerAccount | null,
  readCopy: () => Promise<DataState<T> | null>,
  onLate: AccountReadOptions<T>["onLate"],
): Promise<DataState<T>> {
  if (!onLate) return reading;
  return new Promise((resolve, reject) => {
    let copyShown = false;
    const timer = setTimeout(() => {
      void (async () => {
        await checkedWriteHeaders(account?.userId); // throws when someone else is signed in
        const copy = await readCopy();
        if (!copy || !isCurrentAccount(account)) return;
        copyShown = true;
        resolve({ ...copy, meta: { ...copy.meta, notice: SLOW_NOTICE, fromDevice: true } });
      })().catch(() => undefined);
    }, SHOW_COPY_AFTER_MS);
    reading.then((state) => {
      clearTimeout(timer);
      if (!copyShown) resolve(state);
      else if (isCurrentAccount(account)) onLate(state);
    }, reject);
  });
}

/** `outOfDate`: the account's path changed since it was read, and nothing was written. */
export type GuidanceSaveState = DataState<GuidanceReportPath> & { outOfDate?: boolean };

const PATH_CHANGED_NOTICE = "Not saved. Your guidance was changed somewhere else at the same time. Try again.";
const PATH_READ_FAILED_NOTICE = "Nothing was saved, because your saved guidance could not be loaded. Try again.";

async function readGuidancePathNow(headers?: Record<string, string>): Promise<DataState<GuidanceReportPath | null>> {
  if (await waitingGuidancePath()) await flushQueue().catch(() => 0);
  const waiting = await waitingPathState();
  // Its time is this device's own, not one the account would recognise.
  if (waiting) return { ...waiting, data: { ...waiting.data!, updatedAt: undefined } };
  const read = await beginGuidanceRead();
  try {
    const result = await request<DataState<GuidanceReportPath | null>>("/api/student/guidance-path", { cache: "no-store", ...(headers ? { headers } : {}) });
    // It answers a failed read with 200 and "coming_soon".
    if (result.status !== "real") return error(PATH_READ_FAILED_NOTICE);
    await keepGuidanceRead(read, result as Parameters<typeof keepGuidanceRead>[1]);
    return result;
  } catch (cause) {
    if (cause instanceof ApiError) return rejectedWrite<GuidanceReportPath | null>(cause, PATH_READ_FAILED_NOTICE)!;
    const known = await lastKnownGuidance() as DataState<GuidanceReportPath | null> | null;
    if (known) return { ...known, meta: { ...known.meta, verification: "pending" } };
    return { ...error(PATH_READ_FAILED_NOTICE), meta: { notice: PATH_READ_FAILED_NOTICE, noConnection: isUnreachable(cause) } };
  }
}

export const PATH_SET_ASIDE_NOTICE =
  "Saved on this device only, because it could not replace the path on your account. Open My World to choose which one to keep.";

async function waitingPathState(): Promise<DataState<GuidanceReportPath> | null> {
  const waiting = await waitingGuidancePath();
  if (!waiting) return null;
  // A save leaves out the versions the account already has.
  const known = (await lastKnownGuidance())?.data?.path as GuidanceReportPath["path"] | undefined;
  const { source, path } = waiting.input;
  const versions = newestVersions(mergeVersions(known?.learningPlanSnapshots ?? [], (path as GuidanceReportPath["path"]).learningPlanSnapshots ?? []));
  return {
    status: "real",
    data: {
      source,
      path: {
        ...path,
        ...(versions.length ? { learningPlanSnapshots: versions } : {}),
        ...(known?.automaticLearningPlanSnapshots ? { automaticLearningPlanSnapshots: known.automaticLearningPlanSnapshots } : {}),
      },
      updatedAt: new Date(waiting.savedAt).toISOString(),
    },
    meta: {
      verification: "pending",
      notice: SAVED_ON_DEVICE,
    },
  };
}

const SAVED_ENDPOINT = "/api/career/saved";
const isSameItem = (a: { entityType: string; entityId: string }, b: { entityType: string; entityId: string }) =>
  a.entityType === b.entityType && a.entityId === b.entityId;

/** This device's copy of one account's list, never another's. */
async function storeSavedItems(account: CareerAccount | null, items: SavedItem[]): Promise<void> {
  if (isCurrentAccount(account)) await setCached("saved_items", { status: "real", data: items } satisfies DataState<SavedItem[]>, DETAIL_TTL_MS);
}

async function changeSavedCopy(account: CareerAccount | null, change: (items: SavedItem[]) => SavedItem[]): Promise<void> {
  if (!isCurrentAccount(account)) return;
  const copy = await getCachedStale<DataState<SavedItem[]>>("saved_items");
  const items = change(copy?.data ?? []);
  // Without a copy, a removal says nothing about what the account holds.
  if (copy || items.length) await storeSavedItems(account, items);
}

/** Saves and removals waiting on this device, applied to a list from the account or to this device's copy of it. */
function withWaitingWrites(items: SavedItem[], waiting: Awaited<ReturnType<typeof waitingSavedWrites>>): SavedItem[] {
  const waits = (item: SavedItem) => waiting.some((op) => op.method === "POST" && isSameItem(op.body as SavedItem, item));
  // Saved here and no longer waiting: some tab has sent it.
  const known = items.map((item) => (isOnlyOnDevice(item) && !waits(item) ? { ...item, sent: true } : item));
  return waiting.reduce((list, op) => {
    if (op.method === "DELETE") return list.filter((item) => op.endpoint !== `${SAVED_ENDPOINT}/${encodeURIComponent(item.id)}`);
    const added = op.body as Pick<SavedItem, "entityType" | "entityId" | "label">;
    if (op.endpoint !== SAVED_ENDPOINT || list.some((item) => isSameItem(item, added))) return list;
    return [...list, { ...added, id: localSavedId(added), createdAt: new Date(op.createdAt).toISOString() }];
  }, known);
}

// A list read while this tab saves or removes something may be the older of the two.
let savedWrites = 0;
/** Saves and removals that have no answer yet, and what each does to the list. */
interface UnansweredWrite { id: string; removes: boolean; account: CareerAccount | null; change: (items: SavedItem[]) => SavedItem[]; done: Promise<unknown> }
let unanswered: UnansweredWrite[] = [];
const unansweredOf = (account: CareerAccount | null) => unanswered.filter((entry) => entry.account?.namespace === account?.namespace);

function savedWrite<T>(id: string, change: (items: SavedItem[]) => SavedItem[], op: Parameters<typeof whileUnanswered>[0], write: () => Promise<T>): Promise<T> {
  savedWrites += 1;
  const result = whileUnanswered(op, write);
  const entry = { id, removes: op.method === "DELETE", account: careerAccount(), change, done: Promise.allSettled([result]) };
  unanswered.push(entry);
  savesChanged();
  return result.finally(() => {
    unanswered = unanswered.filter((other) => other !== entry);
    savesChanged();
  });
}

/** False once a flush, in this tab or another, has taken a queued save or removal to the account. */
async function stillWaits(account: CareerAccount | null, id: string): Promise<boolean> {
  const waiting = await waitingSavedWrites();
  return !isCurrentAccount(account) || waiting.some((op) => op.id === id);
}

/** This device's copy with everything done here, answered or not. */
async function savedCopy(account: CareerAccount | null, writes = unansweredOf(account)): Promise<DataState<SavedItem[]> | null> {
  const copy = await getCachedStale<DataState<SavedItem[]>>("saved_items");
  const waiting = await waitingSavedWrites();
  if (!copy && !waiting.length) return null;
  const items = withWaitingWrites(copy ? cleanSavedItems(copy).data ?? [] : [], waiting);
  return {
    status: "real",
    data: writes.reduce((list, entry) => entry.change(list), items),
  };
}

const MAX_SAVED_READS = 3;

async function readSavedItems(account: CareerAccount | null): Promise<DataState<SavedItem[]>> {
  let sent = false;
  for (let reads = 1; ; reads += 1) {
    // Only this account's: nobody waits for the save of someone who has left.
    await Promise.all(unansweredOf(account).map((entry) => entry.done));
    const writesBefore = savedWrites;
    const waitingBefore = await waitingSavedWrites();
    const state = await askAccount<SavedItem[]>("saved_items", SAVED_ENDPOINT, account, "Saved items are temporarily unavailable.");
    let waiting = await waitingSavedWrites();
    if (state.status !== "real" || !isCurrentAccount(account)) return state;
    const seen = [...waitingBefore, ...waiting];
    // The account can be reached, so what waits here can be sent. Once: what it did not accept stays.
    if (waiting.length && !state.meta?.fromDevice && !sent) {
      sent = true;
      await flushQueue().catch(() => 0);
      waiting = await waitingSavedWrites();
    }
    // Saved, removed or sent since the read began: ask again.
    const changed = savedWrites !== writesBefore || seen.some((op) => !waiting.some((left) => left.id === op.id));
    if (changed && reads < MAX_SAVED_READS) continue;
    const items = withWaitingWrites(cleanSavedItems(state).data ?? [], waiting);
    if (state.meta?.fromDevice) return { ...state, data: items };
    await storeSavedItems(account, items);
    return { ...state, data: items, ...(waiting.length ? { meta: { ...state.meta, notice: NOT_SENT_NOTICE, fromDevice: true } } : {}) };
  }
}

/** Remove an item this device saved offline. Answers with its id on the account, if it has one by now. */
async function removeLocalSave(account: CareerAccount | null, savedItemId: string): Promise<{ removed: boolean; idOnAccount?: string }> {
  const forget = () => changeSavedCopy(account, (items) => items.filter((item) => item.id !== savedItemId));
  // After any flush under way, the save either still waits here or was sent.
  const cancelled = await takeTurn(account, async () => {
    const waiting = (await waitingSavedWrites())
      .map((op) => op.body as SavedItem | undefined)
      .find((body) => body?.entityType && localSavedId(body) === savedItemId);
    if (waiting) await cancelQueuedSave(account, waiting.entityType, waiting.entityId);
    if (waiting) await forget();
    return Boolean(waiting);
  });
  const onAccount = await askAccount<SavedItem[]>("saved_items", SAVED_ENDPOINT, account, "");
  const match = (onAccount.data ?? []).find((item) => item.id !== savedItemId && localSavedId(item) === savedItemId);
  const removed = cancelled || (onAccount.status === "real" && !onAccount.meta?.fromDevice);
  if (removed) await forget();
  return { removed, idOnAccount: match?.id };
}

/** A cluster of domains for the context-free Domain Explorer (no programme). */
export interface DomainClusterGroup {
  cluster: string;
  domains: {
      id: string;
      name: string;
      description?: string;
      studentOrientation?: DomainStudentOrientation;
      eliteFlag?: boolean;
  }[];
}

export interface ReportStatus {
  ready: boolean;
  /** Why it cannot be printed, in words for the learner. */
  reason?: string | null;
  programmeName?: string | null;
  institutionName?: string | null;
  institutionTypeLabel?: string | null;
}

export interface GuidanceReportPath {
  id?: string;
  studentId?: string;
  source?: string;
  path: {
    academicContext?: Record<string, unknown>;
    subjects?: { olevel?: string[]; utme?: string[] };
    discoveryDoor?: string;
    programme?: Record<string, unknown>;
    /** Saved programme/university choices; `programme` remains the active one. */
    programmes?: Record<string, unknown>[];
    university?: Record<string, unknown>;
    /** Institution required on every printable guidance report. */
    attachedInstitution?: Record<string, unknown>;
    institution?: Record<string, unknown>;
    /** Evidence state for the subject check used to reach the programme. */
    subjectMatch?: {
      status?: "verified" | "partial" | "unavailable" | "not_checked" | string;
      examType?: "utme" | "olevel" | "combined" | string;
      notice?: string;
    };
    universityRequirements?: Record<string, unknown>;
    requirements?: Record<string, unknown>;
    domains?: GuidanceDomainSelection[];
    subgroups?: Record<string, unknown>[];
    roles?: Record<string, unknown>[];
    /** Learner-selected contextual items to include in the focused guide. */
    learningFocus?: {
      id: string;
      name: string;
      contextLevel: "programme" | "domain" | "subgroup" | "role";
      contextKey: string;
      itemType: string;
      itemKey: string;
      domainId?: string;
      domainName?: string;
      subgroupId?: string;
      subgroupName?: string;
      /** Routes in which this personal choice is included. Missing means legacy/global. */
      routeKeys?: string[];
    }[];
    /** Route-keyed focused-plan snapshot; separate from canonical taxonomy. */
    learningPlanSnapshot?: Record<string, unknown> | null;
    /** Immutable completed reports retained separately from the editable draft. */
    learningPlanSnapshots?: Record<string, unknown>[];
    /** Read-only: routes the server kept because another one replaced them. */
    automaticLearningPlanSnapshots?: Record<string, unknown>[];
    /** Personal removals are retained so reopening never silently re-adds an item. */
    learningPlanRemovedIds?: string[];
    /** Route-local removals for independent multi-route stacks. */
    learningPlanRemovedIdsByRoute?: Record<string, string[]>;
    /** Learner presentation order per route, constrained by prerequisites. */
    learningPlanOrderByRoute?: Record<string, string[]>;
    notes?: string[];
    /** Account-scoped checkpoint for reopening an unfinished guidance flow. */
    resume?: Record<string, unknown>;
  };
  updatedAt?: string;
}

/** Persisted student intent for a programme-linked domain. Internal ordering
 * is used to resume the route; it is never rendered as a raw rank. */
export interface GuidanceDomainSelection {
  [key: string]: unknown;
  id: string;
  name: string;
  matchType?: DomainMatchType;
  intent?: "primary" | "secondary";
  sequence?: number;
}

export interface SubjectCatalogItem {
  id: string;
  code?: string | null;
  name: string;
  aliases: string[];
  examTypes?: Array<"utme" | "olevel" | string>;
  category?: string | null;
  streamTags: string[];
  streams?: string[];
}

export interface UniversityRequirementException {
  examType?: "utme" | "olevel" | "direct_entry" | "general" | string;
  text?: string | null;
  sourceFile?: string | null;
  sourceLabel?: string | null;
  parseStatus?: "parsed" | "needs_review" | "not_subject_rule" | string;
}

export type RequirementEvidenceStatus = "complete" | "review_only" | "source_missing" | string;

export interface RequirementSourceEvidence {
  layer?: "utme" | "olevel" | "direct_entry" | string;
  sourceFile?: string | null;
  page?: number | null;
  tableRow?: number | null;
  sourceStatus?: "exact" | "inherited_shared" | "source_blank" | "source_row_not_found" | string;
  resolution?: string | null;
  text?: string | null;
  sourceLabel?: string | null;
}

export interface UniversityStructuredSubjectRule {
  examType?: "utme" | "olevel" | string;
  scope?: "full" | "partial" | string;
  text?: string | null;
  minimumRequired?: number | null;
  conditionText?: string | null;
  subjectPool?: string[];
  subjectItems?: Array<{
    name: string;
    code?: string | null;
    requirementRole?: string | null;
    groupKey?: string | null;
    minimumFromGroup?: number | null;
  }>;
}

export interface JambProgrammeSuggestion {
  id: string;
  jambProgrammeId: string;
  jambName: string;
  /** Exact source/JAMB name used as the student-facing identity. */
  studentName?: string | null;
  jambFaculty?: string | null;
  degreeType?: string | null;
  /** Canonical programme award fields, when the reviewed programme registry supplies them. */
  qualification?: string | null;
  durationYears?: number | null;
  isBlend?: boolean;
  programmeId?: string | null;
  institutionType?: string | null;
  /** Clean CCMAS course/ability contract; absent until its programme rows are seeded. */
  curriculumContract?: ProgrammeCurriculumContract;
  schoolNames?: string[];
  schoolCount?: number;
  schoolOfferings?: {
    schoolId?: string | null;
    schoolName: string;
    officialName?: string | null;
    shortName?: string | null;
    programmeName: string;
    /** Exact JAMB/source name for this offering; never inferred from CCMAS. */
    studentName?: string | null;
    address?: string | null;
    city?: string | null;
    state?: string | null;
    country?: string | null;
    universityUtmeSubjects?: string | null;
    universityOlevelRequirement?: string | null;
    universityDirectEntry?: string | null;
    universityNote?: string | null;
    universityRequirementExceptions?: UniversityRequirementException[];
    universityStructuredSubjectRules?: UniversityStructuredSubjectRule[];
    universityExceptionStatus?: "none" | "structured" | "needs_confirmation" | string;
    universityEligibilityStatus?: string;
    universityRequirementStatus?: RequirementEvidenceStatus;
    universityRequirementNotice?: string | null;
    hasUniversityException?: boolean;
  }[];
  /**
   * What this degree teaches — derived from the CCMAS course learning
   * outcomes. `skillsTechnical` is the differentiating set ("explain the
   * concept of random variables…"), `skillsTransferable` the cross-cutting one
   * ("collaboration", "information literacy").
   *
   * The CCMAS presentation fields that used to sit here
   * (canonicalProgrammeName, displayName, discipline, mappingType,
   * mappingNote, confidence) are gone. CCMAS is how a JAMB name resolves to
   * domains and roles; it is not a curriculum fact a student reads. They see
   * the JAMB name their school uses, and what it teaches.
   */
  skillsTechnical?: string[] | null;
  skillsTransferable?: string[] | null;
  skillsCount?: number | null;
  /** Programme-owned explanations attached through the canonical CCMAS row. */
  contextItems?: import("@/types/career").CareerContextItem[];
  /** Programme-owned reviewed reading and learning links. */
  resources?: import("@/types/career").CareerLearningResource[];
}

/** General requirements block from programme_subject_requirements (brochure
 *  text). `variesByInstitution` is true when parse_status = needs_review —
 *  the requirement is institution-variant prose, not a data gap. */
export interface JambProgrammeRequirements {
  utmeSubjects: string | null;
  olevelRequirement: string | null;
  directEntry: string | null;
  parseStatus: "parsed" | "unparsed" | "needs_review" | null;
  variesByInstitution: boolean;
  requirementStatus?: RequirementEvidenceStatus;
  parsedAt?: string | null;
  sourceEvidence?: RequirementSourceEvidence[];
}

/** Full detail payload of GET /api/student/jamb-programmes/{id}. The
 *  `requirements` block is absent when no requirements row exists. */
export interface JambProgrammeDetail extends JambProgrammeSuggestion {
  requirements?: JambProgrammeRequirements;
}

export type GradeCheckStatus = "met" | "not_met" | "unknown";

export interface GradeCheckCondition {
  kind: string;
  status: GradeCheckStatus;
  required: string;
  note: string;
  subject?: string;
  entered?: string | number;
}

/** Self-reported O-level grade check returned by the matcher when grades are sent. */
export interface GradeCheck {
  status: GradeCheckStatus;
  conditions: GradeCheckCondition[];
  basis?: "self_reported" | string;
  bandsNote?: string;
  utmeScoreNote?: string;
}

/** One saved (versioned) O-level grade set. `grades` is keyed by subject code. */
export interface SubjectGradeSet {
  id?: string | null;
  version: number;
  examBody: "waec" | "neco" | "other";
  grades: Record<string, string>;
  selfReported?: boolean;
  createdAt?: string | null;
  supersededAt?: string | null;
}

export interface SubjectGradesView {
  supported: boolean;
  current: SubjectGradeSet | null;
  versions: SubjectGradeSet[];
  /** subject code -> display name */
  subjectNames?: Record<string, string>;
  created?: boolean;
}

export interface SubjectProgrammeMatch extends JambProgrammeSuggestion {
  gradeCheck?: GradeCheck;
  matchedSubjectCount: number;
  matchedSubjects: string[];
  missingSubjects?: string[];
  minimumRequired?: number;
  minimumGap?: number;
  olevelMatchedSubjectCount?: number;
  olevelMatchedSubjects?: string[];
  olevelMissingSubjects?: string[];
  olevelRequirementText?: string | null;
  eligibilityStatus?:
    | "eligible"
    | "utme_match_olevel_gap"
    | "utme_match_olevel_unparsed"
    | "olevel_grade_not_met"
    | string;
  requirementText?: string | null;
  matchBasis:
    | "structured"
    | "text"
    | "utme"
    | "olevel"
    | "combined"
    | "university_specific"
    | "national_and_university_specific";
  universitySpecificMatch?: boolean;
  universitySpecificMatchSchoolIds?: string[];
  universitySpecificMatchCount?: number;
  universitySpecificMatches?: Array<{
    schoolId: string;
    examType: "utme" | "olevel" | string;
    matchedSubjects: string[];
    requirementText?: string | null;
    gradeCheck?: GradeCheck;
  }>;
}

export interface JambProgrammeSchool {
  id?: string | null;
  schoolId: string;
  schoolName: string;
  officialName?: string | null;
  shortName?: string | null;
  address?: string | null;
  city?: string | null;
  state?: string | null;
  country?: string | null;
  institutionType?: string | null;
  jambProgrammeId?: string | null;
  jambName?: string | null;
  studentName?: string | null;
  programmeId?: string | null;
  programmeName?: string | null;
  universityUtmeSubjects?: string | null;
  universityOlevelRequirement?: string | null;
  universityDirectEntry?: string | null;
  universityNote?: string | null;
  universityRequirementExceptions?: UniversityRequirementException[];
  universityStructuredSubjectRules?: UniversityStructuredSubjectRule[];
  universityExceptionStatus?: "none" | "structured" | "needs_confirmation" | string;
  universityEligibilityStatus?: string;
  universityRequirementStatus?: RequirementEvidenceStatus;
  universityRequirementNotice?: string | null;
  hasUniversityException?: boolean;
}

/** A university in the admission registry (school typeahead result). */
export interface AdmissionSchool {
  id: string;
  name: string;
  institutionType: string;
  address?: string | null;
  city?: string | null;
  state?: string | null;
  country?: string | null;
}

export interface SchoolFaculty {
  name: string;
  value: string;
}

/**
 * A course as a specific university lists it — the enrolled student's entry
 * point. `jambName` is the exact source identity for the university offering;
 * a genuinely different JAMB name is a separate result.
 */
export interface SchoolProgrammeOffering {
  schoolId: string;
  schoolName: string;
  officialName?: string | null;
  shortName?: string | null;
  institutionType?: string | null;
  jambProgrammeId: string;
  jambName: string;
  studentName?: string | null;
  utmeSubjects?: string | null;
  olevelRequirement?: string | null;
  directEntry?: string | null;
  universityUtmeSubjects?: string | null;
  universityOlevelRequirement?: string | null;
  universityDirectEntry?: string | null;
  universityNote?: string | null;
  universityRequirementExceptions?: UniversityRequirementException[];
  universityStructuredSubjectRules?: UniversityStructuredSubjectRule[];
  universityExceptionStatus?: "none" | "structured" | "needs_confirmation" | string;
  universityEligibilityStatus?: string;
  universityRequirementStatus?: RequirementEvidenceStatus;
  universityRequirementNotice?: string | null;
  hasUniversityException?: boolean;
  skillsTechnical?: string[] | null;
  skillsTransferable?: string[] | null;
  skillsCount?: number | null;
}

export interface StudentAffiliation {
  id: string;
  schoolId: string;
  schoolName: string;
  institutionType?: string | null;
  providerSessionOnly?: boolean;
  source?: string;
  verificationLevel: "self_reported" | "code_verified" | "provisioned";
  createdAt?: string;
}

// Flip to true per-area as real data is wired (kept here so screens can branch
// without importing backend details). All false in this phase.
export const CAREER_DATA_LIVE = {
  universityMapping: true,
  nceMapping: false,
  opportunities: false,
  elitePathways: false,
  scholarships: false,
} as const;

// ─── Read API ─────────────────────────────────────────────────
export const careerData = {
  // ─── Student live pipeline ─────────────────────────────────
  async getStartingPoint(
    headers?: Record<string, string>,
  ): Promise<DataState<StartingPointProfile | null>> {
    try {
      return await request<DataState<StartingPointProfile | null>>(
        `/api/student/starting-point`,
        headers ? { headers } : undefined,
      );
    } catch {
      return comingSoon<StartingPointProfile | null>(
        "Starting point is temporarily unavailable.",
      );
    }
  },

  saveStartingPoint(
    profile: StartingPointProfile,
    headers?: Record<string, string>,
  ): Promise<DataState<StartingPointProfile>> {
    return whileChanging("profile", async () => {
      try {
        // Grades live only in the versioned grade-set store, never in the
        // unversioned starting-point copy.
        const { olevelGrades: _grades, olevelExamBody: _body, ...rest } = profile;
        // A JS student's interests are device-only: never part of the request. A
        // professional's stack is included only for an explicit save to the account.
        const body = startingPointBody(rest);
        return await request<DataState<StartingPointProfile>>(
          `/api/student/starting-point`,
          { method: "POST", body: JSON.stringify(body), ...(headers ? { headers } : {}) },
        );
      } catch {
        return comingSoon<StartingPointProfile>(
          "Could not save starting point to the server.",
        );
      }
    });
  },

  async getSubjectGrades(headers?: Record<string, string>): Promise<DataState<SubjectGradesView>> {
    try {
      return await request<DataState<SubjectGradesView>>(
        `/api/student/subject-grades`,
        headers ? { headers } : undefined,
      );
    } catch {
      return comingSoon<SubjectGradesView>("Saved grades are temporarily unavailable.");
    }
  },

  /** Saves a NEW version of the grade set (older versions are kept). */
  saveSubjectGrades(
    examBody: "waec" | "neco" | "other",
    grades: Record<string, string>,
    headers?: Record<string, string>,
  ): Promise<DataState<SubjectGradesView>> {
    return whileChanging("grade", async () => {
      try {
        return await request<DataState<SubjectGradesView>>(`/api/student/subject-grades`, {
          method: "POST",
          body: JSON.stringify({ exam_body: examBody, grades }),
          ...(headers ? { headers } : {}),
        });
      } catch {
        return comingSoon<SubjectGradesView>("Could not save your grades. Please try again.");
      }
    });
  },

  async getSubjects(
    q?: string,
    stream?: string,
    examType?: "utme" | "olevel",
  ): Promise<DataState<SubjectCatalogItem[]>> {
    const key = `subjects:${(q ?? "").trim().toLowerCase()}:${stream ?? ""}:${examType ?? ""}`;
    const state = await readThrough(
      key,
      async () => {
        const qs = new URLSearchParams();
        if (q) qs.set("q", q);
        if (stream) qs.set("stream", stream);
        if (examType) qs.set("exam_type", examType);
        return request<DataState<SubjectCatalogItem[]>>(
          `/api/student/subjects${qs.toString() ? `?${qs.toString()}` : ""}`,
        );
      },
      "Subject choices are temporarily unavailable. Please try again.",
      q?.trim() ? SEARCH_TTL_MS : REFERENCE_TTL_MS,
    );
    return state;
  },

  async searchJambProgrammes(
    q: string,
  ): Promise<DataState<JambProgrammeSuggestion[]>> {
    const key = `jamb-programmes:${q.trim().toLowerCase()}`;
    return readThrough(
      key,
      () => request<DataState<JambProgrammeSuggestion[]>>(
        `/api/student/jamb-programmes?q=${encodeURIComponent(q)}`,
      ),
      "Programme search is temporarily unavailable. Please try again.",
      SEARCH_TTL_MS,
    );
  },

  /**
   * Stateless matcher: GET/POST /api/student/programmes/by-subjects takes no
   * user id and has no auth dependency or stored state, and the grades only
   * annotate the returned rows. It writes nothing for any account, so there
   * is no user-scoped token to check here (unlike the guidance, grade and
   * profile writes, which pass an explicit checked `headers`).
   */
  async getProgrammesBySubjects(
    subjects: string[],
    stream?: string,
    options?: {
      examType?: "utme" | "olevel" | "combined";
      olevelSubjects?: string[];
      schoolId?: string;
      /** Self-reported O-level grades keyed by subject name. Sent via POST only when non-empty. */
      olevelGrades?: Record<string, string>;
    },
  ): Promise<DataState<SubjectProgrammeMatch[]>> {
    const gradeEntries = Object.entries(options?.olevelGrades ?? {})
      .filter(([, grade]) => Boolean(grade))
      .sort(([a], [b]) => a.localeCompare(b));
    const key = [
      "programme-matches",
      [...subjects].sort().join(",").toLowerCase(),
      stream ?? "",
      options?.examType ?? "",
      [...(options?.olevelSubjects ?? [])].sort().join(",").toLowerCase(),
      options?.schoolId ?? "",
      // Graded and ungraded results must never share a cache entry.
      gradeEntries.length ? `grades=${gradeEntries.map(([k, v]) => `${k.toLowerCase()}:${v}`).join("|")}` : "",
    ].join(":");
    return readThrough(
      key,
      async () => {
        if (gradeEntries.length) {
          return request<DataState<SubjectProgrammeMatch[]>>(
            `/api/student/programmes/by-subjects`,
            {
              method: "POST",
              body: JSON.stringify({
                subjects: subjects.join(","),
                olevel_subjects: (options?.olevelSubjects ?? []).join(","),
                exam_type: options?.examType ?? "combined",
                stream: stream || undefined,
                school_id: options?.schoolId || undefined,
                olevel_grades: Object.fromEntries(gradeEntries),
              }),
            },
          );
        }
        const qs = new URLSearchParams();
        qs.set("subjects", subjects.join(","));
        if (stream) qs.set("stream", stream);
        if (options?.examType) qs.set("exam_type", options.examType);
        if (options?.olevelSubjects?.length) {
          qs.set("olevel_subjects", options.olevelSubjects.join(","));
        }
        if (options?.schoolId) qs.set("school_id", options.schoolId);
        return request<DataState<SubjectProgrammeMatch[]>>(
          `/api/student/programmes/by-subjects?${qs.toString()}`,
        );
      },
      "Subject-to-programme matching is temporarily unavailable. Please try again.",
    );
  },

  async getJambProgramme(
    jambProgrammeId: string,
  ): Promise<DataState<JambProgrammeDetail | null>> {
    return readThrough(
      `jamb-programme:${jambProgrammeId}`,
      () => request<DataState<JambProgrammeDetail | null>>(
        `/api/student/jamb-programmes/${encodeURIComponent(jambProgrammeId)}`,
        { timeoutMs: CAREER_DETAIL_TIMEOUT_MS },
      ),
      "Programme requirements are unavailable.",
      DETAIL_TTL_MS,
    );
  },

  async getJambProgrammeSchools(
    jambProgrammeId: string,
  ): Promise<DataState<JambProgrammeSchool[]>> {
    return readThrough(
      `jamb-programme-schools:v2:${jambProgrammeId}`,
      () => request<DataState<JambProgrammeSchool[]>>(
        `/api/student/jamb-programmes/${encodeURIComponent(jambProgrammeId)}/schools`,
        { timeoutMs: CAREER_DETAIL_TIMEOUT_MS },
      ),
      "The university list for this programme is unavailable.",
      DETAIL_TTL_MS,
    );
  },

  /** Courses offered by one institution (the enrolled-student entry point). */
  async getSchoolProgrammes(
    schoolId: string,
    q?: string,
    faculty?: string,
  ): Promise<DataState<SchoolProgrammeOffering[]>> {
    const key = `school-programmes:v2:${schoolId}:${(faculty ?? "").trim().toLowerCase()}:${(q ?? "").trim().toLowerCase()}`;
    return readThrough(
      key,
      () => {
        const params = new URLSearchParams();
        if (q && q.trim()) params.set("q", q.trim());
        if (faculty && faculty.trim()) params.set("faculty", faculty.trim());
        const encoded = params.toString();
        const qs = encoded ? `?${encoded}` : "";
        return request<DataState<SchoolProgrammeOffering[]>>(
          `/api/student/schools/${encodeURIComponent(schoolId)}/programmes${qs}`,
        );
      },
      "This university's programme list is temporarily unavailable. Please try again.",
      q?.trim() || faculty?.trim() ? SEARCH_TTL_MS : REFERENCE_TTL_MS,
    );
  },

  async registerAdmissionSchool(
    name: string,
    institutionType: string,
    address?: string,
    headers?: Record<string, string>,
  ): Promise<DataState<AdmissionSchool & { created?: boolean }>> {
    try {
      return await request<DataState<AdmissionSchool & { created?: boolean }>>(
        "/api/student/schools/register",
        {
          method: "POST",
          body: JSON.stringify({ name, institutionType, address: address?.trim() || undefined }),
          ...(headers ? { headers } : {}),
        },
      );
    } catch (cause) {
      // The server says why a name is refused and what to choose; other failures have no useful text.
      const refused = cause instanceof ApiError && (cause.status === 409 || cause.status === 200);
      return comingSoon((refused && cause.message) || "We could not add that institution right now.");
    }
  },

  async getSchoolFaculties(schoolId: string): Promise<DataState<SchoolFaculty[]>> {
    return readThrough(
      `school-faculties:v2:${schoolId}`,
      () => request<DataState<SchoolFaculty[]>>(
        `/api/student/schools/${encodeURIComponent(schoolId)}/faculties`,
      ),
      "Faculty information is temporarily unavailable. You can still choose your programme.",
    );
  },

  async getJambProgrammeDomains(
    jambProgrammeId: string,
  ): Promise<DataState<JambDomainResult>> {
    return readThrough(
      `jamb-programme-domains:${jambProgrammeId}`,
      () => request<DataState<JambDomainResult>>(
        `/api/student/jamb-programmes/${encodeURIComponent(jambProgrammeId)}/domains`,
        { timeoutMs: CAREER_DETAIL_TIMEOUT_MS },
      ),
      "Field paths are unavailable.",
      DETAIL_TTL_MS,
    );
  },

  async affiliateWithSchoolCode(
    code: string,
  ): Promise<DataState<StudentAffiliation>> {
    try {
      return await request<DataState<StudentAffiliation>>(
        `/api/student/affiliations/school-code`,
        { method: "POST", body: JSON.stringify({ code }) },
      );
    } catch {
      return comingSoon<StudentAffiliation>(
        "Could not verify that school code.",
      );
    }
  },

  async getMyAffiliations(): Promise<DataState<StudentAffiliation[]>> {
    try {
      return await request<DataState<StudentAffiliation[]>>(
        `/api/student/affiliations/me`,
      );
    } catch {
      return comingSoon<StudentAffiliation[]>(
        "Affiliations are temporarily unavailable.",
      );
    }
  },

  /** Every programme by its name. */
  async searchProgrammes(query: string): Promise<DataState<ProgrammeSearchResult[]>> {
    // The search of the whole app, because only it also knows the names that JAMB alone lists.
    const found = await liveRead<CareerSearchResult>(
      `/api/career/search?q=${encodeURIComponent(query)}`,
      "We could not search programmes. Check your connection and try again.",
    );
    return { ...found, data: found.data?.programmes ?? null };
  },

  /** Full programme detail incl. its domain links (with match types). */
  async getProgramme(programmeId: string): Promise<DataState<Programme>> {
    return readThrough(
      `programme_${programmeId}`,
      () => request<DataState<Programme>>(
        `/api/career/programmes/${encodeURIComponent(programmeId)}`,
        { timeoutMs: CAREER_DETAIL_TIMEOUT_MS },
      ),
      "Programme details are temporarily unavailable.",
      DETAIL_TTL_MS,
    );
  },

  /** Student boundary: preserve the raw method above for admin/audit views. */
  async getProgrammeForStudent(programmeId: string): Promise<DataState<Programme>> {
    return sanitizeStudentDataState(await careerData.getProgramme(programmeId), sanitizeStudentProgramme);
  },

  /** All domains grouped by cluster, for the context-free Domain Explorer. */
  async getDomainClusters(): Promise<DataState<DomainClusterGroup[]>> {
    return readThrough(
      "domain_clusters",
      () => request<DataState<DomainClusterGroup[]>>("/api/career/domains"),
      "The field explorer is temporarily unavailable.",
    );
  },

  /** Context-aware search for a concrete user task, not a flat keyword dump. */
  async searchCareer(query: string, intent?: SearchIntent, userType?: string | null, schoolId?: string | null): Promise<DataState<CareerSearchResult>> {
    const normalizedQuery = query.trim().toLowerCase();
    const cacheIntent = intent ?? "undecided";
    const cacheUserType = userType ?? "unknown";
    const cacheSchool = schoolId ?? "none";
    return readThrough(
      `search_${cacheIntent}_${cacheUserType}_${cacheSchool}_${normalizedQuery}`,
      () => request<DataState<CareerSearchResult>>(
        `/api/career/search?q=${encodeURIComponent(query)}${intent ? `&intent=${encodeURIComponent(intent)}` : ""}${userType ? `&user_type=${encodeURIComponent(userType)}` : ""}${schoolId ? `&school_id=${encodeURIComponent(schoolId)}` : ""}`,
      ),
      "Search is temporarily unavailable.",
      SEARCH_TTL_MS,
    );
  },

  /**
   * The account's path; this device's copy only when the account gives no
   * answer. Read with `fresh` before a save: a path waiting here is sent first.
   * An answer that is not "real" is a failed read, so nothing may be saved on
   * it. Offline it answers with this device's own copy of the account's path;
   * a save made on that waits here, and is checked against the account again
   * before it is sent.
   */
  async getGuidancePath(
    options: { fresh?: boolean; headers?: Record<string, string> } & AccountReadOptions<GuidanceReportPath | null> = {},
  ): Promise<DataState<GuidanceReportPath | null>> {
    if (options.fresh) return readGuidancePathNow(options.headers);
    // A path waiting on this device is newer than anything the account can answer.
    const account = careerAccount();
    const waiting = await waitingPathState();
    if (waiting && isCurrentAccount(account)) return waiting;
    // One may have been queued while the account was being read.
    const waitingNow = async () => (isCurrentAccount(account) ? waitingPathState() : null);
    const reading = shareRead<GuidanceReportPath | null>("guidance_path", account, async () => {
      const read = await beginGuidanceRead();
      const result = await askAccount<GuidanceReportPath | null>(
        "guidance_path", "/api/student/guidance-path", account, "Your saved guidance path is temporarily unavailable.",
      );
      if (result.status !== "real" || result.meta?.fromDevice) return result;
      return (await keepGuidanceRead(read, result as Parameters<typeof keepGuidanceRead>[1]))
        ? result
        : (await getCachedStale<DataState<GuidanceReportPath | null>>("guidance_path")) ?? result;
    }).then(async (state) => (await waitingNow()) ?? state);
    const readCopy = async () => (await waitingNow()) ?? getCachedStale<DataState<GuidanceReportPath | null>>("guidance_path");
    return orCopyWhenSlow(reading, account, readCopy, options.onLate);
  },

  async saveGuidancePath(input: {
    source?: "self" | "onboarding" | "explore";
    path: GuidanceReportPath["path"];
    continuesSnapshotIds?: string[];
    expectedUpdatedAt?: string | null;
  }, headers?: Record<string, string>): Promise<GuidanceSaveState> {
    // Path writes take turns, so they reach the server in the order they were
    // made and an older one still queued cannot follow this one.
    const account = careerAccount();
    let queuedId = "";
    try {
      const answer = await takeTurn(account, async () => {
        // An older save still waits: this one takes its place, and goes the same way.
        if (await waitingGuidancePath()) {
          queuedId = (await queueGuidancePath(account, input)).id;
          return null;
        }
        try {
          const result = await sendAs(account, (own = headers) => request<DataState<GuidanceReportPath>>(
            `/api/student/guidance-path`,
            { method: "PUT", body: JSON.stringify(input), ...(own ? { headers: own } : {}) },
          ));
          if (result.status === "real") await settleGuidancePath(account, result).catch(() => undefined);
          return result;
        } catch (cause) {
          if (cause instanceof ApiError && cause.status === 409) {
            return { ...error<GuidanceReportPath>(PATH_CHANGED_NOTICE), outOfDate: true };
          }
          const rejected = rejectedWrite<GuidanceReportPath>(cause, "Could not save this guidance path. Try again.");
          if (rejected) return rejected;
          queuedId = (await queueGuidancePath(account, input)).id;
          return null;
        }
      });
      if (answer) return answer;
    } catch {
      return comingSoon<GuidanceReportPath>("Could not save this guidance path yet.");
    }
    // From the answer itself: this device's copy of the path may be an older one.
    const { sent, refused, path } = await flushUntilSettled(queuedId);
    if (sent) {
      const stored = path?.data;
      return { status: "real", data: { source: input.source, path: stored?.path ?? input.path, ...(stored?.updatedAt ? { updatedAt: stored.updatedAt } : {}) } };
    }
    return refused
      ? comingSoon<GuidanceReportPath>(PATH_SET_ASIDE_NOTICE)
      : pending<GuidanceReportPath>(SAVED_ON_DEVICE);
  },

  /**
   * Whether the report can be printed, answered by the server with the rule the
   * report itself uses (it also reads the learner's profile and school).
   */
  async getReportStatus(snapshotId?: string | null): Promise<DataState<ReportStatus>> {
    try {
      return await request<DataState<ReportStatus>>(
        `/api/student/report-status${snapshotId ? `?snapshot_id=${encodeURIComponent(snapshotId)}` : ""}`,
      );
    } catch {
      return comingSoon<ReportStatus>("Your report is temporarily unavailable.");
    }
  },

  deleteGuidanceSnapshot(snapshotId: string): Promise<DataState<GuidanceReportPath>> {
    return whileUnanswered({ endpoint: `/api/student/guidance-path/snapshots/${encodeURIComponent(snapshotId)}`, method: "DELETE" }, async () => {
      // Deleting a version saves the account's path again. A path still waiting
      // here goes first: sent afterwards it would look out of date.
      const account = careerAccount();
      try {
        if (await waitingGuidancePath()) await flushQueue().catch(() => 0);
        return await takeTurn(account, async () => {
          if (await waitingGuidancePath()) {
            return comingSoon<GuidanceReportPath>("Your latest path is still waiting to be sent from this device, so this version was not deleted. Try again when you are online.");
          }
          const result = await sendAs(account, (own) =>
            request<DataState<GuidanceReportPath>>(
              `/api/student/guidance-path/snapshots/${encodeURIComponent(snapshotId)}`,
              { method: "DELETE", ...(own ? { headers: own } : {}) },
            ));
          if (result.status === "real") await settleGuidancePath(account, result).catch(() => undefined);
          return result;
        });
      } catch {
        return comingSoon<GuidanceReportPath>("Could not delete this version. Check your connection and try again.");
      }
    });
  },

  /** Reverse the career graph from known or intended skills/tools/certs. */
  async discoverBySkills(params: {
    skills?: string[];
    match?: "both" | "either";
    intent?: "learned" | "intended";
    category?: string;
    userType?: string | string[];
    adminType?: string;
  }): Promise<DataState<SkillDiscoveryResult>> {
    try {
      const skills = (params.skills ?? []).map((s) => s.trim()).filter(Boolean);
      return await request<DataState<SkillDiscoveryResult>>(
        "/api/career/skills/discover",
        {
          method: "POST",
          body: JSON.stringify({
            skills,
            match: params.match ?? "both",
            intent: params.intent ?? "learned",
            category: params.category ?? null,
            userType: params.userType ?? null,
            adminType: params.adminType ?? null,
          }),
        },
      );
    } catch {
      return comingSoon<SkillDiscoveryResult>("Skill discovery is temporarily unavailable.");
    }
  },

  /** JAMB name → domains (the SS/UTME student entry point). */
  async getJambDomains(jambName: string): Promise<DataState<JambDomainResult>> {
    return readThrough(
      `jamb_domains_${jambName}`,
      () => request<DataState<JambDomainResult>>(`/api/career/jamb/${encodeURIComponent(jambName)}/domains`),
      "Fields for this JAMB programme are being populated.",
      DETAIL_TTL_MS,
    );
  },

  /** A domain incl. its domain-level bridge skills and role list. */
  async getDomain(_domainId: string): Promise<DataState<Domain>> {
    // TODO(career-data): GET /api/career/domains/{id}
    return comingSoon<Domain>("See what this field does, the skills it needs, and the jobs it can unlock.");
  },

  /** v2 domain detail: foundation skills, subgroups, tools, certs, demand metrics. */
  async getDomainV2(domainKey: string, programmeId?: string): Promise<DataState<DomainV2>> {
    const query = programmeId ? `?programme_id=${encodeURIComponent(programmeId)}` : "";
    return readThrough(
      `domain_${domainKey}_${programmeId ?? "none"}`,
      () => request<DataState<DomainV2>>(
        `/api/career/domains/${encodeURIComponent(domainKey)}${query}`,
        { timeoutMs: CAREER_DETAIL_TIMEOUT_MS },
      ),
      "See what this field does, the skills it needs, and the jobs it can unlock.",
      DETAIL_TTL_MS,
    );
  },

  /** Student boundary: remove staff-only source URLs and review-required items. */
  async getDomainV2ForStudent(domainKey: string, programmeId?: string): Promise<DataState<DomainV2>> {
    return sanitizeStudentDataState(await careerData.getDomainV2(domainKey, programmeId), sanitizeStudentDomain);
  },

  /** A saved subgroup can be opened without its parent domain in the URL. */
  async getSubgroupV2(subgroupId: string, programmeId?: string): Promise<DataState<DomainV2>> {
    const query = programmeId ? `?programme_id=${encodeURIComponent(programmeId)}` : "";
    return readThrough(
      `subgroup_${subgroupId}_${programmeId ?? "none"}`,
      () => request<DataState<DomainV2>>(
        `/api/career/subgroups/${encodeURIComponent(subgroupId)}${query}`,
        { timeoutMs: CAREER_DETAIL_TIMEOUT_MS },
      ),
      "See what this specialisation does, the skills it needs, and the jobs it can unlock.",
      DETAIL_TTL_MS,
    );
  },

  /** Student boundary for the saved/nested subgroup route. */
  async getSubgroupV2ForStudent(subgroupId: string, programmeId?: string): Promise<DataState<DomainV2>> {
    return sanitizeStudentDataState(await careerData.getSubgroupV2(subgroupId, programmeId), sanitizeStudentDomain);
  },

  /** A role incl. its role-level bridge skills and coverage. */
  async getRole(_roleId: string): Promise<DataState<Role>> {
    // TODO(career-data): GET /api/career/roles/{id}
    return comingSoon<Role>("Understand the job, the bridge skills, and the proof you need to become credible.");
  },

  /** v2 role detail: essential/optional skills, tier, appearsIn, demand metrics. */
  async getRoleV2(roleKey: string, programmeId?: string, areaId?: string): Promise<DataState<DomainRoleV2>> {
    const queryParams = new URLSearchParams();
    if (programmeId) queryParams.set("programme_id", programmeId);
    if (areaId) queryParams.set("area_id", areaId);
    const queryString = queryParams.toString();
    const query = queryString ? `?${queryString}` : "";
    return readThrough(
      `role_${roleKey}_${programmeId ?? "none"}_${areaId ?? "none"}`,
      () => request<DataState<DomainRoleV2>>(
        `/api/career/roles/${encodeURIComponent(roleKey)}${query}`,
        { timeoutMs: CAREER_DETAIL_TIMEOUT_MS },
      ),
      "Understand the job, the bridge skills, and the proof you need to become credible.",
      DETAIL_TTL_MS,
    );
  },

  /** Student boundary: admin retains the raw occupation evidence method. */
  async getRoleV2ForStudent(roleKey: string, programmeId?: string, areaId?: string): Promise<DataState<DomainRoleV2>> {
    return sanitizeStudentDataState(await careerData.getRoleV2(roleKey, programmeId, areaId), sanitizeStudentRole);
  },

  /** Opportunities matched to a programme/domain, eligibility-filtered.
   *  Backed by /api/career/opportunities — returns coming_soon while the
   *  content tables are empty (live data only, no mock rows). */
  async getOpportunities(
    params: {
      programmeId?: string;
      domainId?: string;
      roleId?: string;
      limit?: number;
    } & OpportunityFilter = {},
  ): Promise<DataState<Opportunity[]>> {
    const qs = new URLSearchParams();
    if (params.limit) qs.set("limit", String(params.limit));
    if (params.domainId) qs.set("domain_id", params.domainId);
    if (params.institutionType) qs.set("institution_type", params.institutionType);
    if (params.scope) qs.set("scope", params.scope);
    if (params.type) qs.set("opp_type", params.type);
    if (params.workMode) qs.set("work_mode", params.workMode);
    if (params.likelihood) qs.set("likelihood", params.likelihood);
    if (params.region) qs.set("region", params.region);
    return liveRead(
      `/api/career/opportunities${qs.toString() ? `?${qs.toString()}` : ""}`,
      "We could not load Opportunities. Check your connection and try again.",
    );
  },

  /** A single opportunity's full detail. */
  async getOpportunity(
    opportunityId: string,
  ): Promise<DataState<Opportunity>> {
    return liveRead(
      `/api/career/opportunities/${encodeURIComponent(opportunityId)}`,
      "We could not load this opportunity. Check your connection and try again.",
    );
  },

  /** Organisations (employers) list, optionally filtered. */
  async getOrganisations(
    _params: OpportunityFilter = {},
  ): Promise<DataState<Organisation[]>> {
    // TODO(career-data): GET /api/career/organisations?...
    return comingSoon<Organisation[]>("Discover employers, what they hire for, and where graduates can enter.");
  },

  /** A single organisation profile. */
  async getOrganisation(
    _organisationId: string,
  ): Promise<DataState<Organisation>> {
    // TODO(career-data): GET /api/career/organisations/{id}
    return comingSoon<Organisation>(
      "See what this employer does, the jobs it hires for, and the routes into its team.",
    );
  },

  /** Scholarships — a secondary feature. */
  async getScholarships(): Promise<DataState<Scholarship[]>> {
    return liveRead(`/api/career/scholarships`, "We could not load scholarships. Check your connection and try again.");
  },

  /** Upcoming application windows / deadlines (status derived server-side). */
  async getApplicationWindows(): Promise<DataState<ApplicationWindow[]>> {
    return liveRead(
      `/api/career/application-windows`,
      "We could not load application windows. Check your connection and try again.",
    );
  },

  // ─── User-owned (require an account; guests get `locked`) ────
  /**
   * What the account holds now, with what still waits on this device. When the
   * account cannot be reached: this device's copy, and `meta.fromDevice`.
   * A save the account did not accept stays in the list the same way.
   */
  async getSavedItems({ onLate }: AccountReadOptions<SavedItem[]> = {}): Promise<DataState<SavedItem[]>> {
    const account = careerAccount();
    return orCopyWhenSlow(shareRead("saved_items", account, () => readSavedItems(account)), account, () => savedCopy(account), onLate);
  },

  /**
   * The same list as this device knows it now, without asking the account:
   * `last` gives what is shown by then: the account can answer while this
   * device is read. Null when this device knows nothing.
   */
  async savedItemsHere(last: () => DataState<SavedItem[]> | null): Promise<DataState<SavedItem[]> | null> {
    const account = careerAccount();
    // An item being removed is on the account until the account has answered.
    const here = await savedCopy(account, unansweredOf(account).filter((entry) => !entry.removes));
    if (!here || !isCurrentAccount(account)) return null;
    const waits = (await waitingSavedWrites()).length > 0;
    const before = last();
    const said = before?.status === "real" ? before.meta : { notice: before ? COPY_NOTICE : SLOW_NOTICE, fromDevice: true };
    const notice = said?.notice === NOT_SENT_NOTICE ? undefined : said?.notice;
    const meta = notice ? said : waits ? { notice: NOT_SENT_NOTICE, fromDevice: true } : undefined;
    return { status: "real", data: here.data, ...(meta ? { meta } : {}) };
  },

  saveItem(entityType: SavedEntityType, entityId: string, label?: string): Promise<DataState<SavedItem>> {
    const local: SavedItem = { id: localSavedId({ entityType, entityId }), entityType, entityId, label, createdAt: new Date().toISOString() };
    const showLocal = (items: SavedItem[]) => (items.some((item) => isSameItem(item, local)) ? items : [...items, { ...local, sending: true }]);
    const op = { endpoint: SAVED_ENDPOINT, method: "POST" as const, body: { entityType, entityId, label }, createdAt: Date.now() };
    const account = careerAccount();
    const removing = unansweredOf(account).filter((entry) => entry.removes);
    return savedWrite(local.id, showLocal, op, async () => {
      if (removing.length) {
        // A removal of it that is still on its way could land after the save.
        const known = (await getCachedStale<DataState<SavedItem[]>>("saved_items"))?.data?.find((item) => isSameItem(item, local));
        await Promise.all(removing.filter((entry) => [local.id, known?.id].includes(entry.id)).map((entry) => entry.done));
        if (!isCurrentAccount(account)) return comingSoon<SavedItem>("Couldn't save that right now.");
      }
      const ticket = await beginWrite(SAVED_ENDPOINT);
      const keepCopy = (saved: SavedItem) =>
        changeSavedCopy(ticket.account, (items) => [...items.filter((item) => !isSameItem(item, local)), saved]);
      try {
        const result = await sendInOrder(ticket, (own) =>
          request<DataState<SavedItem>>(SAVED_ENDPOINT, {
            method: "POST",
            body: JSON.stringify({ entityType, entityId, label }),
            ...(own ? { headers: own } : {}),
          }));
        if (result.status === "real" && result.data) {
          await settleSavedItem(ticket, { id: result.data.id, entityType, entityId }).catch(() => undefined);
          await keepCopy(result.data);
        }
        return result;
      } catch (cause) {
        const rejected = rejectedWrite<SavedItem>(cause, "Couldn't save that. Try again.");
        if (rejected) return rejected;
        if (!isCurrentAccount(ticket.account)) return comingSoon<SavedItem>("Couldn't save that right now.");
        try {
          const { id } = await queueWrite(op, ticket.account);
          await keepCopy(local);
          await flushUntilSettled(id);
          return await stillWaits(ticket.account, id)
            ? pending<SavedItem>(SAVED_ON_DEVICE)
            : { status: "real", data: { ...local, sent: true } };
        } catch {
          return comingSoon<SavedItem>("Couldn't save that right now.");
        }
      }
    });
  },

  removeSavedItem(savedItemId: string): Promise<DataState<null>> {
    // A save of it that is still on its way could land after the removal.
    const saving = unanswered.filter((entry) => entry.id === savedItemId).map((entry) => entry.done);
    const without = (items: SavedItem[]) => items.filter((item) => item.id !== savedItemId);
    const pathTo = (id: string) => `${SAVED_ENDPOINT}/${encodeURIComponent(id)}`;
    const op = { endpoint: pathTo(savedItemId), method: "DELETE" as const, item: isOnlyOnDevice({ id: savedItemId }) ? savedItemId : undefined, createdAt: Date.now() };
    return savedWrite(savedItemId, without, op, async () => {
      const ticket = await beginWrite(SAVED_ENDPOINT);
      const { account } = ticket;
      const known = (await getCachedStale<DataState<SavedItem[]>>("saved_items"))?.data?.find((item) => item.id === savedItemId);
      // Once a removal waits, the item is no longer in the copy.
      op.item ??= known ? localSavedId(known) : (await waitingSavedWrites()).find((waiting) => waiting.endpoint === op.endpoint)?.item;
      let id = savedItemId;
      if (isOnlyOnDevice({ id })) {
        await Promise.all(saving);
        const local = await removeLocalSave(account, id).catch(() => ({ removed: false, idOnAccount: undefined }));
        if (!local.idOnAccount) {
          return local.removed ? { status: "real", data: null } : error<null>("Couldn't remove that. Try again when you are online.");
        }
        id = local.idOnAccount;
      }
      const dropFromCopy = () => changeSavedCopy(account, (items) => items.filter((item) => item.id !== id));
      const endpoint = pathTo(id);
      try {
        const result = await sendInOrder(ticket, async (own) => {
          // Another device may have saved an item that also waits here. Sent later, that save would bring it back.
          const same = (await getCachedStale<DataState<SavedItem[]>>("saved_items"))?.data?.find((item) => item.id === id);
          if (same) await cancelQueuedSave(account, same.entityType, same.entityId);
          return request<DataState<null>>(endpoint, { method: "DELETE", ...(own ? { headers: own } : {}) });
        });
        if (result.status === "real") await dropFromCopy();
        return result;
      } catch (cause) {
        // 404: the item is already gone on the server, so the removal succeeded.
        if (cause instanceof ApiError && cause.status === 404) {
          await dropFromCopy();
          return { status: "real", data: null };
        }
        const rejected = rejectedWrite<null>(cause, "Couldn't remove that. Try again.");
        if (rejected) return rejected;
        if (!isCurrentAccount(account)) return comingSoon<null>();
        try {
          const queued = await queueWrite({ ...op, endpoint }, account);
          await dropFromCopy();
          await flushUntilSettled(queued.id);
          return await stillWaits(account, queued.id) ? pending<null>(REMOVED_ON_DEVICE) : { status: "real", data: null };
        } catch {
          return comingSoon<null>();
        }
      }
    });
  },

  async getNotes(
    entityType: SavedEntityType,
    entityId: string,
  ): Promise<DataState<Note[]>> {
    const qs = new URLSearchParams({
      entity_type: entityType,
      entity_id: entityId,
    });
    return liveRead(`/api/career/notes?${qs.toString()}`, NOTES_READ_FAILED);
  },

  /** Every note the user has written, for the My World notes hub (grouped by
   *  `category` in the UI). Distinct from {@link getNotes}, which is scoped to a
   *  single entity's detail screen. */
  async getAllNotes(): Promise<DataState<Note[]>> {
    const notes = await liveRead<Note[]>(`/api/career/notes`, NOTES_READ_FAILED);
    rememberReadNotes(notes.data);
    return cleanNotes(notes);
  },

  // ─── Phase 7: pivot / bridge / career-changer ────────────────
  /** Career-changer pivot (Scenario A): ranked domains by transferable-skill overlap. */
  async getPivot(fromDomainKey: string): Promise<DataState<PivotResult>> {
    return liveRead(
      `/api/career/pivot?from_domain_key=${encodeURIComponent(fromDomainKey)}`,
      "We could not load the fields you can move into. Check your connection and try again.",
    );
  },

  /** Career-changer gap analysis (Scenario B1/B2): overlap with a target domain or role. */
  async getPivotGap(
    fromDomainKey: string,
    toDomainKey?: string,
    toRoleKey?: string,
  ): Promise<DataState<any>> {
    try {
      const params = new URLSearchParams({ from_domain_key: fromDomainKey });
      if (toDomainKey) params.set("to_domain_key", toDomainKey);
      if (toRoleKey) params.set("to_role_key", toRoleKey);
      return await request<DataState<any>>(
        `/api/career/pivot/gap?${params.toString()}`,
      );
    } catch {
      return comingSoon<any>("Gap analysis is temporarily unavailable.");
    }
  },

  /** Save the user's prior field (domain) selection during onboarding. */
  async savePriorField(domainKey: string): Promise<DataState<{ priorFieldDomainKey: string }>> {
    try {
      return await request<DataState<{ priorFieldDomainKey: string }>>(
        `/api/career/saved/prior-field`,
        { method: "POST", body: JSON.stringify({ domainKey }) },
      );
    } catch {
      return comingSoon<{ priorFieldDomainKey: string }>(
        "Could not save prior field.",
      );
    }
  },

  // ─── Phase 8: admission intelligence ─────────────────────────
  /** Admission insight for a specific programme. */
  async getAdmissionInsight(programmeId: string): Promise<DataState<AdmissionInsight>> {
    try {
      return await request<DataState<AdmissionInsight>>(
        `/api/admission/jamb/${encodeURIComponent(programmeId)}/insight`,
      );
    } catch {
      return comingSoon<AdmissionInsight>(
        "Admission data is being compiled.",
      );
    }
  },

  /** Active admission snapshot version. */
  async getAdmissionSnapshot(): Promise<DataState<AdmissionSnapshotVersion>> {
    try {
      return await request<DataState<AdmissionSnapshotVersion>>(
        `/api/admission/snapshot`,
      );
    } catch {
      return comingSoon<AdmissionSnapshotVersion>(
        "Admission snapshot is being compiled.",
      );
    }
  },

  /** National JAMB minimum floor score. */
  async getJambFloor(year?: number): Promise<DataState<NationalJambFloor>> {
    try {
      const qs = year ? `?year=${year}` : "";
      return await request<DataState<NationalJambFloor>>(
        `/api/admission/floor${qs}`,
      );
    } catch {
      return comingSoon<NationalJambFloor>(
        "JAMB floor is temporarily unavailable.",
      );
    }
  },

  /** Programme × school cut-offs. */
  async getCutoffs(
    params: { schoolId?: string; programmeId?: string; year?: number; form?: "UTME" | "DE" } = {},
  ): Promise<DataState<ProgrammeSchoolCutoff[]>> {
    try {
      const qs = new URLSearchParams();
      if (params.schoolId) qs.set("school_id", params.schoolId);
      if (params.programmeId) qs.set("programme_id", params.programmeId);
      if (params.year) qs.set("year", String(params.year));
      if (params.form) qs.set("form", params.form);
      return await request<DataState<ProgrammeSchoolCutoff[]>>(
        `/api/admission/cutoffs${qs.toString() ? `?${qs.toString()}` : ""}`,
      );
    } catch {
      return comingSoon<ProgrammeSchoolCutoff[]>(
        "Cut-offs are temporarily unavailable.",
      );
    }
  },

  /** School aggregate formula (JAMB% + O'level%). */
  async getSchoolFormula(
    schoolId: string,
    year?: number,
  ): Promise<DataState<SchoolAggregateFormula | null>> {
    try {
      const qs = new URLSearchParams({ school_id: schoolId });
      if (year) qs.set("year", String(year));
      return await request<DataState<SchoolAggregateFormula | null>>(
        `/api/admission/formula?${qs.toString()}`,
      );
    } catch {
      return comingSoon<SchoolAggregateFormula | null>(
        "Formula data is temporarily unavailable.",
      );
    }
  },

  /** National broad-course competitiveness. */
  async getCompetitiveness(
    year?: number,
    broadCourse?: string,
  ): Promise<DataState<CourseCompetitiveness[]>> {
    try {
      const qs = new URLSearchParams();
      if (year) qs.set("year", String(year));
      if (broadCourse) qs.set("broad_course", broadCourse);
      const q = qs.toString();
      return await request<DataState<CourseCompetitiveness[]>>(
        `/api/admission/competitiveness${q ? `?${q}` : ""}`,
      );
    } catch {
      return comingSoon<CourseCompetitiveness[]>(
        "Competitiveness data is temporarily unavailable.",
      );
    }
  },

  /** Typeahead over universities with admission data (onboarding picker). */
  async searchAdmissionSchools(
    q: string,
    institutionType?: string,
  ): Promise<DataState<AdmissionSchool[]>> {
    const key = `admission-schools:v2:${institutionType ?? "university"}:${q.trim().toLowerCase()}`;
    const state = await readThrough(
      key,
      async () => {
        const qs = new URLSearchParams();
        qs.set("q", q);
        if (institutionType) qs.set("institution_type", institutionType);
        return request<DataState<AdmissionSchool[]>>(
          `/api/admission/schools?${qs.toString()}`,
        );
      },
      "University search is temporarily unavailable. Please try again.",
      SEARCH_TTL_MS,
    );
    return state;
  },

  // ─── Note management (used by My World) ───────────────────────
  /**
   * The SINGLE note-save mutation for the whole app. Both the per-entity
   * NotesWidget and the global NoteButton go through here, so one payload shape
   * and one offline behaviour serve every note the user writes.
   *
   * A note on an item goes into the write queue first and is sent from there at
   * once. The queue has one note per item, the newest, and sends one at a time
   * in all tabs, so an older text never replaces or follows a newer one. A note
   * that belongs to no item is sent directly, and queued when that fails. What
   * still waits gives an honest `pending` envelope rather than a false "saved".
   *
   * A note that may have arrived already is looked up on the account first. If
   * that gives no list, it waits and is not sent.
   *
   * A queued note the server refuses is an `error`, not `pending`: it is not
   * waiting for a connection and is not sent again until the next save.
   */
  upsertNote(entityType: NoteEntityType, entityId: string | undefined, body: string): Promise<DataState<Note>> {
    // One id from the press on: two notes that belong to no item can have the same words.
    const op = { id: newWriteId(), endpoint: "/api/career/notes", method: "POST" as const, body: { entityType, entityId, body } };
    const account = careerAccount();
    const done = whileUnanswered(op, () => careerData.sendNote(account, op.body, op.id));
    if (entityId) rememberNoteSave(entityType, entityId, { body, done });
    return done;
  },

  /** upsertNote's own steps: send it, or keep it here when that fails. */
  async sendNote(account: CareerAccount | null, payload: { entityType: NoteEntityType; entityId?: string; body: string }, writeId: string): Promise<DataState<Note>> {
    const { entityType, entityId, body } = payload;
    const sendNow = () => sendAs(account, (own) =>
      request<DataState<Note>>(`/api/career/notes`, {
        method: "POST",
        body: JSON.stringify(payload),
        ...(own ? { headers: own } : {}),
      }));
    const again = entityId ? sameNoteAgain(payload) : false;
    if (!entityId) {
      try {
        return await sendNow();
      } catch (cause) {
        const rejected = rejectedWrite<Note>(cause, "Couldn't save that note. Try again.");
        if (rejected) return rejected;
      }
    }
    try {
      const queued = await queueNote(payload, account, writeId, again).catch((cause) => { if (!entityId) throw cause; });
      if (!queued) {
        // This device cannot keep it. After what is being sent now, and nothing older after it.
        const older = entityId ? await waitingNoteIds(entityType, entityId) : [];
        return await takeTurn(account, async () => {
          if (entityId && again) {
            const arrived = isLatestNote((await careerData.getNotes(entityType as SavedEntityType, entityId)).data, body);
            if (arrived === null) return comingSoon<Note>("Couldn't save that note right now.");
            if (arrived) {
              await dropNotes(account, older);
              return { status: "real", data: null };
            }
          }
          const result = await sendNow();
          if (result.status === "real") await dropNotes(account, older);
          return result;
        });
      }
      const { id } = queued;
      let outcome = await flushUntilSettled(id);
      // Once more at once, as a connection can fail for a moment.
      if (outcome.noAnswer && entityId) outcome = await flushUntilSettled(id);
      const { sent, refused, signIn } = outcome;
      if (sent) return { status: "real", data: null };
      if (!isCurrentAccount(account)) return comingSoon<Note>("Couldn't save that note right now.");
      if (signIn) return locked<Note>("Sign in again to save this.");
      if (refused) {
        // General notes have no page of their own: the caller still has the text.
        if (!entityId) await dropRefusedWrite(id);
        return error<Note>("Your note wasn't accepted, so it isn't saved to your account.");
      }
      return pending<Note>(HELD_ON_DEVICE);
    } catch (cause) {
      return rejectedWrite<Note>(cause, "Couldn't save that note. Try again.") ?? comingSoon<Note>("Couldn't save that note right now.");
    }
  },

  /**
   * Change or delete a note that is on the account. Another text that still
   * waits here for the same item goes before an edit, as it would otherwise
   * follow it and become the latest note again.
   */
  async changeStoredNote<T>(noteId: string, isEdit: boolean, send: () => Promise<DataState<T>>): Promise<DataState<T>> {
    const account = careerAccount();
    const note = readNote(noteId);
    const waitingHere = async () => {
      const queued = note?.entityId ? await queuedNote(note.entityType, note.entityId) : null;
      return queued?.refused ? null : queued;
    };
    const waiting = await waitingHere();
    if (waiting && waiting.body === note?.body) {
      // The waiting one is this very note: it did arrive.
      return takeTurn(account, async () => {
        const result = await send();
        if (result.status === "real") await dropNotes(account, [waiting.id]);
        return result;
      });
    }
    if (!waiting || !isEdit) return send();
    await flushUntilSettled(waiting.id);
    return (await waitingHere())?.id === waiting.id
      ? comingSoon<T>("A newer note on this item is still waiting to be sent, so this change wasn't saved. Try again once it has been sent.")
      : send();
  },

  updateNote(
    noteId: string,
    body?: string,
    category?: string,
    entityLabel?: string,
  ): Promise<DataState<Note>> {
    return whileUnanswered({ endpoint: "/api/career/notes", method: "POST", body: { id: noteId } }, async () => {
      try {
        const payload: Record<string, string> = { id: noteId };
        if (body !== undefined) payload.body = body;
        if (category !== undefined) payload.category = category;
        if (entityLabel !== undefined) payload.entityLabel = entityLabel;
        // Backend upserts on POST /notes when an `id` is present.
        return await careerData.changeStoredNote(noteId, true, () => request<DataState<Note>>(`/api/career/notes`, {
          method: "POST",
          body: JSON.stringify(payload),
        }));
      } catch {
        return comingSoon<Note>("Updating notes is temporarily unavailable.");
      }
    });
  },

  deleteNote(noteId: string): Promise<DataState<null>> {
    return whileUnanswered({ endpoint: "/api/career/notes", method: "DELETE", item: noteId }, async () => {
      try {
        return await careerData.changeStoredNote(noteId, false, () => request<DataState<null>>(
          `/api/career/notes/${encodeURIComponent(noteId)}`,
          { method: "DELETE" },
        ));
      } catch {
        return comingSoon<null>("Deleting notes is temporarily unavailable.");
      }
    });
  },

  async getSubscriptions(): Promise<DataState<Subscription[]>> {
    try {
      return await request<DataState<Subscription[]>>(
        `/api/career/subscriptions`,
      );
    } catch {
      return comingSoon<Subscription[]>(
        "Subscriptions are temporarily unavailable.",
      );
    }
  },

  subscribe(
    target: SubscriptionTarget,
    targetId: string,
  ): Promise<DataState<Subscription>> {
    return whileChanging("subscription", async () => {
      try {
        return await request<DataState<Subscription>>(
          `/api/career/subscriptions`,
          { method: "POST", body: JSON.stringify({ target, targetId }) },
        );
      } catch {
        return comingSoon<Subscription>("Couldn't subscribe right now.");
      }
    });
  },

  unsubscribe(subscriptionId: string): Promise<DataState<null>> {
    return whileChanging("subscription", async () => {
      try {
        return await request<DataState<null>>(
          `/api/career/subscriptions/${encodeURIComponent(subscriptionId)}`,
          { method: "DELETE" },
        );
      } catch {
        return comingSoon<null>();
      }
    });
  },

  // ─── Phase 7: elite pathways · bridge · special flows ────────
  /** Evidence-gated elite routes for the Elite Pathways hub; no fixed count. */
  async getElitePathways(): Promise<DataState<ElitePathwaySummary[]>> {
    return liveRead(`/api/career/elite-pathways`, "We could not load the published pathways. Check your connection and try again.");
  },

  /** A single elite pathway (Formation / Pinnacle / bridge plan). */
  async getElitePathway(pathwayId: string): Promise<DataState<ElitePathway>> {
    return liveRead(
      `/api/career/elite-pathways/${encodeURIComponent(pathwayId)}`,
      "We could not load this pathway. Check your connection and try again.",
    );
  },

  /** "Is Elite Right For Me" self-check questions (scored client-side). */
  async getEliteReadiness(): Promise<DataState<EliteReadinessQuestion[]>> {
    // TODO(career-data): GET /api/career/elite-pathways/readiness
    return comingSoon<EliteReadinessQuestion[]>(
      "Check fit, trade-offs, and starting point before committing to an elite path.",
    );
  },

  /** A 6-layer bridge plan (Model 5) for a (start → destination) pair. */
  async getBridgePlan(bridgePlanId: string): Promise<DataState<BridgePlan>> {
    return liveRead(
      `/api/career/bridge-plans/${encodeURIComponent(bridgePlanId)}`,
      "We could not load the steps for this pathway. Check your connection and try again.",
    );
  },

  /** PhD non-academic routes (+ the PhD-quant standalone). */
  async getPhdRoutes(): Promise<DataState<PhdRoute[]>> {
    // TODO(career-data): GET /api/career/phd-routes
    return comingSoon<PhdRoute[]>("Map a doctorate into research, policy, quant, consulting, R&D, or venture paths.");
  },

  /** Career-changer paths (4 types) + their skills-translation matrices. */
  async getCareerChangerPaths(): Promise<DataState<CareerChangerPath[]>> {
    // TODO(career-data): GET /api/career/career-changer
    return comingSoon<CareerChangerPath[]>(
      "Translate your current experience into nearby changes, fast-stability routes, and longer-term paths.",
    );
  },

  /** Qualification-upgrade routes (e.g. OND → Direct Entry → B.Sc). */
  async getQualificationUpgrades(): Promise<
    DataState<QualificationUpgrade[]>
  > {
    // TODO(career-data): GET /api/career/qualification-upgrades
    return comingSoon<QualificationUpgrade[]>(
      "Move from OND, HND, NCE, or field credentials into recognised degree and professional routes.",
    );
  },

  /** Chartership / credentials engine (CFA, COREN/ELR, ICAN/ACCA, PLAB…). */
  async getCharterships(): Promise<DataState<Chartership[]>> {
    // TODO(career-data): GET /api/career/charterships
    return comingSoon<Chartership[]>(
      "Find credentials that travel, the exemptions you can claim, and where recognition is limited.",
    );
  },

  // ── Expert mapping feedback ────────────────────────────────
  /** Get all mapping feedback items (expert review dashboard). */
  async getFeedback(): Promise<DataState<MappingFeedback[]>> {
    try {
      return await request<DataState<MappingFeedback[]>>(`/api/career/feedback`);
    } catch {
      return comingSoon<MappingFeedback[]>("Mapping feedback is being populated.");
    }
  },

  /** Submit a single mapping feedback item. */
  async submitFeedback(
    edgeType: string,
    sourceId: string,
    targetId: string,
    feedbackType: FeedbackType,
    notes?: string,
  ): Promise<DataState<MappingFeedback>> {
    try {
      return await request<DataState<MappingFeedback>>(`/api/career/feedback`, {
        method: "POST",
        body: JSON.stringify({ edgeType, sourceId, targetId, feedbackType, notes }),
      });
    } catch {
      return comingSoon<MappingFeedback>("Feedback submission is temporarily unavailable.");
    }
  },
};

export type CareerDataClient = typeof careerData;
