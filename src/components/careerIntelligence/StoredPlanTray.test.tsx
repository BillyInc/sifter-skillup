/** After a reload of a field, area or role page the dock shows the plan that is stored. */
let mockParams: Record<string, string> = {};
let mockBase = "/explore";
let mockUser: any = { id: "u1", auth_provider: "email" };
let mockPath: any = {};
const mockOwn = jest.fn();
const mockStudent = jest.fn();
jest.mock("@/components/careerIntelligence/SaveButton", () => jest.requireActual("@/components/careerIntelligence/planSaveDouble").byWord);
jest.mock("expo-router", () => ({
  useFocusEffect: (run: () => void) => jest.requireActual("react").useEffect(run, [run]),
  useLocalSearchParams: () => mockParams,
  usePathname: () => "/explore/role/r1",
  useRouter: () => ({ push: jest.fn() }),
}));
jest.mock("@expo/vector-icons", () => ({ Feather: () => null }));
jest.mock("@/hooks/useAuth", () => ({ useAuth: () => ({ user: mockUser }) }));
jest.mock("@/lib/exploreNav", () => ({ ADMIN_EXPLORE_BASE: "/(admin)/workspace-explore", useExploreNav: () => ({ base: mockBase }) }));
jest.mock("@/lib/provisioningData", () => ({ provisioningData: { getGuidancePath: (id: string) => mockStudent(id) } }));
jest.mock("@/lib/careerData", () => ({ ...jest.requireActual("@/lib/careerData"), careerData: {
  getGuidancePath: () => mockOwn(),
  getDomainClusters: async () => ({ data: [] }),
  getDomainV2ForStudent: async () => ({ status: "real", data: { name: "Looked up field" } }),
} }));

import React from "react";
import { Text } from "react-native";
import { act, fireEvent, render, screen } from "@testing-library/react-native";
import { ThemeProvider } from "@/theme";
import { savePlan } from "@/lib/planTurns";
import { PersistentLearningPlanDockProvider, usePersistentLearningPlanDock } from "./PersistentLearningPlanDock";
import { DetailViewportOverlayProvider } from "./DetailScrollContext";
import { GuidanceReportButton, invalidateGuidancePathCache } from "./GuidanceReportButton";
import { StoredPlanTray } from "./StoredPlanTray";

const FULL = {
  programme: { id: "p1", name: "Sociology" }, university: { id: "s1", name: "Test University" },
  domains: [{ id: "D1", name: "Education" }], subgroups: [{ id: "a1", name: "Teaching" }],
  roles: [{ id: "r1", name: "Teacher" }, { id: "r2", name: "Tutor, private" }],
};
const flush = () => act(async () => { for (let i = 0; i < 6; i += 1) await new Promise((r) => setTimeout(r, 0)); });
const Other = () => { const dock = usePersistentLearningPlanDock(); React.useLayoutEffect(() => dock!.register(() => <Text>The plan of another page</Text>, "programme:p1"), [dock]); return null; };
const page = (children: React.ReactNode) => <ThemeProvider><PersistentLearningPlanDockProvider>{children}</PersistentLearningPlanDockProvider></ThemeProvider>;
const open = async (studentId?: string) => { const view = render(page(<StoredPlanTray key="a" studentId={studentId} />)); await flush(); return view; };
const count = () => screen.queryByRole("button", { name: /^Open learning plan tray/ })?.props.accessibilityLabel ?? null;

beforeEach(() => {
  invalidateGuidancePathCache();
  mockParams = {}; mockBase = "/explore"; mockUser = { id: "u1", auth_provider: "email" }; mockPath = FULL;
  mockOwn.mockReset().mockImplementation(async () => ({ status: "real", data: { path: mockPath } }));
  mockStudent.mockReset().mockImplementation(async () => ({ path: mockPath }));
});

it("counts and names everything the plan holds", async () => {
  await open();
  expect(count()).toMatch(/^Open learning plan tray for Sociology, with 6 /);
  fireEvent.press(screen.getByRole("button", { name: /^Open learning plan tray/ }));
  for (const line of ["Programme: Sociology", "University: Test University", "Field: Education", "Specialisation: Teaching", "Job: Teacher", "Job: Tutor, private"]) expect(screen.getByText(line)).toBeTruthy();
});

it("a field without a stored name is named when it is found", async () => {
  mockPath = { domains: [{ id: "D1" }] };
  await open();
  expect(count()).toMatch(/with 1 /);
  fireEvent.press(screen.getByRole("button", { name: /^Open learning plan tray/ }));
  expect(screen.getByText("Field: Looked up field")).toBeTruthy();
});

it("follows a later save, also one that empties the plan", async () => {
  await open();
  const save = (path: any) => act(async () => { await savePlan("u1", {}, true, async () => { mockPath = path; return { status: "real", path }; }); });
  await save({ ...FULL, roles: [] });
  await flush();
  expect(count()).toMatch(/with 4 /);
  await save({});
  await flush();
  expect(count()).toBeNull();
});

it("shows the guided student's plan to staff, and never the staff member's own", async () => {
  mockBase = "/(admin)/workspace-explore";
  mockParams = { guidance_target: "authorised_student" };
  (await open("student-1")).unmount();
  expect(mockStudent).toHaveBeenCalledWith("student-1");
  mockParams = {};
  (await open()).unmount();
  mockBase = "/explore";
  mockParams = { guidance_target: "provider_session" };
  (await open()).unmount();
  mockParams = {};
  mockUser = { id: "g", auth_provider: "guest" };
  await open();
  expect(mockOwn).not.toHaveBeenCalled();
  expect(count()).toBeNull();
});

it("takes the place of a programme page's tray, and of another stored plan", async () => {
  const view = render(page(<Other />));
  await flush();
  view.rerender(page(<><Other /><StoredPlanTray /></>));
  await flush();
  expect(screen.queryByText("The plan of another page")).toBeNull();
  expect(count()).toMatch(/with 6 /);
  view.unmount();
  const next = await open();
  mockPath = { ...FULL, roles: [] };
  next.rerender(page(<StoredPlanTray key="b" />));
  await flush();
  expect(count()).toMatch(/with 4 /);
});

it("leaves the tray of a session that saves nothing", async () => {
  mockParams = { guidance_target: "provider_session" };
  render(page(<><Other /><StoredPlanTray /></>));
  await flush();
  expect(screen.getByText("The plan of another page")).toBeTruthy();
});

describe("the button beside it", () => {
  const button = <GuidanceReportButton selection={{ kind: "roles", id: "r1", name: "Teacher" }} />;
  const says = () => screen.getByRole("button", { name: /^(Select(ed)?|Saved?)$/ }).props.accessibilityLabel;
  const failed = async () => ({ status: "error", data: null });

  it("follows the plan when a change made here gave way to the account's", async () => {
    mockPath = { ...FULL, roles: [] };
    render(page(<><StoredPlanTray />{button}</>));
    await flush();
    expect([says(), count()]).toEqual(["Save", expect.stringMatching(/with 4 /)]);
    // Read again: it does not say what the plan holds now.
    await act(async () => { await savePlan("u1", {}, true, async () => { mockPath = FULL; return { status: "real" }; }); });
    await flush();
    expect([says(), count()]).toEqual(["Saved", expect.stringMatching(/with 6 /)]);
  });

  it("says the same when it could not read the plan and the tray could, later", async () => {
    mockUser = { id: "u3", auth_provider: "email" };
    mockOwn.mockImplementation(failed);
    render(page(<><StoredPlanTray />{button}</>));
    await flush();
    expect([says(), count()]).toEqual(["Save", null]);
    await act(async () => { await savePlan("u3", {}, true, async () => ({ status: "real", path: FULL as any })); });
    await flush();
    expect([says(), count()]).toEqual(["Saved", expect.stringMatching(/with 6 /)]);
  });

  it("says what the tray last knew when the plan cannot be read on the next page", async () => {
    const view = await open();
    invalidateGuidancePathCache();
    mockOwn.mockImplementation(failed);
    view.rerender(page(<><StoredPlanTray key="b" />{button}</>));
    await flush();
    expect([says(), count()]).toEqual(["Saved", expect.stringMatching(/with 6 /)]);
  });

  it("staff: what the tray knows of one student is told to that student's buttons only", async () => {
    mockUser = { id: "staff-1", auth_provider: "email" };
    mockParams = { guidance_target: "authorised_student" };
    const forWhom = (studentId?: string) => <GuidanceReportButton selection={{ kind: "roles", id: "r1", name: "Teacher" }} targetStudentId={studentId} />;
    const view = await open("student-1");
    invalidateGuidancePathCache();
    mockStudent.mockRejectedValue(new Error("no"));
    mockOwn.mockImplementation(failed);
    for (const [studentId, said] of [["student-1", "Selected"], ["student-2", "Select"], [undefined, "Save"]] as const) {
      view.rerender(page(forWhom(studentId)));
      await flush();
      expect([studentId, says()]).toEqual([studentId, said]);
    }
  });

  it("an old read that ends after a save does not set the button back while the tray is right", async () => {
    mockParams = { guidance_target: "authorised_student" };
    const answers: (() => void)[] = [];
    mockStudent.mockImplementation(() => { const old = { path: mockPath }; return new Promise((go) => { answers.push(() => go(old)); }); });
    mockPath = { ...FULL, roles: [] };
    render(page(<><StoredPlanTray studentId="student-1" /><GuidanceReportButton selection={{ kind: "roles", id: "r1", name: "Teacher" }} targetStudentId="student-1" /></>));
    await flush();
    expect([answers.length, says()]).toEqual([2, "Select"]);
    await act(async () => { await savePlan("student-1", {}, false, async () => { mockPath = FULL; return { status: "saved", path: FULL as any }; }); });
    await flush();
    expect([says(), count()]).toEqual(["Selected", expect.stringMatching(/with 6 /)]);
    await act(async () => { answers.splice(0).forEach((answer) => answer()); });
    await flush();
    expect([says(), count()]).toEqual(["Selected", expect.stringMatching(/with 6 /)]);
  });

  it("one person's plan is not told to the next, also when theirs cannot be read", async () => {
    const shell = (account: string) => <ThemeProvider><PersistentLearningPlanDockProvider account={account}><StoredPlanTray />{button}</PersistentLearningPlanDockProvider></ThemeProvider>;
    const view = render(shell("u1"));
    await flush();
    expect([says(), count()]).toEqual(["Saved", expect.stringMatching(/with 6 /)]);
    mockUser = { id: "u2", auth_provider: "email" };
    mockOwn.mockImplementation(failed);
    const asked = mockOwn.mock.calls.length;
    view.rerender(shell("u2"));
    await flush();
    expect(mockOwn.mock.calls.length).toBeGreaterThan(asked);
    expect([says(), count()]).toEqual(["Save", null]);
  });

  it("not from another person's plan", async () => {
    (await open()).unmount();
    mockUser = { id: "u2", auth_provider: "email" };
    mockOwn.mockImplementation(failed);
    render(page(button));
    await flush();
    expect(says()).toBe("Save");
  });
});

it("an empty plan puts nothing in the dock", async () => {
  mockPath = {};
  await open();
  expect(count()).toBeNull();
});

it("a page that draws its own tray keeps it when the plan changes", async () => {
  render(page(<><StoredPlanTray pageHasTray /><Other /></>));
  await flush();
  await act(async () => { await savePlan("u1", {}, true, async () => { mockPath = { ...FULL, roles: [] }; return { status: "real", path: mockPath }; }); });
  await flush();
  expect(screen.getByText("The plan of another page")).toBeTruthy();
});

describe("in the staff workspace, which has no dock", () => {
  const Page = ({ pageHasTray }: { pageHasTray?: boolean }) => {
    const [over, setOver] = React.useState<(() => React.ReactNode) | null>(null);
    const value = React.useMemo(() => ({ setOverlay: (next: (() => React.ReactNode) | null) => setOver(() => next) }), []);
    return <ThemeProvider><DetailViewportOverlayProvider value={value}><StoredPlanTray studentId="student-1" pageHasTray={pageHasTray} />{over?.()}</DetailViewportOverlayProvider></ThemeProvider>;
  };
  beforeEach(() => { mockBase = "/(admin)/workspace-explore"; mockParams = { guidance_target: "authorised_student" }; });

  it("shows the student's plan over the page, and can be opened and closed", async () => {
    render(<Page />);
    await flush();
    expect(count()).toMatch(/with 6 /);
    fireEvent.press(screen.getByRole("button", { name: /^Open learning plan tray/ }));
    expect(screen.getByText("Field: Education")).toBeTruthy();
    fireEvent.press(screen.getByRole("button", { name: "Close learning plan tray" }));
    await flush();
    expect([count(), screen.queryAllByText("Field: Education").length]).toEqual([null, 0]);
  });

  it("not on a page that draws its own", async () => {
    render(<Page pageHasTray />);
    await flush();
    expect(mockStudent).not.toHaveBeenCalled();
  });
});
