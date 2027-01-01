import React from "react";
import { fireEvent, render, screen } from "@testing-library/react-native";
import { LightColors, ThemeProvider } from "@/theme";

const mockExploreNav = { domain: jest.fn() };

jest.mock("@/lib/exploreNav", () => ({
  ADMIN_EXPLORE_BASE: "/(admin)/workspace-explore",
  useExploreNav: () => mockExploreNav,
}));
jest.mock("@/hooks/useResponsive", () => ({ useResponsive: () => ({ isMobile: true }) }));
jest.mock("@/hooks/useAuth", () => ({ useAuth: () => ({ user: null }) }));
jest.mock("@/lib/careerData", () => ({ careerData: {} }));
jest.mock("@/lib/provisioningData", () => ({ provisioningData: {} }));
jest.mock("@/lib/startingPoint", () => ({ getStartingPoint: jest.fn() }));
jest.mock("@/components/careerIntelligence", () => ({
  DataSourceBadge: () => null,
  ContextualItemList: () => null,
  DegreeSkills: () => null,
  ProgrammeBooksLink: () => {
    const ReactActual = jest.requireActual("react");
    const { Text } = jest.requireActual("react-native");
    return ReactActual.createElement(Text, { testID: "programme-books-link" }, "Books");
  },
  DetailScaffold: () => null,
  SectionLabel: ({ children }: any) => {
    const ReactActual = jest.requireActual("react");
    const { Text } = jest.requireActual("react-native");
    return ReactActual.createElement(Text, null, children);
  },
  TextTabs: () => null,
  invalidateGuidancePathCache: jest.fn(),
  ExternalLinkGuard: () => null,
  ProgrammeTrustPanel: jest.requireActual("@/components/careerIntelligence/ProgrammeTrustPanel").ProgrammeTrustPanel,
}));
jest.mock("@expo/vector-icons", () => ({ Feather: () => null }));

import { ProgrammeDetailBody } from "./ProgrammeDetailRefinedScreen";

const baseProps: any = {
  programmeTrayMode: "icon",
  data: {
    id: "jamb-sociology",
    name: "Sociology",
    studentName: "Sociology",
    institutionType: "university",
    domains: [{
      domainId: "D078",
      domainName: "Social Sciences & Behavioural Research",
      matchType: "direct",
      explanation: "Sociology has a reviewed connection to this field.",
      courseAnchors: [],
    }],
  },
  tab: "overview",
  programmeName: "Sociology",
  programmeSelected: true,
  requirements: {
    olevelRequirement: "Five O-level credits.",
    utmeSubjects: "English and two other subjects.",
  },
  schools: [],
  universitySearchResults: [],
  universityQuery: "",
  onUniversityQueryChange: jest.fn(),
  selectedSchool: null,
  comparisonSchools: [],
  comparisonSchoolIds: [],
  onToggleComparison: jest.fn(),
  comparisonOpen: false,
  onOpenComparison: jest.fn(),
  onCloseComparison: jest.fn(),
  selectedSchoolId: null,
  earlySecondary: false,
  secondaryUniversityFlow: true,
  undergraduateContext: false,
  subjectMatchScopeApplied: false,
  studentYearOfStudy: null,
  universitySelectionAllowed: true,
  notice: null,
  savingSchool: null,
  onSelectSchool: jest.fn(),
  onChooseSchool: jest.fn(),
  guidanceStudentId: undefined,
  guidanceContext: {
    programmeId: "jamb-sociology",
    jambProgrammeId: "jamb-sociology",
    schoolId: "unilag",
    userType: "jamb",
    className: "ss3_secondary",
    stream: "science",
  },
  router: {} as any,
  focusedGuidance: false,
  viewOnly: false,
  showCareerGuidance: true,
  guidedAdmissionJourney: true,
  colors: LightColors,
};

function renderBody(props: any) {
  return render(<ThemeProvider><ProgrammeDetailBody {...props} /></ThemeProvider>);
}

const selectedSchool = {
  schoolId: "unilag",
  schoolName: "University of Lagos",
  jambProgrammeId: "jamb-sociology",
  universityOlevelRequirement: "Five credits including English and Mathematics.",
  universityUtmeSubjects: "English, Government, and Sociology.",
  universityStructuredSubjectRules: [],
  universityRequirementExceptions: [],
};

// Regression: the trust panel used to render only inside the "requirements" tab,
// which the tab bar never offers, so students never saw it. The component test
// could not catch that, so this renders the real screen body on the reachable tab.
describe("programme page trust panel is reachable", () => {
  it("shows the information status and the report action once a university is selected (overview tab)", () => {
    renderBody({ ...baseProps, tab: "overview", selectedSchool, selectedSchoolId: "unilag" });
    fireEvent.press(screen.getByRole("button", { name: "Where this comes from" }));
    expect(screen.getByText("Information status")).toBeTruthy();
    expect(screen.getByText("Report incorrect information")).toBeTruthy();
    expect(screen.getByLabelText(/^Information status: /)).toBeTruthy();
  });

  it("keeps the panel folded away until it is asked for", () => {
    renderBody({ ...baseProps, tab: "overview", selectedSchool: null });
    expect(screen.queryByText("Information status")).toBeNull();
    expect(screen.queryByText("Report incorrect information")).toBeNull();
  });

  it("shows the panel once, not twice, on the overview tab", () => {
    renderBody({ ...baseProps, tab: "overview", selectedSchool, selectedSchoolId: "unilag" });
    fireEvent.press(screen.getByRole("button", { name: "Where this comes from" }));
    expect(screen.getAllByText("Information status")).toHaveLength(1);
  });
});

describe("subjects that are not clearly recorded", () => {
  const evidence = (layer: string, text: string) => ({ layer, text, sourceFile: "Sciences.pdf", page: 19 });
  const requirements = {
    utmeSubjects: "UTME SUBJECTS",
    olevelRequirement: "Five O-level credits.",
    sourceEvidence: [evidence("utme", "Another programme's subjects."), evidence("olevel", "Five O-level credits.")],
  };
  const school = { ...selectedSchool, universityUtmeSubjects: "UTME SUBJECTS" };
  const other = { ...school, schoolId: "ui", schoolName: "University of Ibadan" };
  const unclear = /^The UTME subjects for this programme are not clearly recorded yet\./;

  it.each([
    ["before a university is chosen", { selectedSchool: null }, 1],
    ["for a chosen university and the general subjects", {}, 2],
    ["on the requirements tab and in the comparison there", { tab: "requirements", comparisonSchools: [school, other] }, 4],
    ["in the comparison window", { tab: "schools", schools: [school, other], comparisonSchools: [school, other], comparisonOpen: true }, 2],
  ])("says so %s", (_where, props, times) => {
    renderBody({ ...baseProps, requirements, selectedSchool: school, selectedSchoolId: "unilag", ...props });
    expect(screen.getAllByText(unclear)).toHaveLength(times);
    expect(screen.queryByText(/UTME SUBJECTS/)).toBeNull();
  });

  it("names no source for them, and keeps the source of the other text", () => {
    renderBody({ ...baseProps, tab: "requirements", requirements, selectedSchool: school, selectedSchoolId: "unilag" });
    fireEvent.press(screen.getByText("View source evidence"));
    expect(screen.getByText("O-level · Sciences.pdf · page 19")).toBeTruthy();
    expect(screen.queryByText(/^UTME · /)).toBeNull();
    expect(screen.queryByText("Another programme's subjects.")).toBeNull();
  });

  it("offers no source evidence when there is none for the rest", () => {
    const only = { ...requirements, olevelRequirement: null, sourceEvidence: [evidence("utme", "Another programme's subjects.")] };
    renderBody({ ...baseProps, tab: "requirements", requirements: only, selectedSchool: school, selectedSchoolId: "unilag" });
    expect(screen.queryByText("View source evidence")).toBeNull();
  });
});

// The brochure rows found by a programme's name are not its rule: "Building" is also an option of Technical Education.
describe("a programme without general subjects on record", () => {
  const evidence = (layer: string, text: string) => ({ layer, text, sourceFile: "Education.pdf", page: 40 });
  const rows = [evidence("utme", "Rows of another programme."), evidence("utme", "More of them."), evidence("olevel", "O-level rows of another programme.")];
  const none = /^No verified subject requirement for the Unified Tertiary Matriculation Examination \(UTME\) is recorded for this programme yet\.$/;
  const show = (requirements: object, school: object = selectedSchool) =>
    renderBody({ ...baseProps, tab: "requirements", requirements: { sourceEvidence: rows, ...requirements }, selectedSchool: school, selectedSchoolId: "unilag" });

  it.each([null, "", "  "])("says that none is recorded (%p) and lists no rows for them", (utmeSubjects) => {
    show({ utmeSubjects, olevelRequirement: "Five O-level credits." });
    expect(screen.getByText(none)).toBeTruthy();
    fireEvent.press(screen.getByText("View source evidence"));
    expect(screen.queryByText(/^UTME · /)).toBeNull();
    expect(screen.getAllByText(/^O-level · /)).toHaveLength(1);
  });

  it("does the same for O-level", () => {
    show({ utmeSubjects: "Physics and two others.", olevelRequirement: null });
    expect(screen.getByText("No verified O-Level requirement is recorded for this programme yet.")).toBeTruthy();
    fireEvent.press(screen.getByText("View source evidence"));
    expect(screen.queryByText(/^O-level · /)).toBeNull();
    expect(screen.getAllByText(/^UTME · /)).toHaveLength(2);
  });

  it("keeps what the university itself records", () => {
    show({ utmeSubjects: null, olevelRequirement: null }, {
      ...selectedSchool, universityUtmeSubjects: "Mathematics, Economics and one other.",
      universityRequirementExceptions: [{ examType: "utme", text: "Lagos accepts Further Mathematics.", parseStatus: "parsed" }],
    });
    expect(screen.getByText("Mathematics, Economics and one other.")).toBeTruthy();
    fireEvent.press(screen.getByText("View source evidence"));
    expect(screen.getByText("Lagos accepts Further Mathematics.")).toBeTruthy();
    expect(screen.queryByText(/of another programme|More of them/)).toBeNull();
  });

  it("lists none for a general text that is garbled, as the page says that none is recorded", () => {
    show({ utmeSubjects: "Physicsand Chemistryand MathematicsOr", olevelRequirement: "Five O-level credits." });
    expect(screen.getByText(none)).toBeTruthy();
    fireEvent.press(screen.getByText("View source evidence"));
    expect(screen.queryByText(/^UTME · /)).toBeNull();
    expect(screen.getAllByText(/^O-level · /)).toHaveLength(1);
  });

  it("shows no note of a university that is still to be reviewed", () => {
    const review = { examType: "utme", text: "To be reviewed.", parseStatus: "needs_review" };
    const nothing = { utmeSubjects: null, olevelRequirement: null };
    const notes = (...universityRequirementExceptions: object[]) => ({ ...selectedSchool, universityRequirementExceptions });
    show(nothing, notes(review));
    expect(screen.queryByText("View source evidence")).toBeNull();
    screen.unmount();
    show(nothing, notes(review, { examType: "utme", text: "Lagos accepts Further Mathematics.", parseStatus: "parsed" }));
    fireEvent.press(screen.getByText("View source evidence"));
    expect(screen.getByText("Lagos accepts Further Mathematics.")).toBeTruthy();
    expect(screen.queryByText("To be reviewed.")).toBeNull();
  });
});
