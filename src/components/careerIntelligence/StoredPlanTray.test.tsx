/** After a reload of a field, area or role page the dock shows the plan that is stored. */
let mockParams: Record<string, string> = {};
let mockBase = "/explore";
let mockUser: any = { id: "u1", auth_provider: "email" };
let mockPath: any = {};
const mockOwn = jest.fn();
const mockStudent = jest.fn();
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
  mockParams = {}; mockBase = "/explore"; mockUser = { id: "u1", auth_provider: "email" }; mockPath = FULL;
  mockOwn.mockReset().mockImplementation(async () => ({ status: "real", data: { path: mockPath } }));
  mockStudent.mockReset().mockImplementation(async () => ({ path: mockPath }));
});

it("counts and names everything the plan holds", async () => {
  await open();
  expect(count()).toMatch(/^Open learning plan tray for Sociology, with 6 /);
  fireEvent.press(screen.getByRole("button", { name: /^Open learning plan tray/ }));
  for (const line of ["Programme: Sociology", "University: Test University", "Field: Education", "Area: Teaching", "Role: Teacher", "Role: Tutor, private"]) expect(screen.getByText(line)).toBeTruthy();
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
