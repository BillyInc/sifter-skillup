/**
 * startingPoint — local persistence for the user's onboarding profile.
 *
 * There is no backend field for the career starting-point yet, so we store it
 * on-device. This is the single seam to swap for a real endpoint later: when
 * the career backend lands, change the bodies of get/save to call the API and
 * everything upstream keeps working.
 */
import AsyncStorage from "@react-native-async-storage/async-storage";
import type { StartingPointProfile } from "../types/onboarding";
import { careerData } from "./careerData";
import { checkedWriteHeaders } from "./onboardingDraft";
import { markSetupUnsaved } from "./setupUnsaved";
import {
  encodePendingJsMarker,
  isJsUserType,
  notifyPendingJsChange,
  pendingKey,
  readPendingJsMarker,
  withoutDeviceOnlyFields,
  type JsUserType,
  writeInterests,
} from "./juniorSecondary";
import { accountVersion, clearProfessional, noteProfessionalSave, professionalSaveCount, readProfessional, reconcileProfessional, recordProfessionalSave, type StartingPointAnswer } from "./professionalStack";

const KEY = "@levelup_starting_point_v1";

function keyFor(userId?: string | null): string {
  return userId ? `${KEY}:${userId}` : KEY;
}

export async function getStartingPoint(
  userId?: string | null,
  headers?: Record<string, string>,
): Promise<StartingPointProfile | null> {
  return (await readStartingPoint(userId, headers)).profile;
}

/** What a school recorded for a student who claimed its card and has not finished setup. */
export interface SchoolRecord {
  schoolId: string;
  schoolName?: string | null;
  institutionType?: string | null;
  stage?: "js1" | "js2" | "js3" | "ss1" | "ss2" | "ss3" | null;
  stream?: StartingPointProfile["stream"] | null;
}

/** Saved subjects the current starting point does not use. */
export type KeptSubjects = Pick<StartingPointProfile, "olevelSubjects" | "jambSubjects">;

/** `answered`: the account was read, so no profile means that none is saved. */
export async function readStartingPoint(
  userId?: string | null,
  headers?: Record<string, string>,
): Promise<{ profile: StartingPointProfile | null; answered: boolean; schoolRecord?: SchoolRecord; keptSubjects?: KeptSubjects }> {
  let answered = false;
  let schoolRecord: SchoolRecord | undefined;
  let keptSubjects: KeptSubjects | undefined;
  const savesBefore = professionalSaveCount(userId);
  try {
    const own = headers ?? (await checkedWriteHeaders(userId));
    const server = await (own ? careerData.getStartingPoint(own) : careerData.getStartingPoint());
    if (server.status === "real") {
      answered = true;
      ({ schoolRecord, keptSubjects } = (server.meta ?? {}) as { schoolRecord?: SchoolRecord; keptSubjects?: KeptSubjects });
      // A JS choice the server could not store yet stays on this device: an
      // older server row must not silently replace it.
      const held = await reconcilePendingJs(userId, server.data ?? null);
      if (held) return { profile: held, answered, keptSubjects };
      await reconcileProfessional(userId, server, savesBefore).catch(() => undefined);
    }
    if (server.status === "real" && server.data) {
      // The stack has its own on-device copy; it is not kept in this cache.
      const data = withoutDeviceOnlyFields(server.data);
      await AsyncStorage.setItem(keyFor(userId), JSON.stringify(data));
      await markSetupUnsaved(userId, false); // what this device kept is replaced
      return { profile: data, answered, keptSubjects };
    }
  } catch {
    // Fall through to local cache.
  }
  try {
    const raw = await AsyncStorage.getItem(keyFor(userId));
    return { profile: raw ? (JSON.parse(raw) as StartingPointProfile) : null, answered, schoolRecord };
  } catch {
    return { profile: null, answered };
  }
}

/** The copy this device kept of the account's answers. Older than the account's: a first guess, never the answer. */
export async function startingPointOnDevice(userId: string): Promise<StartingPointProfile | null> {
  try {
    return JSON.parse((await AsyncStorage.getItem(keyFor(userId))) ?? "null") as StartingPointProfile | null;
  } catch {
    return null;
  }
}

/** Least time between two re-sends of a held JS choice for one user. */
export const PENDING_JS_RETRY_MIN_MS = 30_000;
/** When each user's held JS choice was last re-sent (set once the guard passed). */
const lastRetryAt = new Map<string, number>();
/** One re-send at a time per user; parallel reads share its result. */
const retryInFlight = new Map<string, Promise<boolean>>();
/** Test hook: forget earlier retries. */
export function resetPendingJsRetries(): void {
  lastRetryAt.clear();
  retryInFlight.clear();
}

async function clearMarker(userId: string): Promise<void> {
  await AsyncStorage.removeItem(pendingKey(userId));
  notifyPendingJsChange(userId);
}

/**
 * Re-send a held JS profile through the same stale-session guard as the
 * onboarding save. True only when the server stored it. Only an attempt that
 * passed the guard is counted: a stale session, a missing token or an offline
 * guard does not use the retry up. At most one attempt per 30 seconds, and one
 * in flight at a time.
 */
function retryHeldSave(userId: string, local: StartingPointProfile): Promise<boolean> {
  const running = retryInFlight.get(userId);
  if (running) return running;
  const last = lastRetryAt.get(userId);
  if (last !== undefined && Date.now() - last < PENDING_JS_RETRY_MIN_MS) return Promise.resolve(false);
  const attempt = (async () => {
    try {
      const headers = await checkedWriteHeaders(userId); // throws when another account's token is stored
      lastRetryAt.set(userId, Date.now());
      const outgoing = withoutDeviceOnlyFields(local);
      const result = await (headers ? careerData.saveStartingPoint(outgoing, headers) : careerData.saveStartingPoint(outgoing));
      return (result as { status?: string } | undefined)?.status === "real";
    } catch {
      return false;
    } finally {
      retryInFlight.delete(userId);
    }
  })();
  retryInFlight.set(userId, attempt);
  return attempt;
}

/** The server row's last-change time, when it exposes one. */
function serverUpdatedAt(server: StartingPointProfile): number | null {
  const row = server as unknown as { updatedAt?: unknown; updated_at?: unknown };
  const v = typeof row.updatedAt === "string" ? row.updatedAt : typeof row.updated_at === "string" ? row.updated_at : null;
  const t = v ? Date.parse(v) : NaN;
  return Number.isNaN(t) ? null : t;
}

/**
 * Reconcile the device-only "pending JS choice" marker with what the server
 * returned. Returns the local JS profile only while it must be kept; null in
 * every other case, so the ordinary overwrite-the-cache path runs.
 *
 *  - no marker: nothing to do;
 *  - the server has a non-JS row: it may have been set from another device, so
 *    the marker is stale, clears, nothing is re-sent and the server wins
 *    (whatever the local type is);
 *  - the local profile is no longer the marked JS type: the marker is stale;
 *  - the server row is the same JS type as the held profile: it has the choice,
 *    the marker clears and the server wins;
 *  - the server row is a different JS type: the marker is evidence the latest
 *    choice was never accepted, so the local profile is held and re-sent — unless
 *    the row carries a timestamp clearly newer than the failed save, then the
 *    server wins. A row with no timestamp never beats the pending local choice;
 *  - no server row: the held profile is re-sent.
 * A re-send that the server stores clears the marker.
 */
async function reconcilePendingJs(
  userId: string | null | undefined,
  server: StartingPointProfile | null,
): Promise<StartingPointProfile | null> {
  if (!userId) return null;
  try {
    const marker = await readPendingJsMarker(userId);
    if (!marker) return null;
    if (server && !isJsUserType(server.userType)) {
      // Only when the stored token still belongs to this user: a row read under
      // another account's token says nothing about this user's pending choice.
      try {
        await checkedWriteHeaders(userId);
      } catch {
        return null;
      }
      await clearMarker(userId);
      return null;
    }
    const raw = await AsyncStorage.getItem(keyFor(userId));
    const local = raw ? (JSON.parse(raw) as StartingPointProfile) : null;
    if (!local || local.userType !== marker.type) {
      await clearMarker(userId);
      return null;
    }
    if (server) {
      if (server.userType === local.userType) {
        await clearMarker(userId);
        return null;
      }
      const at = serverUpdatedAt(server);
      const failedAt = marker.at ? Date.parse(marker.at) : NaN;
      if (at !== null && !Number.isNaN(failedAt) && at > failedAt) {
        await clearMarker(userId);
        return null;
      }
    }
    const sentMarker = await AsyncStorage.getItem(pendingKey(userId));
    if (await retryHeldSave(userId, local)) {
      // The POST may have taken a while. Clear only the marker that was sent: a
      // newer choice (its own failed save wrote a new marker and cache) stays.
      if ((await AsyncStorage.getItem(pendingKey(userId))) === sentMarker) {
        await clearMarker(userId);
      } else {
        const now = await AsyncStorage.getItem(keyFor(userId));
        return now ? (JSON.parse(now) as StartingPointProfile) : local;
      }
    }
    return local;
  } catch {
    return null;
  }
}

/**
 * A professional chose another starting point but the server did not confirm
 * it. Thrown before anything on the device changes, so a retry starts from the
 * same place and the stack is not reported as removed.
 */
export class TypeChangeNotSavedError extends Error {
  constructor() {
    super("type_change_not_saved");
    this.name = "TypeChangeNotSavedError";
  }
}

/** Something this device or the account already said shows a professional, even when the profile cannot be read. */
export async function wasProfessional(userId: string): Promise<boolean> {
  if (accountVersion(userId) || (await readProfessional(userId))) return true;
  try {
    const raw = await AsyncStorage.getItem(keyFor(userId));
    return raw ? (JSON.parse(raw) as StartingPointProfile).userType === "professional" : false;
  } catch {
    return false;
  }
}

/** Resolves false when the account did not take it, so it is kept only on this device. */
export async function saveStartingPoint(
  profile: StartingPointProfile,
  userId?: string | null,
  headers?: Record<string, string>,
): Promise<boolean> {
  const js = isJsUserType(profile.userType);
  // A JS student's interests stay on this device: they are not in the request
  // body or in the cached profile, only in their own device-only key.
  // A professional's stack and goal are sent only when the person pressed
  // Continue with the account notice on screen, and only with the header that
  // was checked to belong to this user.
  const outgoing = withoutDeviceOnlyFields(profile);
  const professional = profile.userType === "professional";
  const toAccount = professional && profile.professionalSaveToAccount === true && Boolean(userId && headers);
  const body: StartingPointProfile = toAccount
    ? { ...outgoing, professionalStack: profile.professionalStack, professionalGoal: profile.professionalGoal, professionalSaveToAccount: true }
    : outgoing;
  if (userId) noteProfessionalSave(userId);
  let serverSaved = false;
  let answer: StartingPointAnswer | undefined;
  try {
    const result = await (headers ? careerData.saveStartingPoint(body, headers) : careerData.saveStartingPoint(body));
    answer = result as StartingPointAnswer | undefined;
    serverSaved = answer?.status === "real";
  } catch {
    // Local persistence below is the offline fallback.
  }
  if (!professional && !serverSaved && userId && (await wasProfessional(userId))) throw new TypeChangeNotSavedError();
  try {
    await AsyncStorage.setItem(keyFor(userId), JSON.stringify(outgoing));
  } catch {
    // Non-fatal: onboarding still completes even if local persistence fails.
  }
  await markSetupUnsaved(userId, !serverSaved && !js); // a JS choice has its own mark
  if (userId) {
    try {
      if (js) await writeInterests(userId, profile.interestAreas);
      // Only a professional keeps a stack; switching type removes the old one.
      noteProfessionalSave(userId);
      if (professional) await recordProfessionalSave(userId, profile, toAccount, answer);
      else await clearProfessional(userId);
      // Any successful save (JS or not) settles whatever was pending.
      if (serverSaved) await AsyncStorage.removeItem(pendingKey(userId));
      else if (js) await AsyncStorage.setItem(pendingKey(userId), encodePendingJsMarker(profile.userType as JsUserType));
      lastRetryAt.delete(userId);
      notifyPendingJsChange(userId);
    } catch {
      // Best effort: the choice itself is already stored locally.
    }
  }
  return serverSaved;
}

/**
 * Refresh the on-device copy after a save the caller has already confirmed
 * with the server (an edit that must report failure instead of falling back
 * to local storage). Best effort; never throws.
 */
export async function cacheStartingPoint(profile: StartingPointProfile, userId?: string | null): Promise<void> {
  try {
    await markSetupUnsaved(userId, false);
    await AsyncStorage.setItem(keyFor(userId), JSON.stringify(profile));
  } catch {
    // The server copy is authoritative; the cache refills on the next read.
  }
}

export async function clearStartingPoint(userId?: string | null): Promise<void> {
  try {
    await AsyncStorage.removeItem(keyFor(userId));
    if (userId) {
      await AsyncStorage.removeItem(KEY);
      await clearProfessional(userId);
      await markSetupUnsaved(userId, false);
      await AsyncStorage.removeItem(pendingKey(userId));
      lastRetryAt.delete(userId);
      notifyPendingJsChange(userId);
    }
  } catch {
    // ignore
  }
}
