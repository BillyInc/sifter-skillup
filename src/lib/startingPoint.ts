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
import {
  isJsUserType,
  pendingKey,
  readPendingJsChoice,
  withoutDeviceOnlyFields,
  writeInterests,
} from "./juniorSecondary";

const KEY = "@levelup_starting_point_v1";

function keyFor(userId?: string | null): string {
  return userId ? `${KEY}:${userId}` : KEY;
}

export async function getStartingPoint(
  userId?: string | null,
  headers?: Record<string, string>,
): Promise<StartingPointProfile | null> {
  try {
    const server = await (headers ? careerData.getStartingPoint(headers) : careerData.getStartingPoint());
    if (server.status === "real") {
      // A JS choice the server could not store yet stays on this device: an
      // older server row must not silently replace it.
      const held = await reconcilePendingJs(userId, server.data ?? null);
      if (held) return held;
    }
    if (server.status === "real" && server.data) {
      await AsyncStorage.setItem(keyFor(userId), JSON.stringify(server.data));
      return server.data;
    }
  } catch {
    // Fall through to local cache.
  }
  try {
    const raw = await AsyncStorage.getItem(keyFor(userId));
    return raw ? (JSON.parse(raw) as StartingPointProfile) : null;
  } catch {
    return null;
  }
}

/** Users whose held JS choice was already re-sent in this app session (no retry storm). */
const retriedThisSession = new Set<string>();
/** Test hook: forget which users were retried. */
export function resetPendingJsRetries(): void {
  retriedThisSession.clear();
}

/**
 * Re-send a held JS profile once per session, through the same stale-session
 * guard as the onboarding save. True only when the server stored it.
 */
async function retryHeldSave(userId: string, local: StartingPointProfile): Promise<boolean> {
  if (retriedThisSession.has(userId)) return false;
  retriedThisSession.add(userId);
  try {
    const headers = await checkedWriteHeaders(userId); // throws when another account's token is stored
    const result = await (headers ? careerData.saveStartingPoint(local, headers) : careerData.saveStartingPoint(local));
    return (result as { status?: string } | undefined)?.status === "real";
  } catch {
    return false;
  }
}

/**
 * Reconcile the device-only "pending JS choice" marker with what the server
 * returned. Returns the local JS profile only while it must be kept (marker
 * type equals the local JS type and the server row is not itself a JS type);
 * null in every other case, so the ordinary overwrite-the-cache path runs.
 *
 *  - no marker: nothing to do;
 *  - the server row is a JS type (the marker's or another): the server wins and
 *    the marker clears;
 *  - the local profile is no longer the marked JS type: the marker is stale and
 *    clears;
 *  - otherwise the local profile is held and the save is re-sent once per
 *    session; if the server stores it the marker clears.
 */
async function reconcilePendingJs(
  userId: string | null | undefined,
  server: StartingPointProfile | null,
): Promise<StartingPointProfile | null> {
  if (!userId) return null;
  try {
    const pending = await readPendingJsChoice(userId);
    if (!pending) return null;
    if (server && isJsUserType(server.userType)) {
      await AsyncStorage.removeItem(pendingKey(userId));
      return null;
    }
    const raw = await AsyncStorage.getItem(keyFor(userId));
    const local = raw ? (JSON.parse(raw) as StartingPointProfile) : null;
    if (!local || local.userType !== pending) {
      await AsyncStorage.removeItem(pendingKey(userId));
      return null;
    }
    if (await retryHeldSave(userId, local)) await AsyncStorage.removeItem(pendingKey(userId));
    return local;
  } catch {
    return null;
  }
}

export async function saveStartingPoint(
  profile: StartingPointProfile,
  userId?: string | null,
  headers?: Record<string, string>,
): Promise<void> {
  const js = isJsUserType(profile.userType);
  // A JS student's interests stay on this device: they are not in the request
  // body or in the cached profile, only in their own device-only key.
  const outgoing = js ? withoutDeviceOnlyFields(profile) : profile;
  let serverSaved = false;
  try {
    const result = await (headers ? careerData.saveStartingPoint(outgoing, headers) : careerData.saveStartingPoint(outgoing));
    serverSaved = (result as { status?: string } | undefined)?.status === "real";
  } catch {
    // Local persistence below is the offline fallback.
  }
  try {
    await AsyncStorage.setItem(keyFor(userId), JSON.stringify(outgoing));
  } catch {
    // Non-fatal: onboarding still completes even if local persistence fails.
  }
  if (userId) {
    try {
      if (js) await writeInterests(userId, profile.interestAreas);
      // Any successful save (JS or not) settles whatever was pending.
      if (serverSaved) await AsyncStorage.removeItem(pendingKey(userId));
      else if (js) await AsyncStorage.setItem(pendingKey(userId), profile.userType);
      retriedThisSession.delete(userId);
    } catch {
      // Best effort: the choice itself is already stored locally.
    }
  }
}

export async function clearStartingPoint(userId?: string | null): Promise<void> {
  try {
    await AsyncStorage.removeItem(keyFor(userId));
    if (userId) {
      await AsyncStorage.removeItem(KEY);
      await AsyncStorage.removeItem(pendingKey(userId));
      retriedThisSession.delete(userId);
    }
  } catch {
    // ignore
  }
}
