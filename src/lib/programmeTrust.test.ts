import { programmeTrust } from "./programmeTrust";
import type { JambProgrammeRequirements, RequirementSourceEvidence } from "./careerData";

const LAW = "JAMB brochure, Law, page 4 of the file";
const ARTS = "JAMB brochure, Arts and Humanities";

function source(rows: RequirementSourceEvidence[], changes: Partial<JambProgrammeRequirements> = {}) {
  const { sourceLabel, sourceNote } = programmeTrust({
    utmeSubjects: "Any three Arts subjects.", olevelRequirement: "Five credit passes.", directEntry: null,
    parseStatus: "parsed", variesByInstitution: false, sourceEvidence: rows, ...changes,
  });
  return sourceNote ? [sourceLabel, sourceNote] : sourceLabel;
}

describe("the source beside the general subjects", () => {
  it("is one label when both texts were read in the same place", () => {
    expect(source([{ layer: "olevel", sourceLabel: LAW }, { layer: "utme", sourceLabel: LAW }])).toBe(LAW);
  });

  it("says which text each label is for when they differ or one has none", () => {
    expect(source([{ layer: "olevel", sourceLabel: LAW }, { layer: "utme", sourceLabel: ARTS }]))
      .toBe(`${ARTS} (general UTME subjects); ${LAW} (general O-level requirements)`);
    expect(source([{ layer: "olevel", sourceLabel: LAW }, { layer: "utme", sourceLabel: null, sourceFile: "Agriculture.pdf" }]))
      .toEqual([LAW, "This source is only for the general O-level requirements."]);
    expect(source([{ layer: "utme", sourceLabel: ARTS }])).toEqual([ARTS, "This source is only for the general UTME subjects."]);
  });

  it("is absent when no row holds the text, even when a file is recorded", () => {
    expect(source([{ layer: "olevel", sourceLabel: null, sourceFile: "Agriculture.pdf", page: 3 }])).toBeUndefined();
    expect(source([{ layer: "direct_entry", sourceLabel: LAW }])).toBeUndefined();
    expect(source([])).toBeUndefined();
  });

  it("is absent for a text that is not shown", () => {
    const rows = [{ layer: "olevel", sourceLabel: LAW }, { layer: "utme", sourceLabel: LAW }];
    expect(source(rows, { utmeSubjects: "Physicsand Chemistryand MathematicsOr", olevelRequirement: null })).toBeUndefined();
  });
});
