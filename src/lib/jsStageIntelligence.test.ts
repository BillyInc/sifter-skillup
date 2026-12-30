import { canSeeJsStageCounts, jsStageCounts, withoutJsStageRows, JS_WRITE_ROLES } from "./jsStageIntelligence";

const row = (stage: string, total = 1, selfSignedUp = 0, provisionedByYou = 1) => ({
  stage,
  total,
  selfSignedUp,
  provisionedByYou,
});

describe("canSeeJsStageCounts", () => {
  it.each(["owner", "institution_admin", "admin", "educator", "provisioning_manager"])(
    "allows a %s seat in a secondary school",
    (role) => expect(canSeeJsStageCounts({ organizationType: "secondary_school", role })).toBe(true),
  );

  it.each(["tutorial_centre", "jamb_cafe", "university", "", null, undefined, "Secondary_School", "secondary"])(
    "never allows organisation type %p, even for an owner",
    (organizationType) => expect(canSeeJsStageCounts({ organizationType, role: "owner" })).toBe(false),
  );

  it.each(["data_viewer", "counsellor", "course_advisor", "hod", "dean", "admissions_officer", "", null, undefined])(
    "never allows a read-only or unknown seat %p in a secondary school",
    (role) => expect(canSeeJsStageCounts({ organizationType: "secondary_school", role })).toBe(false),
  );

  it("fails closed without a profile", () => {
    expect(canSeeJsStageCounts(null)).toBe(false);
    expect(canSeeJsStageCounts(undefined)).toBe(false);
    expect(canSeeJsStageCounts({})).toBe(false);
  });

  it("matches the server's write roles", () => {
    expect([...JS_WRITE_ROLES].sort()).toEqual(
      ["admin", "educator", "institution_admin", "owner", "provisioning_manager"],
    );
  });
});

describe("withoutJsStageRows", () => {
  it("drops js1-js3 (any case) and keeps every other stage", () => {
    const rows = [row("js1"), row("JS2"), row("js3"), row("ss3_secondary"), row("jamb"), row("not_recorded")];
    expect(withoutJsStageRows(rows).map((r) => r.stage)).toEqual(["ss3_secondary", "jamb", "not_recorded"]);
  });
});

describe("jsStageCounts", () => {
  it("returns JS1, JS2, JS3 in order with real zeros for a stage with no record", () => {
    const out = jsStageCounts([row("js3", 4, 1, 3), row("ss3_secondary", 9)]);
    expect(out.map((r) => [r.stage, r.total])).toEqual([["js1", 0], ["js2", 0], ["js3", 4]]);
    expect(out[2]).toMatchObject({ selfSignedUp: 1, provisionedByYou: 3 });
  });

  it("does not add other stages to the JS counts", () => {
    expect(jsStageCounts([row("senior_secondary", 7)]).reduce((n, r) => n + r.total, 0)).toBe(0);
  });
});
