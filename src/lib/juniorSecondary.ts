/**
 * JS1 / JS2 / JS3 user-type helpers (pure, no I/O).
 *
 * A JS student is a user type of their own. The setup asks only for an optional
 * school and optional interests: never a stream, subjects, a programme, grades,
 * or any UTME / O-level detail. `sanitiseJuniorProfile` enforces that on the way
 * to a draft or a save, so a value left over from another stage (for example a
 * stale draft) can never be sent for a JS student.
 */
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

export type InterestResult =
  | { ok: true; interests: string[] }
  | { ok: false; reason: "empty" | "duplicate" | "full"; interests: string[] };

export function addInterest(current: readonly string[] | undefined, text: string): InterestResult {
  const list = [...(current ?? [])];
  const clean = cleanInterest(text);
  if (!clean) return { ok: false, reason: "empty", interests: list };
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
        if (!i || seen.has(k)) return false;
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
