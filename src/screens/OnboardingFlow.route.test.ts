import { nextHrefForStartingPoint } from "./OnboardingFlow";

jest.mock("@/hooks/useAuth", () => ({ useAuth: () => ({ user: null }) }));

describe("onboarding admission route selection", () => {
  it.each([
    ["SS1/SS2 with a programme", { userType: "senior_secondary", ssClass: "ss2", intendedJambProgrammeId: "jamb-law" }],
    ["SS1/SS2 without subjects", { userType: "senior_secondary", ssClass: "ss1" }],
    ["SS1/SS2 with subjects", { userType: "senior_secondary", ssClass: "ss1", olevelSubjects: ["English Language", "Mathematics", "Biology", "Chemistry", "Physics"] }],
    ["SS3 with a programme", { userType: "ss3_secondary", ssDoor: "know_what", intendedProgramme: "Law", intendedJambProgrammeId: "jamb-law" }],
    ["JAMB, unsure", { userType: "jamb", ssDoor: "unsure" }],
    ["undergraduate", { userType: "student", preferredSchoolId: "unilag", intendedJambProgrammeId: "jamb-law" }],
    ["undergraduate without a national programme", { userType: "student", preferredSchoolId: "unilag", programmeName: "Law" }],
  ])("%s leaves guidance for Home, not for the setup form", (_label, profile) => {
    const query = new URLSearchParams(nextHrefForStartingPoint(profile as any).split("?")[1]);
    expect(query.get("focus")).toBe("guidance");
    expect(query.get("guidance_entry")).toBe("/(tabs)/home");
  });

  it.each(["graduate", "professional"] as const)("%s goes straight to Home", (userType) => {
    expect(nextHrefForStartingPoint({ userType } as any)).toBe("/(tabs)/home");
  });

  it.each(["jamb", "ss3_secondary"] as const)(
    "%s opens the selected programme at its selected university without the national preview",
    (userType) => {
      const href = nextHrefForStartingPoint({
        userType,
        ssDoor: "know_where",
        ssClass: userType === "ss3_secondary" ? "ss3_secondary" : undefined,
        intendedProgramme: "Sociology",
        intendedJambProgrammeId: "jamb-sociology",
        preferredSchool: "University of Lagos",
        preferredSchoolId: "unilag",
        stream: "science",
        olevelSubjects: ["English Language", "Mathematics", "Government", "Economics", "History"],
        jambSubjects: ["Use of English", "Government", "Economics", "History"],
      } as any);

      expect(href).toContain("/(tabs)/explore/programme/jamb-sociology?");
      expect(href).toContain("school_id=unilag");
      expect(href).toContain(`user_type=${userType}`);
      expect(href).toContain("journey_mode=programme_to_role");
      expect(href).toContain("resume=university_context");
      expect(href).toContain("olevel_subjects=English%20Language%2CMathematics%2CGovernment%2CEconomics%2CHistory");
      expect(href).toContain("subjects=Use%20of%20English%2CGovernment%2CEconomics%2CHistory");
      expect(href).not.toContain("/admission");
    },
  );

  it("opens the national O-level subject matcher for SS1/SS2 subject-only discovery", () => {
    const href = nextHrefForStartingPoint({
      userType: "senior_secondary",
      ssClass: "ss1",
      stream: "science",
      olevelSubjects: ["English Language", "Mathematics", "Biology", "Chemistry", "Physics"],
    } as any);

    expect(href).toContain("/admission?mode=subjects&exam_type=olevel");
    expect(href).toContain("journey_mode=guided_subject_discovery");
    expect(href).toContain("class_name=ss1");
  });

  it.each(["jamb", "ss3_secondary"] as const)(
    "%s unsure door opens the combined O-level and UTME subject matcher",
    (userType) => {
      const href = nextHrefForStartingPoint({
        userType,
        ssDoor: "unsure",
        ssClass: userType === "ss3_secondary" ? "ss3_secondary" : undefined,
        stream: "science",
        olevelSubjects: ["English Language", "Mathematics", "Biology", "Chemistry", "Physics"],
        jambSubjects: ["Use of English", "Biology", "Chemistry", "Physics"],
      } as any);

      expect(href).toContain("/admission?mode=subjects");
      expect(href).toContain(`user_type=${userType}`);
      expect(href).toContain("journey_mode=guided_subject_discovery");
      expect(href).toContain("olevel_subjects=English%20Language%2CMathematics%2CBiology%2CChemistry%2CPhysics");
      expect(href).toContain("subjects=Use%20of%20English%2CBiology%2CChemistry%2CPhysics");
      expect(href).not.toContain("/programme/");
    },
  );

  it.each(["jamb", "ss3_secondary"] as const)(
    "%s know-programme door opens its national programme preview without a university",
    (userType) => {
      const href = nextHrefForStartingPoint({
        userType,
        ssDoor: "know_what",
        intendedProgramme: "Sociology",
        intendedJambProgrammeId: "jamb-sociology",
      } as any);

      expect(href).toContain("/programme/jamb-sociology?");
      expect(href).toContain("journey_mode=programme_preview");
      expect(href).toContain("resume=programme_preview");
      expect(href).not.toContain("school_id=");
      expect(href).not.toContain("/admission");
    },
  );

  describe("subjects added later (derived from lists below the matcher minimum)", () => {
    const ctx = { stream: "science" } as const;

    it.each([
      ["no subjects", undefined],
      ["only the automatic subjects", ["English Language", "Mathematics"]],
      ["a partial list", ["English Language", "Mathematics", "Biology", "Chemistry"]],
    ])("SS1/SS2 with %s and no programme opens the programme door, not an empty matcher", (_label, olevel) => {
      const href = nextHrefForStartingPoint({ userType: "senior_secondary", ssClass: "ss1", ...ctx, olevelSubjects: olevel } as any);
      expect(href).toContain("/(tabs)/explore/admission?mode=programme&entry=programme_search");
      expect(href).toContain("journey_mode=programme_preview");
      expect(href).toContain("class_name=ss1");
      expect(href).not.toContain("mode=subjects");
      expect(href).not.toContain("guided_subject_discovery");
      // A partial list is "not enough to match": it is never carried as match input.
      expect(href).not.toContain("olevel_subjects");
      expect(href).not.toContain("&subjects=");
    });

    it("SS1/SS2 with a programme keeps the programme route even with no subjects", () => {
      const href = nextHrefForStartingPoint({ userType: "senior_secondary", ssClass: "ss2", ...ctx, intendedJambProgrammeId: "jamb-law", intendedProgramme: "Law" } as any);
      expect(href).toContain("/(tabs)/explore/programme/jamb-law?");
      expect(href).toContain("journey_mode=programme_preview");
    });

    it.each(["jamb", "ss3_secondary"] as const)("%s unsure door with no or partial subjects opens the programme door", (userType) => {
      for (const subjects of [
        {},
        { olevelSubjects: ["English Language", "Mathematics", "Biology"], jambSubjects: ["Use of English"] },
        { olevelSubjects: ["English Language", "Mathematics", "Biology", "Chemistry", "Physics"], jambSubjects: ["Use of English", "Biology", "Chemistry"] },
      ]) {
        const href = nextHrefForStartingPoint({ userType, ssDoor: "unsure", ...ctx, ...subjects } as any);
        expect(href).toContain("/(tabs)/explore/admission?mode=programme&entry=programme_search");
        expect(href).toContain(`user_type=${userType}`);
        expect(href).not.toContain("mode=subjects");
        expect(href).not.toContain("olevel_subjects");
        expect(href).not.toContain("&subjects=");
      }
    });

    it("complete subject lists still open the matcher", () => {
      const href = nextHrefForStartingPoint({
        userType: "jamb",
        ssDoor: "unsure",
        olevelSubjects: ["English Language", "Mathematics", "Biology", "Chemistry", "Physics"],
        jambSubjects: ["Use of English", "Biology", "Chemistry", "Physics"],
      } as any);
      expect(href).toContain("/admission?mode=subjects");
    });

    it("programme doors are unaffected by missing subjects", () => {
      const what = nextHrefForStartingPoint({ userType: "jamb", ssDoor: "know_what", intendedProgramme: "Law", intendedJambProgrammeId: "jamb-law" } as any);
      expect(what).toContain("/programme/jamb-law?");
      const where = nextHrefForStartingPoint({ userType: "jamb", ssDoor: "know_where", intendedProgramme: "Law", intendedJambProgrammeId: "jamb-law", preferredSchoolId: "unilag" } as any);
      expect(where).toContain("school_id=unilag");
    });
  });

  it("sends a graduate to their own Home, never to an undergraduate or admission route", () => {
    const href = nextHrefForStartingPoint({
      userType: "graduate",
      schoolName: "University of Lagos",
      preferredSchoolId: "unilag",
      programmeName: "Sociology",
      intendedJambProgrammeId: "jamb-sociology",
    } as any);
    expect(href).toBe("/(tabs)/home");
  });

  it("keeps a graduate with nothing saved on Home so both entries stay open", () => {
    expect(nextHrefForStartingPoint({ userType: "graduate" } as any)).toBe("/(tabs)/home");
  });
});
