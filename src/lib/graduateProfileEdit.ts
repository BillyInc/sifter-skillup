/**
 * Editing a saved graduate profile from Home.
 *
 * The draft starts from the saved profile and only the fields the graduate
 * setup collects (university and the completed programme) can change. Nothing
 * is written until the server confirms the save, so a failure leaves the saved
 * profile exactly as it was; unlike onboarding, a local-only fallback would
 * hide the failure from the person who pressed Save.
 */
import type { StartingPointProfile } from "../types/onboarding";
import { careerData } from "./careerData";
import {
  checkedWriteHeaders,
  FINISH_ERROR_SESSION_CHANGED,
  SessionChangedError,
} from "./onboardingDraft";
import { cacheStartingPoint } from "./startingPoint";

/** The only fields a graduate edit may change. */
export const GRADUATE_EDIT_FIELDS = [
  "institutionType",
  "schoolName",
  "preferredSchoolId",
  "discipline",
  "programmeName",
  "intendedProgramme",
  "intendedProgrammeId",
  "intendedJambProgrammeId",
] as const satisfies readonly (keyof StartingPointProfile)[];

export const GRADUATE_EDIT_ERROR =
  "We couldn't save your changes. Your saved details have not changed. Check your connection and try again.";

/** The saved profile's editable fields: the starting point of the edit form. */
export function graduateEditDraft(
  saved: StartingPointProfile,
): Partial<StartingPointProfile> {
  const draft: Partial<StartingPointProfile> = { userType: "graduate" };
  for (const k of GRADUATE_EDIT_FIELDS) {
    if (saved[k] !== undefined)
      (draft as Record<string, unknown>)[k] = saved[k];
  }
  return draft;
}

/** The saved profile with the edited fields applied; every other field is kept. */
export function applyGraduateEdit(
  saved: StartingPointProfile,
  draft: Partial<StartingPointProfile>,
): StartingPointProfile {
  const next: StartingPointProfile = { ...saved, userType: "graduate" };
  for (const k of GRADUATE_EDIT_FIELDS) {
    const v = draft[k];
    if (v === undefined) delete (next as unknown as Record<string, unknown>)[k];
    else (next as unknown as Record<string, unknown>)[k] = v;
  }
  return next;
}

export function graduateEditChanged(
  saved: StartingPointProfile,
  draft: Partial<StartingPointProfile>,
): boolean {
  return GRADUATE_EDIT_FIELDS.some(
    (k) => (saved[k] ?? undefined) !== (draft[k] ?? undefined),
  );
}

export type GraduateEditResult =
  | { ok: true; profile: StartingPointProfile }
  | { ok: false; message: string };

export async function saveGraduateEdit(
  saved: StartingPointProfile,
  draft: Partial<StartingPointProfile>,
  userId?: string | null,
): Promise<GraduateEditResult> {
  const next = applyGraduateEdit(saved, draft);
  try {
    const headers = await checkedWriteHeaders(userId);
    const result = await (headers
      ? careerData.saveStartingPoint(next, headers)
      : careerData.saveStartingPoint(next));
    if ((result as { status?: string } | undefined)?.status !== "real") {
      return { ok: false, message: GRADUATE_EDIT_ERROR };
    }
  } catch (e) {
    return {
      ok: false,
      message:
        e instanceof SessionChangedError
          ? FINISH_ERROR_SESSION_CHANGED
          : GRADUATE_EDIT_ERROR,
    };
  }
  await cacheStartingPoint(next, userId);
  return { ok: true, profile: next };
}
