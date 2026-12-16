import { openExploreEntry } from "./exploreEntry";

const setup = () => {
  const router = { push: jest.fn() };
  const nav = { programme: jest.fn(), admissionHub: jest.fn() };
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
    expect(nav.admissionHub).not.toHaveBeenCalled();
  });

  it("opens the graduate programme lookup, typed as a graduate, when no programme is saved", () => {
    const { router, nav } = setup();
    openExploreEntry(router, nav as never, { isGuest: false, startingPoint: { userType: "graduate", schoolName: "Uni" } as never });
    expect(nav.admissionHub).toHaveBeenCalledWith(router, "programme", null, { userType: "graduate" });
    expect(nav.programme).not.toHaveBeenCalled();
  });

  it("keeps the undergraduate and default entries unchanged", () => {
    const a = setup();
    openExploreEntry(a.router, a.nav as never, { isGuest: false, startingPoint: { userType: "student" } as never });
    expect(a.nav.admissionHub).toHaveBeenCalledWith(a.router, "school", null, { userType: "student", journey: "undergraduate_programmes" });
    const b = setup();
    openExploreEntry(b.router, b.nav as never, { isGuest: false, startingPoint: { userType: "jamb" } as never });
    expect(b.nav.admissionHub).toHaveBeenCalledWith(b.router, "programme");
    const c = setup();
    openExploreEntry(c.router, c.nav as never, { isGuest: false, startingPoint: null });
    expect(c.nav.admissionHub).toHaveBeenCalledWith(c.router, "programme");
  });
});
