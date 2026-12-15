import {
  GRADUATE_CONNECTION_NOTES,
  GRADUATE_RELATIONSHIP_NOTE,
  GRADUATE_SKILLS_NOTE,
  graduateConnectionsStatus,
  graduateProgramme,
  isGraduate,
} from "./graduateHome";
import { resolveHomeStage } from "./homeStage";

describe("isGraduate", () => {
  it("is true only for the graduate user type", () => {
    expect(isGraduate({ userType: "graduate" })).toBe(true);
    for (const t of ["student", "professional", "jamb", "skilled_worker", "ss3_secondary"] as const) {
      expect(isGraduate({ userType: t })).toBe(false);
    }
    expect(isGraduate(null)).toBe(false);
    expect(isGraduate(undefined)).toBe(false);
  });

  it("is not an undergraduate stage: the student Home never claims a graduate", () => {
    expect(resolveHomeStage({ userType: "graduate", programmeName: "Sociology" })).toBeNull();
  });
});

describe("graduateProgramme", () => {
  it("returns only what the graduate saved, trimmed", () => {
    expect(
      graduateProgramme({ userType: "graduate", schoolName: " Uni A ", programmeName: " Sociology " }),
    ).toEqual({ university: "Uni A", programme: "Sociology" });
  });

  it("falls back to the saved intended programme name", () => {
    expect(graduateProgramme({ userType: "graduate", intendedProgramme: "Law" }).programme).toBe("Law");
  });

  it("never substitutes a discipline, classification or any other field for a programme", () => {
    expect(
      graduateProgramme({ userType: "graduate", discipline: "Economics", classification: "First Class" }),
    ).toEqual({ university: null, programme: null });
    expect(graduateProgramme(null)).toEqual({ university: null, programme: null });
  });
});

describe("graduateConnectionsStatus", () => {
  const base = { programme: "Sociology", jambProgrammeId: "j1", fetch: "loaded" as const, groupCount: 2 };

  it("needs a saved programme first", () => {
    expect(graduateConnectionsStatus({ ...base, programme: null })).toBe("no_programme");
    // Without a programme nothing else matters, even a stray identity or loaded links.
    expect(graduateConnectionsStatus({ ...base, programme: null, jambProgrammeId: null })).toBe("no_programme");
  });

  it("does not guess links for a programme saved by name only", () => {
    expect(graduateConnectionsStatus({ ...base, jambProgrammeId: null, groupCount: 0 })).toBe("no_identity");
  });

  it("separates loading, unavailable, empty and ready", () => {
    expect(graduateConnectionsStatus({ ...base, fetch: "idle" })).toBe("loading");
    expect(graduateConnectionsStatus({ ...base, fetch: "loading" })).toBe("loading");
    expect(graduateConnectionsStatus({ ...base, fetch: "unavailable", groupCount: 0 })).toBe("unavailable");
    expect(graduateConnectionsStatus({ ...base, groupCount: 0 })).toBe("none");
    expect(graduateConnectionsStatus(base)).toBe("ready");
  });
});

describe("graduate copy", () => {
  it("keeps a wish to learn apart from having a skill and makes no outcome promise", () => {
    expect(GRADUATE_SKILLS_NOTE).toMatch(/want to learn/i);
    expect(GRADUATE_SKILLS_NOTE).toMatch(/not treated as having it/i);
    expect(GRADUATE_RELATIONSHIP_NOTE).toMatch(/not a ranking of pay, demand or suitability/i);
    const all = [GRADUATE_SKILLS_NOTE, GRADUATE_RELATIONSHIP_NOTE, ...Object.values(GRADUATE_CONNECTION_NOTES)].join(" ");
    expect(all).not.toMatch(/confidence|evidence|guarantee|will get|salary|promot/i);
  });

  it("has a note for every state that shows no links", () => {
    expect(Object.keys(GRADUATE_CONNECTION_NOTES).sort()).toEqual(["no_identity", "no_programme", "none", "unavailable"]);
  });
});
