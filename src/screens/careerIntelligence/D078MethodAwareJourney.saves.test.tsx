/** Saving a Social Sciences route, and the plan staying closed on a phone. A small stateful server stands in for the API. */
const mockServer: { path: Record<string, any>; writes: number; reading?: Promise<void>; unsaved?: boolean; throws?: boolean } = { path: {}, writes: 0 };
const mockReplace = jest.fn();
jest.mock("expo-router", () => ({ useLocalSearchParams: () => ({}), useRouter: () => ({ push: jest.fn(), back: jest.fn(), canGoBack: () => false, replace: (...a: unknown[]) => mockReplace(...a) }), usePathname: () => "/explore", useSegments: () => [] }));
let mockWidth = 390;
jest.mock("@/theme/motion", () => ({ useReducedMotion: () => true }));
const mockOpenDocument = jest.fn();
jest.mock("@/lib/provisioningData", () => ({ ...jest.requireActual("@/lib/provisioningData"), openStudentDocument: (...a: unknown[]) => mockOpenDocument(...a) }));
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
        return { status: "real", data: { path: mockServer.path } };
      },
      saveGuidancePath: async ({ path }: { path: Record<string, any> }) => {
        if (mockServer.throws) throw new Error("Network request failed");
        if (mockServer.unsaved) return { status: "error", data: null, meta: { notice: "Could not save this route." } };
        mockServer.writes += 1;
        mockServer.path = jest.requireActual("@/lib/testing/guidanceServer").mergeSavedPath(mockServer.path, path);
        return { status: "real", data: { path } };
      },
    },
  };
});
import React from "react";
import { act, fireEvent, render, screen, within } from "@testing-library/react-native";
import { ThemeProvider } from "@/theme";
import { PersistentLearningPlanDockProvider } from "@/components/careerIntelligence/PersistentLearningPlanDock";
import { INITIAL_D078_SELECTION, projectD078Route, toggleD078Method } from "@/lib/d078RouteProjection";
import { d078RouteStacksFromSnapshot, d078SavedRouteHref } from "@/lib/d078Snapshot";
import { d078ProgrammeIdFromSnapshot } from "@/lib/d078SnapshotShape";
import { D078AreaRoute, D078MethodAwareJourney, D078RoleRoute, buildD078SnapshotForSave, saveD078Selection } from "./D078MethodAwareJourney";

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
  Object.assign(mockServer, { path: {}, writes: 0, reading: undefined, unsaved: false, throws: false });
  mockOpenDocument.mockReset().mockResolvedValue(true);
  mockWidth = 390;
  mockReplace.mockClear();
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

  it("saves the name from the role page when nothing was stored before", async () => {
    const families = projectD078Route({ ...withInterviews, areaId: area.areaId }).taskFamilyIdsByArea[area.areaId];
    const inArea = { ...withInterviews, areaId: area.areaId, taskFamilyIdsByArea: { [area.areaId]: families } };
    const role = projectD078Route(inArea).visibleRoles.find((entry) => entry.areaId === area.areaId)!;
    render(inShell(<D078RoleRoute areaId={area.areaId} roleId={role.roleId} roleName={role.label} roleKey={`D078|${role.label}`} programmeName="Sociology" initialSelection={inArea} roles={[]} guidanceContext={{ ...context, areaId: area.areaId, roleId: role.roleId }} />));
    await flush();
    expect(mockServer.path.learningPlanSnapshot.d078SelectionsByRoute["prog-soc::D078"].roleId).toBe(role.roleId);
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
  const SURVEY = "domain-item:d078-survey-method";
  const withSurvey = toggleD078Method(INITIAL_D078_SELECTION, SURVEY);
  const route = (snapshotId: string, selection: object, key = "prog-soc", extra = {}) => ({
    snapshotId, createdAt: "2026-12-01T10:00:00Z", updatedAt: "2026-12-01T10:00:00Z", dataVersion: "guided-experience-d078-v1", stacks: [], routeWarnings: [],
    d078SelectionsByRoute: { [`${key}::D078`]: selection }, d078RouteStackIds: ["d078-route-1"], d078ActiveStackId: "d078-route-1",
    reportPathContext: { programme: { id: key, name: "Sociology" } }, ...extra,
  });
  const versions = (): any[] => mockServer.path.learningPlanSnapshots ?? [];
  const methods = (snapshot: any) => snapshot.d078SelectionsByRoute["prog-soc::D078"].methodIds;

  it("adds one for every choice, and the last one is the current route", async () => {
    render(inShell(field));
    await flush();
    await press("Select Interviews");
    await press("Add Jupyter to your learning");
    expect(mockServer.writes).toBe(2);
    expect(versions()).toHaveLength(2);
    expect(versions().map((entry) => entry.d078SelectionsByRoute["prog-soc::D078"].addedItemIds.length)).toEqual([0, 1]);
    expect(versions()[1]).toEqual(mockServer.path.learningPlanSnapshot);
  });

  it("keeps the latest route when an older version is opened and edited", async () => {
    const current = route("current", withInterviews);
    mockServer.path = { learningPlanSnapshot: current, learningPlanSnapshots: [route("older", withSurvey), current] };
    render(inShell(<D078MethodAwareJourney domainKey="D078" programmeName="Sociology" guidanceContext={context} initialSelection={withSurvey} />));
    await flush();
    await press(/^Add .* to your learning/);
    expect(versions().slice(0, 2)).toEqual([route("older", withSurvey), current]);
    expect(versions()).toHaveLength(4);
    expect(methods(mockServer.path.learningPlanSnapshot)).toEqual([SURVEY]);
  });

  it("keeps the saved route when a method is tapped before it has loaded", async () => {
    const current = route("current", withInterviews);
    mockServer.path = { learningPlanSnapshot: current, learningPlanSnapshots: [current] };
    let loaded = () => {};
    mockServer.reading = new Promise<void>((resolve) => { loaded = resolve; });
    render(inShell(field));
    await flush();
    await press(/^Select Survey/);
    loaded();
    await flush();
    expect(versions()[0]).toEqual(current);
    expect(methods(mockServer.path.learningPlanSnapshot)).toEqual([SURVEY]);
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
});

describe("the programme on a saved route", () => {
  const law = { id: "prog-law", name: "Law" };
  const old = { learningPlanSnapshot: { d078SelectionsByRoute: {}, reportPathContext: { programme: law } } };
  const programme = (id: string | undefined, path: object = old) => buildD078SnapshotForSave(path, withInterviews, id, undefined, undefined, "s1", "2026-12-01T00:00:00Z").reportPathContext.programme;
  it("keeps the old one only for the same programme", () => {
    expect(programme("prog-law")).toEqual(law);
    expect(programme("prog-soc")).toEqual({ id: "prog-soc" });
    expect(programme("jamb-1", { learningPlanSnapshot: { reportPathContext: { programme: { id: "x", jambProgrammeId: "jamb-1", name: "Law" } } } })).toMatchObject({ name: "Law" });
  });

  // The report finds the route by this id, so the old one would print the old programme's route.
  it("keeps the old name but not its id on a page without a programme", () => {
    expect(programme(undefined)).toEqual({ name: "Law" });
    expect(programme(undefined, { programme: { ...law, jambProgrammeId: "jamb-law" } })).toEqual({ name: "Law" });
  });

  it("leaves no gap for the profile's programme when another programme's route is kept", () => {
    const routes = { "prog-law::D078": withInterviews };
    expect(programme(undefined, { learningPlanSnapshot: { d078SelectionsByRoute: routes, reportPathContext: { programme: { id: "prog-law" } } } })).toEqual({ name: null });
    expect(programme(undefined, { learningPlanSnapshot: { d078SelectionsByRoute: routes } })).toEqual({ name: null });
    expect(programme(undefined, {})).toBeUndefined();
  });

  it("reopens a route saved without a programme as itself, next to the old one", async () => {
    const withSurvey = toggleD078Method(INITIAL_D078_SELECTION, "domain-item:d078-survey-method");
    await saveD078Selection(withInterviews, context, "Sociology");
    await saveD078Selection(withSurvey, { domainId: "D078" });
    const saved = mockServer.path.learningPlanSnapshot;
    expect(saved.reportPathContext.programme).toEqual({ name: "Sociology" });
    expect(saved.d078SelectionsByRoute["prog-soc::D078"].methodIds).toEqual([INTERVIEWS]);
    const href = decodeURIComponent(d078SavedRouteHref(saved, { snapshotProgrammeId: d078ProgrammeIdFromSnapshot(saved) })!);
    expect(href).toContain("domain-item:d078-survey-method");
    expect(href).not.toContain(INTERVIEWS);
    expect(href).not.toContain("programme_id=");
  });

  it("is not guessed when two programmes fit an older route equally well", () => {
    const older = (keys: string[], ids = ["d078-route-1"]) => ({ dataVersion: "guided-experience-d078-v1", d078RouteStackIds: ids, d078SelectionsByRoute: Object.fromEntries(keys.map((key) => [key, withInterviews])) });
    expect(d078ProgrammeIdFromSnapshot(older(["prog-soc::D078", "prog-law::D078"]))).toBeUndefined();
    expect(d078ProgrammeIdFromSnapshot(older(["prog-soc::D078", "prog-law::D078", "prog-law::D078::d078-route-2"], ["d078-route-1", "d078-route-2"]))).toBe("prog-law");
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
    const [path, query] = (mockReplace.mock.calls[0][0] as string).split("?");
    const params = new URLSearchParams(query);
    expect(decodeURIComponent(path)).toMatch(new RegExp(`/domain/D078/subgroup/${area.areaId}$`));
    expect(params.get("programme_id")).toBe("prog-soc");
    expect(params.get("area_id")).toBe(area.areaId);
    // The saved route had no area yet; the opened one must, or the area page refuses it.
    expect(JSON.parse(params.get("d078_selection")!)).toMatchObject({ methodIds: [INTERVIEWS], areaId: area.areaId });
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

  it("says on the closed plan that a choice was not saved, until one is", async () => {
    render(inShell(field));
    await flush();
    await press("Select Interviews");
    await press("Close learning plan tray");
    mockServer.unsaved = true;
    await press(/^Add .* to your learning/);
    expect(isOpen()).toBe(false);
    expect(screen.getByText("Not saved yet")).toBeTruthy();
    expect(screen.getByRole("button", { name: /^Not saved yet\. Open learning plan tray/ })).toBeTruthy();
    mockServer.unsaved = false;
    await press(/^Add .* to your learning/);
    expect(screen.queryByText("Not saved yet")).toBeNull();
    expect(screen.getByText("Learning plan")).toBeTruthy();
  });

  describe("after an automatic save failed", () => {
    const label = () => screen.queryByText("Not saved yet") !== null;
    const failThen = async (failure: "unsaved" | "throws", button: string, before: () => void) => {
      render(inShell(field));
      await flush();
      mockServer[failure] = true;
      await press("Select Interviews");
      before();
      await press(button);
      await press("Minimize learning plan tray");
    };
    const PRINT = "Print / download";

    it.each(["unsaved", "throws"] as const)("says so on the closed plan (%s)", async (failure) => {
      render(inShell(field));
      await flush();
      mockServer[failure] = true;
      await press("Select Interviews");
      await press("Minimize learning plan tray");
      expect(label()).toBe(true);
    });

    it.each([["downloads", true], ["cannot be downloaded", false]])("stops saying it once Print / download stored the route and the report %s", async (_name, opened) => {
      mockOpenDocument.mockResolvedValue(opened);
      await failThen("throws", PRINT, () => { mockServer.throws = false; });
      expect(mockServer.writes).toBe(1);
      expect(mockOpenDocument).toHaveBeenCalledTimes(1);
      expect(label()).toBe(false);
    });

    it("stops saying it when the download throws after the route was stored", async () => {
      mockOpenDocument.mockRejectedValue(new Error("offline"));
      await failThen("unsaved", PRINT, () => { mockServer.unsaved = false; });
      expect(mockServer.writes).toBe(1);
      expect(label()).toBe(false);
    });

    it.each(["unsaved", "throws"] as const)("keeps saying it when Print / download could not store the route either (%s)", async (failure) => {
      await failThen(failure, PRINT, () => {});
      expect(mockOpenDocument).not.toHaveBeenCalled();
      expect(label()).toBe(true);
    });
  });

  it.each([["Save", "unsaved"], ["Save", "throws"], ["Print / download", "unsaved"], ["Print / download", "throws"]] as const)("does not say a stored route is unsaved when %s fails later (%s)", async (button, failure) => {
    render(inShell(field));
    await flush();
    await press("Select Interviews");
    mockServer[failure] = true;
    fireEvent.press(within(screen.getByTestId("guided-learning-tray")).getAllByRole("button", { name: button }).at(-1)!);
    await flush();
    await press("Minimize learning plan tray");
    expect(mockServer.writes).toBe(1);
    expect(screen.queryByText("Not saved yet")).toBeNull();
  });

  it("says so when Save cannot store a plan that no automatic save covers", async () => {
    render(inShell(field));
    await flush();
    fireEvent.press(screen.getByRole("checkbox", { name: "Select Social Sciences & Behavioural Research" }));
    await flush();
    mockServer.throws = true;
    fireEvent.press(within(screen.getByTestId("guided-learning-tray")).getAllByRole("button", { name: "Save" }).at(-1)!);
    await flush();
    await press("Minimize learning plan tray");
    expect(screen.queryByText("Not saved yet")).not.toBeNull();
  });

  it("keeps a newer choice's failure when an earlier Print / download finishes after it", async () => {
    render(inShell(field));
    await flush();
    await press("Select Interviews");
    let loaded = () => {};
    mockServer.reading = new Promise<void>((resolve) => { loaded = resolve; });
    await press("Print / download");
    mockServer.reading = undefined;
    mockServer.unsaved = true;
    await press("Add Jupyter to your learning");
    mockServer.unsaved = false;
    loaded();
    await flush();
    await press("Minimize learning plan tray");
    expect(screen.queryByText("Not saved yet")).not.toBeNull();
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
