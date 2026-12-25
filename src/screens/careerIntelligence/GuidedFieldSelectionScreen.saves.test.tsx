/** What the field selection page saves: the current route on every choice, a version only on Complete review. */
import { guidanceRow } from "@/lib/testing/guidanceServer";
let mockParams: Record<string, string> = {};
let mockRow = guidanceRow();
let mockUnread = false;
/** The server refuses this admin's seat. */
let mockRefused = false;
/** The save arrives, but the page hears that it failed. */
let mockNoAnswer = false;
let mockWidth = 1280;
jest.mock("react-native/Libraries/Utilities/useWindowDimensions", () => ({ __esModule: true, default: () => ({ width: mockWidth, height: 900, scale: 1, fontScale: 1 }) }));
jest.mock("expo-router", () => ({
  useLocalSearchParams: () => mockParams,
  usePathname: () => "/explore/guided",
  useRouter: () => ({ push: jest.fn(), replace: jest.fn(), back: jest.fn(), canGoBack: () => false }),
}));
jest.mock("expo-secure-store", () => require("@/lib/testing/staleTabHarness").secureStoreMock);
jest.mock("@/lib/deviceId", () => ({ getOrCreateDeviceId: jest.fn().mockResolvedValue("device-1") }));
jest.mock("@/lib/config", () => ({ API_BASE: "https://example.invalid" }));
const mockStore = new Map<string, string>();
jest.mock("@react-native-async-storage/async-storage", () => ({
  __esModule: true,
  default: {
    getItem: async (k: string) => (mockStore.has(k) ? mockStore.get(k)! : null),
    setItem: async (k: string, v: string) => void mockStore.set(k, v),
    removeItem: async (k: string) => void mockStore.delete(k),
  },
}));
jest.mock("@/hooks/useAuth", () => ({ useAuth: () => ({ user: { id: "u1" } }) }));
jest.mock("@/lib/exploreNav", () => ({ useExploreNav: () => ({ base: "/explore", domain: jest.fn(), subgroup: jest.fn(), role: jest.fn(), programme: jest.fn() }) }));
jest.mock("@expo/vector-icons", () => ({ Feather: () => null }));
jest.mock("expo-clipboard", () => ({ setStringAsync: jest.fn() }));
jest.mock("@/lib/careerData", () => {
  const actual = jest.requireActual("@/lib/careerData");
  const domain = (id: string) => ({
    id, name: id === "D078" ? "Social Sciences" : `Field ${id}`, clusters: [], institutionType: [], eliteDomain: false, foundationSkills: [],
    tools: { distinctive: [], common: [] }, gatewayCertifications: [], roleHintCertifications: [], subgroups: [], roles: [],
  });
  return {
    ...actual,
    careerData: {
      ...actual.careerData,
      getGuidancePath: async () => (mockUnread ? { status: "error", data: null, meta: { notice: "Could not read your saved path." } } : { status: "real", data: mockRow.read() }),
      saveGuidancePath: async ({ path, ...save }: { path: Record<string, any> }) => (mockRow.save(path, save) && !mockNoAnswer ? { status: "real", data: mockRow.read() } : { status: "error", data: null, outOfDate: !mockNoAnswer }),
      getProgrammeForStudent: async (id: string) => ({ status: "real", data: { id, name: id === "soc" ? "Sociology" : "Law", domains: ["D001", "D002", "D078"].map((domainId) => ({ domainId })) } }),
      getDomainClusters: jest.fn(async () => ({ status: "real", data: [{ domains: ["D001", "D002", "D078"].map((id) => ({ id })) }] })),
      getDomainV2ForStudent: jest.fn(async (id: string) => ({ status: "real", data: domain(id) })),
    },
  };
});
jest.mock("@/lib/provisioningData", () => {
  const actual = jest.requireActual("@/lib/provisioningData");
  return {
    ...actual,
    provisioningData: { ...actual.provisioningData, getGuidancePath: async () => { if (mockUnread) throw new Error("offline"); return mockRow.read(); },
      saveGuidancePath: async (_id: string, path: Record<string, any>, _headers: unknown, save: object) => { if (mockRefused) throw new (jest.requireActual("@/lib/errors").ApiError)("Your role cannot do this", 403); mockRow.save(path, save); return mockRow.read(); },
    },
  };
});

import { readFileSync } from "fs";
import React from "react";
import { act, fireEvent, render, screen } from "@testing-library/react-native";
import { ThemeProvider } from "@/theme";
import { PersistentLearningPlanDockProvider } from "@/components/careerIntelligence/PersistentLearningPlanDock";
import GuidedFieldSelectionScreen from "./GuidedFieldSelectionScreen";
import { buildD078SnapshotForSave } from "./D078MethodAwareJourney";
import { INITIAL_D078_SELECTION, toggleD078Method } from "@/lib/d078RouteProjection";
import { d078ShareInputForAllRoutesFromSnapshot } from "@/lib/d078Snapshot";
import { D078_MARK_KEYS, D078_PART_KEYS } from "@/lib/d078SnapshotShape";
import { savedRouteTitle } from "@/lib/sociologyReader";
import { changeGuidancePath } from "@/lib/guidanceSave";
import { cancelPendingOnboardingDraft } from "@/lib/onboardingDraft";
import { jwt, resetHarness } from "@/lib/testing/staleTabHarness";

const flush = async () => { for (let i = 0; i < 4; i += 1) await act(async () => { await new Promise((r) => setTimeout(r, 0)); }); };



const law = { id: "law", name: "Law" };
const university = { id: "u", name: "Test University" };
const lawPath = { programme: law, university, requirements: { utme: ["x"] }, notes: ["mine"], domains: [{ id: "D001", name: "Field D001", intent: "primary", sequence: 1 }] };
const route = (snapshotId: string, extra = {}) => ({ snapshotId, createdAt: "2026-12-01T10:00:00Z", stacks: [], reportPathContext: { programme: law }, ...extra });
const kept = (n: number) => route(`v${n}`, { choice: n, keptAs: { snapshotId: `v${n}`, kind: "deliberate" } });
const stored = () => mockRow.read().path;
const versions = () => (stored().learningPlanSnapshots ?? []) as any[];
const automatic = () => (stored().automaticLearningPlanSnapshots ?? []) as any[];
const domains = () => (stored().domains ?? []).map((entry: { id: string }) => entry.id);
const press = async (target: Parameters<typeof fireEvent.press>[0]) => { fireEvent.press(target); await flush(); await flush(); };
const add = () => press(screen.getAllByText("Add secondary")[0]);
const show = async (params: Record<string, string> = {}) => { mockParams = params; const view = render(<ThemeProvider><GuidedFieldSelectionScreen /></ThemeProvider>); await flush(); await flush(); return view; };
/** The step button, not the label on the route line above it. */
const step = (name: string) => screen.getAllByText(name)[1];
const review = async () => { await press(step("Review")); await press(screen.getByText("Complete review")); };

beforeEach(() => {
  mockStore.clear();
  mockRow = guidanceRow(lawPath);
  mockUnread = false;
  mockRefused = false;
  mockNoAnswer = false;
  mockWidth = 1280;
  cancelPendingOnboardingDraft();
  resetHarness(jwt("u1"));
});

it.each([undefined, "stu-1"])("choosing saves the current route under a new id each time, and no version (student: %s)", async (id) => {
  await show(id ? { guidance_student_id: id } : {});
  await add();
  const first = stored().learningPlanSnapshot.snapshotId;
  await add();
  expect(domains()).toEqual(["D001", "D002", "D078"]);
  expect(stored().learningPlanSnapshot.snapshotId).not.toBe(first);
  expect(stored().learningPlanSnapshot.stacks).toHaveLength(3);
  expect([...versions(), ...automatic()]).toEqual([]);
  expect(stored().notes).toEqual(["mine"]);
});

it.each([undefined, "stu-1"])("a field taken out on another page is out of this page and its tray, which build on that (student: %s)", async (studentId) => {
  mockParams = studentId ? { guidance_student_id: studentId } : {};
  render(<ThemeProvider><PersistentLearningPlanDockProvider><GuidedFieldSelectionScreen /></PersistentLearningPlanDockProvider></ThemeProvider>);
  await flush(); await flush();
  await add();
  expect(domains()).toEqual(["D001", "D002"]);
  const removals = () => screen.getAllByText("Remove").length;
  const before = removals();
  await act(async () => { await changeGuidancePath({ userId: "u1", studentId, edit: (path) => ({ path: { ...path, domains: path.domains!.slice(0, 1), roles: [{ id: "r1", name: "A role" }] } }) }); });
  await flush();
  expect(removals()).toBeLessThan(before);
  await add();
  expect(domains()).toEqual(["D001", "D002"]);
  expect(stored().roles).toMatchObject([{ id: "r1" }]);
});

it("unticking the only field stores no field, and the next one is the primary", async () => {
  await show();
  await add();
  await press(screen.getAllByText("Remove")[0]);
  await press(screen.getAllByText("Remove")[0]);
  expect(stored().domains).toEqual([]);
  expect(stored().learningPlanSnapshot.stacks).toEqual([]);
  expect(stored().learningPlanSnapshot.reportPathContext.domains).toEqual([]);
  await press(screen.getAllByText("Add secondary")[0]);
  expect(stored().domains).toMatchObject([{ id: expect.any(String), intent: "primary" }]);
});

it("a save without any field leaves a stored route as it is", async () => {
  mockRow = guidanceRow({ programme: law, learningPlanSnapshot: route("r1", { choice: 1 }), resume: { stage: "roles", status: "in_progress" } });
  await show();
  await press(step("Domains"));
  expect(mockRow.writes).toBe(1);
  expect(stored().learningPlanSnapshot).toMatchObject({ choice: 1, reportPathContext: { programme: law } });
});

it("takes a field away again although the save that added it seemed to fail", async () => {
  await show();
  mockNoAnswer = true;
  await add();
  expect(domains()).toEqual(["D001", "D002"]);
  await add();
  mockNoAnswer = false;
  await press(screen.getAllByText("Remove")[1]);
  expect(domains()).toEqual(["D001", "D078"]);
  await press(screen.getAllByText("Remove")[1]);
  expect(domains()).toEqual(["D001"]);
});

it("the route does not list a first field that was taken away after its save seemed to fail", async () => {
  mockRow = guidanceRow({ programme: law });
  await show();
  mockNoAnswer = true;
  await press(screen.getAllByText(/^(Add secondary|Set as primary|Make primary|Choose as primary)/)[0]);
  expect(domains()).toHaveLength(1);
  mockNoAnswer = false;
  await press(screen.getAllByText("Remove")[0]);
  expect(domains()).toEqual([]);
  expect(stored().learningPlanSnapshot.stacks).toEqual([]);
});

it("undoes a field in turn while another device saves too", async () => {
  await show();
  for (const [n, expected] of [[0, ["D001", "D002"]], [1, ["D001"]], [0, ["D001", "D002"]], [1, ["D001"]]] as const) {
    mockRow.save({ ...mockRow.read().path, notes: [`other device ${mockRow.writes}`] }, {});
    await press(screen.getAllByText(n ? "Remove" : "Add secondary")[n]);
    expect(domains()).toEqual(expected);
  }
  expect(stored().notes).toEqual([expect.stringMatching("other device")]);
});

it("the saved route has the choices of both devices", async () => {
  await show();
  mockRow.save({ ...mockRow.read().path, domains: [...lawPath.domains, { id: "D078", name: "Social Sciences", intent: "secondary", sequence: 2 }] }, {});
  await add();
  expect(domains().sort()).toEqual(["D001", "D002", "D078"]);
  expect(stored().learningPlanSnapshot.stacks.map((stack: { route: { domainId: string } }) => stack.route.domainId).sort()).toEqual(["D001", "D002", "D078"]);
});

it("Complete review adds one version with its own mark, which the next choice does not copy", async () => {
  await show();
  await review();
  expect(versions()).toHaveLength(1);
  expect(versions()[0].keptAs).toEqual({ snapshotId: versions()[0].snapshotId, kind: "deliberate" });
  await press(step("Domains"));
  await add();
  expect(versions()).toHaveLength(1);
  expect(stored().learningPlanSnapshot.keptAs).toBeUndefined();
});

it("asks before replacing the oldest of 20, and replaces nothing on No", async () => {
  mockRow = guidanceRow({ ...lawPath, learningPlanSnapshots: Array.from({ length: 20 }, (_, n) => kept(n)) });
  await show();
  await review();
  expect(screen.getByText(/removes the oldest: Law, kept since/)).toBeTruthy();
  await press(screen.getByText("Keep the oldest version"));
  expect(versions().map((entry) => entry.snapshotId)).toContain("v0");
  await press(screen.getByText("Complete review"));
  await press(screen.getByText("Replace it"));
  expect(versions()).toHaveLength(20);
  expect(versions().map((entry) => entry.snapshotId)).not.toContain("v0");
});

it("opening it for another programme changes nothing until a choice, then clears the old one's choices", async () => {
  mockRow = guidanceRow({ ...lawPath, learningPlanSnapshot: route("law-route") });
  await show({ programme_id: "soc" });
  expect(mockRow.writes).toBe(0);
  await press(screen.getAllByText(/^(Add secondary|Set as primary|Make primary|Choose as primary)/)[0]);
  expect(stored().programme).toEqual({ id: "soc", name: "Sociology" });
  expect([stored().university, stored().requirements]).toEqual([undefined, undefined]);
  expect(domains()).toHaveLength(1);
  expect(automatic().map((entry) => entry.snapshotId)).toEqual(["law-route"]);
  expect(screen.getByText("Cleared, because they were chosen for Law: Test University and the entry requirements. The route for Law is still in My World.")).toBeTruthy();
});

it.each(["learningPlanSnapshots", "automaticLearningPlanSnapshots"])("an older route from %s opens as itself, and the current one is kept", async (list) => {
  const older = route("older", { reportPathContext: { programme: law, university, domains: [{ id: "D002", name: "Field D002", intent: "primary" }] }, ...(list === "learningPlanSnapshots" ? {} : { keptAs: { snapshotId: "older", kind: "automatic" } }) });
  mockRow = guidanceRow({ ...lawPath, learningPlanSnapshot: route("now", { choice: 1 }), learningPlanSnapshots: [older] });
  await show({ snapshot_id: "older" });
  await press(step("Domains"));
  await add();
  expect(domains()).toEqual(["D002", "D001"]);
  expect(automatic().map((entry) => entry.snapshotId)).toContain("now");
});

it("keeps a Social Sciences route that belongs to the same path", async () => {
  const d078 = { dataVersion: "guided-experience-d078-v1", d078SelectionsByRoute: { "law::D078": { methodIds: ["m"] } }, d078RouteStackIds: ["d078-route-1"], d078ActiveStackId: "d078-route-1", d078RouteKey: "law::D078" };
  mockRow = guidanceRow({ ...lawPath, domains: [{ id: "D078", name: "Social Sciences", intent: "primary", sequence: 1 }], learningPlanSnapshot: route("soc-route", d078) });
  await show();
  await add();
  expect(stored().learningPlanSnapshot).toMatchObject(d078);
  expect(automatic()).toEqual([]);
});

describe("the title of a Social Sciences route", () => {
  const withInterviews = toggleD078Method(INITIAL_D078_SELECTION, "domain-item:d078-interviews");
  const social = { id: "D078", name: "Social Sciences", intent: "primary", sequence: 1 };
  /** As the Social Sciences page saves it. Without `title`: as it was saved before titles were kept. */
  const saved = (title?: string) => {
    const { d078RouteTitle, ...rest } = buildD078SnapshotForSave({ ...lawPath, domains: [social] }, withInterviews, "law", "Law", undefined, "soc-route", "2026-12-01T10:00:00Z", false);
    expect(d078RouteTitle).toBe("social_sciences");
    return title ? { ...rest, d078RouteTitle: title } : rest;
  };
  it.each([
    [undefined, "social_sciences"], ["stu-1", "social_sciences"], [undefined, "sociology"], [undefined, undefined],
  ])("stays the one it was saved with (student: %s, title: %s)", async (id, title) => {
    mockRow = guidanceRow({ ...lawPath, domains: [social], learningPlanSnapshot: saved(title) });
    await show(id ? { guidance_student_id: id } : {});
    await add();
    const name = title === "social_sciences" ? "Social Sciences" : "Sociology · Social Sciences";
    const check = (snapshot: any) => {
      expect(snapshot.snapshotId).not.toBe("soc-route");
      expect(snapshot.d078RouteTitle).toBe(title);
      expect("d078RouteTitle" in snapshot).toBe(Boolean(title));
      expect(savedRouteTitle(snapshot)).toBe(name);
      expect(d078ShareInputForAllRoutesFromSnapshot(snapshot, "law")?.routeLabel).toBe(`${name} & Behavioural Research`);
    };
    check(stored().learningPlanSnapshot);
    await review();
    expect(versions()).toHaveLength(1);
    check(versions()[0]);
    check(stored().learningPlanSnapshot);
  });

  it("goes with the route when the field is taken away", async () => {
    mockRow = guidanceRow({ ...lawPath, domains: [social, { ...lawPath.domains[0], intent: "secondary", sequence: 2 }], learningPlanSnapshot: saved("social_sciences") });
    await show();
    await press(screen.getAllByText("Remove").at(-1)!);
    expect(domains()).toEqual(["D001"]);
    expect(Object.keys(stored().learningPlanSnapshot).filter((key) => key.startsWith("d078"))).toEqual([]);
  });

  it("goes with the field also when what is left was chosen elsewhere", async () => {
    const elsewhere = { id: "D900", name: "Another field", intent: "secondary", sequence: 2 };
    const stacks = [social, elsewhere].map((entry) => ({ route: { domainId: entry.id }, items: [] }));
    mockRow = guidanceRow({ ...lawPath, domains: [social, elsewhere], learningPlanSnapshot: { ...saved("social_sciences"), stacks } });
    await show();
    await press(screen.getAllByText("Remove")[0]);
    expect(domains()).toEqual(["D900"]);
    expect(stored().learningPlanSnapshot.stacks.map((stack: any) => stack.route.domainId)).toEqual(["D900"]);
    expect(Object.keys(stored().learningPlanSnapshot).filter((key) => key.startsWith("d078"))).toEqual([]);
  });

  it("carries every key that the Social Sciences page saves", async () => {
    const page = saved("social_sciences");
    const keys = Object.keys(page).filter((key) => key.startsWith("d078")).sort();
    expect(keys).toEqual([...D078_PART_KEYS].sort());
    mockRow = guidanceRow({ ...lawPath, domains: [social], learningPlanSnapshot: page });
    await show();
    await add();
    for (const key of keys) expect(stored().learningPlanSnapshot[key]).toEqual((page as Record<string, unknown>)[key]);
  });
});

it("the server knows the same marks as the app", () => {
  const source = readFileSync("backend/services/guidance_path.py", "utf8");
  const marks = [.../^_NOT_CHOICES = frozenset\(([^)]*)\)/m.exec(source)![1].matchAll(/"(d078\w*)"/g)].map((match) => match[1]);
  expect(marks.sort()).toEqual([...D078_MARK_KEYS].sort());
});

it.each([undefined, "stu-1"])("does not open on an empty path when the saved one cannot be read (student: %s)", async (id) => {
  mockUnread = true;
  await show(id ? { guidance_student_id: id } : {});
  expect(screen.queryByText("Add secondary")).toBeNull();
  expect(mockRow.writes).toBe(0);
});

it("a failed save keeps the choice on screen, and Try again saves it", async () => {
  await show();
  mockUnread = true;
  await add();
  expect(mockRow.writes).toBe(0);
  expect(screen.getAllByText("Could not read your saved path.").length).toBeGreaterThan(0);
  expect(screen.getByText("Your last choices are not saved yet.")).toBeTruthy();
  mockUnread = false;
  await press(screen.getByRole("button", { name: "Try saving your choices again" }));
  expect(domains()).toEqual(["D001", "D002"]);
  expect(screen.queryByRole("button", { name: "Try saving your choices again" })).toBeNull();
});

it("says that a refused seat cannot change the student's guidance, and offers no retry", async () => {
  await show({ guidance_student_id: "stu-1" });
  mockRefused = true;
  await add();
  expect(screen.getAllByText("Not saved. Your role cannot change this student's guidance.").length).toBeGreaterThan(0);
  expect(screen.queryByRole("button", { name: "Try saving your choices again" })).toBeNull();
  expect(mockRow.writes).toBe(0);
});

it("on a phone the closed plan says that a refused choice is not saved, until one is", async () => {
  mockWidth = 390;
  await show({ guidance_student_id: "stu-1" });
  mockRefused = true;
  await add();
  expect(screen.getByRole("button", { name: /^Not saved yet\. Open learning plan tray/ })).toBeTruthy();
  expect(screen.queryByText("Your last choices are not saved yet.")).toBeNull();
  mockRefused = false;
  await add();
  expect(domains()).toHaveLength(3);
  expect(screen.queryByText("Not saved yet")).toBeNull();
});

const NOT_SAVED = /Could not read your saved path|Nothing was saved|Could not save/;
describe.each([["the learner", undefined], ["an admin guiding a student", "stu-1"]])("the message about a failed save (%s)", (_name, id) => {
  const fail = async () => {
    await show(id ? { guidance_student_id: id } : {});
    mockUnread = true;
    await add();
    expect(screen.getAllByText(NOT_SAVED).length).toBeGreaterThan(0);
    mockUnread = false;
  };

  it("goes when Try again has saved the choice", async () => {
    await fail();
    await press(screen.getByRole("button", { name: "Try saving your choices again" }));
    expect(domains()).toEqual(["D001", "D002"]);
    expect(screen.queryByText(NOT_SAVED)).toBeNull();
  });

  it("goes when a later choice has saved both", async () => {
    await fail();
    await add();
    expect(domains()).toEqual(["D001", "D002", "D078"]);
    expect(screen.queryByText(NOT_SAVED)).toBeNull();
    expect(screen.queryByText("Your last choices are not saved yet.")).toBeNull();
  });

  it("makes way for the right one when the next step has saved it", async () => {
    await fail();
    await press(step("Review"));
    expect(screen.queryByText(NOT_SAVED)).toBeNull();
    expect(screen.getAllByText(id ? "Saved to this student’s guidance path." : "Saved to My World.").length).toBeGreaterThan(0);
  });

  it("stays while the choice is still not saved", async () => {
    await fail();
    mockUnread = true;
    await press(screen.getByRole("button", { name: "Try saving your choices again" }));
    expect(screen.getAllByText(NOT_SAVED).length).toBeGreaterThan(0);
  });

  it("goes without what a change of programme cleared, which stays true", async () => {
    mockRow = guidanceRow({ ...lawPath, learningPlanSnapshot: route("law-route") });
    await show({ programme_id: "soc", ...(id ? { guidance_student_id: id } : {}) });
    const choose = () => press(screen.getAllByText(/^(Add secondary|Set as primary|Make primary|Choose as primary)/)[0]);
    mockUnread = true;
    await choose();
    mockUnread = false;
    await press(screen.getByRole("button", { name: "Try saving your choices again" }));
    expect(screen.getByText(/^Cleared, because they were chosen for Law/)).toBeTruthy();
    await choose();
    expect(screen.queryByText(NOT_SAVED)).toBeNull();
    expect(screen.getByText(/^Cleared, because they were chosen for Law/)).toBeTruthy();
  });
});

it.each(["learningPlanSnapshots", "automaticLearningPlanSnapshots"])("looking through an older route from %s changes nothing on the account", async (list) => {
  const older = route("older", { reportPathContext: { programme: law, university, domains: [{ id: "D002", name: "Field D002", intent: "primary" }] }, ...(list === "learningPlanSnapshots" ? {} : { keptAs: { snapshotId: "older", kind: "automatic" } }) });
  mockRow = guidanceRow({ ...lawPath, learningPlanSnapshot: route("now", { choice: 1 }), learningPlanSnapshots: [older] });
  await show({ snapshot_id: "older" });
  await press(step("Domains"));
  await press(step("Roles"));
  await press(step("Review"));
  expect(mockRow.writes).toBe(0);
  await press(screen.getByText("Complete review"));
  expect(domains()).toEqual(["D002"]);
  expect(automatic().map((entry) => entry.snapshotId)).toContain("now");
});

it("a step on the current route is still remembered", async () => {
  mockRow = guidanceRow({ ...lawPath, learningPlanSnapshot: route("now") });
  await show();
  await press(step("Review"));
  expect(stored().resume.stage).toBe("review");
});

it("a review that could not be saved does not count as complete", async () => {
  await show();
  await press(step("Review"));
  mockUnread = true;
  await press(screen.getByText("Complete review"));
  expect(screen.getByText("Complete review")).toBeTruthy();
  mockUnread = false;
  await press(screen.getByRole("button", { name: "Try saving your choices again" }));
  expect(screen.getByText("Review complete")).toBeTruthy();
  expect(versions()).toHaveLength(1);
});

it("on a phone the closed plan says that a choice is not saved", async () => {
  mockWidth = 390;
  await show();
  mockUnread = true;
  await add();
  expect(screen.getByRole("button", { name: /^Not saved yet\. Open learning plan tray/ })).toBeTruthy();
});

it.each([[390, 0], [1280, 1]])("at %s wide, a choice leaves %s plans open", async (width, open) => {
  mockWidth = width;
  await show();
  await add();
  expect(screen.queryAllByTestId("guided-learning-tray")).toHaveLength(open);
});

describe.each([["the learner", undefined], ["an admin guiding a student", "stu-1"]])("the plan in the app's dock (%s)", (_name, id) => {
  const dock = async (width = 390) => {
    mockWidth = width;
    mockParams = id ? { guidance_student_id: id } : {};
    mockRow = guidanceRow({ programme: law });
    render(<ThemeProvider><PersistentLearningPlanDockProvider><GuidedFieldSelectionScreen /></PersistentLearningPlanDockProvider></ThemeProvider>);
    await flush();
    await flush();
  };
  const choose = () => press(screen.getAllByText(/^(Add secondary|Set as primary|Make primary|Choose as primary)/)[0]);
  const remove = () => press(screen.getAllByText("Remove")[0]);
  const plan = () => screen.queryByLabelText(/Open learning plan tray/)?.props.accessibilityLabel as string | undefined;

  it("goes when the last choice is taken away and that is saved", async () => {
    await dock();
    mockUnread = true;
    await choose();
    expect(plan()).toMatch(/^Not saved yet\. .*with 1 selected/);
    mockUnread = false;
    await remove();
    expect(domains()).toEqual([]);
    expect(plan()).toBeUndefined();
    expect(screen.queryByText(/Not saved|not saved|Nothing was saved|Could not/)).toBeNull();
    await choose();
    expect(plan()).toMatch(/^Open .*with 1 selected/);
  });

  it("still says so when taking the last choice away was not saved, without counting it", async () => {
    await dock();
    await choose();
    expect(domains()).toHaveLength(1);
    mockUnread = true;
    await remove();
    expect(plan()).toMatch(/^Not saved yet\./);
    expect(plan()).not.toMatch(/selected/);
    expect(screen.getByText("Your last choices are not saved yet.")).toBeTruthy();
    mockUnread = false;
    await press(screen.getByRole("button", { name: "Try saving your choices again" }));
    expect(domains()).toEqual([]);
    expect(plan()).toBeUndefined();
  });

  it("says so on a wide screen too, where the plan is open", async () => {
    await dock(1280);
    await choose();
    mockUnread = true;
    await remove();
    expect(screen.getByText("Not saved yet. Your learning plan is empty")).toBeTruthy();
    expect(plan()).toBe("Not saved yet. Open learning plan tray");
  });

  it("says nothing about saving when a choice that never left the page is taken back, even with the server still down", async () => {
    await dock();
    mockUnread = true;
    await choose();
    expect(plan()).toMatch(/^Not saved yet/);
    await remove();
    expect(plan()).toBeUndefined();
    expect(screen.queryByText(/Not saved|not saved|Nothing was saved|Could not/)).toBeNull();
    expect(mockRow.writes).toBe(0);
  });

  it("still says so when the save of a choice that was taken back may have arrived", async () => {
    await dock();
    mockNoAnswer = true;
    await choose();
    expect(domains()).toHaveLength(1);
    mockUnread = true;
    await remove();
    expect(plan()).toMatch(/^Not saved yet\./);
    expect(screen.getByText("Your last choices are not saved yet.")).toBeTruthy();
  });

  it("counts every choice as it is made and taken away", async () => {
    await dock();
    await choose();
    await add();
    expect(plan()).toMatch(/with 2 selected/);
    await remove();
    expect(plan()).toMatch(/with 1 selected/);
  });
});
