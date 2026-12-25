/** My World: saved rows show a name and open their page; a Social Sciences route saved without its programme is listed. */
import React from "react";
import { act, fireEvent, render, screen } from "@testing-library/react-native";
import { ThemeProvider } from "@/theme";

const PROGRAMME = "4b1c0c6a-0000-4000-8000-000000000001";
const mockPush = jest.fn();
let mockSaved: Record<string, unknown>[] = [];
let mockPath: Record<string, unknown> | null = null;

jest.mock("expo-router", () => {
  const router = { push: (...a: unknown[]) => mockPush(...a), replace: jest.fn(), back: jest.fn() };
  return { useRouter: () => router, useFocusEffect: (effect: () => void) => jest.requireActual("react").useEffect(effect, [effect]) };
});
jest.mock("@/hooks/useAuth", () => ({ useAuth: () => ({ user: { id: "u1", auth_provider: "email" } }) }));
jest.mock("@/screens/myworld/CollectionsSection", () => ({ CollectionsSection: () => null }));
jest.mock("@/lib/careerData", () => ({
  careerData: new Proxy({}, {
    get: (_target, name) => ({
      getSavedItems: async () => ({ status: "real", data: mockSaved }),
      getGuidancePath: async () => ({ status: "real", data: mockPath ? { path: mockPath } : null }),
      getJambProgramme: async () => ({ status: "real", data: { jambName: "Law" } }),
    } as Record<string, unknown>)[String(name)] ?? (async () => ({ status: "real", data: [] })),
  }),
}));

import MyWorldScreen from "./MyWorldScreen";

const show = async () => {
  render(<ThemeProvider><MyWorldScreen /></ThemeProvider>);
  for (let i = 0; i < 6; i += 1) await act(async () => { await new Promise((r) => setTimeout(r, 0)); });
};
const item = (entityType: string, entityId: string, label?: string) => ({ id: `s-${entityType}`, entityType, entityId, label, createdAt: "2026-12-01T00:00:00Z" });

beforeEach(() => { mockPush.mockClear(); mockSaved = []; mockPath = null; });

it("names a programme saved without a name and never prints its id", async () => {
  mockSaved = [item("programme", PROGRAMME)];
  await show();
  expect(screen.getByText("Law")).toBeTruthy();
  expect(screen.queryByText(PROGRAMME)).toBeNull();
  expect(screen.getByRole("button", { name: "Open Law" })).toBeTruthy();
  expect(screen.getByRole("button", { name: "Remove Law" })).toBeTruthy();
});

it.each([
  ["domain", "D001", "/(tabs)/explore/domain/D001"],
  ["role", "D001|ui/ux designer?", "/(tabs)/explore/role/D001%7Cui%2Fux%20designer%3F"],
  ["role", "D078|sociologist", "/(tabs)/explore/role/D078%7Csociologist"],
  ["programme", PROGRAMME, `/(tabs)/explore/programme/${PROGRAMME}`],
  ["subgroup", "D078:economics", "/(tabs)/explore/subgroup/D078%3Aeconomics"],
  ["opportunity", "o-1", "/(tabs)/opportunities/opportunity/o-1"],
  ["organisation", "g-1", "/(tabs)/opportunities/organisation/g-1"],
  // Considered for one programme: that programme, with that university open.
  ["school", "jamb-soc|uni-1", "/(tabs)/explore/programme/jamb-soc?jamb_programme_id=jamb-soc&school_id=uni-1&resume=university_context"],
  ["school", "uni-1", "/(tabs)/explore/admission"],
  ["school", "jamb-soc|", "/(tabs)/explore/admission"],
  ["school", "|uni-1", "/(tabs)/explore/admission"],
])("opens a saved %s (%s)", async (type, entityId, href) => {
  mockSaved = [item(type, entityId, "Its name")];
  await show();
  fireEvent.press(screen.getByRole("button", { name: "Open Its name" }));
  expect(mockPush).toHaveBeenCalledWith(href);
});

describe("Social Sciences route", () => {
  const INTERVIEWS = "domain-item:d078-interviews";
  const route = (methodIds: string[]) => ({ methodIds, combinationIds: [], componentMethodIds: {}, addedItemIds: [] });
  const snapshot = (snapshotId: string, key: string, extra: Record<string, unknown> = {}) => ({
    snapshotId, createdAt: "2026-12-01T10:00:00Z", dataVersion: "guided-experience-d078-v1", stacks: [],
    d078SelectionsByRoute: { [`${key}::D078`]: route([INTERVIEWS]) }, d078RouteStackIds: ["d078-route-1"], d078ActiveStackId: "d078-route-1",
    ...extra,
  });

  it("lists and reopens a route whose saved programme was erased", async () => {
    const broken = snapshot("v1", "prog-soc", { reportPathContext: { domains: [{ id: "D078", name: "Social Sciences" }] } });
    mockPath = { learningPlanSnapshot: broken, learningPlanSnapshots: [broken] };
    await show();
    expect(screen.getByText(/^1 separate Sociology/)).toBeTruthy();
    fireEvent.press(screen.getByRole("button", { name: "Edit saved learning plan" }));
    expect(mockPush).toHaveBeenCalledWith(expect.stringContaining("/(tabs)/explore/domain/D078?programme_id=prog-soc&"));
  });

  it("names a route by the title it was saved with", async () => {
    mockPath = { learningPlanSnapshot: snapshot("v1", "prog-soc", { d078RouteTitle: "social_sciences" }) };
    await show();
    expect(screen.getByText(/^1 separate Social Sciences route\./)).toBeTruthy();
    expect(screen.queryByText(/separate Sociology/)).toBeNull();
  });

  it("opens a route with the programme it was saved under, also when the programme has a JAMB id", async () => {
    const programme = { id: "prog-soc", name: "Sociology", jambProgrammeId: "jamb-soc" };
    mockPath = { programme, learningPlanSnapshot: snapshot("v1", "prog-soc", { d078RouteKey: "prog-soc::D078", reportPathContext: { programme } }) };
    await show();
    fireEvent.press(screen.getByRole("button", { name: "Edit saved learning plan" }));
    expect(mockPush).toHaveBeenCalledWith(expect.stringContaining("D078?programme_id=prog-soc&jamb_programme_id=jamb-soc&"));
    expect(screen.queryByText(/saved in two parts/)).toBeNull();
  });

  // The server can print either list, or neither, so the notice does not guess which.
  it.each([
    ["saved last without its programme", { d078RouteKey: "programme-not-selected::D078" }, "prog-soc"],
    ["that does not say which list was saved last", {}, "prog-soc"],
    ["whose programme has another id now", {}, "jamb-soc"],
  ])("says that the report may leave choices out of a split version %s, also when the later list has them all", async (_name, extra, id) => {
    const programme = { id, name: "Sociology" };
    mockPath = { programme, learningPlanSnapshot: snapshot("v1", "prog-soc", { reportPathContext: { programme }, ...extra, d078SelectionsByRoute: {
      "prog-soc::D078": route([INTERVIEWS]), "programme-not-selected::D078": route([INTERVIEWS, "domain-item:d078-survey-method"]),
    } }) };
    await show();
    expect(screen.getByText(/^1 separate Sociology/)).toBeTruthy();
    expect(screen.getByText(/saved in two parts.*report may leave some out.*press Save first/)).toBeTruthy();
    fireEvent.press(screen.getByRole("button", { name: "Edit saved learning plan" }));
    expect(decodeURIComponent(String(mockPush.mock.lastCall![0]))).toMatch(/programme_id=prog-soc&.*d078-interviews.*d078-survey-method/);
  });

  it("says nothing about two parts once the programme's list was saved last", async () => {
    mockPath = { learningPlanSnapshot: snapshot("v1", "prog-soc", { d078RouteKey: "prog-soc::D078", d078SelectionsByRoute: {
      "prog-soc::D078": route([INTERVIEWS]), "programme-not-selected::D078": route(["domain-item:d078-survey-method"]),
    } }) };
    await show();
    expect(screen.getByText(/^1 separate Sociology/)).toBeTruthy();
    expect(screen.queryByText(/saved in two parts/)).toBeNull();
  });

  it("shows a split list as one, and opens it under its programme", async () => {
    const none = "programme-not-selected::D078";
    mockPath = { programme: { id: "prog-soc", name: "Sociology", jambProgrammeId: "jamb-soc" }, learningPlanSnapshot: snapshot("v1", "prog-soc", {
      d078RouteKey: none, d078SelectionsByRoute: { "prog-soc::D078": route([INTERVIEWS]), [none]: route(["domain-item:d078-survey-method"]) },
    }) };
    await show();
    expect(screen.getByText(/^2 separate Sociology/)).toBeTruthy();
    expect(screen.getByText(/saved in two parts/)).toBeTruthy();
    fireEvent.press(screen.getByRole("button", { name: "Edit saved learning plan" }));
    const href = String(mockPush.mock.lastCall![0]);
    expect(href).toContain("programme_id=prog-soc&");
    expect(decodeURIComponent(href)).toMatch(/d078-interviews.*d078-survey-method/);
  });
});
