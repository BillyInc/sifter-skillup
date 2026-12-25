/**
 * The Back label on a domain page, reached by pressing the real link on each
 * page that opens one. The href that page pushes is what the domain page reads,
 * so a wrong or missing origin at either end shows up here.
 */
import React from "react";
import { act, fireEvent, render, screen } from "@testing-library/react-native";
import { ThemeProvider } from "@/theme";
import DomainDetailScreen from "./DomainDetailScreen";
import GuidedFieldSelectionScreen from "./GuidedFieldSelectionScreen";
import ProgrammeDetailRefinedScreen from "./ProgrammeDetailRefinedScreen";
import RoleDetailScreen from "./RoleDetailScreen";
import SubgroupDetailScreen from "./SubgroupDetailScreen";
import { ADMIN_EXPLORE_BASE, ExploreBaseProvider } from "@/lib/exploreNav";
import { guidedSessionOf, openGuidedSessions, setGuidedSession } from "@/lib/guidedSession";

let mockParams: Record<string, string> = {};
const mockRouter = { push: jest.fn(), replace: jest.fn(), back: jest.fn(), canGoBack: () => mockHistory };
let mockHistory = true;
jest.mock("expo-router", () => ({
  useFocusEffect: (run: () => void) => jest.requireActual("react").useEffect(run, [run]),
  useRouter: () => mockRouter,
  useLocalSearchParams: () => mockParams,
  usePathname: () => "/explore",
}));
jest.mock("@/hooks/useAuth", () => ({ useAuth: () => ({ user: { id: "u1", auth_provider: "email" } }) }));
jest.mock("@/components/careerIntelligence/GuidanceReportButton", () => ({
  ...jest.requireActual("@/components/careerIntelligence/GuidanceReportButton"),
  GuidanceReportButton: () => null,
}));
jest.mock("@/components/careerIntelligence/SaveButton", () => ({ SaveButton: () => null }));
jest.mock("@/screens/careerIntelligence/D078MethodAwareJourney", () => ({
  parseD078Selection: () => ({ methodIds: [], combinationIds: [], componentMethodIds: {}, addedItemIds: [] }),
}));
jest.mock("@/lib/careerData", () => {
  const actual = jest.requireActual("@/lib/careerData");
  const real = (data: unknown) => jest.fn(async () => ({ status: "real", data, meta: {} }));
  return {
    ...actual,
    careerData: {
      ...actual.careerData,
      getGuidancePath: real(null),
      getDomainClusters: real([{ domains: [{ id: "D001" }] }]),
      getDomainV2ForStudent: real({
        id: "D001", name: "Test Domain", description: "Test description.", clusters: [], institutionType: [], eliteDomain: false,
        foundationSkills: [], tools: { distinctive: [], common: [] }, gatewayCertifications: [], roleHintCertifications: [], subgroups: [], roles: [],
      }),
      getRoleV2ForStudent: real(null),
      getJambProgramme: real({ jambName: "Test Programme", studentName: "Test Programme", requirements: null }),
      getJambProgrammeDomains: real({ domains: [{ domainId: "D001", domainName: "Test Domain", matchType: "direct", courseAnchors: [] }] }),
      getJambProgrammeSchools: real([{ schoolId: "sch-1", officialName: "Test University", schoolName: "Test University", jambName: "Test Programme", studentName: "Test Programme" }]),
    },
  };
});
jest.mock("@/lib/provisioningData", () => {
  const actual = jest.requireActual("@/lib/provisioningData");
  return { ...actual, provisioningData: { ...actual.provisioningData, getGuidancePath: jest.fn(async () => ({ path: {} })) } };
});

const wrap = (node: React.ReactElement) => <ThemeProvider>{node}</ThemeProvider>;

/** Press the link on the page, then open the domain page from the href it pushed. */
async function backLabelAfter(params: Record<string, string>, page: React.ReactElement, link: string | RegExp) {
  mockRouter.push.mockClear();
  mockParams = params;
  const view = render(wrap(page));
  await screen.findByText(link);
  await act(async () => {}); // let the page finish its saved-choice reads
  fireEvent.press(screen.getByText(link));
  expect(mockRouter.push).toHaveBeenCalledTimes(1);
  const url = new URL(mockRouter.push.mock.calls[0][0], "https://example.test");
  expect(url.pathname).toMatch(/\/explore\/domain\/D001$/);
  mockParams = Object.fromEntries(url.searchParams);
  view.rerender(wrap(<DomainDetailScreen domainId="D001" />));
  await screen.findAllByText("Test description.");
  const label = screen.getByText(/^Back/);
  fireEvent.press(label);
  expect(mockRouter.back).toHaveBeenCalled();
  return { label: label.props.children, params: mockParams };
}

beforeEach(() => { jest.clearAllMocks(); mockHistory = true; });

describe("Back on a domain page names the page that opened it", () => {
  it("guidance route, View domain: carries the programme but is not the programme page", async () => {
    const result = await backLabelAfter({ jamb_programme_id: "jamb-1" }, <GuidedFieldSelectionScreen />, "View domain");
    expect(result.params.programme_id).toBe("jamb-1");
    expect(result.label).toBe("Back");
  });

  it("guidance route for a student", async () => {
    const params = { jamb_programme_id: "jamb-1", guidance_student_id: "stu-1", guidance_target: "authorised_student" };
    expect((await backLabelAfter(params, <GuidedFieldSelectionScreen />, "View domain")).label).toBe("Back to student guidance");
  });

  it.each([
    ["undergraduate programme page", { user_type: "student", journey_mode: "undergraduate_career" }],
    ["programme page with a university chosen", { user_type: "jamb", school_id: "sch-1", resume: "university_context" }],
    ["programme page while guiding a student", { user_type: "jamb", school_id: "sch-1", resume: "university_context", guidance_student_id: "stu-1" }],
  ])("%s", async (_name, params: Record<string, string>) => {
    const page = (
      <ProgrammeDetailRefinedScreen
        programmeId="jamb-1"
        jambProgrammeId="jamb-1"
        userType={params.user_type}
        journeyMode={params.journey_mode}
        initialSchoolId={params.school_id}
        guidanceStudentId={params.guidance_student_id}
      />
    );
    expect((await backLabelAfter(params, page, "Test Domain")).label).toBe("Back to programme");
  });
});

describe("Back on a domain page that was reloaded, so there is no page to return to", () => {
  const reloaded = async (params: Record<string, string>, base: string) => {
    mockHistory = false;
    mockParams = params;
    setGuidedSession(base === ADMIN_EXPLORE_BASE ? guidedSessionOf(params.focus === "guidance", params, "secondary_school") : null);
    render(wrap(<ExploreBaseProvider base={base}><DomainDetailScreen domainId="D001" /></ExploreBaseProvider>));
    await screen.findAllByText("Test description.");
    const label = screen.getByText(/^Back/);
    fireEvent.press(label);
    expect(mockRouter.back).not.toHaveBeenCalled();
    expect(mockRouter.replace).toHaveBeenCalledTimes(1);
    const url = new URL(mockRouter.replace.mock.calls[0][0], "https://example.test");
    return { label: label.props.children, path: url.pathname, at: Object.fromEntries(url.searchParams) };
  };
  let close: () => void;
  beforeEach(() => { close = openGuidedSessions(); });
  afterEach(() => close());

  const student = { focus: "guidance", guidance_student_id: "stu-1", guidance_target: "authorised_student", class_name: "SS2" };
  const walkIn = { focus: "guidance", guidance_target: "provider_session", class_name: "SS2" };
  const programme = { programme_id: "p-1", jamb_programme_id: "jamb-1", school_id: "sch-1", resume: "university_context", opened_from: "programme" };

  it.each([["a student", student], ["a walk-in", walkIn]])("goes to the programme of the session with %s", async (_name, who) => {
    const to = await reloaded({ ...programme, ...who }, ADMIN_EXPLORE_BASE);
    expect(mockRouter.push).not.toHaveBeenCalled(); // in place of the page that was reloaded
    expect(to.label).toBe("Back to programme");
    expect(to.path).toBe("/(admin)/workspace-explore/programme/jamb-1");
    expect(to.at).toMatchObject({ ...who, jamb_programme_id: "jamb-1", school_id: "sch-1", resume: "university_context" });
  });

  it.each([["a student", student], ["a walk-in", walkIn]])("goes to the list of fields, still in the session with %s, when there is no programme", async (_name, who) => {
    const to = await reloaded(who, ADMIN_EXPLORE_BASE);
    expect(to.label).toBe("Back to all domains");
    expect(to.path).toBe("/(admin)/workspace-explore/domains");
    expect(to.at).toMatchObject(who);
  });

  it.each([ADMIN_EXPLORE_BASE, "/(tabs)/explore"])("goes to the plain list of fields under %s when nobody is guided", async (base) => {
    expect(await reloaded(programme, base)).toEqual({ label: "Back to all domains", path: `${base}/domains`, at: {} });
  });

  /** What the address of an area or role page carries when it was opened from the programme and a method. */
  const chosen = { methodIds: ["m-1"], combinationIds: [], addedItemIds: ["i-1"], areaId: "area-1", roleId: "role-1" };
  const carried = { programme_id: "p-1", jamb_programme_id: "jamb-1", school_id: "sch-1", resume: "domains", d078_route_stacks: "{\"stacks\":[]}", snapshot_id: "route-1" };

  it.each([
    ["an area page goes to its field", { id: "D001", subgroupId: "area-1" }, <SubgroupDetailScreen key="area" />, "domain/D001", { areaId: undefined, roleId: undefined }],
    ["a role page goes to its area", { id: "D001|analyst", area_id: "area-1" }, <RoleDetailScreen key="role" roleId="D001|analyst" />, "domain/D001/subgroup/area-1", { roleId: undefined }],
    ["a role page without an area goes to its field", { id: "D001|analyst" }, <RoleDetailScreen key="role" roleId="D001|analyst" />, "domain/D001", { areaId: undefined, roleId: undefined }],
  ])("%s with the student, the programme and the method choices made before it", async (_name, at, page, path, left) => {
    mockHistory = false;
    mockParams = { ...at, ...student, ...carried, d078_selection: JSON.stringify(chosen), opened_from: "programme", d078_from_field: "1", d078_role_id: "role-1" };
    setGuidedSession(guidedSessionOf(true, student, "secondary_school"));
    render(wrap(<ExploreBaseProvider base={ADMIN_EXPLORE_BASE}>{page}</ExploreBaseProvider>));
    await act(async () => {});
    fireEvent.press(screen.getByText(/^Back/));
    const url = new URL(mockRouter.replace.mock.calls[0][0], "https://example.test");
    const { d078_selection: selection, admin_type: _admin, ...rest } = Object.fromEntries(url.searchParams);
    expect(url.pathname).toBe(`/(admin)/workspace-explore/${path}`);
    expect(rest).toEqual({ ...student, ...carried });
    expect(JSON.parse(selection)).toEqual(JSON.parse(JSON.stringify({ ...chosen, ...left })));
  });

  it.each([
    ["an area page", { id: "D001", subgroupId: "area-1" }, <SubgroupDetailScreen key="area" />, "domain/D001"],
    ["a role page with its area", { id: "D001|analyst", area_id: "area-1" }, <RoleDetailScreen key="role" roleId="D001|analyst" />, "domain/D001/subgroup/area-1"],
    ["a role page without an area", { id: "D001|analyst" }, <RoleDetailScreen key="role" roleId="D001|analyst" />, "domain/D001"],
  ])("%s whose address does not name the student stays in the open session", async (_name, at, page, path) => {
    mockHistory = false;
    mockParams = at;
    setGuidedSession(guidedSessionOf(true, student, "secondary_school"));
    render(wrap(<ExploreBaseProvider base={ADMIN_EXPLORE_BASE}>{page}</ExploreBaseProvider>));
    await act(async () => {});
    fireEvent.press(screen.getByText(/^Back/));
    const url = new URL(mockRouter.replace.mock.calls[0][0], "https://example.test");
    expect(url.pathname).toBe(`/(admin)/workspace-explore/${path}`);
    expect(Object.fromEntries(url.searchParams)).toMatchObject(student);
  });

  it("a method choice that cannot be read is left out, and Back still works", async () => {
    mockHistory = false;
    mockParams = { id: "D001", subgroupId: "area-1", programme_id: "p-1", d078_selection: "{broken" };
    render(wrap(<SubgroupDetailScreen />));
    await act(async () => {});
    fireEvent.press(screen.getByText(/^Back/));
    expect(mockRouter.replace.mock.calls[0][0]).toMatch(/\/domain\/D001\?programme_id=p-1$/);
  });

  it.each([
    ["an area page", { id: "D001", subgroupId: "area-1" }, <SubgroupDetailScreen key="area" />],
    ["a role page", { id: "D001|analyst" }, <RoleDetailScreen key="role" roleId="D001|analyst" />],
  ])("%s goes to its field, still in the session", async (_name, at, page) => {
    mockHistory = false;
    mockParams = { ...at, ...student };
    setGuidedSession(guidedSessionOf(true, student, "secondary_school"));
    render(wrap(<ExploreBaseProvider base={ADMIN_EXPLORE_BASE}>{page}</ExploreBaseProvider>));
    await act(async () => {});
    fireEvent.press(screen.getByText(/^Back/));
    const url = new URL(mockRouter.replace.mock.calls[0][0], "https://example.test");
    expect(url.pathname).toBe("/(admin)/workspace-explore/domain/D001");
    expect(Object.fromEntries(url.searchParams)).toMatchObject(student);
  });
});
