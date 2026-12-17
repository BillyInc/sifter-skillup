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
    if (server.status === "real" && server.data) {
      // A JS choice the server could not store yet stays on this device: an
      // older server row must not silently replace it.
      const held = await heldJsProfile(userId, server.data);
      if (held) return held;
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

/**
 * The local JS profile, when a JS choice is waiting for the server to accept it
 * and the server row says something else. Null in every other case, so the
 * ordinary overwrite-the-cache path is unchanged.
 */
async function heldJsProfile(
  userId: string | null | undefined,
  server: StartingPointProfile,
): Promise<StartingPointProfile | null> {
  if (!userId) return null;
  try {
    const pending = await readPendingJsChoice(userId);
    if (!pending) return null;
    const raw = await AsyncStorage.getItem(keyFor(userId));
    const local = raw ? (JSON.parse(raw) as StartingPointProfile) : null;
    if (!local || local.userType !== pending) return null;
    if (server.userType === pending) {
      // The server now has the same JS choice: nothing is pending any more.
      await AsyncStorage.removeItem(pendingKey(userId));
      return null;
    }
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
  if (js && userId) {
    try {
      await writeInterests(userId, profile.interestAreas);
      if (serverSaved) await AsyncStorage.removeItem(pendingKey(userId));
      else await AsyncStorage.setItem(pendingKey(userId), profile.userType);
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
    }
  } catch {
    // ignore
  }
}
