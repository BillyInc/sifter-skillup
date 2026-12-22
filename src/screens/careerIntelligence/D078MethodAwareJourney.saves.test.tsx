/** Saving a Social Sciences route, and the plan staying closed on a phone. A small stateful server stands in for the API. */
const mockServer: { path: Record<string, any>; writes: number; reading?: Promise<void>; unreadable?: boolean } = { path: {}, writes: 0 };
const mockReplace = jest.fn();
const mockDocument = jest.fn(async (..._args: unknown[]) => true);
jest.mock("expo-router", () => ({ useLocalSearchParams: () => ({}), useRouter: () => ({ push: jest.fn(), back: jest.fn(), canGoBack: () => false, replace: (...a: unknown[]) => mockReplace(...a) }), usePathname: () => "/explore", useSegments: () => [] }));
jest.mock("@/lib/provisioningData", () => ({ ...jest.requireActual("@/lib/provisioningData"), openStudentDocument: (...a: unknown[]) => mockDocument(...a) }));
let mockWidth = 390;
jest.mock("@/theme/motion", () => ({ useReducedMotion: () => true }));
jest.mock("@/hooks/useAuth", () => ({ useAuth: () => ({ user: { id: "u1" } }) }));
jest.mock("@/lib/onboardingDraft", () => ({ ...jest.requireActual("@/lib/onboardingDraft"), checkedWriteHeaders: async () => undefined }));
jest.mock("react-native/Libraries/Utilities/useWindowDimensions", () => ({ __esModule: true, default: () => ({ width: mockWidth, height: 844, scale: 1, fontScale: 1 }) }));
jest.mock("react-native-safe-area-context", () => ({
  ...jest.requireActual("react-native-safe-area-context"),
  useSafeAreaInsets: () => ({ top: 0, right: 0, bottom: 0, left: 0 }),
}));
jest.mock("@/lib/careerData", () => {
  const actual = jest.requireActual("@/lib/careerData");
  return {
    ...actual,
    careerData: {
      ...actual.careerData,
      getGuidancePath: async () => {
        await mockServer.reading;
        return mockServer.unreadable ? { status: "error", data: null } : { status: "real", data: { path: mockServer.path } };
      },
      saveGuidancePath: async ({ path }: { path: Record<string, any> }) => {
        mockServer.writes += 1;
        mockServer.path = jest.requireActual("@/lib/testing/guidanceServer").mergeSavedPath(mockServer.path, path);
        return { status: "real", data: { path } };
      },
    },
  };
});
import React from "react";
import { act, fireEvent, render, screen } from "@testing-library/react-native";
import { ThemeProvider } from "@/theme";
import { PersistentLearningPlanDockProvider } from "@/components/careerIntelligence/PersistentLearningPlanDock";
import { INITIAL_D078_SELECTION, projectD078Route, toggleD078Method } from "@/lib/d078RouteProjection";
import { d078RouteStacksFromSnapshot } from "@/lib/d078Snapshot";
import { EARLIER_ROUTE_KEPT, NO_ROOM_FOR_EARLIER_ROUTE, SAVED_ROUTE_UNKNOWN, startFromAnotherRoute } from "@/lib/savedVersions";
import { d078ProgrammeIdFromSnapshot } from "@/lib/d078SnapshotShape";
import { D078AreaRoute, D078MethodAwareJourney, buildD078SnapshotForSave, saveD078Selection } from "./D078MethodAwareJourney";

const INTERVIEWS = "domain-item:d078-interviews";
const withInterviews = toggleD078Method(INITIAL_D078_SELECTION, INTERVIEWS);
const area = projectD078Route(withInterviews).visibleAreas.find((entry) => entry.areaId === "D078:sociology-social-anthropology")!;
const context = { domainId: "D078", programmeId: "prog-soc" };
const flush = async () => { for (let i = 0; i < 6; i += 1) await act(async () => { await new Promise((r) => setTimeout(r, 0)); }); };
const inShell = (node: React.ReactElement) => <ThemeProvider><PersistentLearningPlanDockProvider>{node}</PersistentLearningPlanDockProvider></ThemeProvider>;
const field = <D078MethodAwareJourney domainKey="D078" programmeName="Sociology" guidanceContext={context} />;
const areaPage = (programmeName?: string) => <D078AreaRoute domainKey="D078" areaId={area.areaId} programmeName={programmeName} initialSelection={withInterviews} roles={[]} guidanceContext={{ ...context, areaId: area.areaId }} />;
const press = async (name: string | RegExp) => { fireEvent.press(screen.getAllByRole("button", { name })[0]); await flush(); };

beforeEach(() => {
  Object.assign(mockServer, { path: {}, writes: 0, reading: undefined, unreadable: false });
  mockWidth = 390;
  mockReplace.mockClear();
  mockDocument.mockClear();
  startFromAnotherRoute();
});

describe("the saved route keeps its programme", () => {
  it.each([undefined, "Sociology"])("on the area page (programme name known there: %s)", async (name) => {
    await saveD078Selection(withInterviews, context, "Sociology");
    render(inShell(areaPage(name)));
    await flush();
    const saved = mockServer.path.learningPlanSnapshot;
    expect(saved.reportPathContext.programme).toEqual({ name: "Sociology", id: "prog-soc" });
    expect(d078RouteStacksFromSnapshot(saved, d078ProgrammeIdFromSnapshot(saved))?.stacks).toHaveLength(1);
  });

  it("saves the name from the area page when nothing was stored before", async () => {
    render(inShell(areaPage("Sociology")));
    await flush();
    expect(mockServer.path.learningPlanSnapshot.reportPathContext.programme).toEqual({ name: "Sociology", id: "prog-soc" });
  });

  it("finds its routes even when the guidance path holds another programme", () => {
    const saved = buildD078SnapshotForSave({
      programme: { id: "prog-econ", name: "Economics" },
      learningPlanSnapshot: { d078SelectionsByRoute: { "prog-econ::D078": withInterviews } },
    }, withInterviews, "prog-soc", "Sociology", undefined, "s1", "2026-12-01T00:00:00Z");
    expect(d078ProgrammeIdFromSnapshot(saved)).toBe("prog-soc");
  });
});

describe("saved versions", () => {
  it("keeps every choice as the current route without adding a version; Save adds exactly one", async () => {
    const kept = Array.from({ length: 20 }, (_, index) => ({ snapshotId: `kept-${index}`, stacks: [] }));
    mockServer.path = { learningPlanSnapshots: kept };
    render(inShell(field));
    await flush();
    await press("Select Interviews");
    await press("Add Jupyter to your learning");
    expect(mockServer.writes).toBeGreaterThanOrEqual(2);
    expect(mockServer.path.learningPlanSnapshot.d078SelectionsByRoute["prog-soc::D078"].addedItemIds).toHaveLength(1);
    expect(mockServer.path.learningPlanSnapshots).toEqual(kept);

    await saveD078Selection(withInterviews, context, "Sociology");
    expect(mockServer.path.learningPlanSnapshots).toHaveLength(20);
    expect(mockServer.path.learningPlanSnapshots.at(-1).snapshotId).toBe(mockServer.path.learningPlanSnapshot.snapshotId);
  });

  it("the Save button in the plan keeps a version", async () => {
    render(inShell(field));
    await flush();
    await press("Select Interviews");
    expect(mockServer.path.learningPlanSnapshots).toBeUndefined();
    fireEvent.press(screen.getAllByRole("button", { name: "Save" }).at(-1)!);
    await flush();
    expect(mockServer.path.learningPlanSnapshots).toHaveLength(1);
  });

  it("reopening a kept version without changing it leaves it the current version", async () => {
    await saveD078Selection(withInterviews, context, "Sociology");
    const id = mockServer.path.learningPlanSnapshot.snapshotId;
    await saveD078Selection(withInterviews, context, "Sociology", undefined, "u1", { keepVersion: false });
    expect(mockServer.path.learningPlanSnapshot.snapshotId).toBe(id);
    expect(mockServer.path.learningPlanSnapshots).toHaveLength(1);
  });
});

describe("an automatic save that takes the place of another route", () => {
  const SURVEY = "domain-item:d078-survey-method";
  const withSurvey = toggleD078Method(INITIAL_D078_SELECTION, SURVEY);
  const route = (snapshotId: string, selection: object, key = "prog-soc", extra = {}) => ({
    snapshotId, createdAt: "2026-12-01T10:00:00Z", updatedAt: "2026-12-01T10:00:00Z", dataVersion: "guided-experience-d078-v1", stacks: [], routeWarnings: [],
    d078SelectionsByRoute: { [`${key}::D078`]: selection }, d078RouteStackIds: ["d078-route-1"], d078ActiveStackId: "d078-route-1", d078RouteKey: `${key}::D078`,
    reportPathContext: { programme: { id: key, name: "Sociology" } }, ...extra,
  });
  const opened = (selection: typeof withSurvey) => <D078MethodAwareJourney domainKey="D078" programmeName="Sociology" guidanceContext={context} initialSelection={selection} />;
  const keptIds = () => (mockServer.path.learningPlanSnapshots ?? []).map((entry: any) => entry.snapshotId);
  const choices = (snapshot: any) => snapshot.d078SelectionsByRoute["prog-soc::D078"].methodIds;
  const deliberate = (count: number) => Array.from({ length: count }, (_, index) => route(`kept-${index}`, { ...withSurvey, addedItemIds: [`x-${index}`] }));

  it("opening an older version keeps the current route once, however many choices follow", async () => {
    mockServer.path = { learningPlanSnapshot: route("current", withInterviews), learningPlanSnapshots: [route("older", withSurvey)] };
    render(inShell(opened(withSurvey)));
    await flush();
    expect(keptIds()).toEqual(["older", "current"]);
    expect(mockServer.path.learningPlanSnapshots[1]).toMatchObject({ keptAutomatically: true, createdAt: "2026-12-01T10:00:00Z" });
    expect(choices(mockServer.path.learningPlanSnapshots[1])).toEqual([INTERVIEWS]);
    expect(choices(mockServer.path.learningPlanSnapshot)).toEqual([SURVEY]);
    expect(screen.getAllByText(EARLIER_ROUTE_KEPT).length).toBeGreaterThan(0);
    await press(/^Add .* to your learning/);
    await press(/^Add .* to your learning/);
    expect(mockServer.writes).toBe(3);
    expect(keptIds()).toEqual(["older", "current"]);
    expect(mockServer.path.learningPlanSnapshot.keptAutomatically).toBeUndefined();
  });

  it("does so for a route built earlier in the same visit", async () => {
    mockServer.path = { learningPlanSnapshots: [route("older", withSurvey)] };
    const view = render(inShell(field));
    await flush();
    await press("Select Interviews");
    const built = mockServer.path.learningPlanSnapshot.snapshotId;
    view.unmount();
    startFromAnotherRoute(); // My World, on editing the older version
    render(inShell(opened(withSurvey)));
    await flush();
    expect(keptIds()).toEqual(["older", built]);
  });

  it("a method tapped before the saved route has loaded keeps that route", async () => {
    mockServer.path = { learningPlanSnapshot: route("current", withInterviews) };
    let loaded = () => {};
    mockServer.reading = new Promise<void>((resolve) => { loaded = resolve; });
    render(inShell(field));
    await flush();
    await press(/^Select Survey/);
    expect(mockServer.writes).toBe(0);
    loaded();
    await flush();
    expect(mockServer.writes).toBeGreaterThan(0);
    expect(choices(mockServer.path.learningPlanSnapshot)).toEqual([SURVEY]);
    expect(keptIds()).toEqual(["current"]);
    expect(choices(mockServer.path.learningPlanSnapshots[0])).toEqual([INTERVIEWS]);
  });

  it("saves nothing while the saved route cannot be read", async () => {
    mockServer.path = { learningPlanSnapshot: route("current", withInterviews) };
    mockServer.unreadable = true;
    render(inShell(field));
    await flush();
    await press(/^Select Survey/);
    expect(mockServer.writes).toBe(0);
    expect(screen.getAllByText(SAVED_ROUTE_UNKNOWN).length).toBeGreaterThan(0);
    mockServer.unreadable = false;
    await press(/^Add .* to your learning/);
    expect(keptIds()).toEqual(["current"]);
  });

  it("carrying on with the saved route is not a replacement, on this page or the next", async () => {
    mockServer.path = { learningPlanSnapshot: route("current", withInterviews) };
    const view = render(inShell(field));
    await flush();
    await press("Add Jupyter to your learning");
    view.rerender(inShell(areaPage("Sociology")));
    await flush();
    expect(mockServer.path.learningPlanSnapshot.snapshotId).not.toBe("current");
    expect(keptIds()).toEqual([]);
  });

  it("with 20 kept versions, replaces nothing and says so until Save is pressed", async () => {
    mockServer.path = { learningPlanSnapshot: route("current", withInterviews), learningPlanSnapshots: deliberate(20) };
    render(inShell(opened(withSurvey)));
    await flush();
    expect(mockServer.writes).toBe(0);
    expect(screen.getAllByText(NO_ROOM_FOR_EARLIER_ROUTE).length).toBeGreaterThan(0);
    fireEvent.press(screen.getAllByRole("button", { name: "Save" }).at(-1)!);
    await flush();
    expect(choices(mockServer.path.learningPlanSnapshot)).toEqual([SURVEY]);
    expect(keptIds()).toEqual([...deliberate(20).slice(1).map((entry) => entry.snapshotId), mockServer.path.learningPlanSnapshot.snapshotId]);
  });

  it("drops the oldest automatic version, never a deliberate one, to make room", async () => {
    const automatic = [route("auto-1", { ...withSurvey, addedItemIds: ["a"] }), route("auto-2", { ...withSurvey, addedItemIds: ["b"] })].map((entry) => ({ ...entry, keptAutomatically: true }));
    const kept = deliberate(18);
    mockServer.path = { learningPlanSnapshot: route("current", withInterviews), learningPlanSnapshots: [kept[0], ...automatic, ...kept.slice(1)] };
    render(inShell(opened(withSurvey)));
    await flush();
    expect(keptIds()).toEqual(["kept-0", "auto-2", ...kept.slice(1).map((entry) => entry.snapshotId), "current"]);
    // A Save makes room the same way.
    await saveD078Selection(withInterviews, context, "Sociology");
    expect(keptIds()).toHaveLength(20);
    expect(keptIds()).not.toContain("auto-2");
    expect(keptIds().filter((id: string) => id.startsWith("kept-"))).toHaveLength(18);
  });

  it("keeps the routes of other programmes", async () => {
    const law = { "prog-law::D078": withSurvey, "prog-law::D078::d078-route-2": withInterviews };
    mockServer.path = { learningPlanSnapshot: route("current", withInterviews, "prog-soc", { d078SelectionsByRoute: { "prog-soc::D078": withInterviews, ...law } }) };
    render(inShell(field));
    await flush();
    await press("Add Jupyter to your learning");
    expect(mockServer.path.learningPlanSnapshot.d078SelectionsByRoute).toMatchObject(JSON.parse(JSON.stringify(law)));
    expect(mockServer.path.learningPlanSnapshot.d078SelectionsByRoute["prog-soc::D078"].addedItemIds).toHaveLength(1);
  });

  it("printing the route adds no version", async () => {
    render(inShell(field));
    await flush();
    await press("Select Interviews");
    await press(/Print|Download/);
    expect(mockDocument).toHaveBeenCalledWith("/api/student/report.docx", expect.anything());
    expect(keptIds()).toEqual([]);
  });
});

describe("the programme on a saved route", () => {
  const old = { learningPlanSnapshot: { d078SelectionsByRoute: {}, reportPathContext: { programme: { id: "prog-law", name: "Law" } } } };
  const programme = (id: string | undefined, path: object = old) => buildD078SnapshotForSave(path, withInterviews, id, undefined, undefined, "s1", "2026-12-01T00:00:00Z").reportPathContext.programme;
  it("keeps the old one only for the same programme or a page without one", () => {
    expect(programme("prog-law")).toEqual({ id: "prog-law", name: "Law" });
    expect(programme(undefined)).toEqual({ id: "prog-law", name: "Law" });
    expect(programme("prog-soc")).toEqual({ id: "prog-soc" });
    expect(programme("jamb-1", { learningPlanSnapshot: { reportPathContext: { programme: { id: "x", jambProgrammeId: "jamb-1", name: "Law" } } } })).toMatchObject({ name: "Law" });
  });
  it("does not mark the current route as an automatic version", () => {
    const from = { learningPlanSnapshot: { snapshotId: "a", keptAutomatically: true } };
    expect(buildD078SnapshotForSave(from, withInterviews, "prog-soc", "Sociology", undefined, "s", "now")).toMatchObject({ snapshotId: "s", keptAutomatically: undefined });
  });
});

describe("an area opened from My World", () => {
  const plain = <D078AreaRoute domainKey="D078" areaId={area.areaId} initialSelection={INITIAL_D078_SELECTION} roles={[]} guidanceContext={{ domainId: "D078", areaId: area.areaId }} />;
  it("opens in the saved route that leads to it, and changes nothing before that", async () => {
    await saveD078Selection(withInterviews, context, "Sociology");
    const before = mockServer.path;
    render(inShell(plain));
    await flush();
    await press("Open this area in my saved route");
    const href = decodeURIComponent(mockReplace.mock.calls[0][0]);
    expect(href).toContain(`/domain/D078/subgroup/${area.areaId}?`);
    expect(href).toContain("programme_id=prog-soc");
    expect(href).toContain(INTERVIEWS);
    expect(mockServer.path).toBe(before);
  });
  it("names the methods that lead to it when no saved route does", async () => {
    render(inShell(plain));
    await flush();
    expect(screen.getByText(/^These methods lead to it: .*Interviews/)).toBeTruthy();
    await press("Choose a method");
    expect(mockReplace.mock.calls[0][0]).toContain("/domain/D078?");
  });
});

describe("the plan on a phone", () => {
  const isOpen = () => screen.queryByTestId("guided-learning-tray") !== null;
  it.each(["Close learning plan tray", "Minimize learning plan tray"])("stays closed after %s until the learner opens it", async (close) => {
    render(inShell(field));
    await flush();
    await press("Select Interviews");
    expect(isOpen()).toBe(true);
    await press(close);
    expect(isOpen()).toBe(false);
    await press("Add Jupyter to your learning");
    expect(isOpen()).toBe(false);
    // The collapsed button is there, and opening it works again.
    await press(/^Open learning plan tray/);
    expect(isOpen()).toBe(true);
  });

  it("stays closed on the next page of the same visit", async () => {
    const view = render(inShell(field));
    await flush();
    await press("Select Interviews");
    await press("Close learning plan tray");
    view.rerender(inShell(areaPage("Sociology")));
    await flush();
    expect(isOpen()).toBe(false);
  });

  it("still opens for a new choice on a wide screen", async () => {
    mockWidth = 1280;
    render(inShell(field));
    await flush();
    await press("Select Interviews");
    await press("Close learning plan tray");
    await press("Add Jupyter to your learning");
    expect(isOpen()).toBe(true);
  });
});

it("asks for a work focus instead of saying no role is linked", async () => {
  render(inShell(areaPage("Sociology")));
  await flush();
  expect(screen.getByText("Choose a work focus above to see the roles linked to it.")).toBeTruthy();
  expect(screen.queryByText(/No role here is linked/)).toBeNull();
});
