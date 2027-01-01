/** Saving a Social Sciences route, and the plan staying closed on a phone. A small stateful server stands in for the API. */
const mockServer = {
  row: jest.requireActual("@/lib/testing/guidanceServer").guidanceRow(),
  get path(): Record<string, any> { return this.row.read().path; },
  set path(path: Record<string, any>) { this.row = jest.requireActual("@/lib/testing/guidanceServer").guidanceRow(path); },
  get writes(): number { return this.row.writes; },
  reading: undefined as Promise<void> | undefined,
  unsaved: false, throws: false, unread: false,
  /** Runs once, after a page has read the path and before its save arrives. */
  meanwhile: undefined as (() => void) | undefined,
  lost: false,
};
let mockParams: Record<string, string> = {};
const mockReplace = jest.fn();
const mockPush = jest.fn();
const mockSetParams = jest.fn();
jest.mock("@/components/careerIntelligence/SaveButton", () => jest.requireActual("@/components/careerIntelligence/planSaveDouble"));
jest.mock("expo-router", () => ({ useLocalSearchParams: () => mockParams, useRouter: () => ({ push: (...a: unknown[]) => mockPush(...a), back: jest.fn(), canGoBack: () => false, replace: (...a: unknown[]) => mockReplace(...a), setParams: (...a: unknown[]) => mockSetParams(...a) }), usePathname: () => "/explore", useSegments: () => [] }));
let mockWidth = 1280;
const mockCheck = jest.fn(async (..._args: unknown[]): Promise<undefined> => undefined);
jest.mock("@/theme/motion", () => ({ useReducedMotion: () => true }));
const mockOpenDocument = jest.fn();
jest.mock("@/lib/provisioningData", () => ({ ...jest.requireActual("@/lib/provisioningData"), openStudentDocument: (...a: unknown[]) => mockOpenDocument(...a) }));
jest.mock("@/hooks/useAuth", () => ({ useAuth: () => ({ user: { id: "u1" } }) }));
jest.mock("@/lib/startingPoint", () => ({ getStartingPoint: async () => null }));
jest.mock("@/lib/onboardingDraft", () => ({ ...jest.requireActual("@/lib/onboardingDraft"), checkedWriteHeaders: (...a: unknown[]) => mockCheck(...a) }));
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
      getSavedItems: async () => ({ status: "real", data: [] }), // the save marks and the starting point would use up mockCheck's answers
      getGuidancePath: async () => {
        await mockServer.reading;
        if (mockServer.unread) return { status: "error", data: null, meta: { notice: "Could not read your saved path." } };
        return { status: "real", data: mockServer.row.read() };
      },
      saveGuidancePath: async ({ path, ...save }: { path: Record<string, any> }) => {
        if (mockServer.throws) throw new Error("Network request failed");
        if (mockServer.unsaved) return { status: "error", data: null, meta: { notice: "Could not save this route." } };
        const meanwhile = mockServer.meanwhile;
        mockServer.meanwhile = undefined;
        meanwhile?.();
        if (!mockServer.row.save(path, save)) return { status: "error", data: null, outOfDate: true };
        return { status: "real", data: mockServer.row.read() };
      },
    },
  };
});
import React from "react";
import { act, fireEvent, render, screen, within } from "@testing-library/react-native";
import { openDetailLines } from "@/lib/testing/openDetailLines";
import { ThemeProvider } from "@/theme";
import { PersistentLearningPlanDockProvider, usePersistentLearningPlanDock } from "@/components/careerIntelligence/PersistentLearningPlanDock";
import { INITIAL_D078_SELECTION, projectD078Route, toggleD078Method } from "@/lib/d078RouteProjection";
import { d078RouteStacksFromSnapshot, d078SavedRouteHref } from "@/lib/d078Snapshot";
import { handOver } from "./d078RouteChanges";
import { d078ProgrammeIdFromSnapshot } from "@/lib/d078SnapshotShape";
import { D078AreaRoute, D078MethodAwareJourney, D078RoleRoute, buildD078SnapshotForSave, saveD078Selection } from "./D078MethodAwareJourney";

const INTERVIEWS = "domain-item:d078-interviews";
const withInterviews = toggleD078Method(INITIAL_D078_SELECTION, INTERVIEWS);
const area = projectD078Route(withInterviews).visibleAreas.find((entry) => entry.areaId === "D078:sociology-social-anthropology")!;
const context = { domainId: "D078", programmeId: "prog-soc" };
const flush = async () => { for (let i = 0; i < 6; i += 1) await act(async () => { await new Promise((r) => setTimeout(r, 0)); }); };
const savePlan = async () => { fireEvent.press(within(screen.getByTestId("guided-learning-tray")).getAllByRole("button", { name: "Save" }).at(-1)!); await flush(); };
const inShell = (node: React.ReactElement) => <ThemeProvider><PersistentLearningPlanDockProvider>{node}</PersistentLearningPlanDockProvider></ThemeProvider>;
const field = <D078MethodAwareJourney domainKey="D078" programmeName="Sociology" guidanceContext={context} />;
const areaPage = (programmeName?: string) => <D078AreaRoute domainKey="D078" areaId={area.areaId} programmeName={programmeName} initialSelection={withInterviews} roles={[]} guidanceContext={{ ...context, areaId: area.areaId }} />;
/** The address after the learner acted on the page before, such as opening an area there. */
const acted = (ids: string[] = []) => Object.fromEntries(new URLSearchParams(handOver({ userId: "u1", ids, made: 0, saved: 0 }, true)));
const press = async (name: string | RegExp) => { openDetailLines(); fireEvent.press(screen.getAllByRole("button", { name })[0]); await flush(); };

beforeEach(() => {
  Object.assign(mockServer, { path: {}, reading: undefined, unsaved: false, throws: false, unread: false, meanwhile: undefined });
  mockParams = {};
  mockPush.mockClear();
  mockOpenDocument.mockReset().mockResolvedValue(true);
  mockWidth = 1280;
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
    mockParams = acted();
    render(inShell(areaPage("Sociology")));
    await flush();
    expect(mockServer.path.learningPlanSnapshot.reportPathContext.programme).toEqual({ name: "Sociology", id: "prog-soc" });
  });

  it("saves the name from the role page when nothing was stored before", async () => {
    const families = projectD078Route({ ...withInterviews, areaId: area.areaId }).taskFamilyIdsByArea[area.areaId];
    const inArea = { ...withInterviews, areaId: area.areaId, taskFamilyIdsByArea: { [area.areaId]: families } };
    const role = projectD078Route(inArea).visibleRoles.find((entry) => entry.areaId === area.areaId)!;
    mockParams = acted();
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

  const automatic = (): any[] => mockServer.path.automaticLearningPlanSnapshots ?? [];
  const deliberate = (id: string, selection: object = withSurvey) => route(id, selection, "prog-soc", { keptAs: { snapshotId: id, kind: "deliberate" } });
  const fullOf = (count: number) => Array.from({ length: count }, (_, n) => ({ ...deliberate(`v${n + 1}`), createdAt: `2026-11-${String(n + 1).padStart(2, "0")}T10:00:00Z` }));

  it("exploring changes the current route and adds none", async () => {
    render(inShell(field));
    await flush();
    await press("Select Interviews");
    const first = mockServer.path.learningPlanSnapshot;
    await press("Add Jupyter to your learning");
    const second = mockServer.path.learningPlanSnapshot;
    expect(mockServer.writes).toBe(2);
    expect(second.snapshotId).not.toBe(first.snapshotId);
    expect(second.d078SelectionsByRoute["prog-soc::D078"].addedItemIds).toHaveLength(1);
    expect(second.keptAs).toBeUndefined();
    expect([...versions(), ...automatic()]).toEqual([]);
  });

  it("Save adds one, marked with its own id, and the next choice does not carry the mark", async () => {
    render(inShell(field));
    await flush();
    await press("Select Interviews");
    const explored = mockServer.path.learningPlanSnapshot.snapshotId;
    await savePlan();
    expect(versions()).toHaveLength(1);
    expect(versions()[0].snapshotId).not.toBe(explored);
    expect(versions()[0].keptAs).toEqual({ snapshotId: versions()[0].snapshotId, kind: "deliberate" });
    await press("Add Jupyter to your learning");
    expect(versions()).toHaveLength(1);
    expect(mockServer.path.learningPlanSnapshot.keptAs).toBeUndefined();
    expect(automatic()).toEqual([]);
  });

  it("keeps a copy of the current route when an older version is opened and edited", async () => {
    const current = route("current", withInterviews);
    mockServer.path = { learningPlanSnapshot: current, learningPlanSnapshots: [route("older", withSurvey)] };
    mockParams = { snapshot_id: "older" };
    render(inShell(<D078MethodAwareJourney domainKey="D078" programmeName="Sociology" guidanceContext={context} initialSelection={withSurvey} />));
    await flush();
    await press(/^Add .* to your learning/);
    expect(versions()).toEqual([JSON.parse(JSON.stringify(route("older", withSurvey)))]);
    expect(automatic().map((entry) => entry.snapshotId)).toEqual(["current"]);
    expect(methods(mockServer.path.learningPlanSnapshot)).toEqual([SURVEY]);
  });

  it.each(["versions", "kept automatically"])("opening and printing an older route (%s) changes nothing on the account", async (from) => {
    const older = from === "versions" ? deliberate("older") : route("older", withSurvey, "prog-soc", { keptAs: { snapshotId: "older", kind: "automatic" } });
    mockServer.path = { programme: { id: "prog-law", name: "Law" }, learningPlanSnapshot: route("current", withInterviews), learningPlanSnapshots: [older] };
    mockParams = { snapshot_id: "older" };
    render(inShell(<D078MethodAwareJourney domainKey="D078" programmeName="Sociology" guidanceContext={context} initialSelection={withSurvey} />));
    await flush();
    await press("Print / download");
    expect(mockServer.writes).toBe(0);
    expect(mockOpenDocument.mock.calls.map(([path]) => path)).toEqual(["/api/student/report.docx?snapshot_id=older"]);
    expect(screen.queryByText("Not saved yet")).toBeNull();
  });

  it("opening the current route saves nothing, and the first change goes on from it", async () => {
    mockServer.path = { learningPlanSnapshot: route("current", withInterviews) };
    mockParams = { snapshot_id: "current" };
    render(inShell(<D078MethodAwareJourney domainKey="D078" programmeName="Sociology" guidanceContext={context} initialSelection={withInterviews} />));
    await flush();
    expect(mockServer.writes).toBe(0);
    await press("Add Jupyter to your learning");
    expect(mockServer.writes).toBe(1);
    expect(automatic()).toEqual([]);
  });

  it("the same choices saved for another programme are not this route", async () => {
    mockServer.path = { programme: { id: "prog-law", name: "Law" }, learningPlanSnapshot: route("law", withInterviews, "prog-law") };
    mockParams = acted();
    render(inShell(<D078MethodAwareJourney domainKey="D078" programmeName="Sociology" guidanceContext={context} initialSelection={withInterviews} />));
    await flush();
    expect(mockServer.path.programme).toMatchObject({ id: "prog-soc" });
    expect(automatic().map((entry) => entry.snapshotId)).toEqual(["law"]);
  });

  it("Save then Print leaves one route, not a copy beside the version", async () => {
    render(inShell(field));
    await flush();
    await press("Select Interviews");
    await savePlan();
    const { writes } = mockServer;
    await press("Print / download");
    expect(mockServer.writes).toBe(writes);
    expect(mockServer.path.learningPlanSnapshot.snapshotId).toBe(versions()[0].snapshotId);
    expect(mockOpenDocument.mock.calls.map(([path]) => path)).toEqual(["/api/student/report.docx"]);
  });

  it("keeps a copy of the saved route when a method is tapped before it has loaded", async () => {
    mockServer.path = { learningPlanSnapshot: route("current", withInterviews) };
    let loaded = () => {};
    mockServer.reading = new Promise<void>((resolve) => { loaded = resolve; });
    render(inShell(field));
    await flush();
    await press(/^Select Survey/);
    loaded();
    await flush();
    expect(automatic().map((entry) => entry.snapshotId)).toEqual(["current"]);
    expect(methods(mockServer.path.learningPlanSnapshot)).toEqual([SURVEY]);
  });

  it("the next page goes on with the same route", async () => {
    render(inShell(field));
    await flush();
    await press("Select Interviews");
    await press(`Select specialisation ${area.label}`);
    const query = new URLSearchParams(String(mockPush.mock.calls[0][0]).split("?")[1]);
    expect(query.get("snapshot_id")).toBe(mockServer.path.learningPlanSnapshot.snapshotId);
  });

  it("two devices: a route saved elsewhere at the same moment is kept", async () => {
    render(inShell(field));
    await flush();
    mockServer.meanwhile = () => mockServer.row.save({ learningPlanSnapshot: route("other-device", withSurvey) }, {});
    await press("Select Interviews");
    expect(automatic().map((entry) => entry.snapshotId)).toEqual(["other-device"]);
    expect(methods(mockServer.path.learningPlanSnapshot)).toEqual([INTERVIEWS]);
  });

  it("saves nothing when the saved path cannot be read, keeps the choice, and Save tries again", async () => {
    mockServer.path = { programme: { id: "prog-soc", name: "Sociology" }, notes: "mine" };
    render(inShell(field));
    await flush();
    mockServer.unread = true;
    await press("Select Interviews");
    expect(mockServer.writes).toBe(0);
    expect(screen.getAllByText("Could not read your saved path.").length).toBeGreaterThan(0);
    await press("Print / download");
    expect(mockServer.writes).toBe(0);
    expect(mockOpenDocument).not.toHaveBeenCalled();
    mockServer.unread = false;
    await savePlan();
    expect(mockServer.path.notes).toBe("mine");
    expect(methods(versions()[0])).toEqual([INTERVIEWS]);
  });

  describe("with 20 already saved", () => {
    const open = async () => {
      render(inShell(field));
      await flush();
      await press("Select Interviews");
      await savePlan();
    };
    beforeEach(() => { mockServer.path = { learningPlanSnapshots: fullOf(20) }; });

    it("names the oldest and replaces it only when told to", async () => {
      await open();
      expect(screen.getByText(new RegExp(`removes the oldest: Sociology, kept since ${new Date("2026-11-01T10:00:00Z").toLocaleString().replace(/[/\\()]/g, "\\$&")}`))).toBeTruthy();
      expect(versions().map((entry) => entry.snapshotId)).toContain("v1");
      await press("Replace it");
      expect(versions()).toHaveLength(20);
      expect(versions().map((entry) => entry.snapshotId)).not.toContain("v1");
      expect(methods(versions().at(-1))).toEqual([INTERVIEWS]);
    });

    it("changes no version when the learner keeps the oldest", async () => {
      await open();
      await press("Keep the oldest version");
      expect(versions().map((entry) => entry.snapshotId)).toEqual(fullOf(20).map((entry) => entry.snapshotId));
      expect(methods(mockServer.path.learningPlanSnapshot)).toEqual([INTERVIEWS]);
    });

    it("keeping the oldest leaves the current route the one to go on with", async () => {
      await open();
      await press("Keep the oldest version");
      await press(`Select specialisation ${area.label}`);
      const query = new URLSearchParams(String(mockPush.mock.calls[0][0]).split("?")[1]);
      expect(query.get("snapshot_id")).toBe(mockServer.path.learningPlanSnapshot.snapshotId);
    });

    it("does not ask when an unmarked one would go instead", async () => {
      mockServer.path = { learningPlanSnapshots: [...fullOf(19), route("unmarked", withSurvey)] };
      await open();
      expect(screen.queryByText(/removes the oldest/)).toBeNull();
      expect(versions().map((entry) => entry.snapshotId)).not.toContain("unmarked");
      expect(versions()).toHaveLength(20);
    });
  });

  it("another programme's university, fields and roles do not come along, and the page says so", async () => {
    mockServer.path = {
      programme: { id: "prog-law", name: "Law" }, university: { id: "u1", name: "Test University" }, requirements: { utme: ["x"] },
      domains: [{ id: "D001", name: "Legal" }], roles: [{ id: "r1", name: "Lawyer" }], notes: "mine", learningPlanSnapshot: route("law", withSurvey, "prog-law"),
    };
    mockWidth = 390;
    render(inShell(field));
    await flush();
    await press("Select Interviews");
    const { path } = mockServer;
    expect(path.programme).toMatchObject({ id: "prog-soc", name: "Sociology" });
    expect([path.university, path.requirements, path.domains, path.roles]).toEqual([undefined, undefined, undefined, undefined]);
    expect(path.notes).toBe("mine");
    expect(path.learningPlanSnapshot.reportPathContext.programme).toMatchObject({ name: "Sociology" });
    expect(automatic().map((entry) => entry.snapshotId)).toEqual(["law"]);
    expect(screen.getByText("Cleared, because they were chosen for Law: Test University, the entry requirements, 1 field and 1 job. The route for Law is still in My World.")).toBeTruthy();
  });

  it.each([
    ["its JAMB programme only", { jambProgrammeId: "prog-soc" }],
    ["no programme", {}],
  ])("a Sociology version opened with %s in the address does not become a Law route", async (_name, address) => {
    const older = route("older", withInterviews);
    mockServer.path = {
      programme: { id: "prog-law", name: "Law" }, university: { id: "u1", name: "Test University" },
      learningPlanSnapshot: route("law", withSurvey, "prog-law", { reportPathContext: { programme: { id: "prog-law", name: "Law" } } }), learningPlanSnapshots: [older],
    };
    await saveD078Selection(withSurvey, { ...address, domainId: "D078" }, "Sociology", undefined, "u1", { routeIds: ["older"] });
    const { path } = mockServer;
    expect(path.programme).toMatchObject({ name: "Sociology" });
    expect(path.university).toBeUndefined();
    expect(path.learningPlanSnapshot.reportPathContext.programme).toMatchObject({ name: "Sociology" });
    expect(automatic().map((entry) => entry.snapshotId)).toEqual(["law"]);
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

describe("a change is always saved, and looking never is", () => {
  const ADD = /^Add Society and the social world/;
  const REMOVE = /^Remove Society and the social world.* from your learning$/;
  const PRINT = "Print / download";
  const current = () => mockServer.path.learningPlanSnapshot;
  const saved = (snapshot = current()) => snapshot.d078SelectionsByRoute["prog-soc::D078"];
  const automatic = () => (mockServer.path.automaticLearningPlanSnapshots ?? []).map((entry: any) => entry.snapshotId);
  const reports = () => mockOpenDocument.mock.calls.map(([path]) => path);
  /** The route saved again under a new id: by the next page, which goes on from it, or by another device, which does not. */
  let saves = 0;
  const savedBy = (who: string, choice = {}) => {
    saves += 1;
    const d078SelectionsByRoute = { "prog-soc::D078": { ...saved(), ...choice } };
    mockServer.row.save(
      { ...mockServer.path, learningPlanSnapshot: { ...current(), snapshotId: `${who}-${saves}`, d078SelectionsByRoute, title: `Saved ${saves}` } },
      who === "page" ? { continuesSnapshotIds: [current().snapshotId] } : {},
    );
    return mockServer.writes;
  };
  /** The older version was opened, and the current route is another one. */
  const openOlder = async () => {
    await saveD078Selection(withInterviews, context, "Sociology", undefined, undefined, { kept: true });
    const older = current().snapshotId;
    await saveD078Selection(toggleD078Method(withInterviews, "domain-item:d078-survey-method"), context, "Sociology");
    mockParams = { snapshot_id: older };
    const before = mockServer.writes;
    const show = () => render(inShell(<D078MethodAwareJourney domainKey="D078" programmeName="Sociology" guidanceContext={context} initialSelection={withInterviews} />));
    return { older, before, show };
  };

  describe.each(["page", "device"])("when another %s saved the route since", (who) => {
    it("saves an undo that gives an earlier saved version", async () => {
      render(inShell(field));
      await flush();
      await press("Select Interviews");
      await savePlan();
      await press(ADD);
      expect(saved().addedItemIds).toHaveLength(1);
      savedBy(who);
      await press(REMOVE);
      expect(saved().addedItemIds).toEqual([]);
      expect(automatic()).toHaveLength(who === "page" ? 1 : 2);
    });

    it("saves every undo and redo in turn", async () => {
      render(inShell(field));
      await flush();
      await press("Select Interviews");
      await savePlan();
      for (const [name, count] of [[ADD, 1], [REMOVE, 0], [ADD, 1], [REMOVE, 0]] as const) {
        const before = savedBy(who);
        await press(name);
        expect(mockServer.writes).toBe(before + 1);
        expect(saved().addedItemIds).toHaveLength(count);
      }
    });

    it("saves an undo on an older version that was opened", async () => {
      const { show } = await openOlder();
      show();
      await flush();
      await press(ADD);
      savedBy(who);
      await press(REMOVE);
      expect(saved()).toMatchObject({ methodIds: [INTERVIEWS], addedItemIds: [] });
    });

    it("prints without saving when nothing was changed here", async () => {
      render(inShell(field));
      await flush();
      await press("Select Interviews");
      const own = current().snapshotId;
      const before = savedBy(who, { areaId: area.areaId });
      await press(PRINT);
      await press(PRINT);
      expect(mockServer.writes).toBe(before);
      expect(reports()).toEqual(Array(2).fill(who === "page" ? "/api/student/report.docx" : `/api/student/report.docx?snapshot_id=${own}`));
      expect(Boolean(screen.queryByText(/It has the newest saved route, which was changed on another page or device/))).toBe(who === "page");
      // The other route is not this page's, so the next change here keeps a copy of it.
      const other = current().snapshotId;
      await press(ADD);
      expect(automatic()).toContain(other);
    });
  });

  it("writes nothing when the account already has what is shown", async () => {
    render(inShell(field));
    await flush();
    await press("Select Interviews");
    const plain = mockServer.path;
    await press(ADD);
    mockServer.row.save({ ...plain, learningPlanSnapshot: { ...plain.learningPlanSnapshot, snapshotId: "removed-elsewhere" } }, {});
    const before = mockServer.writes;
    await press(REMOVE);
    expect(mockServer.writes).toBe(before);
    expect(saved().addedItemIds).toEqual([]);
    // The next change goes on from the route that was found there, so no copy of it is kept.
    const copies = automatic();
    await press(ADD);
    expect(saved().addedItemIds).toHaveLength(1);
    expect(automatic()).toEqual(copies);
  });

  it("a slow save and the change after it arrive in order, and the first reply does not stand for both", async () => {
    render(inShell(field));
    await flush();
    let answer = () => {};
    mockServer.reading = new Promise<void>((resolve) => { answer = resolve; });
    await press("Select Interviews");
    mockServer.reading = undefined;
    await press(ADD);
    expect(mockServer.writes).toBe(0);
    answer();
    await flush();
    expect(mockServer.writes).toBe(2);
    expect(saved()).toMatchObject({ methodIds: [INTERVIEWS], addedItemIds: [expect.any(String)] });
  });

  it("goes on from the version its address changes to", async () => {
    const { show } = await openOlder();
    const { rerender } = show();
    await flush();
    mockParams = { snapshot_id: current().snapshotId };
    rerender(inShell(<D078MethodAwareJourney domainKey="D078" programmeName="Sociology" guidanceContext={context} initialSelection={withInterviews} />));
    await flush();
    await press(ADD);
    expect(automatic()).toEqual([]);
  });

  it.each(["unread", "throws"] as const)("an older version stays only opened when its first check fails (%s)", async (how) => {
    const { older, before, show } = await openOlder();
    mockServer.unread = how === "unread";
    if (how === "throws") mockCheck.mockRejectedValueOnce(new Error("storage"));
    show();
    await flush();
    mockServer.unread = false;
    if (how === "throws") await press(PRINT); // the check is only made now, and nothing is printed
    expect(reports()).toEqual([]);
    await press(PRINT);
    expect(mockServer.writes).toBe(before);
    expect(reports()).toEqual([`/api/student/report.docx?snapshot_id=${older}`]);
  });

  it("saves that the last choice was taken away, and what is chosen next goes on from it", async () => {
    render(inShell(field));
    await flush();
    expect(mockServer.writes).toBe(0);
    await press("Select Interviews");
    await press(/^(Deselect|Remove|Unselect|Select) Interviews/);
    expect(saved()).toMatchObject({ methodIds: [], addedItemIds: [] });
    await press(/^Select Survey/);
    expect(saved().methodIds).toEqual(["domain-item:d078-survey-method"]);
    expect(automatic()).toEqual([]);
  });

  it("saves it after another page has taken over the plan", async () => {
    let dock: ReturnType<typeof usePersistentLearningPlanDock> = null;
    const Dock = () => { dock = usePersistentLearningPlanDock(); return null; };
    render(inShell(<>{field}<Dock /></>));
    await flush();
    await press("Select Interviews");
    await act(async () => dock!.register(() => null, "area page"));
    expect(screen.queryByTestId("guided-learning-tray")).toBeNull();
    await press(/^Deselect Interviews/);
    expect(saved().methodIds).toEqual([]);
  });

  it.each([true, false])("an empty page saves the change an area page made on the way here, and otherwise shows the saved route (changed: %s)", async (removed) => {
    await saveD078Selection(withInterviews, context, "Sociology");
    const { writes } = mockServer;
    mockParams = { snapshot_id: current().snapshotId, ...(removed ? acted([current().snapshotId]) : {}) };
    render(inShell(<D078MethodAwareJourney domainKey="D078" programmeName="Sociology" guidanceContext={context} initialSelection={INITIAL_D078_SELECTION} initialUndoSelection={removed ? withInterviews : undefined} />));
    await flush();
    expect(screen.queryAllByRole("button", { name: /^Deselect Interviews/ })).toHaveLength(removed ? 0 : 1);
    expect(saved().methodIds).toEqual(removed ? [] : withInterviews.methodIds);
    expect(mockServer.writes).toBe(writes + (removed ? 1 : 0));
    expect(automatic()).toEqual([]);
  });

  it.each([["no", INITIAL_D078_SELECTION], ["older", withInterviews]])("a reloaded address with an old Undo and %s choices writes nothing", async (_name, inAddress) => {
    await saveD078Selection(withInterviews, context, "Sociology");
    const { stored: before } = mockServer.row;
    mockParams = acted([current().snapshotId]);
    const page = <D078MethodAwareJourney domainKey="D078" programmeName="Sociology" guidanceContext={context} initialSelection={inAddress} initialUndoSelection={withInterviews} />;
    render(inShell(page)).unmount(); // the change in the address is used once
    await flush();
    mockServer.row.stored = before;
    const { writes } = mockServer;
    render(inShell(page));
    await flush();
    await press(PRINT);
    expect(mockServer.writes).toBe(writes);
    expect(saved().methodIds).toEqual(withInterviews.methodIds);
  });

  it("an area page does not store a role's tool that its plan does not show", async () => {
    render(inShell(<D078AreaRoute domainKey="D078" areaId={area.areaId} programmeName="Sociology" initialSelection={{ ...withInterviews, addedItemIds: ["role-tool:d078-tool-zotero"] }} roles={[]} guidanceContext={{ ...context, areaId: area.areaId }} />));
    await flush();
    expect(mockServer.writes).toBe(0);
    fireEvent.press(screen.getByRole("checkbox", { name: `Save ${area.label}` }));
    await flush();
    expect(saved()).toMatchObject({ planAreaId: area.areaId, addedItemIds: [] });
  });

  it("an area ticked for the plan leaves it with the last method that leads there", async () => {
    render(inShell(areaPage("Sociology")));
    await flush();
    fireEvent.press(screen.getByRole("checkbox", { name: `Save ${area.label}` }));
    await flush();
    expect(saved().planAreaId).toBe(area.areaId);
    expect(toggleD078Method(saved(), INTERVIEWS)).not.toHaveProperty("planAreaId");
  });

  it("coming back to an address does not send its change again", async () => {
    mockParams = acted();
    mockServer.unsaved = true;
    render(inShell(areaPage("Sociology"))).unmount();
    await flush();
    mockServer.unsaved = false;
    render(inShell(areaPage("Sociology")));
    await flush();
    expect(mockServer.writes).toBe(0);
  });

  it("a change is not taken over by another account", async () => {
    mockParams = Object.fromEntries(new URLSearchParams(handOver({ userId: "u2", ids: [], made: 0, saved: 0 }, true)));
    render(inShell(areaPage("Sociology")));
    await flush();
    expect(mockServer.writes).toBe(0);
  });

  it("takes the Undo out of the address at once and still offers it for its six seconds", async () => {
    mockSetParams.mockClear();
    jest.useFakeTimers();
    try {
      render(inShell(<D078MethodAwareJourney domainKey="D078" programmeName="Sociology" guidanceContext={context} initialSelection={INITIAL_D078_SELECTION} initialUndoSelection={withInterviews} />));
      expect(screen.getByRole("button", { name: "Undo route change" })).toBeTruthy();
      expect(mockSetParams.mock.calls).toEqual([[{ d078_undo_selection: undefined }]]);
      await act(async () => { await jest.advanceTimersByTimeAsync(5900); });
      expect(screen.getByRole("button", { name: "Undo route change" })).toBeTruthy();
      await act(async () => { await jest.advanceTimersByTimeAsync(100); });
      expect(screen.queryByRole("button", { name: "Undo route change" })).toBeNull();
      expect(mockSetParams.mock.calls).toEqual([[{ d078_undo_selection: undefined }]]);
    } finally {
      jest.useRealTimers();
    }
  });

  it("an empty page never replaces the route it was opened for", async () => {
    const { older, before } = await openOlder();
    mockParams = { snapshot_id: older };
    mockServer.unread = true;
    render(inShell(field));
    await flush();
    mockServer.unread = false;
    await flush();
    expect(mockServer.writes).toBe(before);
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

  it("reopens a route saved without a programme under the programme, together with the old one", async () => {
    const withSurvey = toggleD078Method(INITIAL_D078_SELECTION, "domain-item:d078-survey-method");
    await saveD078Selection(withInterviews, context, "Sociology");
    await saveD078Selection(withSurvey, { domainId: "D078" });
    const saved = mockServer.path.learningPlanSnapshot;
    expect(saved.reportPathContext.programme).toEqual({ name: "Sociology" });
    expect(saved.d078SelectionsByRoute["prog-soc::D078"].methodIds).toEqual([INTERVIEWS]);
    const href = decodeURIComponent(d078SavedRouteHref(saved, { snapshotProgrammeId: d078ProgrammeIdFromSnapshot(saved) })!);
    expect(href).toContain("domain-item:d078-survey-method");
    expect(href).toContain("programme_id=prog-soc");
    expect(d078RouteStacksFromSnapshot(saved, "prog-soc")!.stacks.map((stack) => stack.selection.methodIds)).toEqual([[INTERVIEWS], ["domain-item:d078-survey-method"]]);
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
    const before = mockServer.row.stored;
    render(inShell(plain));
    await flush();
    await press("Open this specialisation in my route");
    const [path, query] = (mockReplace.mock.calls[0][0] as string).split("?");
    const params = new URLSearchParams(query);
    expect(decodeURIComponent(path)).toMatch(new RegExp(`/domain/D078/subgroup/${area.areaId}$`));
    expect(params.get("programme_id")).toBe("prog-soc");
    expect(params.get("area_id")).toBe(area.areaId);
    // The saved route had no area yet; the opened one must, or the area page refuses it.
    expect(JSON.parse(params.get("d078_selection")!)).toMatchObject({ methodIds: [INTERVIEWS], areaId: area.areaId });
    expect(mockServer.row.stored).toBe(before);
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
  const openPlan = () => press(/pen learning plan tray/);
  beforeEach(() => { mockWidth = 390; });

  it("stays closed after a choice, and its count goes up", async () => {
    render(inShell(field));
    await flush();
    await press("Select Interviews");
    expect(isOpen()).toBe(false);
    const before = screen.getByRole("button", { name: /pen learning plan tray/ }).props.accessibilityLabel;
    await press("Add Jupyter to your learning");
    expect(isOpen()).toBe(false);
    expect(screen.getByRole("button", { name: /pen learning plan tray/ }).props.accessibilityLabel).not.toBe(before);
  });
  it.each(["Close learning plan tray", "Minimize learning plan tray"])("stays closed after %s until the learner opens it", async (close) => {
    render(inShell(field));
    await flush();
    await press("Select Interviews");
    await openPlan();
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
      await openPlan();
      await press(button);
      await press("Minimize learning plan tray");
    };
    const PRINT = "Print / download";

    it.each(["unsaved", "throws"] as const)("says so on the closed plan (%s)", async (failure) => {
      render(inShell(field));
      await flush();
      mockServer[failure] = true;
      await press("Select Interviews");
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
    await openPlan();
    mockServer[failure] = true;
    fireEvent.press(within(screen.getByTestId("guided-learning-tray")).getAllByRole("button", { name: button }).at(-1)!);
    await flush();
    await press("Minimize learning plan tray");
    expect(mockServer.writes).toBe(1);
    expect(screen.queryByText("Not saved yet")).toBeNull();
  });

  it("does not say so when only Save failed and the plan itself was saved", async () => {
    render(inShell(field));
    await flush();
    fireEvent.press(screen.getByRole("checkbox", { name: "Save Social Sciences & Behavioural Research" }));
    await flush();
    await openPlan();
    mockServer.throws = true;
    fireEvent.press(within(screen.getByTestId("guided-learning-tray")).getAllByRole("button", { name: "Save" }).at(-1)!);
    await flush();
    await press("Minimize learning plan tray");
    expect(mockServer.writes).toBe(1);
    expect(screen.queryByText("Not saved yet")).toBeNull();
  });

  it("keeps a newer choice's failure when an earlier Print / download finishes after it", async () => {
    render(inShell(field));
    await flush();
    await press("Select Interviews");
    await openPlan();
    let loaded = () => {};
    mockServer.reading = new Promise<void>((resolve) => { loaded = resolve; });
    await press("Print / download");
    mockServer.reading = undefined;
    mockServer.unsaved = true;
    await press("Add Jupyter to your learning");
    loaded();
    await flush();
    mockServer.unsaved = false;
    await press("Minimize learning plan tray");
    expect(screen.queryByText("Not saved yet")).not.toBeNull();
  });

  it("stays closed on the next page of the same visit", async () => {
    const view = render(inShell(field));
    await flush();
    await press("Select Interviews");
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
  expect(screen.getByText("Choose a kind of work above to see the jobs linked to it.")).toBeTruthy();
  expect(screen.queryByText(/No job here is linked/)).toBeNull();
});
