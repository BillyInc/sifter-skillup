/** The Social Sciences pages speak about "your Sociology programme" only to a person whose own programme is Sociology. */
import type { StartingPointProfile } from "@/types/onboarding";

const mockSaves: any[] = [];
let mockStored: Record<string, any> = {};
let mockUser: any;
let mockParams: Record<string, string> = {};
let mockSaveFails = false;
let mockStart: Partial<StartingPointProfile> | null = null;
let mockStartWaits: Promise<void> | undefined;
const mockGetStartingPoint = jest.fn();
const mockOpenDocument = jest.fn();
const mockShare = jest.fn();
jest.mock("react-native/Libraries/Utilities/useWindowDimensions", () => ({ __esModule: true, default: () => ({ width: 1280, height: 900, scale: 1, fontScale: 1 }) }));
jest.mock("expo-router", () => ({ useLocalSearchParams: () => mockParams, useRouter: () => ({ push: jest.fn(), back: jest.fn(), canGoBack: () => false, replace: jest.fn() }), usePathname: () => "/explore", useSegments: () => [] }));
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
    saveGuidancePath: async (body: any) => { if (mockSaveFails) return { status: "error", data: null }; mockSaves.push(body); return { status: "real", data: body }; },
  } };
});
import React from "react";
import { act, fireEvent, render, screen, within } from "@testing-library/react-native";
import { openDetailLines } from "@/lib/testing/openDetailLines";
import { ThemeProvider } from "@/theme";
import { PersistentLearningPlanDockProvider } from "@/components/careerIntelligence/PersistentLearningPlanDock";
import { d078GraphDataForTests, INITIAL_D078_SELECTION, projectD078Route, toggleD078Method } from "@/lib/d078RouteProjection";
import { d078ShareInputForAllRoutesFromSnapshot, d078ShareInputFromSnapshot } from "@/lib/d078Snapshot";
import { ExploreBaseProvider, ADMIN_EXPLORE_BASE } from "@/lib/exploreNav";
import { forReader, hasOwnSociologyProgramme, isSociologyProgramme } from "@/lib/sociologyReader";
import { mergeSavedPath } from "@/lib/testing/guidanceServer";
import { D078AreaRoute, D078MethodAwareJourney, laneLabel, saveD078Selection } from "./D078MethodAwareJourney";

const flush = async () => { for (let i = 0; i < 6; i += 1) await act(async () => { await new Promise((r) => setTimeout(r, 0)); }); };
const press = async (name: string | RegExp) => { openDetailLines(); fireEvent.press(screen.getAllByRole("button", { name })[0]); await flush(); };
const show = async (node: React.ReactElement, adminPages = false) => {
  const page = <PersistentLearningPlanDockProvider>{node}</PersistentLearningPlanDockProvider>;
  render(<ThemeProvider>{adminPages ? <ExploreBaseProvider base={ADMIN_EXPLORE_BASE}>{page}</ExploreBaseProvider> : page}</ThemeProvider>);
  await flush();
  openDetailLines();
};
const field = (context: object = {}, programmeName?: string) => <D078MethodAwareJourney domainKey="D078" programmeName={programmeName} guidanceContext={{ domainId: "D078", ...context }} />;
const savedTitle = () => mockSaves.at(-1).path.learningPlanSnapshot.d078RouteTitle;
const YOURS = /\byour (?:sociology|(?:own )?curriculum|degree)|your programme (?:brings|covers|connects)/i;

beforeEach(() => {
  mockSaves.length = 0; mockStored = {}; mockStart = null; mockStartWaits = undefined; mockParams = {}; mockSaveFails = false;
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
    expect(screen.getAllByText(/^Your Sociology courses are a starting point/).length).toBeGreaterThan(0);
    await press("Select Interviews");
    expect(savedTitle()).toBe("sociology");
    await press("Print / download");
    expect(mockOpenDocument.mock.calls[0][1].download).toBe("sifter-sociology-learning-route.docx");
    expect(screen.getByText("Your Sociology learning-route report was downloaded.")).toBeTruthy();
    await press(/^Share/);
    expect(mockShare.mock.calls[0][1]).toMatch(/^My Sociology learning route/);
  });

  it.each<[string, object, object, string | undefined]>([
    ["on the page", {}, { programmeId: "prog-pol" }, "Political Science"],
    ["on the account", { programme: { id: "prog-pol", name: "Political Science" } }, {}, undefined],
  ])("does not title a route of another programme by it (programme named %s)", async (_where, stored, context, programmeName) => {
    mockStored = stored;
    mockStart = { userType: "student", programmeName: "Sociology" };
    await show(field(context, programmeName));
    await press("Select Interviews");
    expect(savedTitle()).toBe("social_sciences");
    // The plan is not called after Sociology, so nothing made from it is either.
    await press(/^Share/);
    await press("Print / download");
    expect(mockOpenDocument.mock.calls[0][1].download).toBe("sifter-social-sciences-learning-route.docx");
    expect(screen.getByText("Your Social Sciences learning-route report was downloaded.")).toBeTruthy();
    await press(/^Share/);
    expect(mockShare.mock.calls.map((call) => call[1].split("\n")[0])).toEqual(Array(2).fill(`My Social Sciences learning route${programmeName ? " from Political Science" : ""}`));
    expect(mockSaves).toHaveLength(1);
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
    ["a person guiding someone who is not named yet", { start: sociology, context: { guidanceTarget: "student" } }],
  ])("gets neutral wording: %s", async (_who, { user, start, context, adminPages }) => {
    mockUser = { ...mockUser, ...user };
    mockStart = start as StartingPointProfile;
    // Even when the page was opened from the Sociology programme.
    await show(field({ programmeId: "prog-soc", ...context }, "Sociology"), adminPages);
    expect(screen.getByText("How studies connect to this field")).toBeTruthy();
    expect(screen.getByText(/^A Sociology programme is one starting point/)).toBeTruthy();
    expect(screen.getAllByText(/^Sociology courses are a starting point/).length).toBeGreaterThan(0);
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

describe("a choice made before the reader is known", () => {
  const learner = async () => {
    let answer = () => {};
    mockStart = { userType: "student", programmeName: "Sociology" };
    mockStartWaits = new Promise((resolve) => { answer = resolve; });
    return async () => { answer(); await flush(); };
  };
  const current = () => mockSaves.at(-1).path.learningPlanSnapshot;

  it("gets the right title when the route is printed, and only then", async () => {
    const answer = await learner();
    await show(field());
    await press("Select Interviews");
    const guessed = current();
    expect(guessed.d078RouteTitle).toBe("social_sciences");
    await press("Print / download");
    expect(mockSaves).toHaveLength(1);
    await answer();
    await press("Print / download");
    expect(mockSaves).toHaveLength(2);
    const { snapshotId, createdAt, updatedAt, keptAs, d078RouteTitle, ...route } = current();
    expect(d078RouteTitle).toBe("sociology");
    expect(guessed).toMatchObject(route);
    expect(mockSaves.at(-1).continuesSnapshotIds).toContain(guessed.snapshotId);
    expect(mockSaves.at(-1).path.learningPlanSnapshots).toBeUndefined();
    expect(mockOpenDocument.mock.calls.map(([path, { download }]) => [path, download])).toEqual([
      ["/api/student/report.docx", "sifter-social-sciences-learning-route.docx"],
      ["/api/student/report.docx", "sifter-sociology-learning-route.docx"],
    ]);
    await press("Print / download");
    expect(mockSaves).toHaveLength(2);
    await press(/^Share/);
    expect(mockShare.mock.calls[0][1]).toMatch(/^My Sociology learning route/);
    // The next choice goes on from the corrected one.
    await press("Add Jupyter to your learning");
    expect(mockSaves.at(-1).continuesSnapshotIds).toContain(snapshotId);
  });

  it("the rest of the saved path stays as it was when the title is corrected", async () => {
    const answer = await learner();
    await show(field());
    await press("Select Interviews");
    const rest = {
      programme: { id: "p-soc", name: "Sociology" }, university: { id: "u-1", name: "Test University" },
      domains: [{ id: "D078", name: "Social Sciences" }, { id: "D001", name: "Software" }],
      notes: "Ask about the second year",
    };
    mockSaves.at(-1).path = { ...mockSaves.at(-1).path, ...rest };
    await answer();
    await press("Print / download");
    const { learningPlanSnapshot, ...path } = mockSaves.at(-1).path;
    expect(learningPlanSnapshot.d078RouteTitle).toBe("sociology");
    expect(path).toMatchObject(rest);
  });

  it("the corrected route is still the one of this page after another page saved its own", async () => {
    const answer = await learner();
    await show(field());
    await press("Select Interviews");
    await answer();
    await press("Print / download");
    const corrected = current();
    const other = Object.fromEntries(Object.keys(corrected.d078SelectionsByRoute).map((key) => [key, toggleD078Method(INITIAL_D078_SELECTION, "domain-item:d078-document-analysis")]));
    mockSaves.push({ path: { learningPlanSnapshot: { ...corrected, snapshotId: "other", d078SelectionsByRoute: other }, automaticLearningPlanSnapshots: [corrected] } });
    await press("Print / download");
    expect(mockOpenDocument.mock.calls[1]).toEqual([`/api/student/report.docx?snapshot_id=${corrected.snapshotId}`, expect.objectContaining({ download: "sifter-sociology-learning-route.docx" })]);
  });

  it("still prints when the title cannot be corrected", async () => {
    const answer = await learner();
    await show(field());
    await press("Select Interviews");
    await answer();
    mockSaveFails = true;
    await press("Print / download");
    expect(mockOpenDocument.mock.calls[0][1].download).toBe("sifter-social-sciences-learning-route.docx");
  });

  it("gets the right title at the next save", async () => {
    const answer = await learner();
    await show(field());
    await press("Select Interviews");
    await answer();
    await press("Add Jupyter to your learning");
    expect(savedTitle()).toBe("sociology");
  });

  it("gets it also when the next save has the same choices", async () => {
    const [route, options] = [toggleD078Method(INITIAL_D078_SELECTION, "domain-item:d078-interviews"), { routeIds: [] as string[] }];
    await saveD078Selection(route, { domainId: "D078" }, undefined, undefined, "u1", options);
    expect(savedTitle()).toBe("social_sciences");
    await saveD078Selection(route, { domainId: "D078" }, undefined, undefined, "u1", options);
    expect(mockSaves).toHaveLength(1);
    expect(await saveD078Selection(route, { domainId: "D078" }, undefined, undefined, "u1", { ...options, sociologyReader: true })).toMatchObject({ title: "sociology" });
    expect(savedTitle()).toBe("sociology");
    // Not known again, as on the next page: no reason to take the title away.
    await saveD078Selection(INITIAL_D078_SELECTION, { domainId: "D078" }, undefined, undefined, "u1", options);
    expect(mockSaves).toHaveLength(3);
    expect(savedTitle()).toBe("sociology");
    // Known, and not a Sociology student.
    await saveD078Selection(route, { domainId: "D078" }, undefined, undefined, "u1", { ...options, sociologyReader: false });
    expect(savedTitle()).toBe("social_sciences");
  });

  it("a version in My World keeps the title it was saved with when it is printed", async () => {
    const answer = await learner();
    await show(field());
    await press("Select Interviews");
    fireEvent.press(within(screen.getByTestId("guided-learning-tray")).getAllByRole("button", { name: "Save" }).at(-1)!);
    await flush();
    const saves = mockSaves.length;
    await answer();
    await press("Print / download");
    expect(mockSaves).toHaveLength(saves);
    expect(mockOpenDocument.mock.calls[0][1].download).toBe("sifter-social-sciences-learning-route.docx");
  });
});

it.each([[{ userType: "student", programmeName: "Sociology" }, "Sociology"], [{ userType: "student", programmeName: "Law" }, "Social Sciences"]])("a card names the route it is in for its reader: %j", async (start, name) => {
  mockStart = start as StartingPointProfile;
  await show(field());
  await press("Select Interviews");
  await press(/^See more about Evidence synthesis/);
  const said = screen.getAllByText(/^In your .+ route$/).map((node) => node.props.children as string);
  expect(new Set(said)).toEqual(new Set([`In your ${name} route`]));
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
  it.each([
    ["an older plan", undefined, { userType: "student", programmeName: "Law" }, "Sociology"],
    ["a neutral plan", "social_sciences", { userType: "student", programmeName: "Law" }, "Social Sciences"],
    ["a plan titled by Sociology", "sociology", { userType: "student", programmeName: "Law" }, "Sociology"],
  ])("%s is shared and printed by its own title, whoever reads it", async (_name, title, start, name) => {
    mockStored = { learningPlanSnapshot: { ...snapshot(title), stacks: [] } };
    mockStart = start as StartingPointProfile;
    // Once as the page finds it, and once from an address that has the choices and only the id of the route.
    for (const params of [{}, { snapshot_id: "s1" }] as Record<string, string>[]) {
      mockParams = params;
      mockShare.mockClear(); mockOpenDocument.mockClear();
      const selection = toggleD078Method(INITIAL_D078_SELECTION, "domain-item:d078-interviews");
      await show("snapshot_id" in params ? <D078MethodAwareJourney domainKey="D078" guidanceContext={{ domainId: "D078" }} initialSelection={selection} /> : field());
      await press(/^Share/);
      expect(mockShare.mock.calls[0][1]).toMatch(new RegExp(`^My ${name} learning route`));
      await press("Print / download");
      expect(mockOpenDocument.mock.calls[0][1].download).toBe(`sifter-${name === "Sociology" ? "sociology" : "social-sciences"}-learning-route.docx`);
      expect(screen.getByText(`Your ${name} learning-route report was downloaded.`)).toBeTruthy();
      expect(mockSaves).toHaveLength(0);
      screen.unmount();
    }
  });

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

  it("a choice that could not be saved is shared by the title its save will give it", async () => {
    mockStored = { learningPlanSnapshot: { ...snapshot(), stacks: [] } };
    mockStart = { userType: "student", programmeName: "Political Science" };
    mockSaveFails = true;
    await show(field());
    await press("Add Jupyter to your learning");
    await press(/^Share/);
    expect(mockShare.mock.calls[0][1]).toMatch(/^My Social Sciences learning route/);
  });

  it("does not save an older plan again only to give it a title", async () => {
    mockStored = { learningPlanSnapshot: { ...snapshot(), d078RouteStackIds: ["d078-route-1"], d078ActiveStackId: "d078-route-1", stacks: [] } };
    const route = mockStored.learningPlanSnapshot.d078SelectionsByRoute["programme-not-selected::D078"];
    expect(await saveD078Selection(route, { domainId: "D078" }, undefined, undefined, "u1", { sociologyReader: false })).toMatchObject({ snapshotId: "s1", title: "sociology" });
    expect(mockSaves).toHaveLength(0);
  });

  it("names a report by the route it prints, also when another page has saved a newer one", async () => {
    mockStored = { learningPlanSnapshot: { ...snapshot("sociology"), stacks: [] } };
    await show(field());
    mockStored = { learningPlanSnapshot: { ...snapshot("social_sciences"), snapshotId: "s2", stacks: [], d078SelectionsByRoute: { "programme-not-selected::D078": toggleD078Method(INITIAL_D078_SELECTION, "domain-item:d078-document-analysis") } } };
    await press("Print / download");
    expect(mockOpenDocument.mock.calls[0]).toEqual(["/api/student/report.docx", expect.objectContaining({ download: "sifter-social-sciences-learning-route.docx" })]);
    expect(screen.getByText(/^Your Social Sciences learning-route report was downloaded\. It has the newest saved route/)).toBeTruthy();
    // The page still shows its own route.
    await press(/^Share/);
    expect(mockShare.mock.calls[0][1]).toMatch(/^My Sociology learning route/);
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
