/**
 * SS1 and SS2 learners look at universities without saving any. The button on a
 * university's page is how they put one in their plan, and until it is stored
 * nothing on the page may say that the plan has it.
 */
import { guidanceRow } from "@/lib/testing/guidanceServer";

let mockRow = guidanceRow();
let mockParams: Record<string, string> = {};
let mockUser: any = { id: "u1", auth_provider: "email" };
let mockBase = "/explore";
let mockOutcomes: ("ok" | "failed" | "pending" | "locked")[] = [];
/** The plan could not be read yet, except by a save. */
let mockUnread = false;
/** Every read fails, except by a save. */
let mockReadFails = false;
/** What a save gets instead of the plan. */
let mockSaveRead: any = null;
let mockHold: (() => void)[] | null = null;
let mockCanGoBack = true;
let mockJsOn = true;
const mockOpen = jest.fn();
const mockOpenField = jest.fn();
const mockBack = jest.fn();
const mockEvent = jest.fn();
jest.mock("@/components/careerIntelligence/SaveButton", () => jest.requireActual("@/components/careerIntelligence/planSaveDouble"));
jest.mock("expo-router", () => ({
  useFocusEffect: (run: () => void) => jest.requireActual("react").useEffect(run, [run]),
  useLocalSearchParams: () => mockParams,
  usePathname: () => "/explore/programme/jamb-1",
  useRouter: () => ({ push: jest.fn(), replace: jest.fn(), back: mockBack, canGoBack: () => mockCanGoBack }),
}));
jest.mock("expo-secure-store", () => require("@/lib/testing/staleTabHarness").secureStoreMock);
jest.mock("@/lib/deviceId", () => ({ getOrCreateDeviceId: jest.fn().mockResolvedValue("device-1") }));
jest.mock("@/lib/config", () => ({ API_BASE: "https://example.invalid" }));
jest.mock("@react-native-async-storage/async-storage", () => ({ __esModule: true, default: { getItem: async () => null, setItem: async () => undefined, removeItem: async () => undefined } }));
jest.mock("@/lib/featureFlags", () => ({ featureFlags: { get jsUserTypes() { return mockJsOn; } } }));
jest.mock("@/lib/learningInterest", () => ({ ...jest.requireActual("@/lib/learningInterest"), recordLearningInterest: (...a: unknown[]) => mockEvent(...a) }));
jest.mock("@/hooks/useAuth", () => ({ useAuth: () => ({ user: mockUser }) }));
jest.mock("@/lib/startingPoint", () => ({ getStartingPoint: async () => null }));
jest.mock("@/lib/exploreNav", () => ({
  ADMIN_EXPLORE_BASE: "/(admin)/workspace-explore",
  useExploreNav: () => ({ base: mockBase, domain: mockOpenField, programme: mockOpen }),
}));
const mockFocus = jest.fn();
jest.mock("@/screens/myworld/planUi", () => ({ ...jest.requireActual("@/screens/myworld/planUi"), focusOn: (node: unknown) => mockFocus(Boolean(node)) }));
jest.mock("@expo/vector-icons", () => ({ Feather: () => null }));
jest.mock("@/lib/provisioningData", () => ({
  provisioningData: {
    getGuidancePath: async () => { if (mockReadFails) throw new Error("no"); return mockRow.read(); },
    saveGuidancePath: async () => { throw new (jest.requireActual("@/lib/errors").ApiError)("no", 403); },
  },
}));
jest.mock("@/lib/careerData", () => {
  const actual = jest.requireActual("@/lib/careerData");
  const real = (data: unknown) => ({ status: "real", data, meta: {} });
  const school = (schoolId: string, name: string) => ({ schoolId, officialName: name, schoolName: name, jambName: "Sociology", studentName: "Sociology" });
  return {
    ...actual,
    careerData: {
      ...actual.careerData,
      getGuidancePath: async (options?: { fresh?: boolean }) => (mockSaveRead && options?.fresh ? mockSaveRead : mockReadFails && !options?.fresh ? { status: "error", data: null } : mockUnread && !options?.fresh ? new Promise(() => undefined) : real(mockRow.read())),
      saveGuidancePath: async ({ path, ...save }: { path: Record<string, any> }) => {
        if (mockHold) await new Promise<void>((go) => mockHold!.push(go));
        const outcome = mockOutcomes.shift() ?? "ok";
        if (outcome === "failed") return { status: "error", data: null, meta: { notice: "The server did not answer." } };
        if (outcome === "locked") return { status: "locked", data: null, meta: { notice: "Sign in again to save this." } };
        if (outcome === "pending") return { status: "pending", data: { path }, meta: { notice: jest.requireActual("@/lib/heldOnDevice").HELD_ON_DEVICE } };
        return mockRow.save(path, save) ? real(mockRow.read()) : { status: "error", data: null, outOfDate: true };
      },
      getSavedItems: async () => real([]),
      getJambProgramme: async () => real({ jambName: "Sociology", studentName: "Sociology", requirements: null }),
      getJambProgrammeDomains: async () => real({ domains: [{ domainId: "D1", domainName: "A field", rank: 1, matchType: "direct", courseAnchors: [] }] }),
      getJambProgrammeSchools: async () => real([school("sch-1", "Test University"), school("sch-2", "Second University")]),
      getSchoolProgrammes: async (id: string) => real([{ schoolId: id }]),
    },
  };
});

import React from "react";
import { act, fireEvent, render, screen } from "@testing-library/react-native";
import { ThemeProvider } from "@/theme";
import { GuidanceReportButton } from "@/components/careerIntelligence/GuidanceReportButton";
import { PersistentLearningPlanDockProvider } from "@/components/careerIntelligence/PersistentLearningPlanDock";
import { HELD_ON_DEVICE } from "@/lib/heldOnDevice";
import { cancelPendingOnboardingDraft } from "@/lib/onboardingDraft";
import { jwt, resetHarness } from "@/lib/testing/staleTabHarness";
import ProgrammeDetailRefinedScreen from "./ProgrammeDetailRefinedScreen";

const flush = async () => { for (let i = 0; i < 8; i += 1) await act(async () => { await new Promise((r) => setTimeout(r, 0)); }); };
const page = (schoolId?: string, studentId?: string) => <ThemeProvider><PersistentLearningPlanDockProvider><ProgrammeDetailRefinedScreen programmeId="jamb-1" jambProgrammeId="jamb-1" initialSchoolId={schoolId} guidanceStudentId={studentId} /></PersistentLearningPlanDockProvider></ThemeProvider>;
const show = async (schoolId?: string, studentId?: string) => {
  mockParams = { ...mockParams, resume: schoolId ? "university_context" : "university_offerings" };
  render(page(schoolId, studentId));
  await flush();
};
const press = async (target: Parameters<typeof fireEvent.press>[0]) => { fireEvent.press(target); await flush(); };
const choose = () => screen.queryByRole("button", { name: "Choose this university: Test University" });
/** Plain answers, so that a failure prints a line and not the whole page. */
const offered = () => Boolean(choose());
const tick = () => screen.getByRole("checkbox", { name: "Save Sociology" });
const inPlan = () => Boolean(screen.queryByText("Test University is in your learning plan, with Sociology."));
const tray = () => screen.UNSAFE_root.findAll((node: any) => typeof node.type === "function" && Boolean(node.props.d078Route)).map((node: any) => node.props.d078Route)[0];
const events = () => mockEvent.mock.calls.map(([, action, type, id]) => `${action} ${type} ${id}`);
const OPENING = /^Opening this page does not save this university\./;
const notSavedLine = () => Boolean(screen.queryByText(OPENING));
const plan = (school?: string, name = "Second University") => guidanceRow({
  programme: { id: "jamb-1", name: "Sociology" }, ...(school ? { university: { id: school, name } } : {}),
});

beforeEach(() => {
  mockParams = { user_type: "senior_secondary", class_name: "ss2" };
  mockRow = guidanceRow({});
  mockUser = { id: "u1", auth_provider: "email" };
  mockBase = "/explore";
  mockOutcomes = [];
  mockHold = null;
  mockUnread = false;
  mockReadFails = false;
  mockSaveRead = null;
  mockCanGoBack = true;
  mockJsOn = true;
  [mockOpen, mockOpenField, mockFocus, mockBack, mockEvent].forEach((mock) => mock.mockClear());
  cancelPendingOnboardingDraft();
  resetHarness(jwt("u1"));
});

describe.each(["ss1", "ss2", ""])("a senior secondary learner (%s)", (className) => {
  beforeEach(() => { mockParams = { user_type: "senior_secondary", ...(className ? { class_name: className } : {}) }; });

  it("opens a university without saving it, on its own page, and the list stays the list", async () => {
    await show();
    expect(screen.getByText(/Opening it does not save it: to add it to your learning plan, press “Choose this university” on its page/)).toBeTruthy();
    await press(screen.getAllByText("See this university's requirements")[0]);
    expect(mockOpen.mock.calls[0][2]).toMatchObject({ schoolId: "sch-1", resumeStage: "university_context", openedFrom: "university_list" });
    expect(screen.getByText("Explore universities with this programme (2)")).toBeTruthy();
    expect(mockRow.writes).toBe(0);
  });

  it("chooses it there, with its programme", async () => {
    await show("sch-1");
    expect(screen.getByText(OPENING)).toBeTruthy();
    expect([inPlan(), tray().institutionContextLabel]).toEqual([false, undefined]);
    await press(choose()!);
    expect(mockRow.stored.programme).toMatchObject({ id: "jamb-1", name: "Sociology" });
    expect(mockRow.stored.university).toMatchObject({ id: "sch-1", name: "Test University" });
    expect(inPlan()).toBe(true);
    expect(screen.getByText(/^To change it, open another university and choose that one\. To take it out, remove Sociology/)).toBeTruthy();
    expect([offered(), notSavedLine(), tray().institutionContextLabel, tray().programmeSelected]).toEqual([false, false, "Institution: Test University", true]);
    expect(events()).toEqual(["selection_added institution sch-1"]);
    expect(mockOpen).not.toHaveBeenCalled();
    // Said once, and the keyboard goes on from there.
    expect(screen.getAllByText(/Test University is/)).toHaveLength(1);
    expect(mockFocus.mock.calls).toEqual([[true]]);
  });
});

it("says that it is saving, and a second press sends nothing more", async () => {
  mockHold = [];
  await show("sch-1");
  await press(choose()!);
  const saving = screen.getByRole("button", { name: "Saving Test University…" });
  expect([inPlan(), tray().institutionContextLabel]).toEqual([false, undefined]);
  expect(screen.queryByText(/press “Choose this university”/)).toBeNull();
  await press(saving);
  expect(mockHold).toHaveLength(1);
  mockHold.shift()!();
  await flush();
  expect(inPlan()).toBe(true);
});

it("a choice that was not saved says so once, and can be tried again", async () => {
  mockOutcomes = ["failed"];
  await show("sch-1");
  await press(choose()!);
  expect(screen.getByText("This university is not saved yet. Something went wrong while saving it. Try again.")).toBeTruthy();
  // The server answered, so it was not the connection.
  expect(screen.queryByText(/Check your connection/)).toBeNull();
  expect(Boolean(screen.queryByText("Your last choice is not saved yet."))).toBe(false);
  expect([inPlan(), tray().institutionContextLabel, events().length]).toEqual([false, undefined, 0]);
  await press(screen.getByRole("button", { name: "Try again to choose this university: Test University" }));
  expect(inPlan()).toBe(true);
  expect(mockRow.stored.university.id).toBe("sch-1");
  expect(events()).toEqual(["selection_added institution sch-1"]);
});

it("a refused save does not blame the connection", async () => {
  mockOutcomes = ["locked"];
  await show("sch-1");
  await press(choose()!);
  expect(screen.getByText("This university is not saved yet. Sign in again to save this.")).toBeTruthy();
  expect(screen.queryByText(/Check your connection/)).toBeNull();
});

it("without a connection and without a copy of the plan it says so, and that nothing is saved", async () => {
  const read = (noConnection: boolean) => ({ status: "error", data: null, meta: { notice: "Nothing was saved.", noConnection } });
  mockReadFails = true;
  mockSaveRead = read(true);
  await show("sch-1");
  await press(choose()!);
  expect(screen.getByText("This university is not saved yet. There is no connection to LevelUp, so nothing has been saved. Check your internet connection and try again.")).toBeTruthy();
  expect(screen.queryByText(/Something went wrong/)).toBeNull();
  expect([inPlan(), mockRow.writes]).toEqual([false, 0]);
  // The server answers now, but not with the plan.
  mockSaveRead = read(false);
  const again = () => screen.getByRole("button", { name: "Try again to choose this university: Test University" });
  await press(again());
  expect(screen.getByText("This university is not saved yet. Something went wrong while saving it. Try again.")).toBeTruthy();
  mockReadFails = false;
  mockSaveRead = null;
  await press(again());
  expect([inPlan(), mockRow.writes]).toEqual([true, 1]);
});

it("staff: a role page opened from here says what this student's plan has, and not for another student", async () => {
  mockUser = { id: "staff-1", auth_provider: "email" };
  resetHarness(jwt("staff-1"));
  mockBase = "/(admin)/workspace-explore";
  mockParams = { user_type: "senior_secondary", class_name: "ss1", guidance_student_id: "s1", guidance_target: "authorised_student" };
  mockRow = guidanceRow({ programme: { id: "jamb-1", name: "Sociology" }, roles: [{ id: "r1", name: "Teacher" }] });
  await show("sch-1", "s1");
  screen.unmount();
  mockReadFails = true;
  const role = (studentId?: string) => <ThemeProvider><GuidanceReportButton selection={{ kind: "roles", id: "r1", name: "Teacher" }} targetStudentId={studentId} /></ThemeProvider>;
  for (const [studentId, chosen] of [["s1", true], ["s2", false], [undefined, false]] as const) {
    render(role(studentId));
    await flush();
    expect([studentId, Boolean(screen.queryByText(studentId ? "Selected" : "Saved"))]).toEqual([studentId, chosen]);
    screen.unmount();
  }
});

describe("pressed before the plan is known", () => {
  const ECONOMICS = { programme: { id: "eco", name: "Economics" }, university: { id: "sch-2", name: "Second University" }, domains: [{ id: "D1", name: "Education" }], roles: [{ id: "r1", name: "Teacher" }, { id: "r2", name: "Tutor" }] };
  beforeEach(() => { mockUnread = true; });

  it("asks first when it would replace another programme, and names what goes with it", async () => {
    mockRow = guidanceRow(ECONOMICS);
    await show("sch-1");
    await press(choose()!);
    expect([mockRow.writes, events()]).toEqual([0, []]);
    expect(screen.getByText("Not saved yet. Your learning plan is for Economics now, and Sociology takes its place. The university, field and jobs you chose with Economics will be removed too. If you want that, press “Choose this university” again.")).toBeTruthy();
    await press(choose()!);
    expect([mockRow.stored.programme.name, mockRow.stored.university.id, mockRow.stored.domains, inPlan()]).toEqual(["Sociology", "sch-1", undefined, true]);
  });

  it("asks first when it would replace another university", async () => {
    mockRow = plan("sch-2");
    await show("sch-1");
    await press(choose()!);
    expect(mockRow.writes).toBe(0);
    expect(screen.getByText(/^Not saved yet\. Your learning plan has Second University now/)).toBeTruthy();
    await press(choose()!);
    expect(mockRow.stored.university.id).toBe("sch-1");
  });

  it("saves at once when nothing is replaced", async () => {
    await show("sch-1");
    await press(choose()!);
    expect([mockRow.writes, inPlan()]).toEqual([1, true]);
  });
});

it("a role page opened from here says what this page's tray says, also when the plan cannot be read there", async () => {
  mockRow = guidanceRow({ programme: { id: "jamb-1", name: "Sociology" }, roles: [{ id: "r1", name: "Teacher" }] });
  await show("sch-1");
  await press(choose()!);
  mockReadFails = true;
  render(<ThemeProvider><GuidanceReportButton selection={{ kind: "roles", id: "r1", name: "Teacher" }} /></ThemeProvider>);
  await flush();
  expect(screen.getByRole("checkbox", { name: "Save Teacher" }).props.accessibilityState.checked).toBe(true);
});

it("a plan that has only a field is not called empty, and not said to have this programme", async () => {
  mockRow = guidanceRow({ domains: [{ id: "D1", name: "Education" }] });
  await show("sch-1");
  const label = screen.UNSAFE_root.findAll((node: any) => typeof node.type === "function" && Boolean(node.props.d078Route)).map((node: any) => node.props.emptyLabel)[0];
  expect(label).toBe("Sociology is not in your learning plan.");
});

it("the comparison of one account is not there for the next one on the same page", async () => {
  await show();
  await press(screen.getAllByText("Add to comparison")[0]);
  expect(screen.getAllByText("Selected for comparison")).toHaveLength(1);
  mockUser = { id: "u2", auth_provider: "email" };
  resetHarness(jwt("u2"));
  screen.rerender(page());
  await flush();
  expect(screen.queryAllByText("Selected for comparison")).toHaveLength(0);
});

it("the page's own Try again is still there for the programme", async () => {
  mockOutcomes = ["failed"];
  await show("sch-1");
  await press(tick());
  expect(screen.getByText("Your last choice is not saved yet.")).toBeTruthy();
  expect(offered()).toBe(true);
});

it("a choice that waits on this device says that, and does not claim the account has it", async () => {
  mockOutcomes = ["pending"];
  await show("sch-1");
  await press(choose()!);
  expect(screen.getByText(`You chose Test University for Sociology. ${HELD_ON_DEVICE}`)).toBeTruthy();
  expect([inPlan(), offered()]).toEqual([false, false]);
});

describe("ticking the programme on a university's page", () => {
  it("adds the programme only, and unticking it removes no university that was never there", async () => {
    await show("sch-1");
    await press(tick());
    expect(mockRow.stored.programme.name).toBe("Sociology");
    expect(mockRow.stored.university?.id).toBeUndefined();
    expect([inPlan(), tray().institutionContextLabel]).toEqual([false, undefined]);
    await press(tick());
    expect(events()).toEqual(["selection_added programme jamb-1", "selection_removed programme jamb-1"]);
  });

  it("takes a chosen university out with it, and says so to nobody twice", async () => {
    mockRow = plan("sch-1", "Test University");
    await show("sch-1");
    expect(inPlan()).toBe(true);
    await press(tick());
    expect(mockRow.stored.university).toBeUndefined();
    expect(offered()).toBe(true);
    expect(events()).toEqual(["selection_removed institution sch-1", "selection_removed programme jamb-1"]);
  });
});

it("names what the choice takes the place of, and records that change", async () => {
  mockRow = plan("sch-2");
  await show("sch-1");
  expect(screen.getByText(/Your learning plan has Second University now, and this one takes its place\.$/)).toBeTruthy();
  await press(choose()!);
  expect(mockRow.stored.university.id).toBe("sch-1");
  expect(events()).toEqual(["selection_removed institution sch-2", "selection_added institution sch-1"]);
  screen.unmount();
  mockRow = guidanceRow({ programme: { id: "eco", name: "Economics" }, university: { id: "sch-2", name: "Second University" } });
  mockEvent.mockClear();
  await show("sch-1");
  expect(screen.getByText(/Your learning plan is for Economics now, and Sociology takes its place\. The university you chose with Economics will be removed too\.$/)).toBeTruthy();
  await press(choose()!);
  expect(events()).toEqual(["selection_added institution sch-1"]);
});

it("the list marks the university that the plan has", async () => {
  mockRow = plan("sch-2");
  await show();
  expect(screen.getAllByText("In your learning plan")).toHaveLength(1);
  expect(screen.getAllByText("See this university's requirements")).toHaveLength(1);
});

describe("who is not offered it", () => {
  it.each([["js1", true], ["js2", true], ["js3", true], ["js1", false], ["js3", false]])("%s, with the JS setting on: %s", async (type, on) => {
    mockJsOn = on;
    mockParams = { user_type: type };
    await show("sch-1");
    expect([offered(), notSavedLine()]).toEqual([false, true]);
  });

  it("a guest", async () => {
    mockUser = { id: "g1", auth_provider: "guest" };
    await show("sch-1");
    expect([offered(), inPlan()]).toEqual([false, false]);
  });

  it("an SS3 learner, whose university is saved by opening it", async () => {
    mockParams = { user_type: "ss3_secondary" };
    await show("sch-1");
    expect([offered(), notSavedLine()]).toEqual([false, false]);
    screen.unmount();
    await show();
    await press(screen.getAllByText("See this university's requirements")[0]);
    expect(mockRow.stored.university.id).toBe("sch-1");
    // Back shows the list, and not this university a second time.
    expect(screen.getByText("Explore universities with this programme (2)".replace("Explore universities", "Universities"))).toBeTruthy();
  });

  it("a read-only page, staff looking around, and a session that saves nothing", async () => {
    mockParams = { user_type: "senior_secondary", class_name: "ss1", view_only: "1" };
    await show("sch-1");
    expect([offered(), notSavedLine()]).toEqual([false, true]);
    screen.unmount();
    mockBase = "/(admin)/workspace-explore";
    mockParams = { user_type: "senior_secondary", class_name: "ss1" };
    await show("sch-1");
    expect([offered(), notSavedLine()]).toEqual([false, true]);
    screen.unmount();
    mockParams = { user_type: "senior_secondary", class_name: "ss1", guidance_target: "provider_session" };
    await show("sch-1");
    expect([offered(), notSavedLine()]).toEqual([false, true]);
  });

  it("staff guiding a student, whose choice is saved by opening it as before", async () => {
    mockBase = "/(admin)/workspace-explore";
    mockParams = { user_type: "senior_secondary", class_name: "ss1", guidance_student_id: "s1" };
    await show("sch-1", "s1");
    expect([offered(), notSavedLine()]).toEqual([false, false]);
  });
});

it("a field opened from a university's page gets that university only when the plan has it", async () => {
  await show("sch-1");
  const field = () => screen.getAllByRole("button", { name: /A field/ })[0];
  await press(field());
  expect(mockOpenField.mock.calls[0][2].schoolId).toBeUndefined();
  await press(choose()!);
  await press(field());
  expect(mockOpenField.mock.calls[1][2].schoolId).toBe("sch-1");
});

describe("learning interest of other learners", () => {
  beforeEach(() => { mockParams = { user_type: "jamb" }; });
  it("opening the university that the plan has already is no change", async () => {
    mockRow = plan("sch-1", "Test University");
    await show();
    await press(screen.getAllByText(/^(Selected|See this university's requirements)$/)[0]);
    expect([mockOpen.mock.calls.length, events()]).toEqual([1, []]);
  });
  it("a guest who takes the programme off removes no university", async () => {
    mockUser = { id: "g1", auth_provider: "guest" };
    await show("sch-1");
    await press(tick());
    await press(tick());
    expect(events().filter((event) => event.includes("institution"))).toEqual([]);
  });
});

describe("Back on a university's page", () => {
  const goBack = () => press(screen.getByText("Back to universities"));
  it("returns to the list that opened it", async () => {
    mockParams = { ...mockParams, opened_from: "university_list" };
    await show("sch-1");
    await goBack();
    expect(mockBack).toHaveBeenCalledTimes(1);
    expect(mockOpen).not.toHaveBeenCalled();
  });
  it.each([["opened from somewhere else", true, {}], ["with nothing behind it", false, { opened_from: "university_list" }]])("%s, it opens the list in its place", async (_name, canGoBack, from) => {
    mockCanGoBack = canGoBack;
    mockParams = { ...mockParams, ...from };
    await show("sch-1");
    await goBack();
    expect(mockBack).not.toHaveBeenCalled();
    expect(mockOpen.mock.calls[0][2]).toMatchObject({ resumeStage: "university_offerings", schoolId: undefined, replaceHistory: true });
  });
});

it("a university picked for comparison is picked on the list and on its own page, and is never shown as in the plan", async () => {
  mockRow = plan();
  mockParams = { ...mockParams, resume: "university_offerings" };
  const both = (withPage: boolean) => <ThemeProvider>
    <ProgrammeDetailRefinedScreen programmeId="jamb-1" jambProgrammeId="jamb-1" />
    {withPage ? <ProgrammeDetailRefinedScreen programmeId="jamb-1" jambProgrammeId="jamb-1" initialSchoolId="sch-1" /> : null}
  </ThemeProvider>;
  const view = render(both(false));
  await flush();
  await press(screen.getAllByText("Add to comparison")[0]);
  expect(screen.getAllByText("Selected for comparison")).toHaveLength(1);
  expect(tray()).toMatchObject({ institutionContextLabel: undefined, comparisonLabel: "Only for comparison, not in your plan: Test University" });
  mockParams = { ...mockParams, resume: "university_context" };
  view.rerender(both(true));
  await flush();
  // The page that opens has it, and taking it away there takes it away everywhere.
  await press(screen.getAllByText("Selected for comparison").at(-1)!);
  expect(screen.queryAllByText("Selected for comparison")).toHaveLength(0);
  await press(screen.getByText("Select for comparison"));
  expect(screen.getAllByText("Selected for comparison").length).toBeGreaterThan(0);
  // Once it is in the plan, the tray names it there only.
  await press(choose()!);
  const trays = screen.UNSAFE_root.findAll((node: any) => typeof node.type === "function" && Boolean(node.props.d078Route)).map((node: any) => node.props.d078Route);
  expect(trays.filter((route: any) => route.institutionContextLabel).map((route: any) => route.comparisonLabel)).toEqual(expect.arrayContaining([undefined]));
  expect(trays.some((route: any) => route.institutionContextLabel && route.comparisonLabel)).toBe(false);
  // Closed, it starts empty again.
  view.unmount();
  await flush();
  mockParams = { ...mockParams, resume: "university_offerings" };
  await show();
  expect(screen.queryAllByText("Selected for comparison")).toHaveLength(0);
});

describe("the tray of a programme's page", () => {
  const rows = () => tray().planRows.map((row: any) => `${row.label}: ${row.value}`);
  const FULL = { domains: [{ id: "D1", name: "Education" }], subgroups: [{ id: "a1", name: "Teaching" }], roles: [{ id: "r1", name: "Teacher" }] };

  it("names what the stored plan has, once each, also when a student is guided", async () => {
    mockRow = guidanceRow({ programme: { id: "jamb-1", name: "Sociology" }, university: { id: "sch-1", name: "Test University" }, ...FULL });
    await show("sch-1");
    expect([tray().institutionContextLabel, rows()]).toEqual(["Institution: Test University", ["Field: Education", "Specialisation: Teaching", "Job: Teacher"]]);
    screen.unmount();
    // On the page of another university, the plan's own is still named.
    await show("sch-2");
    expect([tray().institutionContextLabel, rows()[0]]).toEqual([undefined, "University: Test University"]);
    screen.unmount();
    mockParams = { user_type: "senior_secondary", class_name: "ss1", guidance_student_id: "s1", guidance_target: "authorised_student" };
    await show("sch-1", "s1");
    expect(rows()).toEqual(["Field: Education", "Specialisation: Teaching", "Job: Teacher"]);
  });

  it("has none of them for a programme that is not in the plan, and says so instead of calling the plan empty", async () => {
    mockRow = guidanceRow({ programme: { id: "eco", name: "Economics" }, ...FULL });
    await show("sch-1");
    const empty = () => screen.UNSAFE_root.findAll((node: any) => typeof node.type === "function" && Boolean(node.props.d078Route)).map((node: any) => node.props.emptyLabel)[0];
    expect([rows(), empty()]).toEqual([[], "Sociology is not in your learning plan."]);
    screen.unmount();
    mockRow = guidanceRow({});
    await show("sch-1");
    expect(empty()).toBeUndefined();
  });
});

it.each([["my_world", true, "Back to My World"], ["my_world", false, "Back to programme preview"], ["", true, "Back to programme preview"]])("the list's Back names where it goes (%s, page behind it: %s)", async (from, behind, label) => {
  mockParams = { ...mockParams, opened_from: from };
  mockCanGoBack = behind;
  await show();
  expect(screen.getByText(label)).toBeTruthy();
});
