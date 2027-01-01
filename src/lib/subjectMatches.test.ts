import { matchLines, orderMatches, savedMatchInput } from "./subjectMatches";

const O = ["English Language", "Mathematics", "Biology", "Chemistry", "Physics"];
const U = ["English Language", "Biology", "Chemistry", "Physics"];

it("asks for what each stage has saved, and for nothing when that is too little", () => {
  expect(savedMatchInput({ userType: "senior_secondary", ssClass: "ss2", olevelSubjects: O })).toEqual({ examType: "olevel", subjects: O, olevelSubjects: O });
  expect(savedMatchInput({ userType: "senior_secondary", ssClass: "ss2", olevelSubjects: O.slice(1) })).toBeNull();
  expect(savedMatchInput({ userType: "senior_secondary", ssClass: "js2" as never, olevelSubjects: O })).toBeNull();
  expect(savedMatchInput({ userType: "jamb", jambSubjects: U, olevelSubjects: O })?.examType).toBe("combined");
  expect(savedMatchInput({ userType: "ss3_secondary", jambSubjects: U, olevelSubjects: [] })).toEqual({ examType: "utme", subjects: U, olevelSubjects: [] });
  expect(savedMatchInput({ userType: "jamb", jambSubjects: U.slice(1), olevelSubjects: O })).toBeNull();
  expect(savedMatchInput({ userType: "graduate", jambSubjects: U, olevelSubjects: O })).toBeNull();
  expect(savedMatchInput(null)).toBeNull();
});

const item = (jambName: string, more = {}) => ({ id: jambName, jambProgrammeId: jambName, jambName, matchedSubjects: [], matchedSubjectCount: 4, matchBasis: "combined", ...more }) as never;

it("lists A to Z with the ones that still have a gap last", () => {
  expect(orderMatches([item("Zoology"), item("Anatomy", { eligibilityStatus: "utme_match_olevel_gap" }), item("Nursing")]).map((row: { jambName: string }) => row.jambName))
    .toEqual(["Nursing", "Zoology", "Anatomy"]);
});

const said = (more: object, grades = false, exam: "olevel" | "combined" = "combined") => matchLines(item("Nursing", more), exam, grades).map((line) => `${line.state}: ${line.text}`);

it("says what was checked and what was not, and never that someone is admitted", () => {
  expect(said({ eligibilityStatus: "eligible" })).toEqual(["yes: Your JAMB subjects match", "yes: Your O-level subjects match", "unknown: O-level grades: not checked yet"]);
  expect(said({ eligibilityStatus: "eligible" }, true)).toHaveLength(2);
  expect(said({ eligibilityStatus: "utme_match_olevel_gap", olevelMissingSubjects: ["Biology"] })[1]).toBe("no: O-level subjects still needed: Biology");
  expect(said({ matchBasis: "utme" })[1]).toBe("unknown: O-level subjects: not checked yet");
  expect(said({ matchBasis: "olevel", matchedSubjects: ["Biology", "Chemistry", "Physics"] }, false, "olevel")).toEqual(["yes: Uses your Biology, Chemistry and Physics"]);
  expect(said({ matchBasis: "olevel", eligibilityStatus: "olevel_grade_not_met" }, true, "olevel")[1]).toMatch(/^no: A grade you entered may be too low/);
  expect(said({ matchBasis: "university_specific", universitySpecificMatchSchoolIds: ["u1"] }, false, "olevel")).toEqual(["yes: Fits the university's own rule at 1 university"]);
});
