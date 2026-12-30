/** Which brochure rows may stand as the source of a programme's general subjects. */
import type { JambProgrammeRequirements } from "./careerData";
import { displayRequirement, generalSourceRows } from "./universityRequirement";

const RULE = "English and three other subjects.";
const rows = (requirements: object) => generalSourceRows(requirements as JambProgrammeRequirements).map((row) => row.text);

it("leaves out a row that is still to be reviewed, and one about Direct Entry", () => {
  const sourceEvidence = [
    { layer: "utme", text: "Clear.", parseStatus: "parsed" },
    { layer: "utme", text: "To be reviewed.", parseStatus: "needs_review" },
    { layer: "olevel", text: "Without a status." },
    { layer: "direct_entry", text: "Two A-level passes.", parseStatus: "parsed" },
  ];
  expect(rows({ utmeSubjects: RULE, olevelRequirement: RULE, sourceEvidence })).toEqual(["Clear.", "Without a status."]);
});

it.each(["Physicsand Chemistryand MathematicsOr", "English \u00e2\u20ac Mathematics", "UTME SUBJECTS", " ", null])("lists no row for a general text that the page does not show (%p)", (text) => {
  const sourceEvidence = [{ layer: "utme", text: "A UTME row." }, { layer: "olevel", text: "An O-level row." }];
  expect(displayRequirement("utme_subjects", text)).toMatch(/not clearly recorded yet|^No verified/);
  expect(rows({ utmeSubjects: text, olevelRequirement: RULE, sourceEvidence })).toEqual(["An O-level row."]);
  expect(rows({ utmeSubjects: RULE, olevelRequirement: text, sourceEvidence })).toEqual(["A UTME row."]);
});
