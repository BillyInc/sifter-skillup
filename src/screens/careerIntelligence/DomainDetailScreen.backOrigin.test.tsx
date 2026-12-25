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

let mockParams: Record<string, string> = {};
const mockRouter = { push: jest.fn(), replace: jest.fn(), back: jest.fn(), canGoBack: () => true };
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

beforeEach(() => jest.clearAllMocks());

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
