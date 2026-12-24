/** The Social Sciences pages speak about "your Sociology programme" only to a person whose own programme is Sociology. */
import type { StartingPointProfile } from "@/types/onboarding";

const mockSaves: any[] = [];
let mockStored: Record<string, any> = {};
let mockUser: any;
let mockStart: Partial<StartingPointProfile> | null = null;
let mockStartWaits: Promise<void> | undefined;
const mockGetStartingPoint = jest.fn();
const mockOpenDocument = jest.fn();
const mockShare = jest.fn();
jest.mock("react-native/Libraries/Utilities/useWindowDimensions", () => ({ __esModule: true, default: () => ({ width: 1280, height: 900, scale: 1, fontScale: 1 }) }));
jest.mock("expo-router", () => ({ useLocalSearchParams: () => ({}), useRouter: () => ({ push: jest.fn(), back: jest.fn(), canGoBack: () => false, replace: jest.fn() }), usePathname: () => "/explore", useSegments: () => [] }));
jest.mock("@/theme/motion", () => ({ useReducedMotion: () => true }));
jest.mock("@/hooks/useAuth", () => ({ useAuth: () => ({ user: mockUser }) }));
jest.mock("@/lib/startingPoint", () => ({ getStartingPoint: (...a: unknown[]) => mockGetStartingPoint(...a) }));
jest.mock("@/lib/onboardingDraft", () => ({ ...jest.requireActual("@/lib/onboardingDraft"), checkedWriteHeaders: async () => undefined }));
jest.mock("react-native-safe-area-context", () => ({ ...jest.requireActual("react-native-safe-area-context"), useSafeAreaInsets: () => ({ top: 0, right: 0, bottom: 0, left: 0 }) }));
jest.mock("@/lib/provisioningData", () => {
  const actual = jest.requireActual("@/lib/provisioningData");
  return {
    ...actual,
    openStudentDocument: (...a: unknown[]) => mockOpenDocument(...a),
    shareTextSummary: (...a: unknown[]) => mockShare(...a),
    provisioningData: {
      ...actual.provisioningData,
      getGuidancePath: async () => ({ path: mockSaves.at(-1)?.path ?? mockStored, updatedAt: null }),
      saveGuidancePath: async (_id: string, path: any) => { mockSaves.push({ path }); return { path, updatedAt: null }; },
    },
  };
});
jest.mock("@/lib/careerData", () => {
  const actual = jest.requireActual("@/lib/careerData");
  return { ...actual, careerData: { ...actual.careerData,
    getSavedItems: async () => ({ status: "real", data: [] }),
    getGuidancePath: async () => ({ status: "real", data: { path: mockSaves.at(-1)?.path ?? mockStored } }),
    saveGuidancePath: async (body: any) => { mockSaves.push(body); return { status: "real", data: body }; },
  } };
});
import React from "react";
import { act, fireEvent, render, screen, within } from "@testing-library/react-native";
import { ThemeProvider } from "@/theme";
import { PersistentLearningPlanDockProvider } from "@/components/careerIntelligence/PersistentLearningPlanDock";
import { d078GraphDataForTests, INITIAL_D078_SELECTION, projectD078Route, toggleD078Method } from "@/lib/d078RouteProjection";
import { d078ShareInputForAllRoutesFromSnapshot, d078ShareInputFromSnapshot } from "@/lib/d078Snapshot";
import { ExploreBaseProvider, ADMIN_EXPLORE_BASE } from "@/lib/exploreNav";
import { forReader, hasOwnSociologyProgramme, isSociologyProgramme } from "@/lib/sociologyReader";
import { mergeSavedPath } from "@/lib/testing/guidanceServer";
import { D078AreaRoute, D078MethodAwareJourney, laneLabel } from "./D078MethodAwareJourney";

const flush = async () => { for (let i = 0; i < 6; i += 1) await act(async () => { await new Promise((r) => setTimeout(r, 0)); }); };
const press = async (name: string | RegExp) => { fireEvent.press(screen.getAllByRole("button", { name })[0]); await flush(); };
const show = async (node: React.ReactElement, adminPages = false) => {
  const page = <PersistentLearningPlanDockProvider>{node}</PersistentLearningPlanDockProvider>;
  render(<ThemeProvider>{adminPages ? <ExploreBaseProvider base={ADMIN_EXPLORE_BASE}>{page}</ExploreBaseProvider> : page}</ThemeProvider>);
  await flush();
};
const field = (context: object = {}, programmeName?: string) => <D078MethodAwareJourney domainKey="D078" programmeName={programmeName} guidanceContext={{ domainId: "D078", ...context }} />;
const savedTitle = () => mockSaves.at(-1).path.learningPlanSnapshot.d078RouteTitle;
const YOURS = /\byour (?:sociology|(?:own )?curriculum|degree)|your programme (?:brings|covers|connects)/i;

beforeEach(() => {
  mockSaves.length = 0; mockStored = {}; mockStart = null; mockStartWaits = undefined;
  mockUser = { id: "u1", auth_provider: "email", account_type: "student" };
  mockGetStartingPoint.mockReset().mockImplementation(async () => { await mockStartWaits; return mockStart; });
  mockOpenDocument.mockReset().mockResolvedValue(true);
  mockShare.mockReset().mockResolvedValue(true);
});

describe("a person whose own programme is Sociology", () => {
  it.each([
    ["an undergraduate", { userType: "student", programmeName: "Sociology" }],
    ["a graduate", { userType: "graduate", programmeName: "B.Sc. Sociology" }],
  ])("reads the reviewed text as written: %s", async (_who, start) => {
    mockStart = start as StartingPointProfile;
    await show(field());
    expect(screen.getByText("Why your Sociology studies connect")).toBeTruthy();
    expect(screen.getByText(/^Your Sociology programme is one starting point/)).toBeTruthy();
    expect(screen.getByText(/^Your Sociology courses are a starting point/)).toBeTruthy();
    await press("Select Interviews");
    expect(savedTitle()).toBe("sociology");
    await press("Print / download");
    expect(mockOpenDocument.mock.calls[0][1].download).toBe("sifter-sociology-learning-route.docx");
    expect(screen.getByText("Your Sociology learning-route report was downloaded.")).toBeTruthy();
    await press(/^Share/);
    expect(mockShare.mock.calls[0][1]).toMatch(/^My Sociology learning route/);
  });

  it("does not title a route of another programme by it", async () => {
    mockStart = { userType: "student", programmeName: "Sociology" };
    await show(field({ programmeId: "prog-pol" }, "Political Science"));
    await press("Select Interviews");
    expect(savedTitle()).toBe("social_sciences");
  });
});

describe("everyone else", () => {
  const sociology = { userType: "student", programmeName: "Sociology" };
  it.each<[string, { user?: object; start?: object | null; context?: object; adminPages?: boolean }]>([
    ["an SS student aiming for Sociology", { start: { userType: "senior_secondary", ssClass: "ss2", intendedProgramme: "Sociology" } }],
    ["a UTME candidate aiming for Sociology", { start: { userType: "jamb", programmeName: "Sociology", intendedProgramme: "Sociology" } }],
    ["a JS student", { start: { userType: "js2" } }],
    ["an undergraduate of another programme", { start: { userType: "student", programmeName: "Political Science" } }],
    ["a graduate of a joint programme", { start: { userType: "graduate", programmeName: "Sociology and Anthropology" } }],
    ["a professional", { start: { userType: "professional", programmeName: "Sociology" } }],
    ["a person with no starting point", { start: null }],
    ["a guest", { user: { auth_provider: "guest" }, start: sociology }],
    ["an administrator", { user: { account_type: "institution_admin" }, start: sociology }],
    ["staff on the admin pages", { start: sociology, adminPages: true }],
    ["an administrator guiding a student", { start: sociology, context: { guidanceStudentId: "stu1" } }],
  ])("gets neutral wording: %s", async (_who, { user, start, context, adminPages }) => {
    mockUser = { ...mockUser, ...user };
    mockStart = start as StartingPointProfile;
    // Even when the page was opened from the Sociology programme.
    await show(field({ programmeId: "prog-soc", ...context }, "Sociology"), adminPages);
    expect(screen.getByText("How studies connect to this field")).toBeTruthy();
    expect(screen.getByText(/^A Sociology programme is one starting point/)).toBeTruthy();
    expect(screen.getByText(/^Sociology courses are a starting point/)).toBeTruthy();
    expect(screen.queryAllByText(YOURS)).toHaveLength(0);

    await press("Select Interviews");
    await press("See more about Interviews");
    expect(screen.getByText("How this fits a Sociology programme")).toBeTruthy();
    expect(screen.queryAllByText(YOURS)).toHaveLength(0);

    await press("Print / download");
    expect(savedTitle()).toBe("social_sciences");
    expect(mockOpenDocument.mock.calls[0][1].download).toBe("sifter-social-sciences-learning-route.docx");
    expect(screen.getByText(/^(?:Your|The student's) Social Sciences learning-route report was downloaded\.$/)).toBeTruthy();
    await press(/^Share/);
    expect(mockShare.mock.calls[0][1]).toMatch(/^My Social Sciences learning route/);
  });
});

it("stays neutral while the reader is not known yet, and never keeps the answer of the account before", async () => {
  let answer = () => {};
  mockStart = { userType: "student", programmeName: "Sociology" };
  mockStartWaits = new Promise((resolve) => { answer = resolve; });
  await show(field());
  expect(screen.getByText("How studies connect to this field")).toBeTruthy();
  answer();
  await flush();
  expect(screen.getByText("Why your Sociology studies connect")).toBeTruthy();
  mockUser = { ...mockUser, id: "u2" };
  mockStart = { userType: "student", programmeName: "Economics" };
  screen.rerender(<ThemeProvider><PersistentLearningPlanDockProvider>{field()}</PersistentLearningPlanDockProvider></ThemeProvider>);
  expect(screen.queryByText("Why your Sociology studies connect")).toBeNull();
  await flush();
  expect(screen.queryByText("Why your Sociology studies connect")).toBeNull();
});

it.each([
  [{ userType: "student", programmeName: "Sociology" }, /^Your Sociology programme is/],
  [{ userType: "student", programmeName: "Economics" }, /^A Sociology programme is/],
])("says the same in the overview before an area: %j", async (start, text) => {
  mockStart = start as StartingPointProfile;
  const selection = toggleD078Method(INITIAL_D078_SELECTION, "domain-item:d078-interviews");
  await show(<D078AreaRoute domainKey="D078" areaId={projectD078Route(selection).visibleAreas[0].areaId} initialSelection={selection} roles={[]} guidanceContext={{ domainId: "D078" }} domainOverviewAlreadyPresented={false} />);
  expect(screen.getByText(text)).toBeTruthy();
});

describe("titles of saved routes", () => {
  const snapshot = (title?: string) => ({
    snapshotId: "s1", dataVersion: "guided-experience-d078-v1", d078RouteKey: "programme-not-selected::D078",
    d078SelectionsByRoute: { "programme-not-selected::D078": toggleD078Method(INITIAL_D078_SELECTION, "domain-item:d078-interviews") },
    ...(title ? { d078RouteTitle: title } : {}),
  });
  it.each([
    [undefined, "Sociology · Social Sciences & Behavioural Research"],
    ["sociology", "Sociology · Social Sciences & Behavioural Research"],
    ["social_sciences", "Social Sciences & Behavioural Research"],
  ])("shares a version saved with %s as it was titled", (title, label) => {
    expect(d078ShareInputFromSnapshot(snapshot(title))?.routeLabel).toBe(label);
    expect(d078ShareInputForAllRoutesFromSnapshot(snapshot(title))?.routeLabel).toBe(label);
  });

  it("leaves a stored version alone until the learner saves again, and then only adds the new one", async () => {
    const old = { ...snapshot(), snapshotId: "old", stacks: [] };
    mockStored = { learningPlanSnapshot: old, learningPlanSnapshots: [old] };
    mockStart = { userType: "senior_secondary" };
    await show(field());
    expect(mockSaves).toHaveLength(0);
    fireEvent.press(within(screen.getByTestId("guided-learning-tray")).getAllByRole("button", { name: "Save" }).at(-1)!);
    await flush();
    const { learningPlanSnapshots: versions } = mergeSavedPath(mockStored, mockSaves.at(-1).path);
    expect(versions).toHaveLength(2);
    expect(versions[0]).toEqual(old);
    expect(versions[1].d078RouteTitle).toBe("social_sciences");
  });
});

it("knows Sociology by its name, and an own programme by who the person is", () => {
  for (const name of ["Sociology", " SOCIOLOGY ", "B.Sc. Sociology", "BSc (Hons) Sociology", "B.Sc. in Sociology"]) expect(isSociologyProgramme(name)).toBe(true);
  for (const name of ["Sociology and Anthropology", "Criminology", "Rural Sociology", "", undefined]) expect(isSociologyProgramme(name)).toBe(false);
  expect(hasOwnSociologyProgramme({ userType: "graduate", intendedProgramme: "Sociology" } as StartingPointProfile)).toBe(true);
  expect(hasOwnSociologyProgramme({ userType: "ss3_secondary", intendedProgramme: "Sociology" } as StartingPointProfile)).toBe(false);
});

it("has neutral wording for every reviewed text that speaks about the reader's programme", () => {
  const texts: string[] = [];
  const collect = (value: unknown, key = "") => {
    if (typeof value === "string") { if (["student_note", "transfer_summary", "whereProgrammeFits"].includes(key)) texts.push(value); }
    else if (value && typeof value === "object") Object.entries(value).forEach(([name, entry]) => collect(entry, name));
  };
  collect(d078GraphDataForTests());
  expect(texts.filter((text) => /\byour (?:sociology|curriculum)/i.test(text)).length).toBeGreaterThan(20);
  for (const text of texts) {
    expect(forReader(text, true)).toBe(text);
    expect(forReader(text, false)).not.toMatch(/\byour (?:sociology|curriculum|course|programme|degree)|you have mastered them/i);
  }
});

it("does not put 'Use when' before a condition that says when by itself", () => {
  expect(laneLabel("conditional", "Use this only when the task needs a map.")).toBe("Use this only when the task needs a map.");
  expect(laneLabel("conditional", "Apply safeguards when a project involves people.")).toBe("Apply safeguards when a project involves people.");
  expect(laneLabel("conditional", "An optional notebook for keeping notes together.")).toBe("An optional notebook for keeping notes together.");
  expect(laneLabel("needed", "Read it when the task needs a map.", false)).toBe("Read it when the task needs a map.");
  // The condition of a later sentence, or of a word's meaning, is about something else.
  expect(laneLabel("conditional", "Compare the options. Stop when they agree.")).toBe("Use when: Compare the options. Stop when they agree.");
  expect(laneLabel("conditional", "Compare options (used when choosing).")).toBe("Use when: Compare options (used when choosing).");
  const conditions = Object.values(d078GraphDataForTests().nodes_by_id)
    .map((node) => (node.requirement_scope as { condition?: unknown } | undefined)?.condition)
    .filter((value): value is string => typeof value === "string" && Boolean(value));
  for (const condition of conditions) {
    expect(laneLabel("conditional", condition).replace(/\([^()]*\)/g, "")).not.toMatch(/^Use when: (?:[^.;]*\b(?:when|only if)\b|(?:An|Advanced) optional)/i);
  }
});
