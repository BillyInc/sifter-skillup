/**
 * The optional university step for JS1, JS2 and JS3 students (pure).
 *
 * Universities are never asked for. They are reached only from an opened
 * programme, and each stage gets a little more: JS1 looks, JS2 also sees how
 * subject requirements differ, JS3 can also keep the universities it is
 * considering. Those are ordinary saved items of the student ("school"), not
 * the university in the guidance path.
 */
import { resolveJsStage, type JsStage } from "./beforeYouChoose";
import type { JambProgrammeSchool } from "./careerData";
import { sanitizeRequirementText } from "./sanitizeRequirementText";
import { ownRequirementText } from "./universityRequirement";
import type { SavedItem } from "@/types/career";
import type { StartingPointProfile } from "@/types/onboarding";

/** The JS stage of whoever reads the page; an SS or any other reader has none. */
export function jsStageOf(userType?: string | null, className?: string | null): JsStage | null {
  return resolveJsStage({ userType, ssClass: className } as StartingPointProfile);
}

export interface UniversityStepCopy {
  title?: string;
  door: string;
  doorBody: string;
  listBody: string;
}

export const UNIVERSITY_STEP: Record<JsStage, UniversityStepCopy> = {
  js1: {
    door: "Where can I study this?",
    doorBody: "Only if you are curious. You do not need a university to finish here.",
    listBody: "You are only looking. Nothing here is saved, and there is nothing to choose.",
  },
  js2: {
    door: "Where can I study this?",
    doorBody: "Only if you want to. You can also see how subject requirements differ between universities, where that is recorded.",
    listBody: "You are only looking. Nothing here is saved, and there is nothing to choose.",
  },
  js3: {
    title: "Optional last step",
    door: "Check what universities ask for",
    doorBody: "You can skip this. Nothing else depends on it. If you look, you can mark universities you are considering for this programme, as many or as few as you like.",
    listBody: "You can skip this step. Opening a university saves nothing. Tick the ones you are considering, if you want to keep them.",
  },
};

export interface UniversityDifference {
  school: JambProgrammeSchool;
  olevel: string | null;
  utme: string | null;
  note: string | null;
}

/** Text is on record, but too damaged to show. */
const unreadable = (text?: string | null) => Boolean(text) && !sanitizeRequirementText(text ?? null).displayable;

/**
 * The universities with a condition of their own on record. The rest have none
 * recorded, which is not the same as having none. A condition that cannot be
 * shown keeps its row with nothing in it, so the page can say so.
 */
export function universityDifferences(schools: JambProgrammeSchool[]): UniversityDifference[] {
  return schools
    .map((school) => ({
      school,
      olevel: unreadable(school.universityOlevelRequirement) ? null : ownRequirementText(school, "olevel_requirement"),
      utme: unreadable(school.universityUtmeSubjects) ? null : ownRequirementText(school, "utme_subjects"),
      note: school.universityNote?.trim() || null,
    }))
    .filter(({ school, olevel, utme, note }) => olevel || utme || note || school.hasUniversityException
      || unreadable(school.universityOlevelRequirement) || unreadable(school.universityUtmeSubjects));
}

/** "<programme>|<university>": the same university can be considered for two programmes. */
export const consideringId = (jambProgrammeId: string, schoolId: string) => `${jambProgrammeId}|${schoolId}`;

/** My World shows one line, so the short name comes first where there is one. */
export const consideringLabel = (school: JambProgrammeSchool, programmeName: string) =>
  `Considering ${school.shortName?.trim() || school.officialName?.trim() || school.schoolName} for ${programmeName}`;

/** The universities this student is considering for one programme. */
export function consideredFor(items: SavedItem[], jambProgrammeId: string): { item: SavedItem; schoolId: string }[] {
  const start = consideringId(jambProgrammeId, "");
  return items
    .filter((item) => item.entityType === "school" && item.entityId.startsWith(start) && item.entityId.length > start.length)
    .map((item) => ({ item, schoolId: item.entityId.slice(start.length) }));
}
