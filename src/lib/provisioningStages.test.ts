import {
  canGuideStage,
  isJsClassLabel,
  isJsStage,
  isStageAllowedForOrg,
  provisioningStageOptions,
  rosterRowsForOrganization,
  sanitizeDraftForOrg,
  stageAllowedOrFallback,
  stageNeedsStream,
} from "./provisioningStages";

const values = (org: string | null | undefined, mode: "school" | "jamb" = "school") =>
  provisioningStageOptions(org, mode).map((o) => o.value);

describe("JS stages are secondary-school only", () => {
  it("offers JS1-JS3 then SS1-SS3 to a secondary school", () => {
    expect(values("secondary_school")).toEqual(["js1", "js2", "js3", "ss1", "ss2", "ss3"]);
    expect(values("secondary_school", "jamb")).toEqual(["js1", "js2", "js3", "ss1", "ss2", "ss3"]);
  });

  it.each(["tutorial_centre", "jamb_cafe"])("keeps %s on O-level and UTME", (org) => {
    expect(values(org)).toEqual(["ss3", "jamb"]);
    expect(values(org, "school")).toEqual(["ss3", "jamb"]);
  });

  it.each([null, undefined, "", "university", "something_else"])("never offers JS for org %p", (org) => {
    expect(values(org).some(isJsStage)).toBe(false);
    expect(values(org, "jamb").some(isJsStage)).toBe(false);
    expect(isStageAllowedForOrg(org, "js1")).toBe(false);
  });

  it("accepts JS only where the org allows it", () => {
    for (const stage of ["js1", "js2", "js3"]) {
      expect(isStageAllowedForOrg("secondary_school", stage)).toBe(true);
      for (const org of ["tutorial_centre", "jamb_cafe", "university", null]) {
        expect(isStageAllowedForOrg(org, stage)).toBe(false);
      }
    }
    expect(isStageAllowedForOrg("secondary_school", "jamb")).toBe(false);
    expect(isStageAllowedForOrg("tutorial_centre", "ss1")).toBe(false);
  });

  it("recognises JS class labels", () => {
    for (const label of [
      "JS1", "js 2", "JSS3", " js-3 ", "JSS1A", "JS1A", "JS 1A", "JSS 1 Gold", "JS_1", "J.S.1",
      "Junior Secondary 1", "JSS 1 2024", "JSS1/2024", "JS1 2025/2026", "JSS3A2", "Basic 7", "Basic 8A", "Basic 7-9", "JS 1-3", "\uFF2A\uFF33\uFF33\uFF11",
    ])
      expect(isJsClassLabel(label)).toBe(true);
    for (const label of ["SS1", "SS 1A", "JS4", "JS", "JS10", "JS 12", "JS 4", "JSS 1 24", "Basic 5", "Gold", "", null, undefined])
      expect(isJsClassLabel(label)).toBe(false);
  });

  it("resets a restored JS stage for a non-secondary organisation", () => {
    expect(stageAllowedOrFallback("tutorial_centre", "js1", "jamb")).toBe("jamb");
    expect(stageAllowedOrFallback("secondary_school", "js1", null)).toBe("js1");
    expect(sanitizeDraftForOrg({ studentType: "js2" as const, studentClass: "JS2" }, "jamb_cafe", "jamb")).toEqual({
      studentType: "jamb",
      studentClass: undefined,
    });
    const keep = { studentType: "ss3" as const, studentClass: "SS3" };
    expect(sanitizeDraftForOrg(keep, "secondary_school", null)).toBe(keep);
  });

  it("filters JS rows from every non-secondary roster, and keeps them for a secondary school", () => {
    const rows = [
      { studentType: "js1", studentClass: "JS1" },
      { studentType: null, studentClass: "JSS2" },
      { studentType: "js3", studentClass: null },
      { studentType: "ss1", studentClass: "SS1" },
      { studentType: "jamb", studentClass: null },
    ];
    expect(rosterRowsForOrganization(rows, "secondary_school")).toHaveLength(5);
    for (const org of ["tutorial_centre", "jamb_cafe", "university", null]) {
      expect(rosterRowsForOrganization(rows, org).map((r) => r.studentType)).toEqual(["ss1", "jamb"]);
    }
  });

  it("streams apply to SS stages only; guidance is closed to JS rows", () => {
    expect(stageNeedsStream("js2")).toBe(false);
    expect(stageNeedsStream("ss2")).toBe(true);
    expect(canGuideStage({ studentType: "js1" })).toBe(false);
    expect(canGuideStage({ studentClass: "JS3" })).toBe(false);
    expect(canGuideStage({ studentType: "ss2", studentClass: "SS2" })).toBe(true);
  });
});
