/** The Explore landing: each field card opens its own field, and each reader has their own ways in. */
import React from "react";
import { act, fireEvent, render, screen } from "@testing-library/react-native";

const mockPush = jest.fn();
const mockOpenSearch = jest.fn();
let mockWide = false;
let mockUser: unknown;
let mockStarting: unknown;
let mockParams: Record<string, string> = {};
let mockWasProfessional = false;
jest.mock("expo-router", () => ({
  useRouter: () => ({ push: mockPush, replace: jest.fn(), back: jest.fn(), setParams: jest.fn() }),
  useLocalSearchParams: () => mockParams,
}));
jest.mock("@expo/vector-icons", () => {
  const { Text } = require("react-native");
  return { Feather: ({ name }: { name: string }) => <Text testID={`icon-${name}`} /> };
});
jest.mock("@/hooks/useResponsive", () => ({ useResponsive: () => ({ isMobile: !mockWide, isDesktop: mockWide, isWide: false, columns: mockWide ? 3 : 1 }) }));
jest.mock("@/components/animations/StaggerReveal", () => ({ StaggerReveal: ({ children }: { children: React.ReactNode }) => children }));
jest.mock("@/components/shell/searchLauncher", () => ({ useSearchLauncher: () => mockOpenSearch, useClearSearchField: () => jest.fn() }));
jest.mock("@/components/careerIntelligence", () => {
  const { Text } = require("react-native");
  return {
    DataStateView: ({ state, children }: { state: { data: unknown }; children: (d: unknown) => React.ReactNode }) => <>{state.data ? children(state.data) : null}</>,
    LockedPill: () => null, TierBadgeView: () => null, ListRow: () => null,
    FilterChip: ({ label, onPress }: { label: string; onPress?: () => void }) => <Text onPress={onPress}>{label}</Text>,
    SearchResultsGroup: ({ results }: { results: object[] }) => <Text testID="group">{JSON.stringify(results)}</Text>,
    SectionLabel: ({ children }: { children?: React.ReactNode }) => <Text>{children}</Text>,
  };
});
jest.mock("@/components/careerIntelligence/SaveButton", () => ({ SaveButton: () => null }));
jest.mock("@/components/careerIntelligence/SkillDiscoveryPanel", () => ({ SkillDiscoveryPanel: () => null }));
jest.mock("@/components/careerIntelligence/BeforeYouChoosePanel", () => ({ BeforeYouChoosePanel: () => null }));
jest.mock("@/hooks/useAuth", () => ({ useAuth: () => ({ user: mockUser }) }));
jest.mock("@/lib/startingPoint", () => ({ getStartingPoint: () => Promise.resolve(mockStarting), wasProfessional: () => Promise.resolve(mockWasProfessional) }));
jest.mock("@/lib/careerData", () => ({
  careerData: { searchCareer: (_q: string, _i: unknown, userType: string) => Promise.resolve({
    status: "real", data: { userType, domains: [], roles: [], programmes: [], universities: [{ id: "s1", name: "Test University" }] },
  }) },
}));

import { ThemeProvider } from "@/theme";
import { DOMAIN_CLUSTER } from "@/data/domainIcons";
import { ADMIN_EXPLORE_BASE, ExploreBaseProvider } from "@/lib/exploreNav";
import { exploreStarts } from "@/lib/exploreEntry";
import ExploreScreen, { CLUSTER_HEROES } from "./ExploreScreen";

const settle = (ms = 0) => act(async () => { await new Promise((r) => setTimeout(r, ms)); });
const mount = async (ui = <ExploreScreen />) => { render(<ThemeProvider>{ui}</ThemeProvider>); await settle(); };
const fieldHref = (cluster: string, base = "/(tabs)/explore") => `${base}/domains?field=${encodeURIComponent(cluster)}`;

let person = 0;
beforeEach(() => {
  mockPush.mockClear();
  mockWide = false;
  mockParams = {};
  mockWasProfessional = false;
  mockStarting = { userType: "graduate" };
  mockUser = { id: `f${++person}`, auth_provider: "email" };
});

describe("field cards", () => {
  it("each name a different field that the catalogue has", () => {
    const known = new Set(Object.values(DOMAIN_CLUSTER));
    expect(CLUSTER_HEROES.filter((card) => !known.has(card.cluster))).toEqual([]);
    expect(new Set(CLUSTER_HEROES.map((card) => card.cluster)).size).toBe(8);
  });

  it("the Agriculture card names the domains it opens, and no others", () => {
    const card = CLUSTER_HEROES.find((item) => item.id === "agri")!;
    expect(Object.entries(DOMAIN_CLUSTER).filter(([, cluster]) => cluster === card.cluster).map(([id]) => id)).toEqual(["D047", "D048"]);
    expect(card.description).toBe("Agricultural science and food science");
  });

  it.each([false, true])("open the list on their own field (wide screen: %s)", async (wide) => {
    mockWide = wide;
    await mount();
    for (const card of CLUSTER_HEROES) {
      fireEvent.press(screen.getByText(card.name));
      expect(mockPush).toHaveBeenLastCalledWith(fieldHref(card.cluster));
    }
    fireEvent.press(screen.getByText("See all fields"));
    expect(mockPush).toHaveBeenLastCalledWith("/(tabs)/explore/domains");
  });

  it("stay in the admin workspace for an admin", async () => {
    await mount(<ExploreBaseProvider base={ADMIN_EXPLORE_BASE}><ExploreScreen adminAudience="school" /></ExploreBaseProvider>);
    fireEvent.press(screen.getByText("Health"));
    expect(mockPush).toHaveBeenLastCalledWith(fieldHref("Health & Biomedical", ADMIN_EXPLORE_BASE));
  });

  it("open for a guest too, like the starting points above them", async () => {
    mockUser = { id: "g1", auth_provider: "guest" };
    await mount();
    fireEvent.press(screen.getByText("Technology"));
    expect(mockPush).toHaveBeenLastCalledWith(fieldHref(CLUSTER_HEROES.find((card) => card.name === "Technology")!.cluster));
    for (const start of exploreStarts(null)) fireEvent.press(screen.getByText(start.label));
    expect(mockPush).toHaveBeenCalledWith(expect.stringMatching(/admission\?mode=subjects/));
    expect(screen.queryByText(/Create (an )?account|Sign in/)).toBeNull();
    expect(mockPush).not.toHaveBeenCalledWith("/(auth)/signup");
  });
});

it("says what each field is about with three of its jobs", async () => {
  await mount();
  expect(screen.getByText("Nurses, doctors, pharmacists")).toBeTruthy();
  for (const card of CLUSTER_HEROES) expect(card.examples.split(", ")).toHaveLength(3);
});

describe("the ways in", () => {
  const press = (name: string) => fireEvent.press(screen.getByRole("button", { name }));
  const saved = { userType: "student", intendedJambProgrammeId: "J1", programmeName: "Sociology", preferredSchoolId: "U1", schoolName: "Test University" };

  it("search opens from the page itself", async () => {
    mockStarting = { userType: "jamb" };
    await mount();
    press("Search a programme, job or university");
    expect(mockOpenSearch).toHaveBeenLastCalledWith("", "all");
    expect(screen.queryByText(/Use Search in the header/)).toBeNull();
  });

  it("an undergraduate opens the saved programme, or looks at others", async () => {
    mockStarting = saved;
    await mount();
    press("Where can Sociology take me?");
    expect(mockPush).toHaveBeenLastCalledWith(expect.stringMatching(/^\/\(tabs\)\/explore\/programme\/J1\?.*school_id=U1.*user_type=student/));
    press("Look at other programmes");
    expect(mockPush).toHaveBeenLastCalledWith("/(tabs)/explore/admission?mode=school&user_type=student&journey=undergraduate_programmes");
  });

  it("a candidate goes straight to the answer, or starts from skills", async () => {
    mockStarting = { userType: "jamb", jambSubjects: ["a", "b", "c", "d"] };
    await mount();
    press("Use my subjects");
    expect(mockPush).toHaveBeenLastCalledWith(expect.stringMatching(/mode=subjects.*results=1/));
    press("I’m not sure yet");
    expect(mockPush).toHaveBeenLastCalledWith("/(tabs)/explore/skills-matcher");
  });

  it("a professional looks up a job", async () => {
    mockStarting = { userType: "professional" };
    await mount();
    press("Look up a job");
    expect(mockOpenSearch).toHaveBeenLastCalledWith("", "roles");
  });
});

it.each([["professional", false], ["jamb", true]])("a university found by a %s mentions requirements: %s", async (userType, mentions) => {
  mockStarting = { userType };
  mockParams = { q: "test", scope: "universities" };
  await mount();
  await settle(320);
  const found = screen.getAllByTestId("group").map((group) => String(group.props.children)).join();
  expect(found).toContain("Test University");
  expect(/admission requirements|Check university requirements/.test(found)).toBe(mentions);
});

describe("a professional", () => {
  const admission = /jamb|admission|universit|utme|programme|requirement/i;
  it.each([
    ["profile read", { userType: "professional" }, false], ["profile not read, type known", null, true],
  ])("has no study entry or filter (%s)", async (_name, profile, known) => {
    mockStarting = profile;
    mockWasProfessional = known;
    await mount();
    expect(screen.getByText("Look up a job")).toBeTruthy();
    expect(screen.queryAllByText(admission).map((line) => String(line.props.children)).filter((line) => !/not a guarantee of admission/.test(line))).toEqual([]);
    screen.unmount();
    for (const scope of ["programmes", "universities"]) {
      mockParams = { q: "test", scope };
      await mount();
      await settle(320);
      expect(screen.queryByText("Programmes")).toBeNull();
      expect(screen.queryByText("Universities")).toBeNull();
      expect(screen.getByText("Fields")).toBeTruthy();
      expect(screen.getAllByTestId("group").length).toBeGreaterThan(1); // a link's filter that is not offered shows everything
      screen.unmount();
    }
  });

  it("is not assumed when nothing says so", async () => {
    mockStarting = null;
    await mount();
    expect(screen.getByText("Use my subjects")).toBeTruthy();
  });
});
