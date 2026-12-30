import { gradeCheckLabel, gradesToSave, mergeGrades, pruneGrades, removedGradesNotice, sameGrades, isOlevelGrade, OLEVEL_GRADES, withoutGradeResults } from "./olevelGrades";

describe("olevelGrades helpers", () => {
  it("knows the A1-F9 scale", () => {
    expect(OLEVEL_GRADES).toEqual(["A1", "B2", "B3", "C4", "C5", "C6", "D7", "E8", "F9"]);
    expect(isOlevelGrade("C4")).toBe(true);
    expect(isOlevelGrade("G1")).toBe(false);
    expect(isOlevelGrade(undefined)).toBe(false);
  });

  it("drops grades for removed subjects and invalid values", () => {
    expect(
      pruneGrades({ Mathematics: "C4", Biology: "A1", English: "Z9" }, ["mathematics", "English"]),
    ).toEqual({ mathematics: "C4" });
    expect(pruneGrades(undefined, ["Mathematics"])).toEqual({});
  });

  it("keeps the grade of a subject that is not chosen, until it is chosen again", () => {
    const saved = { English: "B3", Biology: "C4" };
    const edited = mergeGrades(saved, { English: "A1" }, ["English", "Music"]);
    expect(pruneGrades(edited, ["English", "biology"])).toEqual({ English: "A1", biology: "C4" });
    expect(mergeGrades(undefined, { English: "A1" }, ["English"])).toEqual({ English: "A1" });
  });

  it("saves an empty set only when a shown grade was cleared by hand", () => {
    const saved = { Biology: "B3", Chemistry: "C4" };
    // Subjects changed, no grade touched: the account keeps its grades.
    expect(gradesToSave(saved, ["English"], true)).toBeNull();
    expect(gradesToSave(saved, [], true)).toBeNull();
    // Cleared by hand.
    const cleared = mergeGrades(saved, {}, ["Biology", "Chemistry"]);
    expect(gradesToSave(cleared, ["Biology", "Chemistry"], true)).toEqual({});
    // Also when the subject is then taken away.
    expect(gradesToSave(cleared, [], true)).toEqual({});
    // Entered and cleared where saved grades were not shown.
    expect(gradesToSave(cleared, ["Biology"], false)).toBeNull();
    expect(gradesToSave({}, ["Biology"], true)).toBeNull();
    expect(gradesToSave(undefined, [], true)).toBeNull();
    expect(gradesToSave(saved, ["Biology"], false)).toEqual({ Biology: "B3" });
  });

  it("names the grades that saving would remove, and only those", () => {
    const saved = { English: "B3", Biology: "B3", Chemistry: "C4" };
    expect(removedGradesNotice(saved, ["english"], true)).toContain("your grades for Biology (B3) and Chemistry (C4) will be removed");
    expect(removedGradesNotice(saved, ["English", "Biology"], true)).toContain("your grade for Chemistry (C4) will be removed");
    expect(removedGradesNotice(saved, ["English", "Biology", "Chemistry"], true)).toBeNull();
    // Nothing would be saved, so nothing would be removed.
    expect(removedGradesNotice(saved, ["Music"], true)).toBeNull();
    // Cleared by hand needs no notice; the one it takes along does.
    const cleared = mergeGrades({ Biology: "B3", Chemistry: "C4" }, {}, ["Biology"]);
    expect(removedGradesNotice(cleared, ["Biology"], true)).toContain("your grade for Chemistry (C4) will be removed");
    expect(removedGradesNotice(mergeGrades({ Biology: "B3" }, {}, ["Biology"]), [], true)).toBeNull();
  });

  it("compares grade sets irrespective of key order", () => {
    expect(sameGrades({ a: "A1", b: "C4" }, { b: "C4", a: "A1" })).toBe(true);
    expect(sameGrades({ a: "A1" }, { a: "B2" })).toBe(false);
  });

  it("labels each status without claiming admission", () => {
    const met = gradeCheckLabel({ status: "met", conditions: [{ kind: "credit_subject", status: "met", required: "r", note: "Your Mathematics grade (C4) meets the credit requirement." }] });
    const notMet = gradeCheckLabel({ status: "not_met", conditions: [{ kind: "credit_subject", status: "not_met", required: "r", note: "Your Mathematics grade (D7) is below a credit (C6)." }] });
    const unknown = gradeCheckLabel({ status: "unknown", conditions: [] });
    expect(met).toMatchObject({ label: "Grades meet this requirement" });
    expect(met?.reason).toContain("meets the credit requirement");
    expect(notMet).toMatchObject({ label: "Grades may not meet this requirement" });
    expect(unknown).toMatchObject({ label: "Add your grade to check", reason: null });
    for (const l of [met, notMet, unknown]) {
      expect(`${l?.label} ${l?.reason ?? ""}`).not.toMatch(/admit|admission|eligible|qualif/i);
    }
    expect(gradeCheckLabel(undefined)).toBeNull();
  });
});

describe("withoutGradeResults", () => {
  const check = { status: "not_met", conditions: [{ entered: "F9", explanation: "Your Biology grade (F9) is below a credit." }] };

  it("removes every grade result and keeps the rest of the match", () => {
    const row = { id: "p1", jambName: "Nursing", matchBasis: "combined", eligibilityStatus: "olevel_grade_not_met", gradeCheck: check,
      universitySpecificMatches: [{ schoolId: "u1", examType: "olevel", matchedSubjects: ["Biology"], gradeCheck: check }] };
    expect(withoutGradeResults(row)).toEqual({ id: "p1", jambName: "Nursing", matchBasis: "combined", eligibilityStatus: "eligible",
      universitySpecificMatches: [{ schoolId: "u1", examType: "olevel", matchedSubjects: ["Biology"] }] });
    expect(row.gradeCheck).toBe(check);
  });

  it.each([
    [{ matchBasis: "combined", gradeVerificationRequired: true, eligibilityStatus: "olevel_grade_not_met" }, "olevel_grade_check_required"],
    [{ matchBasis: "olevel", eligibilityStatus: "olevel_grade_not_met" }, undefined],
    [{ matchBasis: "combined", eligibilityStatus: "utme_match_olevel_gap" }, "utme_match_olevel_gap"],
    [{ id: "p1", jambName: "Law" }, undefined],
  ])("puts back the status from before the grades: %j", (row, status) => {
    expect((withoutGradeResults(row) as { eligibilityStatus?: string }).eligibilityStatus).toBe(status);
  });
});
