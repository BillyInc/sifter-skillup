/**
 * JS1 / JS2 / JS3 user-type helpers (pure, no I/O).
 *
 * A JS student is a user type of their own. The setup asks only for an optional
 * school and optional interests: never a stream, subjects, a programme, grades,
 * or any UTME / O-level detail. `sanitiseJuniorProfile` enforces that on the way
 * to a draft or a save, so a value left over from another stage (for example a
 * stale draft) can never be sent for a JS student.
 */
import AsyncStorage from "@react-native-async-storage/async-storage";
import type { StartingPointProfile, UserType } from "../types/onboarding";

export const JS_USER_TYPES = ["js1", "js2", "js3"] as const;
export type JsUserType = (typeof JS_USER_TYPES)[number];

export function isJsUserType(value: unknown): value is JsUserType {
  return typeof value === "string" && (JS_USER_TYPES as readonly string[]).includes(value);
}

export const MAX_INTERESTS = 5;
export const MAX_INTEREST_LENGTH = 40;

/** Fields a JS student is never asked for. Removed from the profile if present. */
const NOT_FOR_JS: readonly (keyof StartingPointProfile)[] = [
  "ssClass",
  "stream",
  "ssDoor",
  "jambSubjects",
  "olevelSubjects",
  "olevelGrades",
  "olevelExamBody",
  "jambPrepMode",
  "tutorialCentreId",
  "tutorialCentreName",
  "intendedProgrammeId",
  "intendedJambProgrammeId",
  "intendedProgramme",
  "programmeName",
  "discipline",
  "classification",
  "yearOfStudy",
  "preferredSchoolId",
  "preferredSchool",
  "preferredInstitutionType",
  "exploreIntent",
];

export function cleanInterest(input: string): string {
  return input.replace(/[\u0000-\u001f\u007f]+/g, " ").replace(/\s+/g, " ").trim().slice(0, MAX_INTEREST_LENGTH);
}

/**
 * True when free text looks like personal contact detail: an email or handle
 * ("@"), a link, or a phone-like number. Phone-like means a run of 7+ digits
 * (spaces, dots, hyphens, brackets and "+" between digits ignored), or two
 * groups of 3+ digits separated by a space, dash or dot. Short numbers such as
 * "Minecraft 1.20", "Maths 101" or "Fortnite 2024" are ordinary interests.
 */
export function looksLikeContactDetail(text: string): boolean {
  if (text.includes("@")) return true;
  if (/(https?:|www\.|\w\.(com|net|org|edu|ng|io|co|me|ly)\b|\w\/\/)/i.test(text)) return true;
  if (/\d{3,}[\s.-]+\d{3,}/.test(text)) return true;
  for (const run of text.match(/\+?\d[\d\s().+-]*\d/g) ?? []) {
    if (run.replace(/\D/g, "").length >= 7) return true;
  }
  return false;
}

export type InterestResult =
  | { ok: true; interests: string[] }
  | { ok: false; reason: "empty" | "contact" | "duplicate" | "full"; interests: string[] };

export function addInterest(current: readonly string[] | undefined, text: string): InterestResult {
  const list = [...(current ?? [])];
  const clean = cleanInterest(text);
  if (!clean) return { ok: false, reason: "empty", interests: list };
  if (looksLikeContactDetail(clean)) return { ok: false, reason: "contact", interests: list };
  if (list.some((i) => i.toLowerCase() === clean.toLowerCase())) return { ok: false, reason: "duplicate", interests: list };
  if (list.length >= MAX_INTERESTS) return { ok: false, reason: "full", interests: list };
  return { ok: true, interests: [...list, clean] };
}

/**
 * The profile as it may be stored for a JS student: the stage as `userType`,
 * the secondary school and interests, and nothing the form never asks for.
 * Other user types are returned untouched.
 */
export function sanitiseJuniorProfile<T extends Partial<StartingPointProfile>>(profile: T): T {
  if (!isJsUserType(profile.userType)) return profile;
  const next: Partial<StartingPointProfile> = { ...profile };
  for (const key of NOT_FOR_JS) delete next[key];
  if (next.interestAreas) {
    const seen = new Set<string>();
    next.interestAreas = next.interestAreas
      .map((i) => (typeof i === "string" ? cleanInterest(i) : ""))
      .filter((i) => {
        const k = i.toLowerCase();
        if (!i || looksLikeContactDetail(i) || seen.has(k)) return false;
        seen.add(k);
        return true;
      })
      .slice(0, MAX_INTERESTS);
    if (!next.interestAreas.length) delete next.interestAreas;
  }
  return next as T;
}

export const JS_LABEL: Record<JsUserType, string> = {
  js1: "JS1 student",
  js2: "JS2 student",
  js3: "JS3 student",
};

/** Label for a user type that may be a JS stage; undefined for any other type. */
export function jsUserTypeLabel(userType: UserType | undefined): string | undefined {
  return isJsUserType(userType) ? JS_LABEL[userType] : undefined;
}

// ─── Interests are device-only ───────────────────────────────────

/**
 * A JS student's interests are a minor's free text. They are kept on this
 * device only: never sent in the onboarding draft PUT or the starting-point
 * POST, and not shared with a school. The key sits under the
 * "@levelup_before_you_choose_" prefix, which clearAllDeviceUserData wipes on
 * sign-out.
 */
export const JS_INTERESTS_KEY = "@levelup_before_you_choose_interests_v1";
const interestsKey = (userId: string) => `${JS_INTERESTS_KEY}:${userId}`;

/** The profile without the fields that never leave the device. */
export function withoutDeviceOnlyFields<T extends Partial<StartingPointProfile>>(profile: T): T {
  if (!isJsUserType(profile.userType) || !("interestAreas" in profile)) return profile;
  const { interestAreas: _interests, ...rest } = profile;
  return rest as T;
}

export async function writeInterests(userId: string | null | undefined, interests: readonly string[] | undefined): Promise<void> {
  if (!userId) return;
  const clean = sanitiseJuniorProfile({ userType: "js1" as UserType, interestAreas: [...(interests ?? [])] }).interestAreas;
  if (clean?.length) await AsyncStorage.setItem(interestsKey(userId), JSON.stringify(clean));
  else await AsyncStorage.removeItem(interestsKey(userId));
}

export async function readInterests(userId: string | null | undefined): Promise<string[]> {
  if (!userId) return [];
  try {
    const raw = await AsyncStorage.getItem(interestsKey(userId));
    const value: unknown = raw ? JSON.parse(raw) : [];
    return Array.isArray(value) ? value.filter((v): v is string => typeof v === "string" && Boolean(v.trim())).slice(0, MAX_INTERESTS) : [];
  } catch {
    return [];
  }
}

// ─── "Saved on this device only" marker ──────────────────────────

/**
 * Set when a JS choice was made but the server save did not succeed (today:
 * the user_type CHECK rejects js1-js3 until the migration is applied). While it
 * exists, getStartingPoint keeps the local JS profile instead of overwriting it
 * with an older server row. Cleared by a successful save of a JS profile and
 * wiped on sign-out with the rest of the prefix.
 */
export const JS_PENDING_KEY = "@levelup_before_you_choose_pending_js_v1";
export const pendingKey = (userId: string) => `${JS_PENDING_KEY}:${userId}`;

export async function readPendingJsChoice(userId: string | null | undefined): Promise<UserType | null> {
  if (!userId) return null;
  try {
    const raw = await AsyncStorage.getItem(pendingKey(userId));
    return raw && isJsUserType(raw) ? raw : null;
  } catch {
    return null;
  }
}
