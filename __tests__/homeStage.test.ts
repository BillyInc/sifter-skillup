import {
  resolveHomeStage,
  homeRoutesFor,
  subjectReason,
  undergraduateProgramme,
  undergraduateJambProgrammeId,
  groupProgrammeConnections,
  subjectReadiness,
  subjectNotice,
  subjectsEditorHref,
} from "../src/lib/homeStage";
import type { StartingPointProfile } from "../src/types/onboarding";

const p = (v: Partial<StartingPointProfile>): StartingPointProfile =>
  ({ userType: "student", ...v }) as StartingPointProfile;

describe("resolveHomeStage", () => {
  it("maps each student stage to its key and label", () => {
    expect(resolveHomeStage(p({ userType: "senior_secondary", ssClass: "ss1" }))).toEqual({ key: "early_secondary", label: "SS1" });
    expect(resolveHomeStage(p({ userType: "senior_secondary", ssClass: "ss2" }))).toEqual({ key: "early_secondary", label: "SS2" });
    expect(resolveHomeStage(p({ userType: "senior_secondary", ssClass: "ss3" }))).toEqual({ key: "admission", label: "SS3" });
    expect(resolveHomeStage(p({ userType: "ss3_secondary" }))).toEqual({ key: "admission", label: "SS3" });
    expect(resolveHomeStage(p({ userType: "jamb" }))).toEqual({ key: "admission", label: "UTME applicant" });
    expect(resolveHomeStage(p({ userType: "student" }))).toEqual({ key: "undergraduate", label: "Undergraduate" });
  });

  it("returns null so Home keeps today's behaviour", () => {
    expect(resolveHomeStage(null)).toBeNull();
    expect(resolveHomeStage(undefined)).toBeNull();
    expect(resolveHomeStage(p({ userType: "senior_secondary" }))).toBeNull();
    expect(resolveHomeStage(p({ userType: "graduate" }))).toBeNull();
    expect(resolveHomeStage(p({ userType: "professional" }))).toBeNull();
    expect(resolveHomeStage(p({ userType: "skilled_worker" }))).toBeNull();
  });
});

describe("homeRoutesFor", () => {
  it("gives SS1/SS2 two routes", () => {
    const routes = homeRoutesFor("early_secondary", p({ userType: "senior_secondary", ssClass: "ss1", stream: "science" }));
    expect(routes.map((r) => r.key)).toEqual(["subjects", "programme_in_mind"]);
    expect(routes[0]).toMatchObject({ mode: "subjects", options: { entry: "subject_match", examType: "olevel", className: "ss1", stream: "science" } });
    expect(routes[1]).toMatchObject({ mode: "programme", options: { entry: "programme_search" } });
  });

  it("gives SS3/UTME three parallel routes on the existing Explore flows", () => {
    const routes = homeRoutesFor("admission", p({ userType: "jamb" }));
    expect(routes.map((r) => r.options.entry)).toEqual(["programme_and_university", "programme_search", "subject_match"]);
    expect(routes[2].options.examType).toBe("combined");
    const ss3 = homeRoutesFor("admission", p({ userType: "senior_secondary", ssClass: "ss3" }));
    expect(ss3[2].options.examType).toBe("olevel");
  });

  it("has no route cards for the undergraduate stage", () => {
    expect(homeRoutesFor("undergraduate", p({}))).toEqual([]);
  });
});

describe("subjectReason", () => {
  it("is null when no subjects were selected", () => {
    expect(subjectReason(p({}))).toBeNull();
    expect(subjectReason(p({ olevelSubjects: [] }))).toBeNull();
    expect(subjectReason(null)).toBeNull();
  });
  it("names the student's own subjects", () => {
    expect(subjectReason(p({ olevelSubjects: ["Biology", "Chemistry"] }))).toBe("Because you selected Biology and Chemistry");
    expect(subjectReason(p({ olevelSubjects: ["A", "B", "C", "D", "E"] }))).toBe("Because you selected A, B, C and 2 more");
    expect(subjectReason(p({ jambSubjects: ["Physics"] }))).toBe("Because you selected Physics for UTME");
    expect(subjectReason(p({ olevelSubjects: ["A"], jambSubjects: ["B", "C"] }))).toBe("Because you selected 1 O-level and 2 UTME subjects");
  });
});

describe("undergraduateProgramme", () => {
  it("returns university and programme only, never faculty or year", () => {
    const out = undergraduateProgramme(p({ schoolName: " UNILAG ", programmeName: "Sociology", discipline: "Social Sciences", yearOfStudy: "3" }));
    expect(out).toEqual({ university: "UNILAG", programme: "Sociology" });
  });
  it("is empty when nothing is saved", () => {
    expect(undergraduateProgramme(p({}))).toEqual({ university: null, programme: null });
  });
});

describe("groupProgrammeConnections", () => {
  const link = (domainId: string, domainName: string, matchType: string) => ({ domainId, domainName, matchType });

  it("groups the stored match types in Direct, Functional, Adjacent order", () => {
    const out = groupProgrammeConnections([
      link("d3", "Public Policy", "adjacent"),
      link("d1", "Research", "direct"),
      link("d2", "Data", "functional"),
      link("d4", "Education", "direct"),
    ]);
    expect(out.map((g) => g.key)).toEqual(["direct", "functional", "adjacent"]);
    expect(out[0].domains.map((d) => d.domainName)).toEqual(["Research", "Education"]);
    expect(out[1].domains.map((d) => d.domainName)).toEqual(["Data"]);
    expect(out[2].domains.map((d) => d.domainName)).toEqual(["Public Policy"]);
    out.forEach((g) => expect(g.hint.length).toBeGreaterThan(20));
  });

  it("drops empty tiers instead of inventing entries", () => {
    const out = groupProgrammeConnections([link("d1", "Research", "direct")]);
    expect(out.map((g) => g.key)).toEqual(["direct"]);
  });

  it("ignores links with an unknown match type, a missing id or a missing name", () => {
    const out = groupProgrammeConnections([
      link("d1", "Research", "elite"),
      link("", "No id", "direct"),
      { domainId: "d2", domainName: "  ", matchType: "direct" },
      { domainId: "d3", domainName: "Kept" },
    ]);
    expect(out).toEqual([]);
  });

  it("shows a domain once, under its strongest tier", () => {
    const out = groupProgrammeConnections([
      link("d1", "Research", "adjacent"),
      link("d1", "Research", "direct"),
    ]);
    expect(out).toHaveLength(1);
    expect(out[0].key).toBe("direct");
  });

  it("returns nothing when there are no links", () => {
    expect(groupProgrammeConnections(null)).toEqual([]);
    expect(groupProgrammeConnections(undefined)).toEqual([]);
    expect(groupProgrammeConnections([])).toEqual([]);
  });
});

describe("undergraduateJambProgrammeId", () => {
  it("uses only an explicit JAMB programme id", () => {
    expect(undergraduateJambProgrammeId(p({ intendedJambProgrammeId: " J1 " }))).toBe("J1");
    expect(undergraduateJambProgrammeId(p({}), "J2")).toBe("J2");
    expect(undergraduateJambProgrammeId(p({ intendedJambProgrammeId: "J1" }), "J2")).toBe("J1");
  });
  it("never substitutes another programme id", () => {
    expect(undergraduateJambProgrammeId(p({ intendedProgrammeId: "ccmas-1" }))).toBeNull();
    expect(undergraduateJambProgrammeId(null)).toBeNull();
    expect(undergraduateJambProgrammeId(p({}), "  ")).toBeNull();
  });
});

describe("subjectReadiness (derived from the saved lists only)", () => {
  const n = (k: number) => Array.from({ length: k }, (_, i) => `S${i}`);
  it("is not applicable outside the subject-matching stages", () => {
    expect(subjectReadiness(null).status).toBe("not_applicable");
    expect(subjectReadiness(p({ userType: "student" })).status).toBe("not_applicable");
    expect(subjectReadiness(p({ userType: "graduate" })).status).toBe("not_applicable");
  });
  it("SS1/SS2 needs 5 O-level subjects and nothing else", () => {
    expect(subjectReadiness(p({ userType: "senior_secondary", olevelSubjects: n(5) })).status).toBe("ready");
    expect(subjectReadiness(p({ userType: "senior_secondary", olevelSubjects: n(9) })).status).toBe("ready");
    expect(subjectReadiness(p({ userType: "senior_secondary", olevelSubjects: n(4) })).status).toBe("partial");
    expect(subjectReadiness(p({ userType: "senior_secondary" })).status).toBe("none");
  });
  it("SS3 and UTME need 5 O-level and 4 UTME subjects", () => {
    for (const userType of ["ss3_secondary", "jamb"] as const) {
      expect(subjectReadiness(p({ userType, ssDoor: "unsure", olevelSubjects: n(5), jambSubjects: n(4) })).status).toBe("ready");
      expect(subjectReadiness(p({ userType, ssDoor: "unsure", olevelSubjects: n(5), jambSubjects: n(3) })).status).toBe("partial");
      expect(subjectReadiness(p({ userType, ssDoor: "unsure", olevelSubjects: n(4), jambSubjects: n(4) })).status).toBe("partial");
      expect(subjectReadiness(p({ userType, ssDoor: "unsure" })).status).toBe("none");
    }
  });
  it("English and Mathematics, added for everyone, are not subjects the student added", () => {
    expect(subjectReadiness(p({ userType: "senior_secondary", olevelSubjects: ["English Language", "Mathematics"] })).status).toBe("none");
    expect(
      subjectReadiness(p({ userType: "jamb", ssDoor: "unsure", olevelSubjects: ["English Language", "Mathematics"], jambSubjects: ["English Language"] })).status,
    ).toBe("none");
    expect(subjectReadiness(p({ userType: "senior_secondary", olevelSubjects: ["English Language", "Mathematics", "Biology"] })).status).toBe("partial");
  });
  it("reports the saved counts and the minimum", () => {
    expect(subjectReadiness(p({ userType: "jamb", ssDoor: "unsure", olevelSubjects: n(3), jambSubjects: n(2) }))).toEqual({
      status: "partial",
      olevel: { have: 3, need: 5 },
      utme: { have: 2, need: 4 },
    });
  });
});

describe("subjectNotice copy", () => {
  it("none: the agreed reduced-guidance wording, with no claim about English and Mathematics or any match", () => {
    const notice = subjectNotice(subjectReadiness(p({ userType: "senior_secondary" })))!;
    expect(notice.title).toBe("No subjects added yet");
    expect(notice.body).toBe("Programme and university requirements are still available. Add your subjects to see possible matches.");
    expect(notice.action).toBe("Add subjects");
    expect(`${notice.title} ${notice.body}`).not.toMatch(/English|Mathematics|you chose|qualif|%|score|rank/i);
  });
  it("partial: says it is not enough to match and states the saved counts", () => {
    const notice = subjectNotice(subjectReadiness(p({ userType: "jamb", ssDoor: "unsure", olevelSubjects: ["a", "b", "c"], jambSubjects: ["x"] })))!;
    expect(notice.title).toBe("Not enough subjects to match yet");
    expect(notice.body).toContain("3 O-level subjects (5 needed) and 1 UTME subject (4 needed)");
    expect(notice.action).toBe("Add or edit subjects");
  });
  it("is null when subjects are enough or not used", () => {
    expect(subjectNotice({ status: "ready" })).toBeNull();
    expect(subjectNotice({ status: "not_applicable" })).toBeNull();
  });
});

describe("subjectsEditorHref", () => {
  it("opens the existing matcher in subject mode and never carries subject lists", () => {
    const href = subjectsEditorHref(p({ userType: "senior_secondary", ssClass: "ss1", stream: "art", olevelSubjects: ["English Language", "Mathematics", "Art"] }));
    expect(href).toBe("/(tabs)/explore/admission?mode=subjects&entry=subject_match&user_type=senior_secondary&class_name=ss1&stream=art&exam_type=olevel");
    const both = subjectsEditorHref(p({ userType: "jamb", olevelSubjects: ["Biology"], jambSubjects: ["Physics"] }));
    expect(both).toBe("/(tabs)/explore/admission?mode=subjects&entry=subject_match&user_type=jamb&exam_type=combined");
    expect(`${href}${both}`).not.toMatch(/olevel_subjects|[?&]subjects=|English|Biology|Physics/);
  });
});

describe("subjectReason does not attribute the automatically added subjects to the student", () => {
  it("lists only subjects beyond English and Mathematics, and is null when there are none", () => {
    expect(subjectReason(p({ userType: "senior_secondary", olevelSubjects: ["English Language", "Mathematics"] }))).toBeNull();
    expect(subjectReason(p({ userType: "jamb", olevelSubjects: ["English Language", "Mathematics"], jambSubjects: ["English Language"] }))).toBeNull();
    expect(subjectReason(p({ userType: "senior_secondary", olevelSubjects: ["English Language", "Mathematics", "Biology"] }))).toBe("Because you selected Biology");
    expect(subjectReason(p({ userType: "senior_secondary", olevelSubjects: ["Biology", "Chemistry"] }))).toBe("Because you selected Biology and Chemistry");
    expect(subjectReason(p({ userType: "jamb", olevelSubjects: ["English Language", "Mathematics", "Biology", "Chemistry"], jambSubjects: ["English Language", "Physics"] }))).toBe(
      "Because you selected 2 O-level and 1 UTME subjects, not counting English and Mathematics",
    );
  });
});

describe("the notice only applies to students who were gated on subjects", () => {
  it("SS3/UTME programme doors, and profiles with no door, are not applicable", () => {
    for (const ssDoor of ["know_what", "know_where", undefined] as const) {
      expect(subjectReadiness(p({ userType: "jamb", ssDoor })).status).toBe("not_applicable");
      expect(subjectReadiness(p({ userType: "ss3_secondary", ssDoor, olevelSubjects: ["Biology"] })).status).toBe("not_applicable");
    }
    expect(subjectReadiness(p({ userType: "jamb", ssDoor: "unsure" })).status).toBe("none");
    expect(subjectReadiness(p({ userType: "senior_secondary" })).status).toBe("none");
  });
});

describe("a chosen programme means the student was never gated on subjects", () => {
  it("SS1/SS2 with a chosen programme are not applicable, even with no or few subjects", () => {
    expect(subjectReadiness(p({ userType: "senior_secondary", intendedJambProgrammeId: "prog-1" })).status).toBe("not_applicable");
    expect(subjectReadiness(p({ userType: "senior_secondary", intendedJambProgrammeId: "prog-1", olevelSubjects: ["English Language", "Mathematics", "Biology"] })).status).toBe("not_applicable");
    expect(subjectNotice(subjectReadiness(p({ userType: "senior_secondary", intendedJambProgrammeId: "prog-1" })))).toBeNull();
  });
  it("a blank programme id is not a chosen programme", () => {
    expect(subjectReadiness(p({ userType: "senior_secondary", intendedJambProgrammeId: "  " })).status).toBe("none");
    expect(subjectReadiness(p({ userType: "senior_secondary", intendedJambProgrammeId: "" })).status).toBe("none");
  });
  it("SS1/SS2 without a programme keep the existing states", () => {
    expect(subjectReadiness(p({ userType: "senior_secondary" })).status).toBe("none");
    expect(subjectReadiness(p({ userType: "senior_secondary", olevelSubjects: ["a", "b", "c", "d"] })).status).toBe("partial");
  });
  it("a chosen programme also holds for the SS3/UTME 'unsure' door", () => {
    expect(subjectReadiness(p({ userType: "jamb", ssDoor: "unsure", intendedJambProgrammeId: "prog-1" })).status).toBe("not_applicable");
  });
});
