import { exploreStarts, openExploreEntry, openMySubjects } from "./exploreEntry";

const setup = () => {
  const router = { push: jest.fn() };
  const nav = { programme: jest.fn(), admissionHub: jest.fn(), domains: jest.fn() };
  return { router, nav };
};

describe("openExploreEntry", () => {
  it("sends a guest to sign up", () => {
    const { router, nav } = setup();
    openExploreEntry(router, nav as never, { isGuest: true, startingPoint: { userType: "graduate" } as never });
    expect(router.push).toHaveBeenCalledWith("/(auth)/signup");
    expect(nav.programme).not.toHaveBeenCalled();
    expect(nav.admissionHub).not.toHaveBeenCalled();
  });

  it("opens a graduate's saved programme as a graduate, never as an undergraduate or admission step", () => {
    const { router, nav } = setup();
    openExploreEntry(router, nav as never, {
      isGuest: false,
      startingPoint: { userType: "graduate", intendedJambProgrammeId: "J1", preferredSchoolId: "U1" } as never,
    });
    expect(nav.programme).toHaveBeenCalledWith(router, "J1", expect.objectContaining({ userType: "graduate", jambProgrammeId: "J1" }));
    expect((nav.programme.mock.calls[0][2] as Record<string, unknown>).journeyMode).toBeUndefined();
    // The programme page does not use a university for a graduate.
    expect(nav.programme.mock.calls[0][2]).not.toHaveProperty("schoolId");
    expect(nav.admissionHub).not.toHaveBeenCalled();
  });

  it("opens the graduate programme lookup, typed as a graduate, when no programme is saved", () => {
    const { router, nav } = setup();
    openExploreEntry(router, nav as never, { isGuest: false, startingPoint: { userType: "graduate", schoolName: "Uni" } as never });
    expect(nav.admissionHub).toHaveBeenCalledWith(router, "programme", null, { userType: "graduate" });
    expect(nav.programme).not.toHaveBeenCalled();
  });

  it.each([
    [{ intendedJambProgrammeId: "J1", intendedProgrammeId: "P1" }, "J1", "J1"],
    [{ intendedProgrammeId: "P1" }, "P1", undefined],
    [{ intendedJambProgrammeId: "  ", intendedProgrammeId: "P1" }, "P1", "  "],
  ])("opens an undergraduate's saved programme at their university (%j)", (saved, id, jamb) => {
    const { router, nav } = setup();
    openExploreEntry(router, nav as never, { isGuest: false, startingPoint: { userType: "student", preferredSchoolId: "U1", ...saved } as never });
    expect(nav.programme).toHaveBeenCalledWith(router, id, {
      userType: "student", jambProgrammeId: jamb, schoolId: "U1", journeyMode: "undergraduate_career",
      resumeStage: "programme_preview", entryPath: "/(tabs)/explore",
    });
    expect(nav.admissionHub).not.toHaveBeenCalled();
  });

  it("asks an undergraduate with no programme to open for a university, and keeps the default entry", () => {
    const a = setup();
    openExploreEntry(a.router, a.nav as never, { isGuest: false, startingPoint: { userType: "student", programmeName: "Typed by hand" } as never });
    expect(a.nav.programme).not.toHaveBeenCalled();
    expect(a.nav.admissionHub).toHaveBeenCalledWith(a.router, "school", null, { userType: "student", journey: "undergraduate_programmes" });
    const b = setup();
    openExploreEntry(b.router, b.nav as never, { isGuest: false, startingPoint: { userType: "jamb" } as never });
    expect(b.nav.admissionHub).toHaveBeenCalledWith(b.router, "programme");
    const c = setup();
    openExploreEntry(c.router, c.nav as never, { isGuest: false, startingPoint: null });
    expect(c.nav.admissionHub).toHaveBeenCalledWith(c.router, "programme");
  });
});

describe("exploreStarts", () => {
  it.each([
    [null, ["Use my subjects", "I’m not sure yet"]],
    [{ userType: "senior_secondary", ssClass: "ss2" }, ["Use my subjects", "I’m not sure yet"]],
    [{ userType: "jamb" }, ["Use my subjects", "I’m not sure yet"]],
    [{ userType: "student" }, ["Find my programme", "Start from my skills"]],
    [{ userType: "student", programmeName: "Sociology", intendedJambProgrammeId: "J1" }, ["Where can Sociology take me?", "I’m not sure yet", "Look at other programmes"]],
    [{ userType: "graduate", programmeName: "Sociology", intendedJambProgrammeId: "J1" }, ["Where can Sociology take me?", "Start from my skills"]],
    [{ userType: "professional" }, ["Look up a job", "Start from my skills"]],
    [{ userType: "senior_secondary", ssClass: "js1" }, []],
    [{ userType: "js3" }, []],
  ])("%j", (profile, labels) => {
    expect(exploreStarts(profile as never).map((start) => start.label)).toEqual(labels);
  });
});

describe("openMySubjects", () => {
  const five = ["a", "b", "c", "d", "e"];
  it.each([
    [{ userType: "senior_secondary", ssClass: "ss2", olevelSubjects: five }, { examType: "olevel", results: true }],
    [{ userType: "jamb", jambSubjects: five.slice(0, 4), olevelSubjects: five }, { examType: "combined", results: true }],
    [{ userType: "senior_secondary", ssClass: "ss2" }, { examType: "olevel" }],
    [null, { examType: "combined" }],
  ])("%j", (profile, expected) => {
    const { router, nav } = setup();
    openMySubjects(router, nav as never, profile as never);
    const [, mode, , options] = nav.admissionHub.mock.calls[0];
    expect(mode).toBe("subjects");
    expect(options).toMatchObject({ entry: "subject_match", ...expected });
    expect("results" in options).toBe("results" in expected);
  });
});
