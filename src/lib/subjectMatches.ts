/**
 * The programmes that accept a student's subjects, as Home and the full list
 * show them: what to ask the matcher from a saved profile, in which order the
 * answers come, and the plain lines that say what was checked.
 */
import type { StartingPointProfile } from "../types/onboarding";
import type { JambProgrammeSuggestion, SubjectProgrammeMatch } from "./careerData";
import { MIN_OLEVEL_SUBJECTS, MIN_UTME_SUBJECTS } from "./homeStage";
import { byName } from "./programmeList";

export const NOT_AN_ADMISSION = "A match is not an admission. The university decides who gets in.";

export interface SavedMatchInput {
  examType: "olevel" | "utme" | "combined";
  subjects: string[];
  olevelSubjects: string[];
}

const clean = (list?: readonly string[]) => (list ?? []).map((name) => name?.trim()).filter(Boolean) as string[];

/** What the matcher can be asked from the saved subjects, or null when they are not enough. */
export function savedMatchInput(p: StartingPointProfile | null | undefined): SavedMatchInput | null {
  if (!p) return null;
  const olevelSubjects = clean(p.olevelSubjects);
  const utme = clean(p.jambSubjects);
  const enoughOlevel = olevelSubjects.length >= MIN_OLEVEL_SUBJECTS;
  if (p.userType === "senior_secondary") {
    // JS1 to JS3 have no exam subjects yet.
    if (!["ss1", "ss2"].includes(String(p.ssClass ?? "").toLowerCase()) || !enoughOlevel) return null;
    return { examType: "olevel", subjects: olevelSubjects, olevelSubjects };
  }
  if (p.userType !== "ss3_secondary" && p.userType !== "jamb") return null;
  if (utme.length !== MIN_UTME_SUBJECTS) return null;
  return enoughOlevel
    ? { examType: "combined", subjects: utme, olevelSubjects }
    : { examType: "utme", subjects: utme, olevelSubjects: [] };
}

export function programmeDisplayName(item: JambProgrammeSuggestion): string {
  const offering = item.schoolOfferings?.find((row) => row.studentName?.trim() || row.programmeName?.trim());
  return item.jambName || item.studentName || offering?.studentName || offering?.programmeName || "Programme";
}

const statusOf = (item: JambProgrammeSuggestion) => (item as Partial<SubjectProgrammeMatch>).eligibilityStatus;
export const hasSubjectGap = (item: JambProgrammeSuggestion) => statusOf(item) === "utme_match_olevel_gap";
export const hasGradeGap = (item: JambProgrammeSuggestion) => statusOf(item) === "olevel_grade_not_met";
/** A programme whose own answer says something is not met yet. */
export const hasGap = (item: JambProgrammeSuggestion) => hasSubjectGap(item) || hasGradeGap(item);

/** A to Z, with the programmes that still have a gap at the end. */
export function orderMatches<T extends JambProgrammeSuggestion>(items: readonly T[]): T[] {
  return [
    ...byName(items.filter((item) => !hasGap(item)), programmeDisplayName),
    ...byName(items.filter(hasGap), programmeDisplayName),
  ];
}

export interface MatchLine {
  text: string;
  state: "yes" | "no" | "unknown";
}

function named(subjects: readonly string[] | undefined): string {
  const names = clean(subjects as string[]);
  return names.length > 1 ? `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}` : names[0] ?? "";
}

const LOW_GRADE: MatchLine = { text: "A grade you entered may be too low. Confirm with the university.", state: "no" };

/** What was checked for one programme, one line each. Never says that someone will be admitted. */
export function matchLines(item: SubjectProgrammeMatch, examType: SavedMatchInput["examType"], gradesEntered = false): MatchLine[] {
  const own = item.universitySpecificMatchSchoolIds?.length ?? item.universitySpecificMatchCount ?? 0;
  const places = own ? `${own} ${own === 1 ? "university" : "universities"}` : "a university";
  const onlyOwn = item.matchBasis === "university_specific";
  const ownLine: MatchLine = { text: `${onlyOwn ? "Fits" : "Also fits"} the university's own rule at ${places}`, state: "yes" };
  if (examType === "olevel") {
    const names = named(item.olevelMatchedSubjects?.length ? item.olevelMatchedSubjects : item.matchedSubjects);
    return [
      onlyOwn ? ownLine : { text: names ? `Uses your ${names}` : "Your O-level subjects match", state: "yes" },
      ...(hasGradeGap(item) ? [LOW_GRADE] : []),
      ...(own && !onlyOwn ? [ownLine] : []),
    ];
  }
  const lines: MatchLine[] = [onlyOwn ? ownLine : { text: "Your JAMB subjects match", state: "yes" }];
  switch (item.eligibilityStatus) {
    case "utme_match_olevel_gap": {
      const missing = (item.olevelMissingSubjects ?? []).slice(0, 2).join("; ");
      lines.push({ text: missing ? `O-level subjects still needed: ${missing}` : "An O-level subject is still needed", state: "no" });
      break;
    }
    case "olevel_grade_not_met":
      lines.push(LOW_GRADE);
      break;
    case "eligible":
      lines.push({ text: "Your O-level subjects match", state: "yes" });
      if (!gradesEntered) lines.push({ text: "O-level grades: not checked yet", state: "unknown" });
      break;
    default:
      if (!onlyOwn) lines.push({ text: "O-level subjects: not checked yet", state: "unknown" });
  }
  if (own && !onlyOwn) lines.push(ownLine);
  return lines;
}
