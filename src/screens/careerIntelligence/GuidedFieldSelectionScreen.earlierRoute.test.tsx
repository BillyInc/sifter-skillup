/** Planning another field must not take the place of a saved Social Sciences route without keeping it. */
const mockServer: { path: Record<string, any>; puts: Record<string, any>[]; unreadable: boolean } = { path: {}, puts: [], unreadable: false };
let mockParams: Record<string, string> = {};
let mockFields: string[] = [];
jest.mock("@/theme/motion", () => ({ useReducedMotion: () => true }));
jest.mock("@/hooks/useAuth", () => ({ useAuth: () => ({ user: { id: "u1" } }) }));
jest.mock("expo-router", () => ({
  useLocalSearchParams: () => mockParams,
  usePathname: () => "/explore/guided",
  useRouter: () => ({ push: jest.fn(), replace: jest.fn(), back: jest.fn(), canGoBack: () => false }),
}));
jest.mock("@/lib/exploreNav", () => ({ useExploreNav: () => ({ base: "/explore", domain: jest.fn() }) }));
jest.mock("expo-clipboard", () => ({ setStringAsync: jest.fn() }));
jest.mock("@/lib/onboardingDraft", () => ({ ...jest.requireActual("@/lib/onboardingDraft"), checkedWriteHeaders: async () => undefined }));
const mockSave = (path: Record<string, any>) => {
  mockServer.puts.push(path);
  mockServer.path = jest.requireActual("@/lib/testing/guidanceServer").mergeSavedPath(mockServer.path, path);
};
jest.mock("@/lib/provisioningData", () => {
  const actual = jest.requireActual("@/lib/provisioningData");
  return { ...actual, provisioningData: {
    ...actual.provisioningData,
    getGuidancePath: async () => ({ path: mockServer.path }),
    saveGuidancePath: async (_id: string, path: Record<string, any>) => mockSave(path),
  } };
});
jest.mock("@/lib/careerData", () => {
  const actual = jest.requireActual("@/lib/careerData");
  const domain = (id: string) => ({
    id, name: `Field ${id}`, clusters: [], institutionType: [], eliteDomain: false, foundationSkills: [],
    tools: { distinctive: [], common: [] }, gatewayCertifications: [], roleHintCertifications: [], subgroups: [], roles: [],
  });
  return { ...actual, careerData: {
    ...actual.careerData,
    getDomainClusters: async () => ({ status: "real", data: [{ domains: mockFields.map((id) => ({ id })) }] }),
    getDomainV2ForStudent: async (id: string) => ({ status: "real", data: domain(id) }),
    getGuidancePath: async () => mockServer.unreadable ? { status: "error", data: null } : { status: "real", data: { path: mockServer.path } },
    saveGuidancePath: async ({ path }: { path: Record<string, any> }) => { mockSave(path); return { status: "real", data: { path } }; },
  } };
});

import React from "react";
import { act, fireEvent, render, screen } from "@testing-library/react-native";
import { ThemeProvider } from "@/theme";
import { EARLIER_ROUTE_KEPT, NO_ROOM_FOR_EARLIER_ROUTE, SAVED_ROUTE_UNKNOWN, continueRoute, isContinuedRoute } from "@/lib/savedVersions";
import GuidedFieldSelectionScreen from "./GuidedFieldSelectionScreen";

const social = (snapshotId: string, method = "domain-item:d078-interviews") => ({
  snapshotId, createdAt: "2026-12-01T10:00:00Z", dataVersion: "guided-experience-d078-v1", stacks: [],
  d078SelectionsByRoute: { "prog-soc::D078": { methodIds: [method], combinationIds: [], componentMethodIds: {}, addedItemIds: [] } },
  d078RouteStackIds: ["d078-route-1"], reportPathContext: { programme: { id: "prog-soc", name: "Sociology" } },
});
const keptIds = () => (mockServer.path.learningPlanSnapshots ?? []).map((entry: any) => entry.snapshotId);
const flush = async () => { for (let i = 0; i < 8; i += 1) await act(async () => { await new Promise((r) => setTimeout(r, 0)); }); };
const press = async (text: string) => { fireEvent.press(screen.getAllByText(text)[0]); await flush(); };
const open = async () => { const view = render(<ThemeProvider><GuidedFieldSelectionScreen /></ThemeProvider>); await flush(); return view; };

beforeEach(() => { Object.assign(mockServer, { path: {}, puts: [], unreadable: false }); mockParams = {}; mockFields = ["D001", "D002"]; });

describe.each([["own path", {}], ["an admin-guided student's path", { guidance_student_id: "stu-1", guidance_target: "authorised_student" }]])("%s", (_label, params) => {
  beforeEach(() => { mockParams = params as Record<string, string>; });

  it("keeps the Social Sciences route once when a plan for another field takes its place", async () => {
    mockServer.path = { learningPlanSnapshot: social("social") };
    await open();
    await press("Add secondary");
    // Choosing a field does not touch the saved plan yet.
    expect(mockServer.path.learningPlanSnapshot.snapshotId).toBe("social");
    await press("Choose roles");
    expect(mockServer.path.learningPlanSnapshot.d078SelectionsByRoute).toBeUndefined();
    expect(mockServer.path.learningPlanSnapshot.stacks).toHaveLength(1);
    expect(mockServer.path.learningPlanSnapshots).toEqual([{ ...social("social"), keptAutomatically: true }]);
    expect(screen.getAllByText(EARLIER_ROUTE_KEPT).length).toBeGreaterThan(0);
    await press("Review domain route");
    expect(keptIds()).toEqual(["social"]);
  });
});

it("carries on with its own plan from an earlier visit without keeping a copy", async () => {
  const view = await open();
  await press("Add secondary");
  await press("Choose roles");
  view.unmount();
  delete mockServer.path.resume; // back at the first step
  await open();
  await press("Add secondary");
  await press("Choose roles");
  expect(mockServer.path.learningPlanSnapshot.stacks).toHaveLength(2);
  expect(keptIds()).toEqual([]);
});

it("does not put back an older route when another page has saved a newer one", async () => {
  mockServer.path = { learningPlanSnapshot: social("old") };
  await open();
  mockServer.path = { learningPlanSnapshot: social("newer", "domain-item:d078-survey-method") };
  await press("Add secondary");
  expect(mockServer.path.domains).toHaveLength(1);
  expect(mockServer.path.learningPlanSnapshot.snapshotId).toBe("newer");
});

it("replaces nothing with 20 kept versions, or when the saved route cannot be read", async () => {
  const kept = Array.from({ length: 20 }, (_, index) => social(`kept-${index}`, `m-${index}`));
  mockServer.path = { learningPlanSnapshot: social("social"), learningPlanSnapshots: kept };
  await open();
  await press("Add secondary");
  await press("Choose roles");
  expect(screen.getAllByText(NO_ROOM_FOR_EARLIER_ROUTE).length).toBeGreaterThan(0);
  expect(mockServer.path.learningPlanSnapshot.snapshotId).toBe("social");
  expect(mockServer.path.learningPlanSnapshots).toEqual(kept);
  mockServer.unreadable = true;
  const before = mockServer.puts.length;
  await press("Review domain route");
  expect(mockServer.puts).toHaveLength(before);
  expect(screen.getAllByText(SAVED_ROUTE_UNKNOWN).length).toBeGreaterThan(0);
});

it("opening Social Sciences from here does not carry on another page's route", async () => {
  mockFields = ["D078"];
  await open();
  continueRoute("newer");
  await press("View domain");
  expect(isContinuedRoute("newer")).toBe(false);
});
