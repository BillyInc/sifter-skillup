/**
 * The "what is missing" lists must agree with the validation that disables
 * Continue. The `legacy*` functions below are the exact expressions the forms
 * used before the helper existed; every combination in the matrix must give the
 * same enabled/disabled answer as the list being empty.
 */
import {
  jambMissing,
  joinMissing,
  missingSentence,
  seniorSecondaryMissing,
  stageMissing,
  undergraduateMissing,
} from "./continueHelper";
import { DarkColors, LightColors } from "../../theme";
import { AA_NORMAL_TEXT, contrastRatio } from "../../theme/contrast";
import type { StartingPointProfile } from "../../types/onboarding";

type P = Partial<StartingPointProfile>;
const subjects = (n: number) => Array.from({ length: n }, (_, i) => `S${i}`);

const legacySs = (v: P) =>
  !v.ssClass || !v.secondarySchoolId || !v.stream || ((v.olevelSubjects ?? []).length < 5 && !v.intendedJambProgrammeId);
const legacyUg = (v: P) => !v.preferredSchoolId || !v.intendedJambProgrammeId;
const legacyJamb = (v: P) => {
  const ss3 = v.userType === "ss3_secondary";
  const base = ss3 ? Boolean(v.secondarySchoolId) : v.jambPrepMode === "self_taught" || Boolean(v.tutorialCentreId);
  const o = (v.olevelSubjects ?? []).length >= 5;
  const j = (v.jambSubjects ?? []).length;
  const door =
    v.ssDoor === "unsure"
      ? o && j >= 4
      : v.ssDoor === "know_what"
        ? Boolean(v.intendedJambProgrammeId)
        : v.ssDoor === "know_where"
          ? Boolean(v.intendedJambProgrammeId && v.preferredSchoolId)
          : false;
  return !base || !door;
};

function* combos(axes: Record<string, unknown[]>): Generator<P> {
  const keys = Object.keys(axes);
  const walk = function* (i: number, acc: P): Generator<P> {
    if (i === keys.length) return yield { ...acc };
    for (const val of axes[keys[i]]) yield* walk(i + 1, { ...acc, [keys[i]]: val });
  };
  yield* walk(0, {});
}

describe("wording", () => {
  it("joins one, two and three items", () => {
    expect(joinMissing(["a"])).toBe("a");
    expect(joinMissing(["a", "b"])).toBe("a and b");
    expect(joinMissing(["a", "b", "c"])).toBe("a, b and c");
    expect(missingSentence([])).toBe("");
    expect(missingSentence(["your school", "your subject stream"])).toBe("To continue, add your school and your subject stream.");
  });
  it("stage", () => {
    expect(stageMissing(null)).toEqual(["your starting point"]);
    expect(stageMissing("jamb")).toEqual([]);
  });
});

describe("SS1/SS2 helper agrees with the form validation", () => {
  it("empty/non-empty matches the legacy disabled expression for every combination", () => {
    let n = 0;
    for (const v of combos({
      ssClass: [undefined, "ss1", "ss2"],
      secondarySchoolId: [undefined, "sch"],
      stream: [undefined, "science"],
      olevelSubjects: [undefined, subjects(0), subjects(4), subjects(5), subjects(9)],
      intendedJambProgrammeId: [undefined, "", "p1"],
    })) {
      expect(seniorSecondaryMissing(v).length > 0).toBe(legacySs(v));
      n++;
    }
    expect(n).toBe(3 * 2 * 2 * 5 * 3);
  });
  it("names exactly the missing items", () => {
    expect(seniorSecondaryMissing({ ssClass: "ss1" })).toEqual(["your school", "your subject stream", "5 subjects or a programme"]);
    expect(seniorSecondaryMissing({ ssClass: "ss1", secondarySchoolId: "s", stream: "art", olevelSubjects: subjects(2) })).toEqual([
      "3 more subjects or a programme",
    ]);
    expect(seniorSecondaryMissing({ ssClass: "ss1", secondarySchoolId: "s", stream: "art", olevelSubjects: subjects(4) })).toEqual([
      "1 more subject or a programme",
    ]);
    expect(seniorSecondaryMissing({ ssClass: "ss1", secondarySchoolId: "s", stream: "art", intendedJambProgrammeId: "p" })).toEqual([]);
  });
});

describe("undergraduate helper", () => {
  it("matches the legacy expression", () => {
    for (const v of combos({ preferredSchoolId: [undefined, "u"], intendedJambProgrammeId: [undefined, "p"] })) {
      expect(undergraduateMissing(v).length > 0).toBe(legacyUg(v));
    }
  });
  it("names the missing field", () => {
    expect(undergraduateMissing({})).toEqual(["your university", "your programme"]);
    expect(undergraduateMissing({ preferredSchoolId: "u" })).toEqual(["your programme"]);
  });
});

describe("SS3 / JAMB helper agrees with the form validation", () => {
  it("empty/non-empty matches the legacy expression for every combination", () => {
    let n = 0;
    for (const v of combos({
      userType: ["ss3_secondary", "jamb"],
      secondarySchoolId: [undefined, "sch"],
      jambPrepMode: [undefined, "self_taught", "tutorial_centre"],
      tutorialCentreId: [undefined, "tc"],
      ssDoor: [undefined, "unsure", "know_what", "know_where"],
      olevelSubjects: [undefined, subjects(4), subjects(5)],
      jambSubjects: [undefined, subjects(3), subjects(4)],
      intendedJambProgrammeId: [undefined, "p"],
      preferredSchoolId: [undefined, "u"],
    })) {
      expect(jambMissing(v).length > 0).toBe(legacyJamb(v));
      n++;
    }
    expect(n).toBe(2 * 2 * 3 * 2 * 4 * 3 * 3 * 2 * 2);
  });
  it("names the missing items per route", () => {
    expect(jambMissing({ userType: "ss3_secondary" })).toEqual(["your school", "what you want to find out first"]);
    expect(jambMissing({ userType: "jamb" })).toEqual(["how you are preparing", "what you want to find out first"]);
    expect(jambMissing({ userType: "jamb", jambPrepMode: "tutorial_centre", ssDoor: "know_what" })).toEqual([
      "your tutorial centre",
      "your programme",
    ]);
    expect(jambMissing({ userType: "jamb", jambPrepMode: "self_taught", ssDoor: "know_where", intendedJambProgrammeId: "p" })).toEqual([
      "your preferred university",
    ]);
    expect(jambMissing({ userType: "jamb", jambPrepMode: "self_taught", ssDoor: "unsure" })).toEqual([
      "your subject stream",
      "5 more O-level subjects",
      "4 more UTME subjects",
    ]);
    expect(
      jambMissing({ userType: "jamb", jambPrepMode: "self_taught", ssDoor: "unsure", stream: "science", olevelSubjects: subjects(5), jambSubjects: subjects(3) }),
    ).toEqual(["1 more UTME subject"]);
  });
});

describe("helper text contrast", () => {
  it.each([
    ["light", LightColors],
    ["dark", DarkColors],
  ])("textRole.secondary is at least 4.5:1 on every %s surface", (_n, palette) => {
    for (const surface of [palette.surface.base, palette.surface.raised, palette.surface.subtle]) {
      expect(contrastRatio(palette.textRole.secondary, surface)).toBeGreaterThanOrEqual(AA_NORMAL_TEXT);
    }
  });
});
