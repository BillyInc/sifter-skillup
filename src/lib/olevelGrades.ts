/**
 * O-level grade helpers (SS3 / UTME). Grades are self-reported, optional, and
 * only ever ANNOTATE the subject-match result; they never remove a programme.
 * The standard WAEC/NECO bands are applied by the backend; the institution's
 * own rule still applies. No UTME score is captured (no thresholds exist).
 */
import type { GradeCheck, GradeCheckStatus, SubjectProgrammeMatch } from "./careerData";

export const OLEVEL_GRADES = ["A1", "B2", "B3", "C4", "C5", "C6", "D7", "E8", "F9"] as const;
export type OlevelGrade = (typeof OLEVEL_GRADES)[number];

export const OLEVEL_EXAM_BODIES = [
  { value: "waec", label: "WAEC" },
  { value: "neco", label: "NECO" },
  { value: "other", label: "Other" },
] as const;
export type OlevelExamBody = (typeof OLEVEL_EXAM_BODIES)[number]["value"];

export const MAX_GRADE_ENTRIES = 12;

export const GRADE_BANDS_COPY =
  "Grades are optional. If you add them, we check them against the standard WAEC/NECO bands " +
  "(credit is A1 to C6, pass is A1 to E8). The university's own rule still applies, " +
  "and we only use the grades you enter.";
export const UTME_SCORE_COPY =
  "Programme cut-off marks are not published in this app. Needs confirmation with JAMB/the institution.";

export function isOlevelGrade(value: unknown): value is OlevelGrade {
  return typeof value === "string" && (OLEVEL_GRADES as readonly string[]).includes(value);
}

/** Keep only valid grades for subjects that are still selected (case-insensitive subject match). */
export function pruneGrades(
  grades: Record<string, string> | undefined,
  subjects: string[],
): Record<string, string> {
  const out: Record<string, string> = {};
  if (!grades) return out;
  const wanted = new Map(subjects.map((s) => [s.trim().toLowerCase(), s]));
  for (const [key, value] of Object.entries(grades)) {
    const subject = wanted.get(key.trim().toLowerCase());
    if (subject && isOlevelGrade(value)) out[subject] = value;
  }
  return out;
}

/** A grade the learner cleared with "I don't know yet". Never sent: `pruneGrades` drops it. */
const CLEARED = "";

/**
 * The form's grades after an edit in the grade picker, which shows and returns
 * only the chosen subjects. Grades of other subjects stay, so choosing a
 * subject again brings its grade back, and a grade cleared by hand is marked.
 */
export function mergeGrades(
  before: Record<string, string> | undefined,
  edited: Record<string, string>,
  subjects: string[],
): Record<string, string> {
  const shown = new Set(subjects.map((s) => s.trim().toLowerCase()));
  const out: Record<string, string> = {};
  for (const [subject, grade] of Object.entries(before ?? {}))
    out[subject] = shown.has(subject.trim().toLowerCase()) ? CLEARED : grade;
  return { ...out, ...edited };
}

/**
 * The set to save, or null to leave the account's grades as they are. An empty
 * set is saved only when the form had the saved grades and one was cleared by hand:
 * changing subjects or stream alone never empties the account.
 */
export function gradesToSave(
  grades: Record<string, string> | undefined,
  subjects: string[],
  hadSaved: boolean,
): Record<string, string> | null {
  const kept = pruneGrades(grades, subjects);
  if (Object.keys(kept).length) return kept;
  return hadSaved && Object.values(grades ?? {}).includes(CLEARED) ? {} : null;
}

/** Names the grades that saving would remove because their subject is not chosen, or null. */
export function removedGradesNotice(
  grades: Record<string, string> | undefined,
  subjects: string[],
  hadSaved: boolean,
): string | null {
  if (!gradesToSave(grades, subjects, hadSaved)) return null;
  const chosen = new Set(subjects.map((s) => s.trim().toLowerCase()));
  const lost = Object.entries(grades ?? {})
    .filter(([subject, grade]) => isOlevelGrade(grade) && !chosen.has(subject.trim().toLowerCase()))
    .map(([subject, grade]) => `${subject} (${grade})`);
  if (!lost.length) return null;
  const names = lost.length < 2 ? lost[0] : `${lost.slice(0, -1).join(", ")} and ${lost[lost.length - 1]}`;
  return lost.length < 2
    ? `If you continue, your grade for ${names} will be removed, because that subject is not in your list. Add the subject again to keep it.`
    : `If you continue, your grades for ${names} will be removed, because those subjects are not in your list. Add a subject again to keep its grade.`;
}

export function sameGrades(a: Record<string, string>, b: Record<string, string>): boolean {
  const ak = Object.keys(a).sort();
  const bk = Object.keys(b).sort();
  return ak.length === bk.length && ak.every((k, i) => k === bk[i] && a[k] === b[k]);
}

export interface GradeLabel {
  status: GradeCheckStatus;
  label: string;
  /** Short reason taken from the first relevant condition note. */
  reason: string | null;
}

const LABELS: Record<GradeCheckStatus, string> = {
  met: "Grades meet this requirement",
  not_met: "Grades may not meet this requirement",
  unknown: "Add your grade to check",
};

/** Result label for a programme/offering. Never claims admission eligibility. */
export function gradeCheckLabel(check: GradeCheck | null | undefined): GradeLabel | null {
  if (!check) return null;
  const status: GradeCheckStatus =
    check.status === "met" || check.status === "not_met" ? check.status : "unknown";
  const conditions = check.conditions ?? [];
  const pick =
    conditions.find((c) => c.status === status && c.note) ??
    conditions.find((c) => c.note);
  return { status, label: LABELS[status], reason: pick?.note ?? null };
}

export const GRADE_RESULT_FOOTNOTE =
  "Possible match based on the grades you entered. Confirm with JAMB or the institution.";

/**
 * A subject match without what grades added to it: the check, which names each
 * grade entered, and the status a grade changed. For a copy that is stored.
 */
export function withoutGradeResults<T extends object>(match: T): T {
  const { gradeCheck: _check, eligibilityStatus: status, universitySpecificMatches: matches, ...rest } =
    match as Partial<SubjectProgrammeMatch> & { gradeVerificationRequired?: boolean };
  const before = status !== "olevel_grade_not_met" ? status
    : rest.gradeVerificationRequired ? "olevel_grade_check_required"
      : rest.matchBasis === "combined" ? "eligible" : undefined;
  return {
    ...rest,
    ...(before ? { eligibilityStatus: before } : {}),
    ...(matches ? { universitySpecificMatches: matches.map(({ gradeCheck: _one, ...one }) => one) } : {}),
  } as T;
}
