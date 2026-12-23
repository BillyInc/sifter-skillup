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
let mockSavedItems: any[] = [];
let mockBase = "/explore";
let mockName = "Sociology";
let mockUser: any = { id: "u1", auth_provider: "email" };
const mockOpenProgramme = jest.fn();
const mockGetStartingPoint = jest.fn(async (..._a: unknown[]) => mockProfile);
const mockScaffold = jest.fn();
jest.mock("expo-router", () => ({
  useLocalSearchParams: () => mockParams,
  usePathname: () => "/explore/programme/x",
  useRouter: () => ({ push: jest.fn(), replace: jest.fn(), back: jest.fn(), canGoBack: () => false }),
}));
jest.mock("expo-secure-store", () => require("@/lib/testing/staleTabHarness").secureStoreMock);
jest.mock("@/lib/deviceId", () => ({ getOrCreateDeviceId: jest.fn().mockResolvedValue("device-1") }));
jest.mock("@/lib/config", () => ({ API_BASE: "https://example.invalid" }));
jest.mock("@react-native-async-storage/async-storage", () => ({ __esModule: true, default: { getItem: async () => null, setItem: async () => undefined, removeItem: async () => undefined } }));
jest.mock("@/hooks/useAuth", () => ({ useAuth: () => ({ user: mockUser }) }));
jest.mock("@/hooks/useResponsive", () => ({ useResponsive: () => ({ isMobile: true, isDesktop: false }) }));
jest.mock("@/lib/startingPoint", () => ({ getStartingPoint: (...a: unknown[]) => mockGetStartingPoint(...a) }));
jest.mock("@/lib/exploreNav", () => ({
  ADMIN_EXPLORE_BASE: "/(admin)/workspace-explore",
  useExploreNav: () => ({ base: mockBase, domain: jest.fn(), programme: (...a: unknown[]) => mockOpenProgramme(...a) }),
}));
jest.mock("@expo/vector-icons", () => ({ Feather: () => null }));
jest.mock("@/components/careerIntelligence", () => {
  const actual = jest.requireActual("@/components/careerIntelligence");
  const R = jest.requireActual("react");
  return { ...actual, DetailScaffold: (props: any) => { mockScaffold(props); return R.createElement(actual.DetailScaffold, props); } };
});
jest.mock("@/lib/careerData", () => {
  const actual = jest.requireActual("@/lib/careerData");
  const school = { schoolId: "sch-1", officialName: "Test University", schoolName: "Test University", jambName: "Sociology", studentName: "Sociology" };
  const real = (data: unknown) => ({ status: "real", data, meta: {} });
  return {
    ...actual,
    careerData: {
      ...actual.careerData,
      getGuidancePath: async () => real(mockRow.read()),
      saveGuidancePath: async ({ path, ...save }: { path: Record<string, any> }) => (mockRow.save(path, save) ? real(mockRow.read()) : { status: "error", data: null, outOfDate: true }),
      getSavedItems: async () => real(mockSavedItems),
      getProgrammeForStudent: async (id: string) => real({ id, name: mockName, domains: [] }),
      searchJambProgrammes: async () => real([
        { jambProgrammeId: "jamb-other", jambName: "Sociology and Anthropology", programmeId: "prog-1" },
        { jambProgrammeId: "jamb-1", jambName: "Sociology", programmeId: "prog-1" },
      ]),
      getJambProgramme: async () => real({ jambName: "Sociology", studentName: "Sociology", programmeId: "prog-1", requirements: null }),
      getJambProgrammeDomains: async () => real({ domains: [] }),
      getJambProgrammeSchools: async () => real([school]),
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
const asksForUniversity = () => screen.queryAllByText(/choose a university/i).length > 0;
const lastSave = () => mockScaffold.mock.calls.at(-1)![0].save;

beforeEach(() => {
  mockParams = {};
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
    await press(screen.getByRole("button", { name: "View universities" }));
    expect(mockOpenProgramme).toHaveBeenCalledTimes(1);
    expect(mockOpenProgramme.mock.calls[0][2]).toMatchObject({ resumeStage: "university_offerings", ...(more ? { userType } : {}) });
  });

  it.each([["graduate", "What this programme covers"], ["student", "What you will study"]])("a %s is not asked to choose one, and reads their own page", async (userType, heading) => {
    mockProfile = { userType };
    await show(jambId);
    expect(asksForUniversity()).toBe(false);
    expect(screen.queryByText("View universities")).toBeNull();
    expect(screen.getByText(heading)).toBeTruthy();
  });
});

it.each([["graduate", 0], ["student", 0], ["jamb", 1]])("without curriculum details, a %s is sent to a university only when there is one to choose", async (userType, buttons) => {
  mockProfile = { userType };
  mockName = "Law";
  await show();
  expect(screen.getByText(/Verified curriculum details are not available/)).toBeTruthy();
  expect(asksForUniversity()).toBe(Boolean(buttons));
  expect(screen.queryAllByRole("button", { name: "View universities" })).toHaveLength(buttons as number);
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
  expect(screen.getByText("Programme overview")).toBeTruthy();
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

  it("choosing it again from the other search adds no second copy, and taking it away removes it", async () => {
    mockRow = guidanceRow({ programme: { id: "prog-1", name: "Sociology" }, programmes: [{ programme: { id: "prog-1", name: "Sociology" } }] });
    await show("jamb-1");
    const tick = () => screen.getByRole("checkbox", { name: "Select Sociology programme" });
    await press(tick());
    expect(mockRow.stored.programmes).toHaveLength(1);
    expect(mockRow.stored.programme.id).toBe("prog-1");
    await press(tick());
    expect(mockRow.stored.programmes ?? []).toHaveLength(0);
    expect(mockRow.stored.programme).toBeUndefined();
  });
});
