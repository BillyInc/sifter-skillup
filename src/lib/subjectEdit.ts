/**
 * Keeping the subjects a student enters in subject matching.
 *
 * Only the subject lists change: every other saved answer is read again from
 * the account and sent back as it was. Adding subjects loses nothing, so it is
 * saved at once. Taking a saved subject away is saved only when the student
 * asks for it (`replace`).
 */
import type { StartingPointProfile } from "../types/onboarding";
import { careerData } from "./careerData";
import { SessionChangedError, checkedWriteHeaders } from "./onboardingDraft";
import { cacheStartingPoint, readStartingPoint } from "./startingPoint";

export type SubjectLists = Pick<StartingPointProfile, "olevelSubjects" | "jambSubjects">;

const FIELDS = ["olevelSubjects", "jambSubjects"] as const;
/** The UTME picker adds this for everyone, so on its own it is not an answer. */
const FIXED = new Set(["english language", "use of english"]);

const chosen = (list?: readonly string[] | null) =>
  new Set((list ?? []).map((name) => name.trim().toLowerCase()).filter((name) => name && !FIXED.has(name)));
const within = (inner: Set<string>, outer: Set<string>) => [...inner].every((name) => outer.has(name));

export const noSubjectsChosen = (list?: readonly string[] | null): boolean => chosen(list).size === 0;

export function sameSubjects(a?: readonly string[] | null, b?: readonly string[] | null): boolean {
  const [left, right] = [chosen(a), chosen(b)];
  return left.size === right.size && within(left, right);
}

/** Subjects are asked for in SS1 to SS3 and for JAMB candidates; UTME subjects only from SS3. */
export const usesSubjects = (userType?: string | null): boolean =>
  userType === "senior_secondary" || usesUtmeSubjects(userType);
export const usesUtmeSubjects = (userType?: string | null): boolean =>
  userType === "ss3_secondary" || userType === "jamb";

export type SubjectSave =
  /** Nothing to do: the account has these already, or it is not a student who is asked for subjects. */
  | "unchanged"
  | "saved"
  /** Saving would take a saved subject away; nothing was sent. */
  | "replaces"
  | "failed"
  | "session_changed";

/** `lists` holds only the lists that were on screen; a list left out or left blank stays as saved. */
export async function saveSubjects(userId: string, lists: SubjectLists, replace = false): Promise<SubjectSave> {
  try {
    const headers = await checkedWriteHeaders(userId);
    const { profile, answered } = await readStartingPoint(userId, headers);
    if (!answered) return "failed";
    if (!profile || !usesSubjects(profile.userType)) return "unchanged";
    const changed = FIELDS.filter((field) =>
      !noSubjectsChosen(lists[field])
      && (field === "olevelSubjects" || usesUtmeSubjects(profile.userType))
      && !sameSubjects(lists[field], profile[field]));
    if (!changed.length) return "unchanged";
    if (!replace && !changed.every((field) => within(chosen(profile[field]), chosen(lists[field])))) return "replaces";
    const next: StartingPointProfile = { ...profile };
    for (const field of changed) next[field] = lists[field];
    const result = await (headers ? careerData.saveStartingPoint(next, headers) : careerData.saveStartingPoint(next));
    if ((result as { status?: string } | undefined)?.status !== "real") return "failed";
    await cacheStartingPoint(next, userId);
    return "saved";
  } catch (error) {
    return error instanceof SessionChangedError ? "session_changed" : "failed";
  }
}
