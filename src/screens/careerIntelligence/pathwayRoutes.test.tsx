/**
 * The pathway pages as the website and phone app mount them: the real route
 * files, inside the real tabs layout and expo-router history.
 */
import React from "react";
// Before expo-router/testing-library, which swaps the Reanimated mock for an empty one.
import { ThemeProvider } from "@/theme";
import { act, fireEvent, renderRouter, screen } from "expo-router/testing-library";
import { Platform, Text } from "react-native";
import { router, Stack } from "expo-router";

jest.mock("expo-router", () => jest.requireActual("expo-router"));
jest.mock("react-native-screens", () => {
  const { View } = jest.requireActual("react-native");
  const known: Record<string, unknown> = {
    __esModule: true, featureFlags: { experiment: {} }, compatibilityFlags: {},
    enableScreens: () => undefined, screensEnabled: () => true, isSearchBarAvailableForCurrentPlatform: false,
  };
  return new Proxy(known, { get: (target, key) => (key in target ? target[key as string] : View) });
});
jest.mock("expo-glass-effect", () => ({ isLiquidGlassAvailable: () => false, GlassView: () => null }));
jest.mock("@expo/vector-icons", () => ({ Feather: () => null }));
jest.mock("@/hooks/useAuth", () => {
  const user = { id: "u1", auth_provider: "email", account_type: "student", onboarding_completed: true };
  return { useAuth: () => ({ user, loading: false, refreshUser: jest.fn() }) };
});
jest.mock("@/lib/accountType", () => ({
  useEffectiveAccountType: () => ({ accountType: "student", hydrated: true }),
  needsLegacyTypeSelection: () => false,
}));
jest.mock("@/components/shell/ReferenceShell", () => ({
  ReferenceShell: ({ children }: { children: React.ReactNode }) => children,
}));
jest.mock("@/components/careerIntelligence/CareerDisclaimer", () => ({ __esModule: true, default: () => null, CareerDisclaimer: () => null }));
jest.mock("@/components/careerIntelligence/SaveButton", () => ({ SaveButton: () => null }));
jest.mock("@/components/careerIntelligence/PdfExportButton", () => ({ PdfExportButton: () => null }));
jest.mock("@/components/careerIntelligence/ShareExportButton", () => ({ ShareExportButton: () => null }));
jest.mock("@/components/careerIntelligence/GuidanceReportButton", () => ({ GuidanceReportButton: () => null }));
jest.mock("@/components/careerIntelligence", () => ({
  DataStateView: jest.requireActual("@/components/careerIntelligence/DataStateView").DataStateView,
}));
jest.mock("@/screens/careerIntelligence/GuidedFieldSelectionScreen", () => ({ __esModule: true, default: () => null }));

const mockApi = {
  getDomainClusters: jest.fn(), getDomainV2ForStudent: jest.fn(), getElitePathways: jest.fn(),
  getElitePathway: jest.fn(), getBridgePlan: jest.fn(), getPivot: jest.fn(), searchCareer: jest.fn(),
};
jest.mock("@/lib/careerData", () => ({
  careerData: new Proxy({}, { get: (_t, key: string) => (...args: unknown[]) => (mockApi as Record<string, jest.Mock>)[key](...args) }),
}));
const mockRequest = jest.fn();
const mockGetMap = jest.fn();
jest.mock("@/lib/entrepreneurshipData", () => {
  const actual = jest.requireActual("@/lib/entrepreneurshipData");
  return { entrepreneurshipData: { ...actual.entrepreneurshipData, getOpportunityMap: (p: unknown) => mockGetMap(p) } };
});
jest.mock("@/lib/api", () => ({ API_READ_TIMEOUT_MS: 1000, request: (path: string) => mockRequest(path) }));

import TabsLayout, { unstable_settings } from "../../../app/(tabs)/_layout";
import * as BuildIdeas from "../../../app/(tabs)/explore/pathways/entrepreneurship";
import * as Hub from "../../../app/(tabs)/explore/pathways/index";
import * as Upgrades from "../../../app/(tabs)/explore/pathways/upgrades";
import * as Credentials from "../../../app/(tabs)/explore/pathways/credentials";
import * as Phd from "../../../app/(tabs)/explore/pathways/phd";
import * as CareerChange from "../../../app/(tabs)/explore/pathways/career-change";
import * as Elite from "../../../app/(tabs)/explore/elite/index";
import * as EliteDetail from "../../../app/(tabs)/explore/elite/[id]";
import * as AdminBuildIdeas from "../../../app/(admin)/workspace-explore/pathways/entrepreneurship";
import * as AdminHub from "../../../app/(admin)/workspace-explore/pathways/index";
import * as AdminUpgrades from "../../../app/(admin)/workspace-explore/pathways/upgrades";
import * as AdminCredentials from "../../../app/(admin)/workspace-explore/pathways/credentials";
import * as AdminPhd from "../../../app/(admin)/workspace-explore/pathways/phd";
import * as AdminCareerChange from "../../../app/(admin)/workspace-explore/pathways/career-change";
import * as AdminElite from "../../../app/(admin)/workspace-explore/elite/index";
import * as AdminEliteDetail from "../../../app/(admin)/workspace-explore/elite/[id]";
import { ADMIN_EXPLORE_BASE, ExploreBaseProvider } from "@/lib/exploreNav";

const page = (name: string) => function Page() { return <Text>{name}</Text>; };
const routes = {
  "(tabs)/_layout": { default: TabsLayout, unstable_settings },
  "(tabs)/build": page("build list"),
  "(tabs)/myworld": page("my world"),
  "(tabs)/explore/_layout": () => <Stack screenOptions={{ headerShown: false }} />,
  "(tabs)/explore/index": page("explore home"),
  "(tabs)/explore/domain/[id]": page("domain page"),
  "(tabs)/explore/role/[id]": page("role page"),
  "(tabs)/explore/pathways/index": Hub,
  "(tabs)/explore/pathways/entrepreneurship": BuildIdeas,
  "(tabs)/explore/pathways/upgrades": Upgrades,
  "(tabs)/explore/pathways/credentials": Credentials,
  "(tabs)/explore/pathways/phd": Phd,
  "(tabs)/explore/pathways/career-change": CareerChange,
  "(tabs)/explore/elite/index": Elite,
  "(tabs)/explore/elite/[id]": EliteDetail,
  "admin/_layout": () => (
    <ExploreBaseProvider base={ADMIN_EXPLORE_BASE}><Stack screenOptions={{ headerShown: false }} /></ExploreBaseProvider>
  ),
  "admin/pathways/index": AdminHub,
  "admin/pathways/entrepreneurship": AdminBuildIdeas,
  "admin/pathways/upgrades": AdminUpgrades,
  "admin/pathways/credentials": AdminCredentials,
  "admin/pathways/phd": AdminPhd,
  "admin/pathways/career-change": AdminCareerChange,
  "admin/elite/index": AdminElite,
  "admin/elite/[id]": AdminEliteDetail,
};

let pathname: () => string;
const settle = () => act(async () => { for (let i = 0; i < 5; i += 1) await Promise.resolve(); });
const open = async (initialUrl: string) => {
  const app = renderRouter(routes as never, { initialUrl, wrapper: ThemeProvider as never });
  pathname = () => app.getPathname();
  await settle();
};
const press = async (name: string) => {
  fireEvent.press(screen.getByRole("button", { name }));
  await settle();
};
const real = (data: unknown) => ({ status: "real", data });
const none = { status: "coming_soon", data: null, meta: { notice: "Compare high-selectivity paths." } };
const role = (key: string, name: string, subgroupId: string | null) => ({ key, name, subgroupId, guidanceAvailable: true, eliteStatus: "candidate" });
const domain = (over = {}) => ({
  id: "D001", name: "Stub Software", subgroups: [{ id: "a1", name: "Stub Area" }, { id: "a2", name: "Empty Area" }],
  roles: [role("D001|one", "Stub Role One", "a1"), role("D001|two", "Stub Role Two", null)], ...over,
});

beforeEach(() => {
  jest.clearAllMocks();
  mockApi.getDomainClusters.mockResolvedValue(real([{ cluster: "ICT", domains: [
    { id: "D001", name: "Stub Software", cluster: "ICT" }, { id: "D002", name: "Stub Data", cluster: "ICT" },
  ] }]));
  mockApi.getDomainV2ForStudent.mockResolvedValue(real(domain()));
  mockApi.getElitePathways.mockResolvedValue(none);
  mockApi.getElitePathway.mockResolvedValue(none);
  mockApi.searchCareer.mockResolvedValue(real({ domains: [], roles: [], programmes: [] }));
  mockGetMap.mockResolvedValue(none);
});

/** Wording and labels of the removed template page. */
const TEMPLATE = /pathway user type|choose the route from where you are|SS3 \/ JAMB Candidate|PhD - |six evidence layers|evidence-gated|source-gated|route requirements|target path|elite|forced change|scenario|build a business/i;

describe("choosing a domain in Build", () => {
  const enter = async (from: string) => {
    await open(from);
    act(() => router.push("/(tabs)/explore/pathways/entrepreneurship?domain_id=D001" as never));
    await settle();
  };

  it("opens the build ideas page itself, naming the domain", async () => {
    await enter("/build");
    expect(screen.getByText("Build in Stub Software")).toBeTruthy();
    expect(screen.getByText("No build ideas to show for Stub Software right now")).toBeTruthy();
    expect(mockGetMap).toHaveBeenCalledWith({ domainId: "D001", programmeName: undefined });
    expect(screen.queryByText(TEMPLATE)).toBeNull();
  });

  it.each(["/build", "/explore", "/explore/domain/D002"])("goes Back to Build after starting at %s", async (from) => {
    await open(from);
    if (from !== "/build") { act(() => router.push("/(tabs)/build" as never)); await settle(); }
    act(() => router.push("/(tabs)/explore/pathways/entrepreneurship?domain_id=D001" as never));
    await settle();
    await press("Back to Build");
    expect(pathname()).toBe("/build");
  });

  it("shows the newly chosen domain after going back and choosing again", async () => {
    await enter("/build");
    await press("Back to Build");
    act(() => router.push("/(tabs)/explore/pathways/entrepreneurship?domain_id=D002" as never));
    await settle();
    expect(screen.getByText("Build in Stub Data")).toBeTruthy();
    await press("Back to Build");
    expect(pathname()).toBe("/build");
    act(() => router.push("/(tabs)/explore" as never));
    await settle();
    expect(pathname()).toBe("/explore");
  });

  it("goes Back to Build when opened from a link", async () => {
    await open("/explore/pathways/entrepreneurship?domain_id=D001");
    expect(screen.getByText("Build in Stub Software")).toBeTruthy();
    await press("Back to Build");
    expect(pathname()).toBe("/build");
  });
});

describe("Back across tabs", () => {
  const visit = async (os: "web" | "ios") => {
    const platform = jest.replaceProperty(Platform, "OS", os);
    try {
      await open("/build");
      for (const href of ["/(tabs)/myworld", "/(tabs)/explore/domain/D001", "/(tabs)/build"]) {
        act(() => router.push(href as never));
        await settle();
      }
      const seen = [];
      while (router.canGoBack() && seen.length < 5) {
        act(() => router.back());
        await settle();
        seen.push(pathname());
      }
      return seen;
    } finally {
      platform.restore();
    }
  };

  it("retraces the pages visited on the website", async () => {
    expect(await visit("web")).toEqual(["/explore/domain/D001", "/myworld", "/build"]);
  });

  it("keeps the phone app's own order", async () => {
    expect(await visit("ios")).not.toContain("/myworld");
  });
});

describe.each(["/explore", "/admin"])("pathway pages under %s", (base) => {
  it.each([
    ["pathways", "Find a role"],
    ["pathways/upgrades", "Qualification upgrades"],
    ["pathways/credentials", "Credentials"],
    ["pathways/phd", "PhD and research routes"],
    ["pathways/career-change", "Domains you can move into"],
    ["pathways/entrepreneurship", "Build ideas"],
    ["elite", "Published pathways"],
    ["elite/p1", "Pathway"],
  ])("%s has no template content", async (path, title) => {
    await open(`${base}/${path}`);
    expect(screen.getAllByText(title).length).toBeGreaterThan(0);
    expect(screen.queryByText(TEMPLATE)).toBeNull();
    expect(screen.queryByText(/high-selectivity/)).toBeNull();
  });
});

describe("the role finder", () => {
  it("goes domain, area, role and opens the real role page", async () => {
    await open("/explore/pathways");
    await press("Stub Software");
    expect(mockApi.getDomainV2ForStudent).toHaveBeenCalledWith("D001");
    expect(screen.queryByText("Stub Data")).toBeNull();
    expect(screen.getByText("Stub Role Two")).toBeTruthy();
    await press("Stub Area");
    expect(screen.queryByText("Stub Role Two")).toBeNull();
    await press("Stub Role One");
    expect(pathname()).toMatch(/^\/explore\/role\/D001/);
  });

  it("says when an area has no roles, and lets the student change domain", async () => {
    await open("/explore/pathways");
    await press("Stub Software");
    await press("Empty Area");
    expect(screen.getByText("No roles are recorded for this area yet.")).toBeTruthy();
    await press("Choose another domain");
    expect(screen.getByText("Stub Data")).toBeTruthy();
  });

  it("keeps D078 roles behind their reviewed area", async () => {
    mockApi.getDomainV2ForStudent.mockResolvedValue(real(domain({
      id: "D078", roles: [role("D078|x", "Unrouted Role", "a1")],
      subgroups: [{ id: "s1", name: "Stub Social Area", areaRoleOptions: [role("D078|y", "Routed Role", "s1")] }],
    })));
    await open("/explore/pathways");
    await press("Stub Software");
    expect(screen.getByText("Choose an area above to see its roles.")).toBeTruthy();
    expect(screen.queryByText("Unrouted Role")).toBeNull();
    await press("Stub Social Area");
    await press("Routed Role");
    expect(pathname()).toMatch(/^\/explore\/role\/D078/);
  });

  it("ignores a slow answer for a domain that is no longer chosen", async () => {
    let slow: (value: unknown) => void = () => undefined;
    mockApi.getDomainV2ForStudent.mockReturnValueOnce(new Promise((resolve) => { slow = resolve; }));
    await open("/explore/pathways");
    await press("Stub Data");
    await press("Choose another domain");
    await press("Stub Software");
    slow(real(domain({ roles: [role("D002|z", "Late Role", null)] })));
    await settle();
    expect(screen.queryByText("Late Role")).toBeNull();
    expect(screen.getByText("Stub Role One")).toBeTruthy();
  });
});

describe("published pathways", () => {
  it("lists only what the API returns and opens it", async () => {
    mockApi.getElitePathways.mockResolvedValue(real([{ id: "p1", name: "Stub Pathway", cluster: "Stub Cluster" }]));
    mockApi.getElitePathway.mockResolvedValue(real({ id: "p1", name: "Stub Pathway", description: "Stub description.", bridgePlanId: "b1" }));
    mockApi.getBridgePlan.mockResolvedValue(real({ id: "b1", from: "x", to: "y", layers: [
      { key: "bridge_inventory", title: "Stub layer", items: ["Stub step"] }, { key: "timeline_cost", title: "Hollow layer" },
    ] }));
    await open("/explore/elite");
    await press("Stub Pathway");
    expect(pathname()).toBe("/explore/elite/p1");
    expect(mockApi.getElitePathway).toHaveBeenCalledWith("p1");
    expect(screen.getByText("Stub description.")).toBeTruthy();
    expect(screen.getByText(/Stub step/)).toBeTruthy();
    expect(screen.queryByText("Hollow layer")).toBeNull();
    expect(screen.queryByText("Global standard")).toBeNull();
  });

  it("says so when there are none", async () => {
    await open("/explore/elite");
    expect(screen.getByText(/There are no published pathways to show right now/)).toBeTruthy();
  });
});

/** The real careerData, so what the API says is what decides the wording. */
describe("published pathways that cannot be loaded", () => {
  const answers: Record<string, unknown> = {};
  const LIST = "/api/career/elite-pathways", ONE = `${LIST}/p1`, STEPS = "/api/career/bridge-plans/b1";
  const down = { status: "coming_soon", data: null, meta: { notice: "Elite pathways are temporarily unavailable." } };
  const absent = { status: "coming_soon", data: null, meta: { notice: "This elite pathway is not published yet." } };
  const ABSENT = /may not be published|no published pathways|No more details/;
  const retry = () => press("Retry loading this content");
  beforeEach(() => {
    for (const key of Object.keys(answers)) delete answers[key];
    mockRequest.mockImplementation(async (path: string) => {
      if (answers[path] === undefined) throw new Error("offline");
      return answers[path];
    });
    const { careerData } = jest.requireActual("@/lib/careerData");
    for (const name of ["getElitePathways", "getElitePathway", "getBridgePlan"] as const) {
      mockApi[name].mockImplementation((...args: unknown[]) => careerData[name](...args));
    }
  });

  it.each([["the request fails", undefined], ["the server cannot read them", down]])("list: says so when %s, and tries again", async (_name, answer) => {
    answers[LIST] = answer;
    await open("/explore/elite");
    expect(screen.getByText(/could not load the published pathways/)).toBeTruthy();
    expect(screen.queryByText(ABSENT)).toBeNull();
    answers[LIST] = real([{ id: "p1", name: "Stub Pathway" }]);
    await retry();
    expect(screen.getByText("Stub Pathway")).toBeTruthy();
    expect(screen.queryByText(/could not load/)).toBeNull();
  });

  it.each([["the request fails", undefined], ["the server cannot read it", down]])("one pathway: says so when %s, and tries again", async (_name, answer) => {
    answers[ONE] = answer;
    await open("/explore/elite/p1");
    expect(screen.getByText(/could not load this pathway/)).toBeTruthy();
    expect(screen.queryByText(ABSENT)).toBeNull();
    answers[ONE] = real({ id: "p1", name: "Stub Pathway", description: "Stub description." });
    await retry();
    expect(screen.getByText("Stub description.")).toBeTruthy();
  });

  it("still says when a pathway is not published", async () => {
    answers[ONE] = absent;
    await open("/explore/elite/p1");
    expect(screen.getByText(/It may not be published yet/)).toBeTruthy();
    expect(screen.queryByText("Try again")).toBeNull();
  });

  it("does not say there are no more details when the steps fail, and tries only the steps again", async () => {
    answers[ONE] = real({ id: "p1", name: "Stub Pathway", bridgePlanId: "b1" });
    await open("/explore/elite/p1");
    expect(screen.getByText(/could not load the steps for this pathway/)).toBeTruthy();
    expect(screen.queryByText(ABSENT)).toBeNull();
    answers[STEPS] = real({ id: "b1", layers: [{ key: "bridge_inventory", title: "Stub layer", items: ["Stub step"] }] });
    await retry();
    expect(screen.getByText(/Stub step/)).toBeTruthy();
    expect(mockRequest.mock.calls.filter(([path]) => path === ONE)).toHaveLength(1);
  });

  it("says there are no more details only once the steps have been checked", async () => {
    let arrive: (value: unknown) => void = () => undefined;
    answers[ONE] = real({ id: "p1", name: "Stub Pathway", bridgePlanId: "b1" });
    answers[STEPS] = new Promise((resolve) => { arrive = resolve; });
    await open("/explore/elite/p1");
    expect(screen.queryByText(ABSENT)).toBeNull();
    arrive(absent);
    await settle();
    expect(screen.getByText(/No more details are recorded/)).toBeTruthy();
  });
});

describe("career change", () => {
  it("shows the overlaps the API returns, without an unreviewed elite label", async () => {
    mockApi.getPivot.mockResolvedValue(real({ fromDomain: { id: "D001", name: "Stub Software" }, moves: [
      { domainId: "D002", domainName: "Stub Data", eliteFlag: true, overlapScore: 0.5, sharedSkills: ["Stub skill"] },
    ] }));
    await open("/explore/pathways/career-change?from=D001");
    expect(mockApi.getPivot).toHaveBeenCalledWith("D001");
    expect(screen.getByText("Stub Data")).toBeTruthy();
    expect(screen.getByText("50% skill match")).toBeTruthy();
    expect(screen.getByText("Background: Stub Software")).toBeTruthy();
    expect(screen.queryByText(/elite/i)).toBeNull();
  });
});
