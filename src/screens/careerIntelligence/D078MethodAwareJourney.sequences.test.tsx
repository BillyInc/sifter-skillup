/**
 * The Social Sciences pages driven as a learner would, through their own
 * addresses. After every step the account must hold exactly what the page shows
 * once something was changed, and looking must write nothing.
 * Another run: D078_SEED=123 D078_STEPS=200 npx jest D078MethodAwareJourney.sequences
 * D078_EVERY=1 presses every item on every role page, not only each role's tools once.
 */
const mockServer = { row: jest.requireActual("@/lib/testing/guidanceServer").guidanceRow() };
type Entry = { path: string; params: Record<string, string>; key: number };
const mockRouter = {
  entries: [] as Entry[],
  key: 0,
  redraw: () => {},
  open(address: string, replace: boolean) {
    const [path, query = ""] = address.split("?");
    if (replace) mockRouter.entries.pop();
    mockRouter.entries.push({ path, params: Object.fromEntries(new URLSearchParams(query)), key: (mockRouter.key += 1) });
    mockRouter.redraw();
  },
  push: (address: string) => mockRouter.open(address, false),
  replace: (address: string) => mockRouter.open(address, true),
  canGoBack: () => mockRouter.entries.length > 1,
  back: () => { mockRouter.entries.pop(); mockRouter.entries.at(-1)!.key = (mockRouter.key += 1); mockRouter.redraw(); },
  setParams: (changed: Record<string, string | undefined>) => {
    const top = mockRouter.entries.at(-1)!;
    top.params = Object.fromEntries(Object.entries({ ...top.params, ...changed }).filter(([, value]) => value !== undefined)) as Record<string, string>;
    mockRouter.redraw();
  },
};
jest.mock("expo-router", () => ({ useLocalSearchParams: () => mockRouter.entries.at(-1)!.params, useRouter: () => mockRouter, usePathname: () => "/explore", useSegments: () => [] }));
jest.mock("@/theme/motion", () => ({ useReducedMotion: () => true }));
const mockOpenDocument = jest.fn(async (..._args: unknown[]) => true);
jest.mock("@/lib/provisioningData", () => ({ ...jest.requireActual("@/lib/provisioningData"), openStudentDocument: (...args: unknown[]) => mockOpenDocument(...args) }));
jest.mock("@/hooks/useAuth", () => ({ useAuth: () => ({ user: { id: "u1" } }) }));
jest.mock("@/lib/learningInterest", () => ({ ...jest.requireActual("@/lib/learningInterest"), recordLearningInterest: jest.fn() }));
jest.mock("@/lib/onboardingDraft", () => ({ ...jest.requireActual("@/lib/onboardingDraft"), checkedWriteHeaders: async () => undefined }));
jest.mock("react-native/Libraries/Utilities/useWindowDimensions", () => ({ __esModule: true, default: () => ({ width: 1280, height: 844, scale: 1, fontScale: 1 }) }));
jest.mock("react-native-safe-area-context", () => ({ ...jest.requireActual("react-native-safe-area-context"), useSafeAreaInsets: () => ({ top: 0, right: 0, bottom: 0, left: 0 }) }));
jest.mock("@/lib/careerData", () => {
  const actual = jest.requireActual("@/lib/careerData");
  return { ...actual, careerData: { ...actual.careerData,
    getGuidancePath: async () => ({ status: "real", data: mockServer.row.read() }),
    saveGuidancePath: async ({ path, ...save }: { path: Record<string, any> }) => mockServer.row.save(path, save)
      ? { status: "real", data: mockServer.row.read() } : { status: "error", data: null, outOfDate: true },
  } };
});
import React from "react";
import { NavigationContext } from "@react-navigation/native";
import { act, fireEvent, render, screen } from "@testing-library/react-native";
import { openDetailLines } from "@/lib/testing/openDetailLines";
import { ThemeProvider } from "@/theme";
import { PersistentLearningPlanDockProvider } from "@/components/careerIntelligence/PersistentLearningPlanDock";
import { comparable } from "@/lib/careerCache";
import { INITIAL_D078_SELECTION, d078Node, projectD078Route, selectD078Area, selectD078Role, selectableD078ItemIds, toggleD078Combination, toggleD078Method, toggleD078TaskFamily, type D078Selection } from "@/lib/d078RouteProjection";
import { d078RouteStacksFromSnapshot } from "@/lib/d078Snapshot";
import { parseD078RouteStacks, parseD078Selection } from "@/lib/d078RouteStacks";
import type { DomainRoleSummary } from "@/types/career";
import { D078AreaRoute, D078MethodAwareJourney, D078RoleRoute } from "./D078MethodAwareJourney";

const context = { domainId: "D078", programmeId: "prog-soc" };
const label = (id: string) => String(d078Node(id)?.label ?? id);
const base = projectD078Route(INITIAL_D078_SELECTION);
/** Every method and named design, then every area, work focus and role each one leads to. */
const starts = [...base.methods.map((entry) => toggleD078Method(INITIAL_D078_SELECTION, entry.id)), ...base.combinations.map((entry) => toggleD078Combination(INITIAL_D078_SELECTION, entry.id))];
const routes = starts.flatMap((start) => projectD078Route(start).visibleAreas.flatMap((area) => area.taskFamilyIds.flatMap((family) => {
  const focused = toggleD078TaskFamily(selectD078Area(start, area.areaId), area.areaId, family);
  return projectD078Route(focused).visibleRoles.filter((role) => role.areaId === area.areaId).map((role) => ({ focused, area, role, selection: selectD078Role(focused, role.roleId) }));
})));
const roles = [...new Map(routes.map(({ role }) => [role.label, { key: `D078|${role.label}`, name: role.label }])).values()] as DomainRoleSummary[];

function Pages() {
  const [, redraw] = React.useReducer((count: number) => count + 1, 0);
  mockRouter.redraw = redraw;
  const { path, params, key } = mockRouter.entries.at(-1)!;
  const selection = parseD078Selection(params.d078_selection);
  const shared = { programmeName: "Sociology", initialSelection: selection, initialRouteStacks: parseD078RouteStacks(params.d078_route_stacks, selection) };
  const seen = params.d078_domain_overview_seen === "1";
  const area = path.match(/subgroup\/(.+)$/)?.[1];
  const role = path.match(/role\/(.+)$/)?.[1];
  if (role) return <D078RoleRoute key={key} {...shared} areaId={params.area_id} roleId={params.d078_role_id} roleName={decodeURIComponent(role).split("|")[1]} roleKey={decodeURIComponent(role)} roles={roles} guidanceContext={{ ...context, areaId: params.area_id }} returnToAreaOnBack={params.d078_from_area === "1"} domainOverviewAlreadyPresented={seen} />;
  if (area) return <D078AreaRoute key={key} {...shared} domainKey="D078" areaId={decodeURIComponent(area)} roles={roles} guidanceContext={{ ...context, areaId: decodeURIComponent(area) }} returnToFieldOnBack={params.d078_from_field === "1"} domainOverviewAlreadyPresented={seen} />;
  return <D078MethodAwareJourney key={key} {...shared} domainKey="D078" guidanceContext={context} initialUndoSelection={params.d078_undo_selection ? parseD078Selection(params.d078_undo_selection) : undefined} domainRoles={roles} />;
}

const flush = async () => { for (let turn = 0; turn < 5; turn += 1) await act(async () => { await new Promise((done) => setTimeout(done, 0)); }); };
const address = (selection?: D078Selection) => {
  const [area, role] = [selection?.areaId, selection?.roleId];
  const query = new URLSearchParams({ programme_id: "prog-soc", d078_domain_overview_seen: "1", ...(area ? { area_id: area } : {}), ...(role ? { d078_role_id: role } : {}), ...(selection ? { d078_selection: JSON.stringify(selection) } : {}) });
  const page = role ? `/role/${encodeURIComponent(`D078|${label(role) === role ? routes.find((entry) => entry.role.roleId === role)!.role.label : label(role)}`)}` : `/domain/D078${area ? `/subgroup/${encodeURIComponent(area)}` : ""}`;
  return `/explore${page}?${query}`;
};
/** Each page's own part of the router, as expo-router gives it. */
let mockFocused = true;
const navigation = { isFocused: () => mockFocused, setParams: mockRouter.setParams } as never;
const app = () => <NavigationContext.Provider value={navigation}><ThemeProvider><PersistentLearningPlanDockProvider><Pages /></PersistentLearningPlanDockProvider></ThemeProvider></NavigationContext.Provider>;
const start = async (at = address()) => {
  mockServer.row = jest.requireActual("@/lib/testing/guidanceServer").guidanceRow();
  mockRouter.entries = [];
  mockRouter.redraw = () => {};
  mockRouter.push(at);
  render(app());
  await flush();
};
/** A reload keeps only the address and what is on the account. */
const reload = async () => {
  screen.unmount();
  render(app());
  await flush();
};

const nameOf = (node: ReturnType<typeof screen.getByRole>) => String(node.props.accessibilityLabel ?? "");
const controls = () => { openDetailLines(); return [...screen.queryAllByRole("button"), ...screen.queryAllByRole("checkbox")].filter((node) => nameOf(node) && !node.props.accessibilityState?.disabled); };
const press = async (name: string) => { fireEvent.press(controls().find((node) => nameOf(node) === name)!); await flush(); };
const pressPlan = async (name: "Save" | "Print / download") => {
  const open = controls().find((node) => /pen learning plan tray/.test(nameOf(node)));
  if (open) await press(nameOf(open));
  fireEvent.press(screen.getAllByRole("button", { name }).at(-1)!);
  await flush();
};

const stored = () => mockServer.row.read().path.learningPlanSnapshot as Record<string, any> | undefined;
const storedStacks = () => (stored()?.d078RouteStackIds ?? []).map((id: string) => ({ id, selection: stored()!.d078SelectionsByRoute[id === "d078-route-1" ? "prog-soc::D078" : `prog-soc::D078::${id}`] }));
const active = (): D078Selection => storedStacks().find((stack: { id: string }) => stack.id === stored()!.d078ActiveStackId)?.selection ?? INITIAL_D078_SELECTION;
/** What differs between the page (with its plan) and the account. */
const differences = (): string[] => {
  const route = active();
  const items = route.addedItemIds.map((id) => label(id).toLocaleLowerCase());
  const methods = [...route.methodIds, ...route.combinationIds, ...Object.values(route.componentMethodIds).flat()].map((id) => label(id).toLocaleLowerCase());
  const has = (list: string[], name: string) => list.includes(name.toLocaleLowerCase());
  const wrong: string[] = [];
  for (const name of controls().map(nameOf)) {
    const item = name.match(/^(Add|Remove) (.+) (?:to|from) your learning$/);
    if (item && has(items, item[2]) !== (item[1] === "Remove")) wrong.push(`${name} | account: ${items.join(", ")}`);
    const method = name.match(/^Deselect (.+)$/);
    if (method && !has(methods, method[1]) && !Object.values(route.taskFamilyIdsByArea ?? {}).flat().some((id) => method[1].toLocaleLowerCase().includes(label(id).toLocaleLowerCase()))) wrong.push(`${name} | account: ${methods.join(", ")}`);
  }
  // The open plan lists exactly what the account has.
  if (screen.queryAllByText("Your selected learning, by route level").length === 1) {
    const planned = controls().flatMap((node) => nameOf(node).match(/^Delete (.+) from your learning$/)?.[1].toLocaleLowerCase() ?? []);
    if (comparable([...planned].sort()) !== comparable([...items].sort())) wrong.push(`plan: ${planned.join(", ")} | account: ${items.join(", ")}`);
  }
  // Reopening shows all of it.
  const again = d078RouteStacksFromSnapshot(stored(), "prog-soc");
  // The order of the methods means nothing, and an empty list of work focuses is the same as none.
  const plain = (stacks?: { selection: D078Selection }[]) => comparable(stacks?.map(({ selection: { taskFamilyIdsByArea, methodIds, ...rest } }) => ({ ...rest, methodIds: [...methodIds].sort(), ...(Object.keys(taskFamilyIdsByArea ?? {}).length ? { taskFamilyIdsByArea } : {}) })));
  if (plain(again?.stacks) !== plain(storedStacks())) wrong.push(`reopening differs: ${plain(storedStacks())} -> ${plain(again?.stacks)}`);
  return wrong;
};

const seeds = process.env.D078_SEED ? [Number(process.env.D078_SEED)] : [3, 6, 12, 16];
const steps = Number(process.env.D078_STEPS ?? 45);
const CHANGE = /^(Add|Remove) .+ your learning$|^(Select|Deselect) |^Clear selected |^Undo route change$|^Delete .+ from your (learning|selected approaches)$|^Delete route |^Use this route$|^Build a separate route$/;

it.each(seeds)("any order of choices, Back, reload, print and a second device (seed %s)", async (seed) => {
  let state = seed;
  const random = () => { state = (state * 1103515245 + 12345) % 2147483648; return state / 2147483648; };
  const pick = <T,>(from: T[]): T => from[Math.floor(random() * from.length)];
  const past: string[] = [];
  let lastItem = "";
  /** The last change was made on this page, so a reload has to show it. */
  let own = false;
  await start();
  for (let step = 0; step < steps; step += 1) {
    const row = mockServer.row;
    const before = { writes: row.writes, versions: (row.read().path.learningPlanSnapshots ?? []).length };
    const names = [...new Set(controls().map(nameOf))].filter((name) => CHANGE.test(name));
    const kinds = [
      names.filter((name) => /^Add .+ your learning$/.test(name)),
      names.filter((name) => /^Remove .+ your learning$/.test(name)),
      names.filter((name) => lastItem && name.replace(/^(Add|Remove) | (to|from) your learning$/g, "") === lastItem),
      names.filter((name) => /^(Select|Deselect) (?!area |role )/.test(name) && !/^Deselect/.test(name)),
      names.filter((name) => /^(Deselect |Clear |Delete )/.test(name)),
      names.filter((name) => /^Select (area|role) /.test(name)),
      names.filter((name) => /^Select (area|role) /.test(name)),
      names.filter((name) => /^(Undo route change|Use this route|Build a separate route)/.test(name)),
      controls().map(nameOf).filter((name) => /^Back to /.test(name)),
      ["Back"], ["Reload"], ["Print"], ["Save"], ["Second device"], ["More"],
    ].filter((list) => list.length);
    const action = pick(pick(kinds));
    past.push(action);
    if (action === "Second device" || action.startsWith("Back")) own = false;
    const said = () => `seed ${seed}, step ${step}: ${past.slice(-8).join(" > ")}`;
    if (action === "Back") { if (mockRouter.canGoBack()) await act(async () => mockRouter.back()); await flush(); }
    else if (action.startsWith("Back to ")) await press(action);
    else if (action === "Reload") { await reload(); if (own) expect([said(), differences()]).toEqual([said(), []]); }
    else if (action === "More") { const more = controls().map(nameOf).filter((name) => /^(Show (more|other)|Add another|Change selected)/.test(name)); if (more.length) await press(pick(more)); }
    else if (action === "Print") { mockOpenDocument.mockClear(); await pressPlan("Print / download"); }
    else if (action === "Save") await pressPlan("Save");
    else if (action === "Second device") {
      const { path, updatedAt } = row.read();
      row.save({ ...path, learningPlanSnapshot: { stacks: [], ...path.learningPlanSnapshot, dataVersion: "guided-experience-d078-v1", snapshotId: `other-${step}`, d078SelectionsByRoute: { "prog-soc::D078": pick(routes).selection }, d078RouteStackIds: ["d078-route-1"], d078ActiveStackId: "d078-route-1", d078RouteKey: "prog-soc::D078" } }, { expectedUpdatedAt: updatedAt });
      before.writes = row.writes;
    } else {
      lastItem = action.replace(/^(Add|Remove) | (to|from) your learning$/g, "");
      const had = comparable(storedStacks());
      await press(action);
      const confirm = screen.queryAllByRole("button", { name: "Delete selection" });
      if (confirm.length) { fireEvent.press(confirm[0]); await flush(); }
      // Only a route the account already has exactly as it is may be left as it is.
      expect([said(), row.writes > before.writes || had === comparable(storedStacks())]).toEqual([said(), true]);
      expect([said(), differences()]).toEqual([said(), []]);
      own = true;
      continue;
    }
    if (action === "Save") {
      expect([said(), row.writes]).toEqual([said(), before.writes + 1]);
      expect([said(), differences()]).toEqual([said(), []]);
    } else expect([said(), "looking wrote", row.writes - before.writes]).toEqual([said(), "looking wrote", 0]);
  }
}, 120_000);

it("the last method taken away on an area page can be undone once, and a reload keeps what is chosen next", async () => {
  await start();
  await press("Select Interviews");
  await press(controls().map(nameOf).find((name) => name.startsWith("Select specialisation "))!);
  const plan = controls().map(nameOf).find((name) => /pen learning plan tray|Expand learning plan tray/.test(name));
  if (plan) await press(plan);
  await press("Delete Interviews from your selected approaches");
  fireEvent.press(screen.getByRole("button", { name: "Delete selection" }));
  await flush();
  expect(active().methodIds).toEqual([]);
  expect(controls().map(nameOf)).toContain("Undo route change");
  expect(mockRouter.entries.at(-1)!.params.d078_undo_selection).toBeUndefined();
  fireEvent.press(screen.getByRole("button", { name: /^See all \d+ methods$/ }));
  await press("Select Case-study and comparative-case design");
  const { writes } = mockServer.row;
  await reload();
  expect(active().methodIds).toHaveLength(1);
  expect(controls().map(nameOf)).not.toContain("Undo route change");
  expect(differences()).toEqual([]);
  expect(mockServer.row.writes).toBe(writes);
});

/** Interviews, its first area, a work focus there and a role, each opened as the learner does. */
const openArea = async () => {
  await start();
  await press("Select Interviews");
  await press(controls().map(nameOf).find((name) => name.startsWith("Select specialisation "))!);
};
const openRole = async () => {
  await openArea();
  const { area } = routes.find((route) => route.selection.areaId === active().areaId && route.selection.methodIds[0] === active().methodIds[0])!;
  await press(`Select work focus: ${label(area.taskFamilyIds[0])}`);
  await press(controls().map(nameOf).find((name) => name.startsWith("Select job "))!);
};
const removeInterviews = async () => {
  for (let more; (more = controls().map(nameOf).find((name) => /pen learning plan tray|Expand learning plan tray/.test(name)));) await press(more);
  await press("Delete Interviews from your selected approaches");
  fireEvent.press(screen.getByRole("button", { name: "Delete selection" }));
  await flush();
};

it("opening an area and a role is saved, and so is taking the last method away there and undoing that", async () => {
  await openRole();
  const opened = active();
  expect(opened).toMatchObject({ methodIds: [expect.any(String)], areaId: expect.any(String), roleId: expect.any(String) });
  await removeInterviews();
  expect(active()).toMatchObject({ methodIds: [] });
  await press("Undo route change");
  expect(screen.queryByTestId("d078-full-screen-role-stage")).not.toBeNull();
  expect(active()).toMatchObject({ methodIds: opened.methodIds, areaId: opened.areaId, roleId: opened.roleId });
});

it("undoing it on the way back to an area is saved too", async () => {
  await openArea();
  const opened = active();
  await removeInterviews();
  expect(active().methodIds).toEqual([]);
  await press("Undo route change");
  expect(screen.queryByTestId("d078-full-screen-area-stage")).not.toBeNull();
  expect(active()).toMatchObject({ methodIds: opened.methodIds, areaId: opened.areaId });
});

it("a reload shows and prints what this page saved, and an older version still opens as itself", async () => {
  const REMOVE = /^Remove .+ from your learning$/;
  await openArea();
  const older = mockServer.row.read().path.learningPlanSnapshot;
  const link = `/explore/domain/D078/subgroup/${encodeURIComponent(older.d078SelectionsByRoute["prog-soc::D078"].areaId)}?${new URLSearchParams(mockRouter.entries.at(-1)!.params)}`;
  const removable = () => controls().map(nameOf).filter((name) => REMOVE.test(name));
  const add = controls().map(nameOf).find((name) => /^Add .+ to your learning$/.test(name))!;
  await press(add);
  await pressPlan("Save");
  const { writes } = mockServer.row;
  await reload();
  expect(removable()).toHaveLength(1);
  expect(differences()).toEqual([]);
  await pressPlan("Print / download");
  expect(mockOpenDocument.mock.calls.at(-1)![0]).toBe("/api/student/report.docx");
  expect(screen.queryByText(/changed on another page or device/)).toBeNull();
  // The address from before the change, as a version in My World or somebody else's link has it.
  await act(async () => mockRouter.push(link));
  await flush();
  expect(removable()).toEqual([]);
  await reload();
  expect(removable()).toEqual([]);
  expect(mockServer.row.writes).toBe(writes);
});

const ADD = /^Add .+ to your learning$/;
const pressFirst = (which: RegExp) => press(controls().map(nameOf).find((name) => which.test(name))!);
const automatic = () => (mockServer.row.read().path.learningPlanSnapshots ?? []).filter((version: any) => version.keptAs?.kind === "automatic").length;

it("the change after a reload goes on from the route that was reloaded, with all of its parts", async () => {
  await openArea();
  await pressFirst(ADD);
  await pressPlan("Save");
  await press("Build a separate route");
  await pressFirst(/^Select work focus/);
  const [parts, copies] = [storedStacks().length, automatic()];
  expect(parts).toBe(2);
  await reload();
  await pressFirst(ADD);
  expect(storedStacks()).toHaveLength(parts);
  expect(automatic()).toBe(copies);
});

it("after a reload, Print still prints this page's version when another device has gone on to a new one", async () => {
  await openArea();
  await pressFirst(ADD);
  await reload();
  const { path, updatedAt } = mockServer.row.read();
  const mine = path.learningPlanSnapshot;
  mockServer.row.save({ ...path, learningPlanSnapshots: [...(path.learningPlanSnapshots ?? []), mine], learningPlanSnapshot: { ...mine, snapshotId: "other", d078SelectionsByRoute: { "prog-soc::D078": routes[0].selection } } }, { expectedUpdatedAt: updatedAt });
  await pressPlan("Print / download");
  expect(mockOpenDocument.mock.calls.at(-1)![0]).toBe(`/api/student/report.docx?snapshot_id=${mine.snapshotId}`);
});

it("a save changes only the address of the page that is shown, and only when it names choices", async () => {
  await start();
  await press("Select Interviews");
  expect(active().methodIds).toHaveLength(1);
  expect(mockRouter.entries.at(-1)!.params.d078_selection).toBeUndefined();
  await openArea();
  const before = { ...mockRouter.entries.at(-1)!.params };
  mockFocused = false;
  await pressFirst(ADD);
  mockFocused = true;
  expect(active().addedItemIds).toHaveLength(1);
  expect(mockRouter.entries.at(-1)!.params).toEqual(before);
});

it("every area and role route shows again every tool and item that can be added on it", () => {
  const tools = new Set<string>();
  for (const selection of [...starts, ...routes.flatMap((route) => [selectD078Area(route.focused, route.area.areaId), route.focused, route.selection])]) {
    const projection = projectD078Route(selection);
    const addedItemIds = [...selectableD078ItemIds(projection, selection.areaId, selection)];
    projection.roleToolIds.forEach((id) => tools.add(`${selection.roleId}:${id}`));
    const snapshot = { d078SelectionsByRoute: { "prog-soc::D078": { ...selection, addedItemIds } }, d078RouteStackIds: ["d078-route-1"], dataVersion: "guided-experience-d078-v1" };
    const again = d078RouteStacksFromSnapshot(snapshot, "prog-soc")!.stacks[0].selection.addedItemIds;
    expect([selection, addedItemIds.filter((id) => !again.includes(id))]).toEqual([selection, []]);
  }
  expect(tools.size).toBeGreaterThanOrEqual(95);
}, 120_000);

// One route to each role in each area, with the most tools it has.
const rolePages = [...routes.reduce((best, route) => {
  const key = `${route.area.label} / ${route.role.label}`;
  const count = projectD078Route(route.selection).roleToolIds.length;
  if (count >= (best.get(key)?.count ?? 0)) best.set(key, { ...route, count });
  return best;
}, new Map<string, typeof routes[number] & { count: number }>()).entries()];
const pressed = new Set<string>();
it.each(rolePages)("%s: adding and removing each tool reaches the account", async (_name, route) => {
  await start(address(route.selection));
  expect(mockServer.row.writes).toBe(0);
  const offered = () => controls().map(nameOf).filter((name) => /^Add .+ to your learning$/.test(name));
  for (let more; (more = controls().map(nameOf).find((name) => /^Show (more|other)/.test(name)));) await press(more);
  expect(offered().length).toBeGreaterThan(0);
  const tools = projectD078Route(route.selection).roleToolIds.map((id) => `Add ${label(id)} to your learning`.toLocaleLowerCase());
  const names = offered().filter((name) => {
    if (process.env.D078_EVERY) return true;
    const isNew = tools.includes(name.toLocaleLowerCase()) && !pressed.has(`${route.role.roleId}${name}`);
    if (isNew) pressed.add(`${route.role.roleId}${name}`);
    return isNew;
  });
  for (const name of names) {
    if (!controls().some((node) => nameOf(node) === name)) continue; // hidden while an alternative was chosen
    const { writes } = mockServer.row;
    await press(name);
    expect([name, mockServer.row.writes, differences()]).toEqual([name, writes + 1, []]);
    const undo = name.replace(/^Add (.+) to your learning$/, "Remove $1 from your learning");
    await press(undo);
    expect([undo, mockServer.row.writes, differences()]).toEqual([undo, writes + 2, []]);
    for (let more; (more = controls().map(nameOf).find((other) => /^Show (more|other)/.test(other)));) await press(more);
  }
  // Going back is not a change, although the page before has no role.
  const { writes } = mockServer.row;
  for (const stage of ["area", "field"]) {
    await press(controls().map(nameOf).find((name) => name.startsWith("Back to "))!);
    expect(screen.queryByTestId(`d078-full-screen-${stage}-stage`)).not.toBeNull();
  }
  expect(mockServer.row.writes).toBe(writes);
}, 120_000);

it("pressed every role's tools", () => {
  if (!process.env.D078_EVERY && !process.env.D078_SEED) expect(pressed.size).toBeGreaterThanOrEqual(95);
});
