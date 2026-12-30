/** Texts are from the checked-in seed, copied as they stand there. */
import { canCompareUniversities, groupDifferences, schoolSubjectNote, universityDifferences } from "./jsUniversityStep";
import type { JambProgrammeRequirements, JambProgrammeSchool } from "./careerData";

const GENERAL = {
  utmeSubjects: "Mathematics, Economics and any other subject",
  olevelRequirement: "Five O'Level credits to include English Language, Mathematics and Economics",
} as JambProgrammeRequirements;
const school = (more: Partial<JambProgrammeSchool>): JambProgrammeSchool => ({ schoolId: "s", schoolName: "S", ...more });
const note = (text: string, more: object = {}) => ({ examType: "general", text, parseStatus: "needs_review", ...more });
const differs = (more: Partial<JambProgrammeSchool>, general: JambProgrammeRequirements | null = GENERAL) => universityDifferences([school(more)], general)[0];

it.each([
  ["Direct Entry: No direct entry. | UTME: As in Medical Laboratory Science. | UTME subjects: As in Medical Laboratory Science.",
    "UTME: As in Medical Laboratory Science. UTME subjects: As in Medical Laboratory Science."],
  ["Direct Entry: accepts (a) DELSU Diploma in Library Science with at least merit pass; (b) ND in Library and Information Science from any recognized Polytechnic in upper credit. | UTME: requires five credit passes including English Language and Mathematics at not more than two sittings.",
    "UTME: requires five credit passes including English Language and Mathematics at not more than two sittings."],
  ["DE: RN/RM or basic RM Diploma, registered and licensed with the Nursing and Midwifery Council of Nigeria. UTME: SSC", null],
])("keeps only what is about school subjects: %s", (text, kept) => {
  expect(schoolSubjectNote(text)).toBe(kept);
});

it("leaves a sentence about disability out of a list of subjects", () => {
  const subjects = "EBSU, CALABAR and UNN require five (5) O Level credit passes in English Language, Biology, Chemistry, Mathematics and Physics.";
  expect(schoolSubjectNote(`${subjects} EBSU does not accept physically challenged candidates because of the strenuous nature and the requirements of traversing difficult terrains and mountainous areas`)).toBe(subjects);
});

it.each([
  ["the flag alone", { hasUniversityException: true, universityNote: "UTME: Mathematics is required." }],
  ["a copy with other case, punctuation and entities", { universityUtmeSubjects: "MATHS, Economics &amp; any other subject." }],
  ["a note that is a labelled copy", { universityRequirementExceptions: [note("UTME: Mathematics, Economics and any other subject")] }],
  ["a Direct Entry row", { universityRequirementExceptions: [note("Requires Mathematics.", { examType: "direct_entry" })] }],
  ["a row that is no subject rule", { universityRequirementExceptions: [note("Mathematics is taught here.", { parseStatus: "not_subject_rule" })] }],
])("%s is not a difference", (_name, more) => {
  expect(differs(more as Partial<JambProgrammeSchool>)).toBeUndefined();
});

it("claims nothing without the general rule, and compares only the field it has", () => {
  const more = { universityUtmeSubjects: "French is required.", universityOlevelRequirement: "Credit in French is required.", universityRequirementExceptions: [] };
  expect(differs({ ...more, universityRequirementExceptions: [note("UTME: French is required.")] }, null)).toBeUndefined();
  expect(canCompareUniversities(null)).toBe(false);
  expect(differs(more, null)).toBeUndefined();
  expect(differs(more, { olevelRequirement: GENERAL.olevelRequirement } as JambProgrammeRequirements)).toMatchObject({ utme: null, olevel: "Credit in French is required." });
});

it("keeps the web address of a note, not this project's file names", () => {
  const row = note("UTME: Mathematics is compulsory.", { sourceLabel: "Social Sciences.pdf:p2 | https://example.edu.ng/subjects" });
  expect(differs({ universityRequirementExceptions: [row] }).sources).toEqual(["https://example.edu.ng/subjects"]);
  expect(differs({ universityRequirementExceptions: [{ ...row, sourceLabel: "Social Sciences.pdf:p2" }] }).sources).toEqual([]);
});

it("groups only what is the same in every shown field", () => {
  const rows = ["a", "b", "c"].map((schoolId) => ({ schoolId, schoolName: schoolId, universityUtmeSubjects: schoolId === "c" ? "French is required." : "Mathematics is compulsory." }));
  const found = universityDifferences(rows as JambProgrammeSchool[], GENERAL);
  expect(groupDifferences(found, () => "").map((group) => group.length)).toEqual([2, 1]);
  expect(groupDifferences(found, (row) => row.school.schoolId)).toHaveLength(3);
});
