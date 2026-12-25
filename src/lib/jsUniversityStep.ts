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
import type { JambProgrammeRequirements, JambProgrammeSchool } from "./careerData";
import { decodeRequirementEntities, isNotARule, sanitizeRequirementText } from "./sanitizeRequirementText";
import { studentSafeUrl } from "./studentCareerBoundary";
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
    doorBody: "Only if you want to. You can also see if a university has something of its own on record about subjects.",
    listBody: "You are only looking. Nothing here is saved, and there is nothing to choose.",
  },
  js3: {
    title: "Optional last step",
    door: "Check what universities ask for",
    doorBody: "You can skip this. Nothing else depends on it. If you look, you can mark universities you are considering for this programme, as many or as few as you like.",
    listBody: "You can skip this step. Opening a university does not save it. Tick the ones you are considering, if you want to keep them.",
  },
};

export interface UniversityDifference {
  school: JambProgrammeSchool;
  /** The university's own column in the record, where its text is not the general text. */
  olevel: string | null;
  utme: string | null;
  /** Notes on record for this university about school subjects, in their own words. */
  notes: string[];
  /** Web addresses recorded with those notes. */
  sources: string[];
  /** Something is on record, but too damaged to show. */
  unreadable: boolean;
}

/** One rule written twice reads the same here: case, punctuation, "and" and "Maths" do not count. */
const plain = (text?: string | null) => decodeRequirementEntities(text ?? "")
  .toLowerCase()
  .replace(/[^a-z0-9]+/g, " ")
  .replace(/\bmaths\b/g, "mathematics")
  .replace(/\band\b/g, " ")
  .replace(/\s+/g, " ")
  .trim();

/** The general rule to compare with, or "" when the record does not hold one. */
const generalRule = (text?: string | null) => (isNotARule(text) ? "" : plain(text));

/** Ways in after secondary school (Direct Entry, A-level, a diploma or a degree). Never listed as a subject difference. */
const LATER_ROUTE = /direct entry|\bD\.?\/?E\b|\b[`'\u2018\u2019]?A[`'\u2018\u2019]?[ -]?levels?\b|\badvanced?\b(?! math)|\b(?:ND|OND|HND|NCE|IJMB|JUPEB|HSC|NRN|TTC|ANTC|CGPA)\b|diploma|degree|graduate|remedial|polytechnic|\bB\.? ?(?:Sc|A|Ed)\b|\b[2-5]00[ -]?level|national technical|city and guild/i;
const SCHOOL_SUBJECT = /subject|english|math|physics|chem|biolog|econom|geograph|govern|histor|litera|french|german|account|commerce|agric|music|arabic|islamic|\b[ci]r[ks]\b|science|\barts?\b|yoruba|igbo|hausa|computer|statistic|drawing|botany|zoology|(?:same as|as in)\b/i;
/** Some notes add a sentence about disability. It is not about subjects, so it does not belong in this list. */
const ABOUT_HEALTH = /[^.]*\b(?:physically challenged|disabilit(?:y|ies)|disabled)\b[^.]*\.?/gi;
/** "O'level:", "UTME:", "UTME subjects:" and "DE:" start a new part of a note. */
const PART_LABEL = String.raw`(?:DE|Direct Entry|O['\u2018\u2019]?[ -]?Level|UTME(?: subjects?)?)(?: \([^)]*\))?\s*:`;
const NOTE_PART = new RegExp(String.raw`(?=\b${PART_LABEL})`, "i");
const LEADING_LABEL = new RegExp(String.raw`^${PART_LABEL}\s*`, "i");
const SCHOOL_LEAVER_PART = /^(?:O['\u2018\u2019]?[ -]?Level|UTME)/i;

/**
 * The part of a note that is about school subjects. In a note that also covers
 * a later route, only a part labelled O-level or UTME is certain to be; the
 * rest can be a condition for that route, so it is left out.
 */
export function schoolSubjectNote(text?: string | null): string | null {
  const whole = text?.trim();
  if (!whole) return null;
  const parts = LATER_ROUTE.test(whole)
    ? whole.split(NOTE_PART).filter((part) => SCHOOL_LEAVER_PART.test(part) && !LATER_ROUTE.test(part))
    : [whole];
  // A part is kept whole: a sentence taken out of a list of subjects can turn its meaning round.
  const kept = parts
    .map((part) => part.replace(ABOUT_HEALTH, "").replace(/[\s|]+$/, "").trim())
    .filter((part) => SCHOOL_SUBJECT.test(part.replace(LEADING_LABEL, "")));
  return kept.join(" ") || null;
}

/** The web address in a note's source. The rest of that label is this project's own file names. */
const noteSource = (label?: string | null) => studentSafeUrl(/https:\/\/[^\s|]+/.exec(label ?? "")?.[0]) ?? null;

/** False when the general rule is not there to compare with. */
export const canCompareUniversities = (general: JambProgrammeRequirements | null) =>
  Boolean(generalRule(general?.utmeSubjects) || generalRule(general?.olevelRequirement));

/**
 * The universities whose record says something about school subjects that is not
 * just the general rule again. Most university texts on record are copies of the
 * general rule, and the API's exception flag counts those copies, so neither is
 * proof of a difference. A field is compared only where its general rule is on
 * record. A different text is not always a different requirement.
 */
export function universityDifferences(schools: JambProgrammeSchool[], general: JambProgrammeRequirements | null): UniversityDifference[] {
  if (!canCompareUniversities(general)) return [];
  const generalUtme = generalRule(general?.utmeSubjects);
  const generalOlevel = generalRule(general?.olevelRequirement);
  const own = (text: string | null | undefined, rule: string) => (rule && plain(text) && plain(text) !== rule ? sanitizeRequirementText(text ?? null) : null);
  return schools
    .map((school) => {
      const utme = own(school.universityUtmeSubjects, generalUtme);
      const olevel = own(school.universityOlevelRequirement, generalOlevel);
      const rows = (school.universityRequirementExceptions ?? [])
        .filter((row) => row.examType !== "direct_entry" && row.parseStatus !== "not_subject_rule")
        .map((row) => ({ text: schoolSubjectNote(row.text), source: noteSource(row.sourceLabel) }))
        .filter((row): row is { text: string; source: string | null } => row.text !== null && ![generalUtme, generalOlevel].includes(plain(row.text.replace(LEADING_LABEL, ""))));
      const readNotes = [...new Set(rows.map((row) => row.text))].map(sanitizeRequirementText);
      return {
        school,
        utme: utme?.displayable ? utme.cleaned : null,
        olevel: olevel?.displayable ? olevel.cleaned : null,
        notes: readNotes.filter((note) => note.displayable).map((note) => note.cleaned),
        sources: [...new Set(rows.map((row) => row.source).filter((url): url is string => url !== null))],
        unreadable: [utme, olevel, ...readNotes].some((text) => text !== null && !text.displayable),
      };
    })
    .filter(({ olevel, utme, notes, unreadable }) => olevel || utme || notes.length || unreadable);
}

/** Universities with the same text on record, together, so one text is not repeated for each. */
export function groupDifferences(rows: UniversityDifference[], alsoSame: (row: UniversityDifference) => string): UniversityDifference[][] {
  const groups = new Map<string, UniversityDifference[]>();
  for (const row of rows) {
    const key = JSON.stringify([row.utme, row.olevel, row.notes, row.sources, row.unreadable, alsoSame(row)]);
    groups.set(key, [...(groups.get(key) ?? []), row]);
  }
  return [...groups.values()];
}

/** "<programme>|<university>": the same university can be considered for two programmes. */
export const consideringId = (jambProgrammeId: string, schoolId: string) => `${jambProgrammeId}|${schoolId}`;

/** The programme and university of a `consideringId`, or null for any other saved school. */
export function readConsideringId(entityId: string): { jambProgrammeId: string; schoolId: string } | null {
  const [, jambProgrammeId, schoolId] = /^([^|]+)\|(.+)$/.exec(entityId) ?? [];
  return jambProgrammeId && schoolId ? { jambProgrammeId, schoolId } : null;
}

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
