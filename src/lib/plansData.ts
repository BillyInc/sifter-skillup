/**
 * Client for saved career plans (`/api/career/plans`).
 *
 * Rules this module keeps:
 *  - Owner-bound. Every request, reads included, carries the exact token that
 *    was checked to belong to `userId`; an answer that arrives after the
 *    session changed is discarded and never cached.
 *  - In the native app the career cache holds a read-only copy for when there
 *    is no connection. Never on web: there the cache's key is stored beside the
 *    data, and both outlive the tab and an expired session, so a plan could be
 *    read by whoever uses the browser next.
 *  - Writes never enter the career write queue: it treats 409 as finished, so
 *    a conflicting edit would disappear without anyone being told.
 *  - Nothing the person typed is lost: a failed save says what happened and
 *    hands their edit back. Nothing is merged or overwritten for them.
 *  - Messages are written here. Server text is only matched against, never
 *    shown (a proxy can answer with a page of HTML), and nothing is logged.
 */
import AsyncStorage from "@react-native-async-storage/async-storage";
import * as Crypto from "expo-crypto";
import { Platform } from "react-native";
import type { CareerPlan, PlanChanges, PlanEntry, SavedPlan } from "../types/careerPlan";
import type { DataState } from "../types/career";
import { request } from "./api";
import { getCachedStale, setCached, whileChanging } from "./careerCache";
import { ApiError } from "./errors";
import { isCachedPlansKey } from "./localUserState";
import { FINISH_ERROR_SESSION_CHANGED, SessionChangedError, checkedWriteHeaders } from "./onboardingDraft";
import { MAX_PLANS, applyPlanChanges, planProblemMessage, readPlanEntry, samePlanContent, type PlanResult } from "./planModel";

const BASE = "/api/career/plans";
/** Also listed in localUserState so that every account's copy can be removed. */
export const PLANS_CACHE_KEY = "career_plans_v1";
const CACHE_TTL_MS = 24 * 60 * 60 * 1000;

export type PlanFailure =
  | "offline" // no answer from the server
  | "unavailable" // the server answered, but could not do it
  | "signed_out"
  | "session_changed"
  | "guest"
  | "not_eligible"
  | "profile_changed"
  | "limit"
  | "target_unavailable" // not in the catalogue
  | "target_area"
  | "target_unknown" // could not be checked: never say it was removed
  | "invalid"
  | "closed"
  | "unreadable"
  | "not_found"
  | "id_taken";

export const PLAN_FAILURE_MESSAGE: Record<PlanFailure, string> = {
  offline: "We could not reach Sifter. Check your connection and try again.",
  unavailable: "Plans are temporarily unavailable. Try again.",
  signed_out: "Sign in to see and save your plans.",
  session_changed: FINISH_ERROR_SESSION_CHANGED,
  guest: "Create an account to save a plan.",
  not_eligible: "Saved plans are for graduates and professionals.",
  profile_changed: "Your profile has changed. Reload and try again.",
  limit: `You can have up to ${MAX_PLANS} plans. Delete one to add another.`,
  target_unavailable: "That target is not in the catalogue. Choose another one.",
  target_area: "That specialisation is not part of this job's field. Choose the job again.",
  target_unknown: "We could not check this target. Try again.",
  invalid: "Some details could not be saved. Check them and try again.",
  closed: "Reopen this plan to edit it.",
  unreadable: "This plan cannot be edited here.",
  not_found: "This plan was deleted. What you typed has not been saved.",
  id_taken: "This plan could not be saved. Try again.",
};

/** A write with no clear answer may still have been saved. */
export const PLAN_UNCONFIRMED_MESSAGE =
  "We could not confirm that this was saved. What you typed is still here. Try again.";
export const PLAN_CONFLICT_MESSAGE =
  "This plan was changed somewhere else. What you typed is still here. Choose which version to keep.";

interface Failed {
  ok: false;
  reason: PlanFailure;
  message: string;
}

export type PlansList =
  /** `readOnly` with `loadedAt`: the last loaded copy, shown because the server did not answer. Native app only. */
  | { ok: true; plans: PlanEntry[]; loadedAt: string; readOnly: boolean }
  /** The feature is not on this server: hide it, do not show an error. */
  | { ok: false; reason: "hidden" }
  | Failed;

/**
 * `unconfirmed`: the save may or may not have reached the account. Repeating
 * the same call is safe (same id for a new plan, same base for an edit).
 */
export type PlanWriteFailed = Failed & { unconfirmed?: true };

export type PlanCreated =
  | { ok: true; entry: SavedPlan }
  /** An earlier try with this id was saved with different content. `saved` is that plan. */
  | { ok: false; reason: "saved_differently"; message: string; saved: SavedPlan; yours: CareerPlan }
  | PlanWriteFailed;

export type PlanUpdated =
  /** `recovered`: an earlier try had already been saved. */
  | { ok: true; entry: SavedPlan; recovered?: true }
  /** Nothing was written. Save `yours` on top of `current`, or keep `current`. */
  | { ok: false; reason: "conflict"; message: string; current: SavedPlan; yours: PlanChanges }
  | PlanWriteFailed;

const failed = (reason: PlanFailure, message = PLAN_FAILURE_MESSAGE[reason]): Failed => ({ ok: false, reason, message });

const invalid = (result: Extract<PlanResult, { ok: false }>): Failed =>
  failed("invalid", planProblemMessage(result.problem, result.field));

/** A new plan's id. Make it once per plan being saved and reuse it for every retry. */
export function newPlanId(): string {
  for (const make of [() => globalThis.crypto.randomUUID(), () => Crypto.randomUUID()]) {
    try {
      const id = make();
      if (id) return id;
    } catch {
      // Not available on this platform: try the next one.
    }
  }
  return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, (c) => {
    const r = Math.floor(Math.random() * 16);
    return (c === "x" ? r : (r & 0x3) | 0x8).toString(16);
  });
}

// ─── Requests ────────────────────────────────────────────────────

type Answer = { ok: true; state: DataState<unknown> } | { ok: false; failure: Failed; status?: number; detail: string };

async function ownerHeaders(userId: string | null | undefined): Promise<Record<string, string> | Failed> {
  try {
    // undefined means there is no account to check against: send nothing.
    return (await checkedWriteHeaders(userId)) ?? failed("signed_out");
  } catch (cause) {
    return failed(cause instanceof SessionChangedError ? "session_changed" : "unavailable");
  }
}

const isFailed = (value: Record<string, string> | Failed): value is Failed => (value as Failed).ok === false;

/** The server's own wording, from backend/routes/plans_routes.py and career_plans.py. */
const SERVER_REASONS: readonly [status: number, text: string, reason: PlanFailure][] = [
  [403, "Create an account", "guest"],
  [403, "graduates and professionals", "not_eligible"],
  [404, "Plan not found", "not_found"],
  [409, "Your profile has changed", "profile_changed"],
  [422, "plans. Delete one", "limit"],
  [422, "not in the catalogue", "target_unavailable"],
  [422, "not part of this role's field", "target_area"],
  [503, "check this target", "target_unknown"],
];

function failureOf(status: number, detail: string): Failed {
  const known = SERVER_REASONS.find(([s, part]) => s === status && detail.includes(part));
  if (known) return failed(known[2]);
  if (status === 401) return failed("signed_out");
  if (status !== 422) return failed("unavailable");
  if (detail.includes("cannot include phone numbers")) return failed("invalid", "Remove phone numbers, email addresses and links, then try again.");
  if (detail.includes("too long to save")) return failed("invalid", "This plan is too long to save. Shorten some of the text.");
  return failed("invalid");
}

async function send(userId: string | null | undefined, path: string, init: RequestInit = {}): Promise<Answer> {
  const headers = await ownerHeaders(userId);
  if (isFailed(headers)) return { ok: false, failure: headers, detail: "" };
  let answer: Answer;
  try {
    answer = { ok: true, state: (await request<DataState<unknown> | null>(path, { ...init, headers })) ?? { status: "error", data: null } };
  } catch (cause) {
    answer = cause instanceof ApiError
      ? { ok: false, failure: failureOf(cause.status, cause.message), status: cause.status, detail: cause.message }
      : { ok: false, failure: failed("offline"), detail: "" };
  }
  // The session may have changed while waiting. The answer belongs to the
  // account that asked, so it must not reach whoever is signed in now.
  const still = await ownerHeaders(userId);
  return isFailed(still) ? { ok: false, failure: still, detail: "" } : answer;
}

const body = (value: unknown): RequestInit => ({ body: JSON.stringify(value) });

/** True when the request may have been carried out although no success was seen. */
function mayHaveSaved(answer: Extract<Answer, { ok: false }>): boolean {
  if (answer.failure.reason === "offline") return true;
  if (answer.failure.reason === "target_unknown") return false; // refused before writing
  return answer.failure.reason === "unavailable" && (answer.status === undefined || answer.status >= 500 || answer.status < 300);
}

const writeFailure = (answer: Extract<Answer, { ok: false }>): PlanWriteFailed =>
  mayHaveSaved(answer) ? { ...answer.failure, message: PLAN_UNCONFIRMED_MESSAGE, unconfirmed: true } : answer.failure;

// ─── Read-only copy ──────────────────────────────────────────────

/** The server's rows as received, so a newer app version can read them again. */
interface CachedPlans {
  ownerId: string;
  loadedAt: string;
  rows: unknown[];
}

let cacheTail: Promise<unknown> = Promise.resolve();
/** Raised by every write, so a list read that started earlier is not kept. */
let writes = 0;

function inOrder<T>(work: () => Promise<T>): Promise<T> {
  const result = cacheTail.then(work, work);
  cacheTail = result.catch(() => undefined);
  return result;
}

const KEEPS_COPY = Platform.OS !== "web";

/** Remove any copy an earlier build stored in this browser, for every account. */
async function removeWebCopies(): Promise<void> {
  if (KEEPS_COPY) return;
  try {
    const keys = (await AsyncStorage.getAllKeys()).filter(isCachedPlansKey);
    if (keys.length) await AsyncStorage.multiRemove(keys);
  } catch {
    // Best effort: sign-out removes them too.
  }
}

async function readCopy(userId: string): Promise<CachedPlans | null> {
  if (!KEEPS_COPY) return null;
  const copy = await getCachedStale<CachedPlans>(PLANS_CACHE_KEY);
  return copy && copy.ownerId === userId && Array.isArray(copy.rows) && typeof copy.loadedAt === "string" ? copy : null;
}

/** Store a copy only while `userId` is still the signed-in account. */
async function storeCopy(userId: string, copy: CachedPlans): Promise<void> {
  if (!KEEPS_COPY) return;
  if (isFailed(await ownerHeaders(userId))) return;
  await setCached(PLANS_CACHE_KEY, copy, CACHE_TTL_MS);
}

const rowId = (row: unknown) => (row as { id?: unknown } | null)?.id;

/** Keep the copy true after a write. Without a full copy there is nothing to change. */
function replaceInCopy(userId: string, id: string, row: unknown | null): Promise<void> {
  writes += 1;
  return inOrder(async () => {
    const copy = await readCopy(userId);
    if (!copy) return;
    const others = copy.rows.filter((r) => rowId(r) !== id);
    await storeCopy(userId, { ...copy, rows: row ? [row, ...others] : others });
  });
}

const entriesOf = (rows: readonly unknown[]) => rows.map(readPlanEntry);

// ─── List ────────────────────────────────────────────────────────

/**
 * Own plans, newest change first. A failed read is a failure or the saved copy
 * marked `readOnly`, never an empty list. On web it is always a failure.
 */
async function list(userId: string | null | undefined): Promise<PlansList> {
  await removeWebCopies();
  const startedAt = writes;
  const answer = await send(userId, BASE);
  const owner = userId as string; // send() refuses a missing id
  if (answer.ok) {
    if (answer.state.status === "coming_soon") return { ok: false, reason: "hidden" };
    const rows = answer.state.status === "real" && Array.isArray(answer.state.data) ? answer.state.data : null;
    const plans = rows && entriesOf(rows);
    if (rows && plans && plans.every((p) => p !== null)) {
      const loadedAt = new Date().toISOString();
      await inOrder(async () => {
        if (writes === startedAt) await storeCopy(owner, { ownerId: owner, loadedAt, rows });
      });
      return { ok: true, plans: plans as PlanEntry[], loadedAt, readOnly: false };
    }
  } else if (answer.status === 404 || answer.status === 405) {
    return { ok: false, reason: "hidden" }; // an older server without this endpoint
  } else if (answer.failure.reason !== "offline" && answer.failure.reason !== "unavailable") {
    return answer.failure;
  }
  const copy = await inOrder(() => readCopy(owner));
  if (copy) {
    const still = await ownerHeaders(owner);
    if (isFailed(still)) return still;
    const plans = entriesOf(copy.rows).filter((p): p is PlanEntry => p !== null);
    return { ok: true, plans, loadedAt: copy.loadedAt, readOnly: true };
  }
  return answer.ok ? failed("unavailable") : answer.failure;
}

/**
 * After a 409: the saved version now, straight from the server (a cached copy
 * is not good enough). Not being able to look leaves the save unconfirmed.
 */
async function reload(userId: string | null | undefined, id: string): Promise<PlanEntry | null | PlanWriteFailed> {
  const latest = await list(userId);
  if (!latest.ok && latest.reason !== "hidden" && latest.reason !== "offline" && latest.reason !== "unavailable") return latest;
  if (!latest.ok || latest.readOnly) return unconfirmed();
  return latest.plans.find((p) => p.id === id.toLowerCase()) ?? null;
}

const isEntry = (value: PlanEntry | Failed): value is PlanEntry => "readable" in value;

/** The saved plan in a successful answer. Anything else is "not confirmed". */
async function saved(userId: string, id: string, state: DataState<unknown>): Promise<SavedPlan | null> {
  const entry = state.status === "real" ? readPlanEntry(state.data) : null;
  if (!entry?.readable || entry.id !== id) return null;
  await replaceInCopy(userId, id, state.data);
  return entry;
}

const unconfirmed = (): PlanWriteFailed => ({ ...failed("unavailable", PLAN_UNCONFIRMED_MESSAGE), unconfirmed: true });

// ─── Writes ──────────────────────────────────────────────────────

/**
 * Save a new plan. `id` comes from newPlanId() and must stay the same for every
 * retry of this plan: that is what makes a repeat return the first save instead
 * of making a second one. Use a new id only after `id_taken`.
 */
async function create(userId: string | null | undefined, id: string, plan: CareerPlan): Promise<PlanCreated> {
  const checked = applyPlanChanges(plan, {});
  if (!checked.ok) return invalid(checked);
  const planId = id.toLowerCase();
  const answer = await send(userId, BASE, { method: "POST", ...body({ id: planId, plan: checked.plan }) });
  if (answer.ok) {
    const entry = await saved(userId as string, planId, answer.state);
    return entry ? { ok: true, entry } : unconfirmed();
  }
  if (answer.status !== 409 || answer.failure.reason === "profile_changed") return writeFailure(answer);
  // The id is in use. If the plan is in this account, an earlier try got
  // through before the person changed the form.
  const current = await reload(userId, planId);
  if (!current) return failed("id_taken");
  if (!isEntry(current)) return current;
  if (!current.readable) return failed("unreadable");
  if (samePlanContent(current.plan, checked.plan)) return { ok: true, entry: current };
  return { ok: false, reason: "saved_differently", message: PLAN_CONFLICT_MESSAGE, saved: current, yours: checked.plan };
}

/**
 * Edit a plan. A field that is absent or undefined is left as it is; use null
 * or [] to clear one. `base` is the version the person was looking at. To keep their
 * edit after a conflict, call again with `base` set to the returned `current`.
 */
async function update(userId: string | null | undefined, base: SavedPlan, changes: PlanChanges): Promise<PlanUpdated> {
  const fields = (Object.keys(changes) as (keyof PlanChanges)[]).filter((field) => changes[field] !== undefined);
  const wanted = applyPlanChanges(base.plan, changes);
  if (!wanted.ok) return invalid(wanted);
  if (!fields.length) return failed("invalid", "There is nothing to change.");
  if (base.plan.state === "closed" && wanted.plan.state === "closed") return failed("closed");
  const clean = Object.fromEntries(fields.map((field) => [field, wanted.plan[field]])) as PlanChanges;
  const answer = await send(userId, `${BASE}/${encodeURIComponent(base.id)}`, {
    method: "PATCH",
    ...body({ revision: base.revision, changes: clean }),
  });
  if (answer.ok) {
    const entry = await saved(userId as string, base.id, answer.state);
    return entry ? { ok: true, entry } : unconfirmed();
  }
  if (answer.failure.reason === "not_found") {
    await replaceInCopy(userId as string, base.id, null);
    return answer.failure;
  }
  if (answer.status !== 409) return writeFailure(answer);
  const current = await reload(userId, base.id);
  if (!current) return failed("not_found");
  if (!isEntry(current)) return current;
  if (!current.readable) return failed("unreadable");
  // The answer to an earlier try can be lost after it was saved; the retry then
  // conflicts with the person's own edit. If every edited field already holds
  // what they asked for, it is saved and there is nothing to choose.
  const again = applyPlanChanges(current.plan, clean);
  if (again.ok && samePlanContent(again.plan, current.plan)) return { ok: true, entry: current, recovered: true };
  if (current.revision === base.revision && current.plan.state === "closed") return failed("closed");
  return { ok: false, reason: "conflict", message: PLAN_CONFLICT_MESSAGE, current, yours: clean };
}

/** Delete a plan, readable or not. Repeating it is safe. */
async function remove(userId: string | null | undefined, id: string): Promise<{ ok: true } | PlanWriteFailed> {
  const answer = await send(userId, `${BASE}/${encodeURIComponent(id)}`, { method: "DELETE" });
  if (!answer.ok) {
    return mayHaveSaved(answer)
      ? { ...answer.failure, message: "We could not confirm that this plan was deleted. Try again.", unconfirmed: true }
      : answer.failure;
  }
  if (answer.state.status !== "real") return failed("unavailable");
  await replaceInCopy(userId as string, id, null);
  return { ok: true };
}

type Write<Args extends unknown[], T> = (...args: Args) => Promise<T>;
/** The question before a sign-out names a plan until the account has answered. */
const named = <Args extends unknown[], T>(write: Write<Args, T>): Write<Args, T> => (...args) => whileChanging("plan", () => write(...args));

export const plansData = { list, create: named(create), update: named(update), remove: named(remove) };
