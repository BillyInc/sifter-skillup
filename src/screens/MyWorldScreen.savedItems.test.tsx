/** My World: saved rows show a name and open their page; the current D078 route is shown apart from kept versions. */
import React from "react";
import { act, fireEvent, render, screen } from "@testing-library/react-native";
import { ThemeProvider } from "@/theme";

const PROGRAMME = "4b1c0c6a-0000-4000-8000-000000000001";
const mockPush = jest.fn();
let mockSaved: Record<string, unknown>[] = [];
let mockPath: Record<string, unknown> | null = null;
const mockDocument = jest.fn(async (..._args: unknown[]) => true);

jest.mock("expo-router", () => {
  const router = { push: (...a: unknown[]) => mockPush(...a), replace: jest.fn(), back: jest.fn() };
  return { useRouter: () => router, useFocusEffect: (effect: () => void) => jest.requireActual("react").useEffect(effect, [effect]) };
});
jest.mock("@/hooks/useAuth", () => ({ useAuth: () => ({ user: { id: "u1", auth_provider: "email" } }) }));
jest.mock("@/screens/myworld/CollectionsSection", () => ({ CollectionsSection: () => null }));
jest.mock("@/lib/provisioningData", () => ({
  ...jest.requireActual("@/lib/provisioningData"),
  openStudentDocument: (...a: unknown[]) => mockDocument(...a),
}));
jest.mock("@/lib/careerData", () => ({
  careerData: new Proxy({}, {
    get: (_target, name) => ({
      getSavedItems: async () => ({ status: "real", data: mockSaved }),
      getGuidancePath: async () => ({ status: "real", data: mockPath ? { path: mockPath } : null }),
      getJambProgramme: async () => ({ status: "real", data: { jambName: "Law" } }),
    } as Record<string, unknown>)[String(name)] ?? (async () => ({ status: "real", data: [] })),
  }),
}));

import { continueRoute, isContinuedRoute } from "@/lib/savedVersions";
import MyWorldScreen from "./MyWorldScreen";

const show = async () => {
  render(<ThemeProvider><MyWorldScreen /></ThemeProvider>);
  for (let i = 0; i < 6; i += 1) await act(async () => { await new Promise((r) => setTimeout(r, 0)); });
};
const item = (entityType: string, entityId: string, label?: string) => ({ id: `s-${entityType}`, entityType, entityId, label, createdAt: "2026-12-01T00:00:00Z" });

beforeEach(() => { mockPush.mockClear(); mockDocument.mockClear(); mockSaved = []; mockPath = null; });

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

  it("shows the current route by default without calling it a version, and lets a kept version be chosen", async () => {
    const kept = snapshot("v1", "prog-soc");
    const current = snapshot("draft-2", "prog-soc", { d078SelectionsByRoute: { "prog-soc::D078": route([INTERVIEWS, "domain-item:d078-survey-method"]) } });
    mockPath = {
      programme: { id: "prog-soc", name: "Sociology" }, university: { id: "u", name: "University of Lagos" },
      learningPlanSnapshot: current, learningPlanSnapshots: [kept],
    };
    await show();
    const currentRow = screen.getByRole("button", { name: /Current route/ });
    expect(currentRow.props.accessibilityState).toEqual({ selected: true });
    expect(screen.getAllByLabelText(/^Delete saved version/)).toHaveLength(1);
    await act(async () => { fireEvent.press(screen.getByText("Download editable copy")); });
    // The server only knows kept versions by id.
    expect(mockDocument).toHaveBeenLastCalledWith("/api/student/report.docx", expect.anything());
    fireEvent.press(screen.getByText("Tap to preview and export"));
    await act(async () => { fireEvent.press(screen.getByText("Download editable copy")); });
    expect(mockDocument).toHaveBeenLastCalledWith("/api/student/report.docx?snapshot_id=v1", expect.anything());
    expect(screen.getByRole("button", { name: /Current route/ }).props.accessibilityState).toEqual({ selected: false });
  });

  it("says which versions were kept automatically, and editing an older version starts another route", async () => {
    const current = snapshot("draft-2", "prog-soc");
    mockPath = { programme: { id: "prog-soc", name: "Sociology" }, learningPlanSnapshot: current, learningPlanSnapshots: [snapshot("v1", "prog-soc"), snapshot("v2", "prog-soc", { keptAutomatically: true })] };
    continueRoute("draft-2");
    await show();
    expect(screen.getAllByText(/^Kept automatically · Tap to preview/)).toHaveLength(1);
    fireEvent.press(screen.getByRole("button", { name: "Edit saved learning plan" }));
    expect(isContinuedRoute("draft-2")).toBe(true);
    fireEvent.press(screen.getByText("Tap to preview and export"));
    fireEvent.press(screen.getByRole("button", { name: "Edit saved learning plan" }));
    expect(isContinuedRoute("draft-2")).toBe(false);
  });

  it("has no separate current route when it is the last kept version", async () => {
    const kept = snapshot("v1", "prog-soc");
    mockPath = { learningPlanSnapshot: kept, learningPlanSnapshots: [kept] };
    await show();
    expect(screen.queryByText("Current route")).toBeNull();
  });
});
