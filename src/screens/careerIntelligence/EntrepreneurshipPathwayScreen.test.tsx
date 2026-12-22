/** Build page: real rows, an honest empty state or a retry. Never samples. */
import React from "react";
import { fireEvent, render, screen, waitFor } from "@testing-library/react-native";
import type { EntrepreneurshipRole } from "@/types/entrepreneurship";

const mockRouter = { push: jest.fn(), replace: jest.fn(), back: jest.fn(), canGoBack: jest.fn(() => true) };
let mockParams: Record<string, string> = {};
let mockBase = "/(tabs)/explore";
const mockGetMap = jest.fn();
const mockClusters = jest.fn();

jest.mock("expo-router", () => ({ useRouter: () => mockRouter, useLocalSearchParams: () => mockParams }));
jest.mock("@expo/vector-icons", () => ({ Feather: () => null }));
jest.mock("@/components/careerIntelligence/CareerDisclaimer", () => ({ __esModule: true, default: () => null }));
jest.mock("@/lib/careerData", () => ({ careerData: { getDomainClusters: () => mockClusters() } }));
jest.mock("@/lib/exploreNav", () => {
  const actual = jest.requireActual("@/lib/exploreNav");
  return { ...actual, useExploreNav: () => actual.makeExploreNav(mockBase) };
});
jest.mock("@/lib/entrepreneurshipData", () => {
  const actual = jest.requireActual("@/lib/entrepreneurshipData");
  return { entrepreneurshipData: { ...actual.entrepreneurshipData, getOpportunityMap: (p: unknown) => mockGetMap(p) } };
});
jest.mock("@/lib/api", () => ({ request: jest.fn() }));

import { ThemeProvider } from "@/theme";
import { EntrepreneurshipPathwayScreen } from "./EntrepreneurshipPathwayScreen";

const role = (id: string, over: Partial<EntrepreneurshipRole> = {}): EntrepreneurshipRole => ({
  id, title: `Idea ${id}`, roleType: "documented", summary: `Summary ${id}`, domainIds: ["D001"], ventureModes: ["service"],
  lenses: ["digitize"], entryModes: ["domain"], capabilityLayers: ["Stub skill"], partnerRequirements: [], regulationNotes: [],
  nigeriaContext: "Not yet evidenced.", globalContext: "Not yet evidenced.",
  evidence: { status: "not_yet_evidenced", sources: [] }, marketSignals: [], ...over,
});
const real = (roles: EntrepreneurshipRole[]) => ({
  status: "real",
  data: {
    context: { entryMode: "domain" }, domains: [], roles,
    entitlements: { canSave: false, canCompare: false, canExport: false, canViewFullMap: false },
  },
});
const comingSoon = { status: "coming_soon", data: null, meta: { notice: "Entrepreneurship evidence-backed content has not been imported yet." } };
const show = (props: React.ComponentProps<typeof EntrepreneurshipPathwayScreen> = {}) =>
  render(<ThemeProvider><EntrepreneurshipPathwayScreen {...props} /></ThemeProvider>);
const button = (name: string | RegExp) => screen.queryByRole("button", { name });

beforeEach(() => {
  jest.clearAllMocks();
  mockParams = { domain_id: "D001" };
  mockBase = "/(tabs)/explore";
  mockRouter.canGoBack.mockReturnValue(true);
  mockClusters.mockResolvedValue({ status: "real", data: [{ cluster: "ICT", domains: [{ id: "D001", name: "Stub Software", cluster: "ICT" }] }] });
  mockGetMap.mockResolvedValue(comingSoon);
});

describe("nothing published", () => {
  it("names the chosen domain and links to pages that have content", async () => {
    show();
    await screen.findByText("Build in Stub Software");
    expect(screen.getByText("No build ideas to show for Stub Software right now")).toBeTruthy();
    expect(mockGetMap).toHaveBeenCalledWith({ domainId: "D001", programmeName: undefined });
    fireEvent.press(button("Open Stub Software")!);
    expect(mockRouter.push).toHaveBeenLastCalledWith("/(tabs)/explore/domain/D001");
    fireEvent.press(button("Open the Skills Matcher")!);
    expect(mockRouter.push).toHaveBeenLastCalledWith("/(tabs)/explore/skills-matcher");
  });

  it("shows no filters, no Save or Compare and none of the developer wording", async () => {
    show();
    await screen.findByText(/No build ideas to show/);
    for (const text of ["Way of working", "Kind of idea", "All domains", "Save", "Compare", "Opportunity Map"]) {
      expect(screen.queryByText(text)).toBeNull();
    }
    expect(screen.queryByText(/evidence|imported|entitlement/i)).toBeNull();
  });

  it("does not guess a domain when none was chosen", async () => {
    mockParams = {};
    show();
    await screen.findByText("No build ideas to show right now");
    expect(screen.getByText("Build ideas")).toBeTruthy();
    fireEvent.press(button("Browse domains")!);
    expect(mockRouter.push).toHaveBeenLastCalledWith("/(tabs)/explore/domains");
  });

  it("keeps an administrator inside the admin pages", async () => {
    mockBase = "/(admin)/workspace-explore";
    mockRouter.canGoBack.mockReturnValue(false);
    show();
    await screen.findByText(/No build ideas to show/);
    expect(button("Open the Skills Matcher")).toBeNull();
    fireEvent.press(button("Go back")!);
    expect(mockRouter.replace).toHaveBeenCalledWith("/(admin)/workspace-explore/domains");
  });
});

it("a failed request shows an error, and Try again loads the page", async () => {
  mockGetMap.mockResolvedValueOnce({ status: "error", data: null, meta: { notice: "We could not load build ideas." } });
  show();
  await screen.findByText("We could not load build ideas.");
  expect(screen.queryByText(/No build ideas to show/)).toBeNull();
  mockGetMap.mockResolvedValueOnce(real([role("a")]));
  fireEvent.press(button("Retry loading this content")!);
  await screen.findByText("Idea a");
  expect(mockGetMap).toHaveBeenCalledTimes(2);
});

describe("real rows", () => {
  it("lists only the chosen domain first, with every domain one tap away", async () => {
    mockGetMap.mockResolvedValue(real([role("a"), role("b", { domainIds: ["D002"] })]));
    show();
    await screen.findByText("Idea a");
    expect(screen.queryByText("Idea b")).toBeNull();
    fireEvent.press(button("All domains")!);
    expect(screen.getByText("Idea b")).toBeTruthy();
    expect(screen.getByText("Build ideas")).toBeTruthy();
  });

  it("offers other domains when the chosen one has no rows", async () => {
    mockGetMap.mockResolvedValue(real([role("b", { domainIds: ["D002"] })]));
    show();
    await screen.findByText(/No build ideas to show for/);
    expect(screen.queryByText("Idea b")).toBeNull();
    fireEvent.press(button("See ideas from other domains")!);
    expect(screen.getByText("Idea b")).toBeTruthy();
  });

  it("builds filters from the rows and lets the student clear them", async () => {
    mockGetMap.mockResolvedValue(real([role("a"), role("b", { ventureModes: ["trade"], lenses: ["adapt"] })]));
    show();
    await screen.findByText("Idea a");
    expect(button("Growing a larger venture")).toBeNull();
    fireEvent.press(button("Offering a service")!);
    expect(screen.queryByText("Idea b")).toBeNull();
    fireEvent.press(button("Adapt to a local need")!);
    expect(screen.getByText("No ideas match these filters.")).toBeTruthy();
    fireEvent.press(button("Clear filters")!);
    expect(screen.getByText("Idea a")).toBeTruthy();
    expect(screen.getByText("Idea b")).toBeTruthy();
  });

  it("never calls an unsourced idea documented, and hides empty details", async () => {
    mockGetMap.mockResolvedValue(real([role("a")]));
    show();
    await screen.findByText("No source recorded yet");
    expect(screen.queryByText(/documented/i)).toBeNull();
    expect(button("Save")).toBeNull();
    expect(button("Compare")).toBeNull();
    fireEvent.press(button("Show details for Idea a")!);
    expect(screen.getByText("- Stub skill")).toBeTruthy();
    expect(screen.queryByText("In Nigeria")).toBeNull();
    expect(screen.queryByText("Rules and registration")).toBeNull();
  });
});

describe("Back", () => {
  it("returns to the previous page, or to Build on a direct visit", async () => {
    show();
    await screen.findByText(/No build ideas to show/);
    fireEvent.press(button("Go back")!);
    expect(mockRouter.back).toHaveBeenCalledTimes(1);
    mockRouter.canGoBack.mockReturnValue(false);
    fireEvent.press(button("Go back")!);
    expect(mockRouter.replace).toHaveBeenCalledWith("/(tabs)/build");
  });

  it("gives the embedded version one link to Build and no second Back", async () => {
    show({ embedded: true, initialDomainId: "D001" });
    await waitFor(() => expect(screen.getByText("Build in Stub Software")).toBeTruthy());
    expect(button("Go back")).toBeNull();
    fireEvent.press(button("Choose another domain")!);
    expect(mockRouter.push).toHaveBeenLastCalledWith("/(tabs)/build");
  });
});
