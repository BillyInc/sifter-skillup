import { readFileSync } from "fs";
import { join } from "path";
import { browseByTypeLabels, openBrowseByType, openExploreEntry } from "./exploreEntry";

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

describe("openBrowseByType", () => {
  it("types the browser for a graduate", () => {
    const { router, nav } = setup();
    openBrowseByType(router, nav as never, "school", { userType: "graduate" } as never);
    openBrowseByType(router, nav as never, "programme", { userType: "graduate" } as never);
    expect(nav.admissionHub).toHaveBeenNthCalledWith(1, router, "school", null, { userType: "graduate" });
    expect(nav.admissionHub).toHaveBeenNthCalledWith(2, router, "programme", null, { userType: "graduate" });
  });

  it("leaves every other user type and a missing profile untyped, as before", () => {
    for (const sp of [{ userType: "student" }, { userType: "jamb" }, null]) {
      const { router, nav } = setup();
      openBrowseByType(router, nav as never, "school", sp as never);
      expect(nav.admissionHub).toHaveBeenCalledWith(router, "school");
      expect(nav.admissionHub.mock.calls[0]).toHaveLength(2);
    }
  });
});

describe("browseByTypeLabels", () => {
  it("gives a graduate programme wording without JAMB or admission framing", () => {
    const l = browseByTypeLabels({ userType: "graduate" } as never);
    expect(l).toEqual({ programme: "Browse programmes", school: "University programmes" });
    const text = Object.values(l).join(" ");
    expect(text).not.toMatch(/jamb|admission|admit|apply|cut-?off|requirement|job|employ|salary|promot|guarantee/i);
  });

  it("gives JS1, JS2 and JS3 their own stage wording, with no admission framing", () => {
    const expected = {
      js1: { programme: "Explore programmes", school: "Explore universities" },
      js2: { programme: "Compare programmes", school: "Compare universities" },
      js3: { programme: "Look up programmes", school: "Look up universities" },
    };
    for (const [stage, labels] of Object.entries(expected)) {
      expect(browseByTypeLabels({ userType: stage } as never)).toEqual(labels);
      // legacy profile that carries the stage as ssClass
      expect(browseByTypeLabels({ userType: "senior_secondary", ssClass: stage.toUpperCase() } as never)).toEqual(labels);
      expect(Object.values(labels).join(" ")).not.toMatch(/jamb|admission|admit|apply|cut-?off|requirement|job|employ|salary|promot|guarantee/i);
    }
  });

  it("keeps a senior_secondary profile without a JS stage on the existing labels", () => {
    for (const sp of [{ userType: "senior_secondary" }, { userType: "senior_secondary", ssClass: "SS2" }]) {
      expect(browseByTypeLabels(sp as never)).toEqual({ programme: "JAMB programmes", school: "Universities" });
    }
  });

  it("keeps every other type and a missing profile on the existing labels", () => {
    for (const sp of [{ userType: "student" }, { userType: "jamb" }, { userType: "professional" }, null]) {
      expect(browseByTypeLabels(sp as never)).toEqual({ programme: "JAMB programmes", school: "Universities" });
    }
  });
});

describe("ExploreScreen wiring", () => {
  it("renders the Browse by type chips from browseByTypeLabels, not hard-coded text", () => {
    const src = readFileSync(join(__dirname, "../screens/ExploreScreen.tsx"), "utf8") as string;
    expect(src).toContain("label={browseByTypeLabels(startingPoint).programme}");
    expect(src).toContain("label={browseByTypeLabels(startingPoint).school}");
    expect(src).not.toContain('<FilterChip label="JAMB programmes"');
    expect(src).not.toContain('<FilterChip label="Universities"');
    // Each chip keeps its destination: first = programme browser, second = school browser.
    const chips = src.match(/<FilterChip label=\{browseByTypeLabels\(startingPoint\)\.(\w+)\} onPress=\{\(\) => openBrowseByType\(router, exploreNav as never, "(\w+)", startingPoint\)\} \/>/g) ?? [];
    expect(chips).toHaveLength(2);
    expect(chips[0]).toContain('.programme} onPress');
    expect(chips[0]).toContain('"programme", startingPoint');
    expect(chips[1]).toContain('.school} onPress');
    expect(chips[1]).toContain('"school", startingPoint');
  });

  it("keeps JS destinations unchanged: JS profiles open the same untyped browsers", () => {
    for (const userType of ["js1", "js2", "js3"]) {
      const { router, nav } = setup();
      openBrowseByType(router, nav as never, "programme", { userType } as never);
      openBrowseByType(router, nav as never, "school", { userType } as never);
      expect(nav.admissionHub).toHaveBeenNthCalledWith(1, router, "programme");
      expect(nav.admissionHub).toHaveBeenNthCalledWith(2, router, "school");
    }
  });
});

describe("openExploreEntry for a professional", () => {
  it("browses fields and roles instead of opening admission", () => {
    const { router, nav } = setup();
    openExploreEntry(router, nav as never, { isGuest: false, startingPoint: { userType: "professional" } as never });
    expect(nav.domains).toHaveBeenCalledWith(router);
    expect(nav.admissionHub).not.toHaveBeenCalled();
    expect(nav.programme).not.toHaveBeenCalled();
  });
  it("falls back to the default entry when no browse destination is supplied", () => {
    const router = { push: jest.fn() };
    const nav = { programme: jest.fn(), admissionHub: jest.fn() };
    openExploreEntry(router, nav as never, { isGuest: false, startingPoint: { userType: "professional" } as never });
    expect(nav.admissionHub).toHaveBeenCalledWith(router, "programme");
  });
  it("still sends a professional guest to sign up", () => {
    const { router, nav } = setup();
    openExploreEntry(router, nav as never, { isGuest: true, startingPoint: { userType: "professional" } as never });
    expect(router.push).toHaveBeenCalledWith("/(auth)/signup");
    expect(nav.domains).not.toHaveBeenCalled();
  });
});
