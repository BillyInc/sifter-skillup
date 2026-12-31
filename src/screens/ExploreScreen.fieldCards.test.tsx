/** The Explore landing: each field card opens its own field, and an undergraduate's saved programme can be opened and changed. */
import React from "react";
import { act, fireEvent, render, screen } from "@testing-library/react-native";

const mockPush = jest.fn();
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
jest.mock("@/components/shell/searchLauncher", () => ({ useSearchLauncher: () => jest.fn(), useClearSearchField: () => jest.fn() }));
jest.mock("@/components/careerIntelligence", () => {
  const { Text } = require("react-native");
  return {
    DataStateView: ({ state, children }: { state: { data: unknown }; children: (d: unknown) => React.ReactNode }) => <>{state.data ? children(state.data) : null}</>,
    LockedPill: () => null, TierBadgeView: () => null, ExploreGuide: () => null, ListRow: () => null,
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
    fireEvent.press(screen.getByText("Browse all fields →"));
    expect(mockPush).toHaveBeenLastCalledWith("/(tabs)/explore/domains");
  });

  it("stay in the admin workspace for an admin", async () => {
    await mount(<ExploreBaseProvider base={ADMIN_EXPLORE_BASE}><ExploreScreen adminAudience="school" /></ExploreBaseProvider>);
    fireEvent.press(screen.getByText("Health"));
    expect(mockPush).toHaveBeenLastCalledWith(fieldHref("Health & Biomedical", ADMIN_EXPLORE_BASE));
  });

  it("open for a guest too, like the three ways in", async () => {
    mockUser = { id: "g1", auth_provider: "guest" };
    await mount();
    for (const [name, href] of [
      ["Technology", fieldHref(CLUSTER_HEROES.find((card) => card.name === "Technology")!.cluster)],
      ["Find a programme and university", "/(tabs)/explore/admission?mode=programme"],
      ["Explore fields and roles", "/(tabs)/explore/domains"],
    ]) {
      fireEvent.press(screen.getByText(name));
      expect(mockPush).toHaveBeenLastCalledWith(href);
    }
    fireEvent.press(screen.getByText("Match from subjects"));
    expect(mockPush).toHaveBeenLastCalledWith(expect.stringMatching(/admission\?mode=subjects/));
    expect(screen.queryByText(/Create (an )?account/)).toBeNull();
    expect(mockPush).not.toHaveBeenCalledWith("/(auth)/signup");
  });
});

describe("an undergraduate", () => {
  const saved = { userType: "student", intendedJambProgrammeId: "J1", programmeName: "Sociology", preferredSchoolId: "U1", schoolName: "Test University" };

  it("opens the saved programme, can change it, and can look at others", async () => {
    mockStarting = saved;
    await mount();
    fireEvent.press(screen.getByText("Sociology"));
    expect(mockPush).toHaveBeenLastCalledWith(expect.stringMatching(/^\/\(tabs\)\/explore\/programme\/J1\?.*school_id=U1.*user_type=student/));
    fireEvent.press(screen.getByText("Change my programme"));
    expect(mockPush).toHaveBeenLastCalledWith("/(auth)/onboarding?restart=1");
    fireEvent.press(screen.getByText("Look at other programmes"));
    expect(mockPush).toHaveBeenLastCalledWith("/(tabs)/explore/admission?mode=school&user_type=student&journey=undergraduate_programmes");
  });

  it.each([[{ userType: "student" }], [{ ...saved, userType: "graduate" }], [{ ...saved, userType: "jamb" }]])("links to change a programme are not shown for %j", async (profile) => {
    mockStarting = profile;
    await mount();
    expect(screen.queryByText(/Change my programme|Look at other programmes/)).toBeNull();
    if (profile.userType === "student") expect(screen.getByText("I’m studying this programme")).toBeTruthy();
  });
});

it.each(["ss3_secondary", "jamb"])("%s keeps the three starting points, with icons and no emoji", async (userType) => {
  mockStarting = { userType };
  await mount();
  for (const title of ["I know what & where", "I know what, not where", "I don't know yet"]) expect(screen.getByText(title)).toBeTruthy();
  for (const icon of ["check-circle", "map-pin"]) expect(screen.getByTestId(`icon-${icon}`)).toBeTruthy();
  expect(JSON.stringify(screen.toJSON())).not.toMatch(/\p{Extended_Pictographic}/u);
  expect(screen.queryByText(/come online first/)).toBeNull();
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
    expect(screen.getByText("Explore roles and fields")).toBeTruthy();
    expect(screen.queryAllByText(admission).map((line) => String(line.props.children)).filter((line) => !/not a guarantee of admission/.test(line))).toEqual([]);
    screen.unmount();
    for (const scope of ["programmes", "universities"]) {
      mockParams = { q: "test", scope };
      await mount();
      await settle(320);
      expect(screen.queryByText("Programmes")).toBeNull();
      expect(screen.queryByText("Universities")).toBeNull();
      expect(screen.getByText("Domains")).toBeTruthy();
      expect(screen.getAllByTestId("group").length).toBeGreaterThan(1); // a link's filter that is not offered shows everything
      screen.unmount();
    }
  });

  it("is not assumed when nothing says so", async () => {
    mockStarting = null;
    await mount();
    expect(screen.getByText("Find a programme and university")).toBeTruthy();
  });
});
