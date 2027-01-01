/**
 * The tray says what the stored plan holds, right after a field or a role was
 * added or removed, whichever way the person came to its page: after a reload,
 * or with the programme's page still open behind it.
 */
import { guidanceRow } from "@/lib/testing/guidanceServer";

let mockRow = guidanceRow();
let mockUser: any = { id: "u1", auth_provider: "email" };
let mockParams: Record<string, string> = {};
let mockBase = "/explore";
let mockOutcome: "ok" | "failed" | "pending" = "ok";
let mockHeld: any = null;
let mockHold: (() => void)[] | null = null;
const mockWaiting = new Set<(left: boolean) => void>();
jest.mock("@/components/careerIntelligence/SaveButton", () => jest.requireActual("@/components/careerIntelligence/planSaveDouble").byWord);
jest.mock("expo-router", () => {
  const React = jest.requireActual("react");
  const Front = React.createContext(true);
  return {
    Front,
    useFocusEffect: (run: () => void) => { const front = React.useContext(Front); React.useEffect(() => (front ? run() : undefined), [front, run]); },
    useLocalSearchParams: () => mockParams,
    usePathname: () => "/explore/domain/D1",
    useRouter: () => ({ push: jest.fn(), replace: jest.fn(), back: jest.fn(), canGoBack: () => true }),
  };
});
jest.mock("expo-secure-store", () => require("@/lib/testing/staleTabHarness").secureStoreMock);
jest.mock("@/lib/deviceId", () => ({ getOrCreateDeviceId: jest.fn().mockResolvedValue("device-1") }));
jest.mock("@/lib/config", () => ({ API_BASE: "https://example.invalid" }));
jest.mock("@react-native-async-storage/async-storage", () => ({ __esModule: true, default: { getItem: async () => null, setItem: async () => undefined, removeItem: async () => undefined } }));
jest.mock("@/lib/careerCache", () => ({
  ...jest.requireActual("@/lib/careerCache"),
  onWaitingChanged: (_: string, hear: (left: boolean) => void) => { mockWaiting.add(hear); return () => mockWaiting.delete(hear); },
}));
jest.mock("@/hooks/useAuth", () => ({ useAuth: () => ({ user: mockUser }) }));
jest.mock("@/lib/startingPoint", () => ({ getStartingPoint: async () => null }));
jest.mock("@/lib/exploreNav", () => ({ ADMIN_EXPLORE_BASE: "/(admin)/workspace-explore", useExploreNav: () => ({ base: mockBase, domain: jest.fn(), programme: jest.fn() }) }));
jest.mock("@expo/vector-icons", () => ({ Feather: () => null }));
jest.mock("./SavePlanSheet", () => ({ SavePlanButton: () => null }));
const mockStudentSave = jest.fn();
jest.mock("@/lib/provisioningData", () => ({
  provisioningData: {
    getGuidancePath: async () => mockRow.read(),
    saveGuidancePath: async (id: string, path: any, _headers: unknown, onto: any) => {
      mockStudentSave(id);
      if (mockOutcome === "failed") throw new (jest.requireActual("@/lib/errors").ApiError)("no", 403);
      mockRow.save(path, onto);
      return mockRow.read();
    },
  },
}));
jest.mock("@/lib/careerData", () => {
  const actual = jest.requireActual("@/lib/careerData");
  const real = (data: unknown) => ({ status: "real", data, meta: {} });
  return {
    ...actual,
    careerData: {
      ...actual.careerData,
      getGuidancePath: async () => real(mockHeld ? { path: mockHeld } : mockRow.read()),
      saveGuidancePath: async ({ path, ...save }: any) => {
        if (mockHold) await new Promise<void>((go) => mockHold!.push(go));
        if (mockOutcome === "failed") return { status: "error", data: null, meta: { notice: "The server did not answer." } };
        if (mockOutcome === "pending") { mockHeld = path; return { status: "pending", data: { path }, meta: { notice: "Held." } }; }
        return mockRow.save(path, save) ? real(mockRow.read()) : { status: "error", data: null, outOfDate: true };
      },
      getSavedItems: async () => real([]),
      getJambProgramme: async () => real({ jambName: "Sociology", studentName: "Sociology", requirements: null }),
      getJambProgrammeDomains: async () => real({ domains: [] }),
      getJambProgrammeSchools: async () => real([]),
    },
  };
});

import React from "react";
import { Text } from "react-native";
import { act, fireEvent, render, screen } from "@testing-library/react-native";
import { ThemeProvider } from "@/theme";
import { cancelPendingOnboardingDraft } from "@/lib/onboardingDraft";
import { fieldTarget } from "@/lib/planView";
import { jwt, resetHarness } from "@/lib/testing/staleTabHarness";
import { real } from "@/types/career";
import ProgrammeDetailRefinedScreen from "@/screens/careerIntelligence/ProgrammeDetailRefinedScreen";
import { DetailScaffold } from "./DetailScaffold";
import { invalidateGuidancePathCache } from "./GuidanceReportButton";
import { PersistentLearningPlanDockProvider, usePersistentLearningPlanDock } from "./PersistentLearningPlanDock";

const { Front } = jest.requireMock("expo-router");
const flush = async () => { for (let i = 0; i < 8; i += 1) await act(async () => { await new Promise((r) => setTimeout(r, 0)); }); };
const FIELD = { kind: "domains" as const, id: "D1", name: "Education" };
const ROLE = { kind: "roles" as const, id: "D1|teacher", name: "Teacher", domainId: "D1" };
type Choice = typeof FIELD | typeof ROLE;
const target = fieldTarget("D1", "Education");
const Page = ({ choice, studentId }: { choice: Choice; studentId?: string }) => (
  <DetailScaffold title={choice.name} state={real({})} planTarget={target} reportSelection={choice} targetStudentId={studentId}>{() => null}</DetailScaffold>
);
/** `pages`: from the bottom up. Only the last one is in front. */
const stack = (...pages: React.ReactElement[]) => <ThemeProvider><PersistentLearningPlanDockProvider account={mockUser?.id}>
  {pages.map((page, index) => <Front.Provider key={index} value={index === pages.length - 1}>{page}</Front.Provider>)}
</PersistentLearningPlanDockProvider></ThemeProvider>;
const programme = <ProgrammeDetailRefinedScreen programmeId="jamb-1" jambProgrammeId="jamb-1" />;
const press = async (name: string) => { fireEvent.press(screen.getAllByRole("button", { name }).at(-1)!); await flush(); };
/** What the tray in the dock counts. Null without a tray. */
const count = () => { const label = screen.queryByRole("button", { name: /^Open learning plan tray/ })?.props.accessibilityLabel; return label ? Number(/with (\d+) /.exec(label)?.[1] ?? 0) : null; };
const PLAN = { programme: { id: "jamb-1", name: "Sociology" }, university: { id: "s1", name: "Test University" } };
const WITH = { ...PLAN, domains: [{ id: "D1", name: "Education" }], roles: [{ id: "D1|teacher", name: "Teacher", domainId: "D1" }] };

/** Opens the page of the choice, the way the person came. */
const open = async (way: string, choice: Choice) => {
  if (way === "after a reload") render(stack(<Page choice={choice} />));
  else {
    const view = render(stack(programme));
    await flush();
    view.rerender(stack(programme, <Page choice={choice} />));
  }
  await flush();
};
const openTray = () => { fireEvent.press(screen.getByRole("button", { name: /^Open learning plan tray/ })); };
const line = (choice: Choice) => `${choice.kind === "roles" ? "Job" : "Field"}: ${choice.name}`;
const says = (choice: Choice) => screen.queryAllByText(line(choice)).length;

beforeEach(() => {
  mockRow = guidanceRow(WITH);
  mockUser = { id: "u1", auth_provider: "email" };
  mockParams = { user_type: "senior_secondary", class_name: "ss2" };
  mockBase = "/explore";
  mockOutcome = "ok";
  mockHeld = mockHold = null;
  mockStudentSave.mockClear();
  invalidateGuidancePathCache();
  cancelPendingOnboardingDraft();
  resetHarness(jwt("u1"));
});

describe.each(["after a reload", "from the programme's page"])("%s", (way) => {
  describe.each([["a field", FIELD], ["a role", ROLE]])("%s", (_what, choice) => {
    it("removed and added again with the tray open", async () => {
      await open(way, choice);
      expect(count()).toBe(4);
      openTray();
      expect(says(choice)).toBe(1);
      await press("Saved");
      expect(mockRow.stored[choice.kind]).toEqual([]);
      expect(says(choice)).toBe(0);
      await press("Save");
      expect(says(choice)).toBe(1);
    });

    it("the first thing in an empty plan", async () => {
      mockRow = guidanceRow({});
      await open(way, choice);
      expect(count() ?? 0).toBe(0);
      await press("Save");
      expect(count()).toBe(1);
      openTray();
      expect(says(choice)).toBe(1);
      await press("Saved");
      expect(says(choice)).toBe(0);
    });

    it("a removal that failed is still in the tray, and one that waits on this device is not", async () => {
      await open(way, choice);
      mockOutcome = "failed";
      await press("Saved");
      expect(count()).toBe(4);
      mockOutcome = "pending";
      await press("Saved");
      expect(count()).toBe(3);
    });
  });

  it("a programme's plan is told apart from the one that is stored", async () => {
    mockRow = guidanceRow({ ...PLAN, programme: { id: "eco", name: "Economics" } });
    await open(way, FIELD);
    await press("Save");
    expect(count()).toBe(3);
    openTray();
    expect(says(FIELD)).toBe(1);
  });
});

it.each(["js1", "js3", "ss1", "ss3_secondary"])("the same for %s", async (type) => {
  mockParams = { user_type: type };
  mockRow = guidanceRow({});
  await open("from the programme's page", FIELD);
  await press("Save");
  expect(count()).toBe(1);
  await press("Saved");
  expect(count() ?? 0).toBe(0);
});

it("the programme's own tray has it when the person goes back", async () => {
  const view = render(stack(programme));
  await flush();
  view.rerender(stack(programme, <Page choice={FIELD} />));
  await flush();
  await press("Saved");
  view.rerender(stack(programme));
  await flush();
  expect(count()).toBe(3);
  openTray();
  expect(says(FIELD)).toBe(0);
});

it("a field saved elsewhere does not take away the offer to save the programme again", async () => {
  mockRow = guidanceRow({});
  const view = render(stack(programme));
  await flush();
  mockOutcome = "failed";
  fireEvent.press(screen.getByRole("button", { name: "Save" }));
  await flush();
  const offered = () => screen.queryAllByText("Your last choice is not saved yet.").length;
  expect(offered()).toBe(1);
  mockOutcome = "ok";
  view.rerender(stack(programme, <Page choice={FIELD} />));
  await flush();
  await press("Save");
  expect(count()).toBe(1);
  view.rerender(stack(programme));
  await flush();
  expect(offered()).toBe(1);
});

it("a page behind hears it at once, before it is read again", async () => {
  // The list of fields has buttons of its own and no page to draw the programme's tray again.
  const Button = jest.requireActual("./GuidanceReportButton").GuidanceReportButton;
  const view = render(stack(programme));
  await flush();
  view.rerender(stack(programme, <Button selection={FIELD} />));
  await flush();
  await press("Saved");
  expect(count()).toBe(3);
});

it("a save that ends after its page was left still reaches the tray", async () => {
  const view = render(stack(<Page choice={FIELD} />));
  await flush();
  mockHold = [];
  await press("Saved");
  view.rerender(stack());
  await flush();
  expect(count()).toBe(4);
  await act(async () => { mockHold!.forEach((go) => go()); });
  await flush();
  expect(count()).toBe(3);
});

it("a choice that waited here and gave way to the account's is read again", async () => {
  mockOutcome = "pending";
  await open("after a reload", FIELD);
  await press("Saved");
  expect(count()).toBe(3);
  mockHeld = null;
  await act(async () => { [...mockWaiting].forEach((hear) => hear(true)); });
  await flush();
  expect(count()).toBe(4);
});

it("staff see the student's plan change, and only the student's is changed", async () => {
  mockUser = { id: "staff-1", auth_provider: "email" };
  resetHarness(jwt("staff-1"));
  mockBase = "/(admin)/workspace-explore";
  mockParams = { guidance_target: "authorised_student", guidance_student_id: "student-1" };
  render(<ThemeProvider><Page choice={FIELD} studentId="student-1" /></ThemeProvider>);
  await flush();
  expect(count()).toBe(4);
  mockOutcome = "failed";
  await press("Selected");
  expect(count()).toBe(4);
  mockOutcome = "ok";
  await press("Selected");
  expect(count()).toBe(3);
  await press("Select");
  expect(count()).toBe(4);
  expect(new Set(mockStudentSave.mock.calls.flat())).toEqual(new Set(["student-1"]));
});

it("another account sees nothing of the plan before it", async () => {
  const view = render(stack(<Page choice={FIELD} />));
  await flush();
  expect(count()).toBe(4);
  mockUser = { id: "u2", auth_provider: "email" };
  resetHarness(jwt("u2"));
  mockRow = guidanceRow({});
  view.rerender(stack(<Page choice={FIELD} />));
  expect(count()).toBeNull();
  await flush();
  expect(count()).toBeNull();
});

it("a tray left by a closed page is not shown to the next account either", async () => {
  const view = render(stack(<Page choice={FIELD} />));
  await flush();
  view.rerender(stack());
  await flush();
  expect(count()).toBe(4);
  mockUser = { id: "u2", auth_provider: "email" };
  view.rerender(stack());
  expect(count()).toBeNull();
});

describe("over a tray with a route of its own", () => {
  const Route = () => { const dock = usePersistentLearningPlanDock(); React.useLayoutEffect(() => dock!.register(() => <Text>The route of another page</Text>, "d078-route"), [dock]); return null; };
  const other = () => screen.queryAllByText("The route of another page").length;

  it("it stays until a choice here changes the plan, and is there again afterwards", async () => {
    const view = render(stack(<Route />));
    await flush();
    view.rerender(stack(<Route />, <Page choice={FIELD} />));
    await flush();
    expect([other(), count()]).toEqual([1, null]);
    mockOutcome = "failed";
    await press("Saved");
    expect([other(), count()]).toEqual([1, null]);
    mockOutcome = "ok";
    await press("Saved");
    expect([other(), count()]).toEqual([0, 3]);
    view.rerender(stack(<Route />));
    await flush();
    expect([other(), count()]).toEqual([1, null]);
  });
});
