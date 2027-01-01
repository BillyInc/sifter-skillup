/**
 * Search, saved items and shared links open a programme page without saying who
 * is reading. Whoever it is, the page may ask for a university only when it has
 * a way to choose one; and one programme, opened by either of its two ids, is
 * saved once.
 */
import { guidanceRow } from "@/lib/testing/guidanceServer";
let mockParams: Record<string, string> = {};
let mockProfile: any = null;
let mockRow = guidanceRow();
let mockPlanUnread = false;
let mockSavedItems: any[] = [];
let mockBase = "/explore";
let mockName = "Sociology";
let mockUser: any = { id: "u1", auth_provider: "email" };
let mockJsOn = false;
let mockSchools: any[] = [];
let mockSchoolsStatus = "real";
let mockDomains: any[] = [];
let mockRequirements: any = null;
let mockCurriculum: any = null;
let mockSaveAnswer: (real: any) => any = (answer) => answer;
const mockOpenDomain = jest.fn();
const mockSaved: any[][] = [];
const mockOpenProgramme = jest.fn();
const mockGetStartingPoint = jest.fn(async (..._a: unknown[]) => mockProfile);
const mockScaffold = jest.fn();
let mockReadHook: ((onLate: (saved: unknown) => void) => void) | null = null;
jest.mock("@/components/careerIntelligence/SaveButton", () => jest.requireActual("@/components/careerIntelligence/planSaveDouble"));
jest.mock("expo-router", () => ({
  useLocalSearchParams: () => mockParams,
  usePathname: () => "/explore/programme/x",
  useFocusEffect: (effect: () => void) => jest.requireActual("react").useEffect(effect, [effect]),
  useRouter: () => ({ push: jest.fn(), replace: jest.fn(), back: jest.fn(), canGoBack: () => false }),
}));
jest.mock("expo-secure-store", () => require("@/lib/testing/staleTabHarness").secureStoreMock);
jest.mock("@/lib/deviceId", () => ({ getOrCreateDeviceId: jest.fn().mockResolvedValue("device-1") }));
jest.mock("@/lib/config", () => ({ API_BASE: "https://example.invalid" }));
jest.mock("@react-native-async-storage/async-storage", () => ({ __esModule: true, default: { getItem: async () => null, setItem: async () => undefined, removeItem: async () => undefined } }));
jest.mock("@/lib/featureFlags", () => ({ featureFlags: { get jsUserTypes() { return mockJsOn; } } }));
jest.mock("@/hooks/useAuth", () => ({ useAuth: () => ({ user: mockUser }) }));
jest.mock("@/hooks/useResponsive", () => ({ useResponsive: () => ({ isMobile: true, isDesktop: false }) }));
jest.mock("@/lib/startingPoint", () => ({ getStartingPoint: (...a: unknown[]) => mockGetStartingPoint(...a) }));
jest.mock("@/lib/exploreNav", () => ({
  ADMIN_EXPLORE_BASE: "/(admin)/workspace-explore",
  useExploreNav: () => ({ base: mockBase, domain: (...a: unknown[]) => mockOpenDomain(...a), programme: (...a: unknown[]) => mockOpenProgramme(...a) }),
}));
jest.mock("@expo/vector-icons", () => ({ Feather: () => null }));
jest.mock("@/components/careerIntelligence", () => {
  const actual = jest.requireActual("@/components/careerIntelligence");
  const R = jest.requireActual("react");
  return { ...actual, DetailScaffold: (props: any) => { mockScaffold(props); return R.createElement(actual.DetailScaffold, props); } };
});
jest.mock("@/lib/careerData", () => {
  const actual = jest.requireActual("@/lib/careerData");
  const real = (data: unknown) => ({ status: "real", data, meta: {} });
  return {
    ...actual,
    careerData: {
      ...actual.careerData,
      getGuidancePath: async () => (mockPlanUnread ? { status: "error", data: null, meta: {} } : real(mockRow.read())),
      saveGuidancePath: async ({ path, ...save }: { path: Record<string, any> }) => (mockRow.save(path, save) ? real(mockRow.read()) : { status: "error", data: null, outOfDate: true }),
      getSavedItems: async (options?: { onLate?: (saved: unknown) => void }) => { if (options?.onLate) mockReadHook?.(options.onLate); return real(mockSavedItems); },
      saveItem: async (entityType: string, entityId: string, label: string) => {
        mockSaved.push([entityType, entityId, label]);
        const answer = await mockSaveAnswer(real({ id: `row-${mockSaved.length}`, entityType, entityId, label, createdAt: "2026-12-01" }));
        if (answer.data) mockSavedItems = [...mockSavedItems, answer.data];
        return answer;
      },
      removeSavedItem: async (id: string) => { mockSavedItems = mockSavedItems.filter((item) => item.id !== id); return real(null); },
      getProgrammeForStudent: async (id: string) => real({ id, name: mockName, domains: [] }),
      searchJambProgrammes: async (name: string) => real(name === "Law" ? [{ jambProgrammeId: "jamb-law", jambName: "Law", programmeId: "prog-1" }] : [
        { jambProgrammeId: "jamb-other", jambName: "Sociology and Anthropology", programmeId: "prog-1" },
        { jambProgrammeId: "jamb-1", jambName: "Sociology", programmeId: "prog-1" },
      ]),
      getJambProgramme: async () => real({ jambName: "Sociology", studentName: "Sociology", programmeId: "prog-1", requirements: mockRequirements, curriculumContract: mockCurriculum }),
      getJambProgrammeDomains: async () => real({ domains: mockDomains }),
      getJambProgrammeSchools: async () => ({ status: mockSchoolsStatus, data: mockSchoolsStatus === "real" ? mockSchools : null, meta: {} }),
    },
  };
});

import React from "react";
import { act, fireEvent, render, screen } from "@testing-library/react-native";
import { ThemeProvider } from "@/theme";
import ProgrammeDetailRefinedScreen from "./ProgrammeDetailRefinedScreen";
import { cancelPendingOnboardingDraft } from "@/lib/onboardingDraft";
import { jwt, resetHarness } from "@/lib/testing/staleTabHarness";

const flush = async () => { for (let i = 0; i < 6; i += 1) await act(async () => { await new Promise((r) => setTimeout(r, 0)); }); };
const show = async (jambId?: string) => {
  render(<ThemeProvider><ProgrammeDetailRefinedScreen programmeId={jambId ?? "prog-1"} jambProgrammeId={jambId} /></ThemeProvider>);
  await flush();
};
const press = async (target: Parameters<typeof fireEvent.press>[0]) => { fireEvent.press(target); await flush(); };
const asksForUniversity = () => screen.queryAllByText(/choose a university|See universities that offer it/i).length > 0;
const lastSave = () => mockScaffold.mock.calls.at(-1)![0].save;

const ABILITY = { status: "available", outcomes: [], abilities: [{ abilityId: "a1", studentText: "Explain a test idea.", dataState: "source_backed" }] };
const TEST_SCHOOL = { schoolId: "sch-1", officialName: "Test University", schoolName: "Test University", jambName: "Sociology", studentName: "Sociology" };

beforeEach(() => {
  mockParams = {};
  mockReadHook = null;
  mockJsOn = false;
  mockSchools = [TEST_SCHOOL];
  mockSchoolsStatus = "real";
  mockDomains = [];
  mockRequirements = null;
  mockCurriculum = null;
  mockSaveAnswer = (answer) => answer;
  mockSaved.length = 0;
  mockOpenDomain.mockClear();
  mockProfile = null;
  mockRow = guidanceRow({});
  mockSavedItems = [];
  mockBase = "/explore";
  mockName = "Sociology";
  mockUser = { id: "u1", auth_provider: "email" };
  mockOpenProgramme.mockClear();
  mockGetStartingPoint.mockClear();
  mockScaffold.mockClear();
  cancelPendingOnboardingDraft();
  resetHarness(jwt("u1"));
});

describe.each([["its curriculum id", undefined], ["its JAMB id", "jamb-1"]])("opened by %s, with no user type in the address", (_way, jambId) => {
  it.each([
    ["professional", {}], ["jamb", {}], ["ss3_secondary", {}], ["senior_secondary", { ssClass: "ss2" }], ["js1", {}], ["js3", {}], ["an unknown reader", null],
  ])("%s can choose the university the page asks for", async (userType, more) => {
    mockProfile = more ? { userType, ...more } : null;
    await show(jambId);
    expect(asksForUniversity()).toBe(true);
    await press(screen.getByRole("button", { name: "See universities that offer it" }));
    expect(mockOpenProgramme).toHaveBeenCalledTimes(1);
    expect(mockOpenProgramme.mock.calls[0][2]).toMatchObject({ resumeStage: "university_offerings", ...(more ? { userType } : {}) });
  });

  it.each([["graduate", "More about what it covers"], ["student", "More about what you will study"]])("a %s is not asked to choose one, and reads their own page", async (userType, more) => {
    mockProfile = { userType };
    mockCurriculum = ABILITY;
    await show(jambId);
    expect(asksForUniversity()).toBe(false);
    expect(screen.queryByText("See universities that offer it")).toBeNull();
    if (jambId) expect(screen.getByText(more)).toBeTruthy();
  });
});

it.each([["graduate", 0], ["student", 0], ["jamb", 1]])("without curriculum details, a %s is sent to a university only when there is one to choose", async (userType, buttons) => {
  mockProfile = { userType };
  mockName = "Law";
  await show();
  expect(screen.queryByText(/not available|No reviewed/)).toBeNull();
  expect(asksForUniversity()).toBe(Boolean(buttons));
  expect(screen.queryAllByRole("button", { name: "See universities that offer it" })).toHaveLength(buttons as number);
});

it("a professional chooses a university and it is saved", async () => {
  mockProfile = { userType: "professional" };
  mockParams = { resume: "university_offerings" };
  await show("jamb-1");
  await press(screen.getByText("See this university's requirements"));
  expect(mockRow.stored.university.name).toBe("Test University");
});

it.each(["js1", "js2", "js3"])("%s can look at a university, and nothing is saved", async (userType) => {
  mockProfile = { userType };
  mockParams = { resume: "university_offerings" };
  await show("jamb-1");
  await press(screen.getByText("See this university's requirements"));
  expect(mockRow.writes).toBe(0);
  expect(mockOpenProgramme.mock.calls[0][2]).toMatchObject({ schoolId: "sch-1", resumeStage: "university_context" });
});

it("shows nothing until it knows who is reading", async () => {
  let answer: (profile: unknown) => void = () => undefined;
  mockGetStartingPoint.mockImplementationOnce(() => new Promise((resolve) => { answer = resolve; }));
  await show("jamb-1");
  expect(asksForUniversity()).toBe(false);
  await act(async () => answer({ userType: "graduate" }));
  await flush();
  expect(asksForUniversity()).toBe(false);
  expect(screen.getByText("What this is")).toBeTruthy();
});

it("the type in the address wins, and an administrator's own profile is never read", async () => {
  mockParams = { user_type: "jamb" };
  await show("jamb-1");
  screen.unmount();
  mockParams = {};
  mockBase = "/(admin)/workspace-explore";
  await show("jamb-1");
  screen.unmount();
  mockBase = "/explore";
  mockUser = { id: "g1", auth_provider: "guest" };
  await show("jamb-1");
  expect(mockGetStartingPoint).not.toHaveBeenCalled();
});

describe("one programme, two ids", () => {
  const item = (entityId: string, label = "Sociology") => ({ id: "s1", entityType: "programme", entityId, label });
  it.each([["the curriculum id", undefined, "jamb-1", "prog-1"], ["the JAMB id", "jamb-1", "prog-1", "jamb-1"]])("on %s, the star shows what the other search saved", async (_name, jambId, savedId, ownId) => {
    mockSavedItems = [item(savedId)];
    await show(jambId);
    expect(lastSave().entityId).toBe(savedId);
    screen.unmount();
    mockSavedItems = [];
    await show(jambId);
    expect(lastSave().entityId).toBe(ownId);
  });

  it("a programme with another name is another programme, even with the same curriculum", async () => {
    mockSavedItems = [item("prog-1", "Sociology and Anthropology"), item("jamb-other", "Sociology and Anthropology")];
    await show("jamb-1");
    expect(lastSave().entityId).toBe("jamb-1");
    screen.unmount();
    await show();
    expect(lastSave().entityId).toBe("prog-1");
  });

  it("from the other search it is shown as chosen, choosing it before that is known adds no second copy, and taking it away removes it", async () => {
    mockRow = guidanceRow({ programme: { id: "prog-1", name: "Sociology" }, programmes: [{ programme: { id: "prog-1", name: "Sociology" } }] });
    const tick = () => screen.getByRole("checkbox", { name: "Save Sociology" });
    mockPlanUnread = true;
    await show("jamb-1");
    expect(tick().props.accessibilityState.checked).toBe(false);
    mockPlanUnread = false;
    await press(tick());
    expect(mockRow.stored.programmes).toHaveLength(1);
    expect(mockRow.stored.programme.id).toBe("prog-1");
    screen.unmount();
    await show("jamb-1");
    expect(tick().props.accessibilityState.checked).toBe(true);
    await press(tick());
    expect(mockRow.stored.programmes ?? []).toHaveLength(0);
    expect(mockRow.stored.programme).toBeUndefined();
  });
});

describe("who is not the reader", () => {
  it("a guest sees the programme and its universities, and nothing is read or saved for them", async () => {
    mockUser = { id: "g1", auth_provider: "guest" };
    mockProfile = { userType: "jamb" };
    mockParams = { resume: "university_offerings" };
    await show("jamb-1");
    expect(screen.getByText("Test University")).toBeTruthy();
    expect(screen.queryByText(/create (an )?account/i)).toBeNull();
    expect(mockGetStartingPoint).not.toHaveBeenCalled();
    expect(mockRow.writes).toBe(0);
  });

  it("an administrator gets the ordinary page, whatever their own saved profile says", async () => {
    mockJsOn = true;
    mockBase = "/(admin)/workspace-explore";
    mockProfile = { userType: "graduate" };
    await show("jamb-1");
    expect(mockGetStartingPoint).not.toHaveBeenCalled();
    await press(screen.getByRole("button", { name: "See universities that offer it" }));
    expect(mockOpenProgramme.mock.calls[0][2].userType).toBeUndefined();
  });

  it("an administrator guiding a JS student keeps the university step they had", async () => {
    mockJsOn = true;
    mockBase = "/(admin)/workspace-explore";
    mockParams = { user_type: "js3" };
    await show("jamb-1");
    expect(screen.getByRole("button", { name: "See universities that offer it" })).toBeTruthy();
    expect(screen.queryByText("Check what universities ask for")).toBeNull();
  });

  it("a previous account's profile is not used while the next one is read, nor when that fails", async () => {
    mockProfile = { userType: "graduate" };
    const page = <ThemeProvider><ProgrammeDetailRefinedScreen programmeId="jamb-1" jambProgrammeId="jamb-1" /></ThemeProvider>;
    const view = render(page);
    await flush();
    expect(screen.queryByText("See universities that offer it")).toBeNull();
    let fail: (reason: Error) => void = () => undefined;
    mockGetStartingPoint.mockImplementationOnce(() => new Promise((_resolve, reject) => { fail = reject; }));
    mockUser = { id: "u2", auth_provider: "email" };
    resetHarness(jwt("u2"));
    view.rerender(<ThemeProvider><ProgrammeDetailRefinedScreen programmeId="jamb-1" jambProgrammeId="jamb-1" /></ThemeProvider>);
    await flush();
    expect(screen.queryByText("What this programme covers")).toBeNull();
    expect(screen.queryByText("See universities that offer it")).toBeNull();
    await act(async () => fail(new Error("offline")));
    await flush();
    expect(screen.getByText("See universities that offer it")).toBeTruthy();
  });

  it("a late answer about the previous account is ignored", async () => {
    let answer: (profile: unknown) => void = () => undefined;
    mockGetStartingPoint.mockImplementationOnce(() => new Promise((resolve) => { answer = resolve; }));
    const view = render(<ThemeProvider><ProgrammeDetailRefinedScreen programmeId="jamb-1" jambProgrammeId="jamb-1" /></ThemeProvider>);
    await flush();
    mockUser = { id: "u2", auth_provider: "email" };
    mockProfile = { userType: "jamb" };
    resetHarness(jwt("u2"));
    view.rerender(<ThemeProvider><ProgrammeDetailRefinedScreen programmeId="jamb-1" jambProgrammeId="jamb-1" /></ThemeProvider>);
    await flush();
    await act(async () => answer({ userType: "graduate" }));
    await flush();
    expect(screen.getByText("See universities that offer it")).toBeTruthy();
  });
});

describe("the optional university step for JS students", () => {
  const FIELD = { domainId: "D001", domainName: "Test Field", matchType: "direct" };
  const OWN = { ...TEST_SCHOOL, schoolId: "sch-2", officialName: "Own Rules University", shortName: "ORU", schoolName: "Own Rules University", universityUtmeSubjects: "Economics is required.", universityRequirementStatus: "review_only" };
  const list = { resume: "university_offerings" };
  const onePage = { resume: "university_context" };
  const DOOR: Record<string, string> = { js1: "Where can I study this?", js2: "Where can I study this?", js3: "Check what universities ask for" };
  const showSchool = async (schoolId: string) => {
    render(<ThemeProvider><ProgrammeDetailRefinedScreen programmeId="jamb-1" jambProgrammeId="jamb-1" initialSchoolId={schoolId} /></ThemeProvider>);
    await flush();
  };
  const considering = (name = "Test University") => screen.getByRole("checkbox", { name: `Considering this university: ${name}` });
  const isChecked = (name?: string) => considering(name).props.accessibilityState.checked;

  beforeEach(() => {
    mockJsOn = true;
    mockSchools = [TEST_SCHOOL, OWN];
    mockDomains = [FIELD];
    mockRequirements = { utmeSubjects: "General UTME text.", olevelRequirement: "General O-level text.", parseStatus: "parsed", requirementStatus: "complete", parsedAt: "2026-09-11T00:00:00Z", sourceEvidence: [{ layer: "utme", sourceLabel: "Test brochure" }] };
  });

  it.each(["js1", "js2", "js3"])("%s reads the programme, its fields and its subjects without a university", async (userType) => {
    mockProfile = { userType };
    await show("jamb-1");
    expect(asksForUniversity()).toBe(false);
    expect(screen.queryByText("See universities that offer it")).toBeNull();
    expect(screen.queryByText("Test University")).toBeNull();
    for (const text of ["General UTME text.", "General O-level text."]) expect(screen.getByText(text)).toBeTruthy();
    await press(screen.getByRole("button", { name: "Where this comes from" }));
    for (const text of ["Verified", "Source: Test brochure", "Record processed: 2026-09-11"]) expect(screen.getByText(text)).toBeTruthy();
    await press(screen.getByRole("button", { name: "Test Field" }));
    expect(mockOpenDomain.mock.calls[0][1]).toBe("D001");
    await press(screen.getByRole("button", { name: DOOR[userType] }));
    expect(mockOpenProgramme.mock.calls[0][2]).toMatchObject({ userType, resumeStage: "university_offerings", schoolId: undefined });
  });

  it("the whole learning explanation opens without a university", async () => {
    mockProfile = { userType: "js1" };
    mockCurriculum = ABILITY;
    await show("jamb-1");
    expect(asksForUniversity()).toBe(false);
    await press(screen.getByRole("button", { name: "More about what you will study" }));
    expect(screen.getByText("What you will study")).toBeTruthy();
  });

  it.each([["js1", false, false], ["js2", true, false], ["js3", true, true]])("on the list, %s sees differences: %s, and can keep one: %s", async (userType, differences, keeps) => {
    mockProfile = { userType };
    mockParams = list;
    await show("jamb-1");
    expect(screen.getByText("Test University")).toBeTruthy();
    expect(screen.queryAllByText("How subject requirements can differ")).toHaveLength(differences ? 1 : 0);
    expect(screen.queryAllByText("Considering this university")).toHaveLength(keeps ? 2 : 0);
    expect(screen.queryByText("Add to comparison")).toBeNull();
  });

  it.each(["js1", "js3"])("%s opens a university as its own page, so Back returns to the list", async (userType) => {
    mockProfile = { userType };
    mockParams = list;
    await show("jamb-1");
    await press(screen.getByRole("button", { name: "See this university's requirements: Test University" }));
    expect(mockOpenProgramme.mock.calls[0][2]).toMatchObject({ schoolId: "sch-1", resumeStage: "university_context" });
    expect(screen.getByText("Where you can study this (2)")).toBeTruthy();
    expect(mockRow.writes).toBe(0);
  });

  // Rows as the API sends them: most texts are the general rule again, and the flag counts those too.
  const COPY = { ...TEST_SCHOOL, schoolId: "sch-3", schoolName: "Copy University", officialName: "Copy University", universityUtmeSubjects: "GENERAL UTME TEXT", universityOlevelRequirement: "General O-level text.", hasUniversityException: true, universityNote: "DE: Two A level passes." };

  it("differences leave out copies of the general subjects, and say what a different text can mean", async () => {
    mockProfile = { userType: "js2" };
    mockParams = list;
    mockSchools = [TEST_SCHOOL, OWN, COPY];
    await show("jamb-1");
    expect(screen.getByText("For 1 of 3 universities, the record has something about subjects that is not worded like the general subjects.")).toBeTruthy();
    expect(screen.getByText(/or say almost the same in other words\. Check with the university\.$/)).toBeTruthy();
    expect(screen.getByText("A university that is not listed here can still have its own condition.")).toBeTruthy();
    await press(screen.getByRole("button", { name: "Show what is recorded" }));
    expect(screen.getByText("UTME: Economics is required.")).toBeTruthy();
    expect(screen.queryByText(/^O-level:/)).toBeNull();
    expect(screen.queryByText(/A level passes/)).toBeNull();
    // The general rule's source is not the university's.
    expect(screen.getByText("Information status: Needs confirmation. No web address is recorded for the source")).toBeTruthy();
  });

  it.each([
    ["only copies", { utmeSubjects: "General UTME text.", olevelRequirement: "General O-level text." }, /nothing about subjects to show here except the general subjects/],
    ["no general subjects to compare with", null, /we cannot say which universities differ from them/],
  ])("with %s, no university is said to differ", async (_name, general, text) => {
    mockProfile = { userType: "js2" };
    mockParams = list;
    mockSchools = general ? [TEST_SCHOOL, COPY] : [OWN, COPY];
    mockRequirements = general;
    await show("jamb-1");
    expect(screen.getByText(text)).toBeTruthy();
    expect(screen.queryByText(/^For \d+ of/)).toBeNull();
    expect(screen.queryByRole("button", { name: "Show what is recorded" })).toBeNull();
  });

  it.each(["js1", "js2", "js3"])("%s looks at a university and then adds the programme: the university goes nowhere", async (userType) => {
    mockProfile = { userType };
    mockParams = onePage;
    await showSchool("sch-1");
    expect(screen.getByText("Opening this page does not save this university.")).toBeTruthy();
    await press(screen.getByRole("checkbox", { name: "Save Sociology" }));
    expect(mockRow.stored.programme.name).toBe("Sociology");
    expect(JSON.stringify(mockRow.stored)).not.toMatch(/sch-1|Test University/);
    await press(screen.getByRole("button", { name: "Test Field" }));
    expect(mockOpenDomain.mock.calls[0][2].schoolId).toBeUndefined();
  });

  it("with the JS user types off, a JS account keeps the page it had, but the university it looked at is still not saved", async () => {
    mockJsOn = false;
    mockProfile = { userType: "js3" };
    mockParams = onePage;
    await showSchool("sch-1");
    expect(screen.getByText("Change university")).toBeTruthy();
    expect(screen.queryByText("Considering this university")).toBeNull();
    await press(screen.getByRole("checkbox", { name: "Save Sociology" }));
    expect(JSON.stringify(mockRow.stored)).not.toMatch(/sch-1|Test University/);
  });

  it.each([["senior_secondary", { ssClass: "ss1" }], ["ss3_secondary", {}], ["jamb", {}], ["professional", {}]])("a %s keeps the page they had", async (userType, more) => {
    mockProfile = { userType, ...more };
    await show("jamb-1");
    expect(screen.getByRole("button", { name: "See universities that offer it" })).toBeTruthy();
    screen.unmount();
    mockParams = list;
    await show("jamb-1");
    expect(screen.getAllByText("Add to comparison")).toHaveLength(2);
    expect(screen.queryByText("How subject requirements can differ")).toBeNull();
    expect(screen.queryByText("Considering this university")).toBeNull();
  });

  it("a list that could not be read is not called empty, and can be read again", async () => {
    mockProfile = { userType: "js2" };
    mockParams = list;
    mockSchoolsStatus = "error";
    await show("jamb-1");
    expect(screen.queryByText(/No university is recorded/)).toBeNull();
    expect(screen.getByText("The universities for this programme could not be loaded.")).toBeTruthy();
    mockSchoolsStatus = "real";
    await press(screen.getByRole("button", { name: "Try again" }));
    expect(screen.getByText("Test University")).toBeTruthy();
  });

  describe("JS3 keeps the universities they are considering", () => {
    beforeEach(() => { mockProfile = { userType: "js3" }; });

    it("several of them, in their own saved items and not in the guidance path", async () => {
      mockParams = list;
      await show("jamb-1");
      await press(considering());
      await press(considering("Own Rules University (ORU)"));
      expect(mockSaved).toEqual([
        ["school", "jamb-1|sch-1", "Considering Test University for Sociology"],
        ["school", "jamb-1|sch-2", "Considering ORU for Sociology"],
      ]);
      expect([isChecked(), isChecked("Own Rules University (ORU)")]).toEqual([true, true]);
      expect(mockRow.writes).toBe(0);
      screen.unmount();
      mockParams = {};
      await show("jamb-1");
      expect(screen.getByText("Universities I am considering (2)")).toBeTruthy();
      await press(screen.getByRole("button", { name: "Open Test University" }));
      expect(mockOpenProgramme.mock.calls.at(-1)![2]).toMatchObject({ schoolId: "sch-1", resumeStage: "university_context" });
    });

    it("the same list on both addresses of the programme, and not another programme's", async () => {
      mockSchools = [{ ...TEST_SCHOOL, jambProgrammeId: "jamb-1" }];
      mockSavedItems = [
        { id: "a", entityType: "school", entityId: "jamb-1|sch-1", label: "Considering Test University for Sociology" },
        { id: "b", entityType: "school", entityId: "jamb-10|sch-1", label: "Considering Test University for Law" },
      ];
      await show();
      expect(screen.getByText("Universities I am considering (1)")).toBeTruthy();
      screen.unmount();
      await show("jamb-1");
      expect(screen.getByText("Universities I am considering (1)")).toBeTruthy();
    });

    it("also when the programme has no university on record any more, on both addresses", async () => {
      mockSchools = [];
      mockSavedItems = [{ id: "a", entityType: "school", entityId: "jamb-1|sch-1", label: "Considering Test University for Sociology" }];
      await show();
      expect(screen.getByText("Universities I am considering (1)")).toBeTruthy();
      screen.unmount();
      await show("jamb-1");
      expect(screen.getByText("Universities I am considering (1)")).toBeTruthy();
    });

    it("a list read before a change does not undo it", async () => {
      mockParams = list;
      let late: (saved: unknown) => void = () => undefined;
      mockReadHook = (onLate) => { late = onLate; };
      await show("jamb-1");
      await press(considering());
      expect(isChecked()).toBe(true);
      await act(async () => late({ status: "real", data: [], meta: {} }));
      expect(isChecked()).toBe(true);
    });

    it("removes one, also one the record no longer has", async () => {
      mockSavedItems = [
        { id: "a", entityType: "school", entityId: "jamb-1|sch-1", label: "Considering Test University for Sociology" },
        { id: "b", entityType: "school", entityId: "jamb-1|gone", label: "Considering Old University for Sociology" },
      ];
      await show("jamb-1");
      expect(screen.queryByRole("button", { name: "Open Considering Old University for Sociology" })).toBeNull();
      await press(screen.getByRole("button", { name: "Remove Considering Old University for Sociology" }));
      await press(screen.getByRole("button", { name: "Remove Test University" }));
      expect(mockSavedItems).toEqual([]);
      expect(screen.queryByText(/Universities I am considering/)).toBeNull();
      expect(screen.getByText("Removed from the universities you are considering.")).toBeTruthy();
    });

    it("two quick presses save once, and a refused save says so and can be tried again", async () => {
      mockParams = list;
      await show("jamb-1");
      mockSaveAnswer = () => ({ status: "error", data: null, meta: { notice: "Couldn't save that. Try again." } });
      fireEvent.press(considering());
      fireEvent.press(considering("Own Rules University (ORU)"));
      await flush();
      expect(mockSaved).toHaveLength(1);
      expect(screen.getByText("Couldn't save that. Try again.")).toBeTruthy();
      expect(isChecked()).toBe(false);
      mockSaveAnswer = (answer) => answer;
      await press(considering());
      expect(isChecked()).toBe(true);
    });

    it("offline it is held on the device and can be taken away again", async () => {
      mockParams = list;
      await show("jamb-1");
      mockSaveAnswer = () => ({ status: "pending", data: null, meta: { notice: "Saved on this device." } });
      await press(considering());
      expect(isChecked()).toBe(true);
      expect(screen.getByText(/^Saved on this device only\./)).toBeTruthy();
      await press(considering());
      expect(isChecked()).toBe(false);
    });

    it("a tab left open for another account saves nothing", async () => {
      mockParams = list;
      await show("jamb-1");
      resetHarness(jwt("u2"));
      await press(considering());
      expect(mockSaved).toHaveLength(0);
      expect(isChecked()).toBe(false);
    });

    it("the next account does not see the previous one's list", async () => {
      mockSavedItems = [{ id: "a", entityType: "school", entityId: "jamb-1|sch-1", label: "x" }];
      const page = () => <ThemeProvider><ProgrammeDetailRefinedScreen programmeId="jamb-1" jambProgrammeId="jamb-1" /></ThemeProvider>;
      const view = render(page());
      await flush();
      expect(screen.getByText("Universities I am considering (1)")).toBeTruthy();
      mockSavedItems = [];
      mockUser = { id: "u2", auth_provider: "email" };
      resetHarness(jwt("u2"));
      view.rerender(page());
      await flush();
      expect(screen.queryByText(/Universities I am considering/)).toBeNull();
    });
  });
});

it("the university's name has its own line, above its buttons", async () => {
  mockProfile = { userType: "jamb" };
  mockParams = { resume: "university_offerings" };
  await show("jamb-1");
  const { StyleSheet } = jest.requireActual("react-native");
  const rows: string[] = [];
  for (let node: any = screen.getByText("Test University").parent; node; node = node.parent) {
    const style = StyleSheet.flatten(node.props?.style) ?? {};
    if (style.borderWidth) { rows.push(style.flexDirection ?? "column"); expect(style.flex).toBeUndefined(); break; }
  }
  expect(rows).toEqual(["column"]);
});
