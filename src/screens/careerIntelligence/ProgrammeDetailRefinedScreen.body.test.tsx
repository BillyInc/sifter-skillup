import React from "react";
import { StyleSheet } from "react-native";
import { fireEvent, render, screen, within } from "@testing-library/react-native";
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
  DegreeSkills: ({ completed }: { completed?: boolean }) => {
    const ReactActual = jest.requireActual("react");
    const { Text } = jest.requireActual("react-native");
    return ReactActual.createElement(Text, null, completed ? "What this programme covers" : "What you will study");
  },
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
  // The real panel is covered by ProgrammeDetailRefinedScreen.trust.test.tsx.
  ProgrammeTrustPanel: () => null,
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

// The programme tray starts collapsed to its icon dock (programmeTrayMode
// "icon"); a learner opens it by pressing the dock, as these tests do.
const pageOrder = (lines: string[]) => {
  const headings = screen.getAllByRole("header").map((node) => String(node.props.children));
  return lines.every((line, index) => headings.indexOf(line) >= 0 && (!index || headings.indexOf(line) > headings.indexOf(lines[index - 1])));
};
const press = (name: string) => fireEvent.press(screen.getByRole("button", { name }));

function openLearningPlanTray() {
  expect(screen.queryByTestId("guided-learning-tray")).toBeNull();
  fireEvent.press(screen.getByRole("button", { name: /^Open learning plan tray/ }));
  expect(screen.getByTestId("guided-learning-tray")).toBeTruthy();
}

describe("programme preview and university downstream", () => {
  beforeEach(() => mockExploreNav.domain.mockReset());

  it("shows what the programme asks for and the fields it leads to before a university is chosen", () => {
    renderBody(baseProps);

    expect(pageOrder(["What this is", "What you may need to add", "Where it can take you"])).toBe(true);
    expect(screen.getByText("General UTME subjects")).toBeTruthy();
    expect(screen.getByText("See universities that offer it")).toBeTruthy();
    expect(screen.getByText("Five O-level credits.")).toBeTruthy();
    expect(screen.getByText("Directly connected to this programme")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Social Sciences & Behavioural Research" })).toBeTruthy();
    expect(screen.queryByText("What you already have")).toBeNull();
    fireEvent.press(screen.getByText("See universities that offer it"));
    expect(baseProps.onChooseSchool).toHaveBeenCalled();
  });

  it("keeps the full description and the reading list one press away", () => {
    renderBody({ ...baseProps, undergraduateContext: true, universitySelectionAllowed: false });
    expect(screen.getByText(/^Sociology is part of the social sciences/)).toBeTruthy();
    expect(screen.queryByTestId("programme-books-link")).toBeNull();
    expect(screen.queryByText("How sociologists investigate")).toBeNull();
    press("More about what you will study");
    expect(screen.getByTestId("programme-books-link")).toBeTruthy();
    expect(screen.getByText("How sociologists investigate")).toBeTruthy();
  });

  it("says which subjects the reader chose, and how many fields there are after the first five", () => {
    const domains = Array.from({ length: 8 }, (_, i) => ({ domainId: `D10${i}`, domainName: `Field ${i}`, matchType: i ? "functional" : "direct", courseAnchors: [], explanation: `Reason ${i}.` }));
    renderBody({ ...baseProps, data: { ...baseProps.data, domains }, guidanceContext: { ...baseProps.guidanceContext, subjectMatchUtme: ["Biology", "Physics"], subjectMatchOlevel: ["Physics"] } });
    expect(screen.getByText("You chose Biology, Physics.")).toBeTruthy();
    expect(screen.getAllByRole("button", { name: /^Field \d/ })).toHaveLength(5);
    press("See all 8 fields");
    expect(screen.getAllByRole("button", { name: /^Field \d/ })).toHaveLength(8);
    expect(screen.queryByText(/Reason 7/)).toBeNull();
    press("Why these fields?");
    expect(screen.getByText(/Reason 7/)).toBeTruthy();
  });

  it("treats the programme as completed background for a graduate, with no admission wording or promise", () => {
    renderBody({
      ...baseProps,
      secondaryUniversityFlow: false,
      undergraduateContext: true,
      graduateContext: true,
      universitySelectionAllowed: false,
      selectedSchool: null,
    });
    press("More about what it covers");
    expect(screen.queryByText(/what you will (study|learn)/i)).toBeNull();
    expect(screen.queryByText(/what you will learn/)).toBeNull();
    expect(screen.queryByText(/Choose a university/i)).toBeNull();
    expect(screen.queryByText(/requirements/i)).toBeNull();
  });

  it("keeps the forward-looking heading for an undergraduate", () => {
    renderBody({
      ...baseProps,
      secondaryUniversityFlow: false,
      undergraduateContext: true,
      graduateContext: false,
      universitySelectionAllowed: false,
      selectedSchool: null,
    });
    expect(screen.getByRole("button", { name: "More about what you will study" })).toBeTruthy();
    expect(screen.queryByText("More about what it covers")).toBeNull();
  });

  it("starts undergraduate tray with the programme and does not invent university context when none was selected", () => {
    renderBody({
      ...baseProps,
      secondaryUniversityFlow: false,
      undergraduateContext: true,
      universitySelectionAllowed: false,
      selectedSchool: null,
    });

    openLearningPlanTray();
    expect(screen.getByText(/Programme: Sociology/)).toBeTruthy();
    expect(screen.queryByText(/Institution:/)).toBeNull();
  });

  it("carries an earlier selected university into an undergraduate programme tray", () => {
    const selectedSchool = {
      schoolId: "unilag",
      schoolName: "University of Lagos",
      universityOlevelRequirement: "Five credits including English and Mathematics.",
      universityUtmeSubjects: "English, Government, and Sociology.",
      universityStructuredSubjectRules: [],
      universityRequirementExceptions: [],
    };
    renderBody({
      ...baseProps,
      secondaryUniversityFlow: false,
      undergraduateContext: true,
      universitySelectionAllowed: false,
      selectedSchool: null,
      trayInstitution: selectedSchool,
    });

    openLearningPlanTray();
    expect(screen.getByText(/Programme: Sociology/)).toBeTruthy();
    expect(screen.getByText(/Institution: University of Lagos/)).toBeTruthy();
  });

  it("carries the institution of the learning plan into the programme-first tray on secondary routes", () => {
    const selectedSchool = {
      schoolId: "unilag",
      schoolName: "University of Lagos",
      universityOlevelRequirement: "Five credits including English and Mathematics.",
      universityUtmeSubjects: "English, Government, and Sociology.",
      universityStructuredSubjectRules: [],
      universityRequirementExceptions: [],
    };
    const view = renderBody({ ...baseProps, selectedSchool, selectedSchoolId: "unilag", trayInstitution: selectedSchool });

    openLearningPlanTray();
    expect(screen.getByText(/Programme: Sociology/)).toBeTruthy();
    expect(screen.getByText(/Institution: University of Lagos/)).toBeTruthy();
    // A university that is only on the page, and not in the plan, is not ticked.
    view.rerender(<ThemeProvider><ProgrammeDetailBody {...({ ...baseProps, selectedSchool, selectedSchoolId: "unilag", trayInstitution: null } as any)} /></ThemeProvider>);
    expect(screen.queryByText(/Institution: University of Lagos/)).toBeNull();
  });

  it("shows this university's requirements before D078 and carries route context", () => {
    const selectedSchool = {
      schoolId: "unilag",
      schoolName: "University of Lagos",
      universityOlevelRequirement: "Five credits including English and Mathematics.",
      universityUtmeSubjects: "English, Government, and another social science subject.",
      universityStructuredSubjectRules: [],
      universityRequirementExceptions: [],
    };
    renderBody({ ...baseProps, selectedSchool, selectedSchoolId: "unilag" });

    expect(screen.getByText("This university's O-level requirements")).toBeTruthy();
    expect(screen.getByText("Five credits including English and Mathematics.")).toBeTruthy();
    expect(screen.getByText("This university's UTME subjects")).toBeTruthy();
    expect(screen.getByText("English, Government, and another social science subject.")).toBeTruthy();
    expect(screen.getByText("The general rule, before this university's own conditions")).toBeTruthy();
    expect(pageOrder(["What you may need to add", "What this is", "Where it can take you"])).toBe(true);
    fireEvent.press(screen.getByRole("button", { name: "Social Sciences & Behavioural Research" }));

    expect(mockExploreNav.domain).toHaveBeenCalledWith(expect.anything(), "D078", expect.objectContaining({
      programmeId: "jamb-sociology",
      jambProgrammeId: "jamb-sociology",
      schoolId: "unilag",
      userType: "jamb",
      className: "ss3_secondary",
      stream: "science",
    }));
  });

  it("does not show D078 when the selected programme has no reviewed D078 link", () => {
    const selectedSchool = {
      schoolId: "unilag",
      schoolName: "University of Lagos",
      universityOlevelRequirement: "Five credits including English and Mathematics.",
      universityUtmeSubjects: "English, Government, and another social science subject.",
      universityStructuredSubjectRules: [],
      universityRequirementExceptions: [],
    };
    renderBody({
      ...baseProps,
      data: { ...baseProps.data, domains: [] },
      selectedSchool,
      selectedSchoolId: "unilag",
    });

    expect(screen.queryByText("Where it can take you")).toBeNull();
    expect(screen.queryByText("Social Sciences & Behavioural Research")).toBeNull();
  });

  it("compares two universities side by side with their own requirement text", () => {
    const universities = [
      {
        schoolId: "unilag",
        schoolName: "University of Lagos",
        universityOlevelRequirement: "UNILAG: five credits including English and Mathematics.",
        universityUtmeSubjects: "UNILAG: English, Government, and Sociology.",
        universityStructuredSubjectRules: [],
        universityRequirementExceptions: [],
      },
      {
        schoolId: "ui",
        schoolName: "University of Ibadan",
        universityOlevelRequirement: "UI: five credits including English and three Arts subjects.",
        universityUtmeSubjects: "UI: English, Government, and Economics.",
        universityStructuredSubjectRules: [],
        universityRequirementExceptions: [],
      },
    ];
    renderBody({
      ...baseProps,
      tab: "schools",
      earlySecondary: true,
      schools: universities,
      universitySearchResults: universities,
      comparisonSchools: universities,
      comparisonSchoolIds: ["unilag", "ui"],
      comparisonOpen: true,
    });

    expect(screen.getByText("Compare selected universities")).toBeTruthy();
    expect(screen.getByText("UNILAG: English, Government, and Sociology.")).toBeTruthy();
    expect(screen.getByText("UNILAG: five credits including English and Mathematics.")).toBeTruthy();
    expect(screen.getByText("UI: English, Government, and Economics.")).toBeTruthy();
    expect(screen.getByText("UI: five credits including English and three Arts subjects.")).toBeTruthy();
    // Several long cards are taller than a phone: they scroll below the header.
    const scroll = screen.getByLabelText("Universities being compared");
    expect(within(scroll).getAllByRole("radio")).toHaveLength(2);
    expect(within(scroll).queryByLabelText("Close comparison")).toBeNull();
    expect(StyleSheet.flatten(scroll.props.style)).toMatchObject({ flexShrink: 1 });
  });

  it("does not speak of a chosen university where none is asked for, when no field is recorded", () => {
    renderBody({ ...baseProps, data: { ...baseProps.data, domains: [] }, undergraduateContext: true, universitySelectionAllowed: false });
    expect(screen.queryByText("Where it can take you")).toBeNull();
    expect(screen.queryByText(/No reviewed/)).toBeNull();
    expect(screen.queryByText(/this university/)).toBeNull();
  });

  it("names the exam of a rule as people write it", () => {
    const rules = [{ examType: "olevel", scope: "partial", text: "Five credits" }, { examType: "utme", scope: "full", text: "Three subjects" }];
    const ruled = [["unilag", "University of Lagos"], ["ui", "University of Ibadan"]].map(([schoolId, schoolName]) => ({ schoolId, schoolName, universityStructuredSubjectRules: rules }));
    renderBody({ ...baseProps, earlySecondary: true, tab: "schools", schools: ruled, universitySearchResults: ruled, comparisonSchools: ruled, comparisonSchoolIds: ["unilag", "ui"], comparisonOpen: true });
    expect(screen.getAllByText("O-level subject group")).toHaveLength(2);
    expect(screen.getAllByText("UTME rule")).toHaveLength(2);
    expect(screen.queryByText(/OLEVEL/)).toBeNull();
  });
});

describe("wording that fits every reader", () => {
  const field = (domainId: string, matchType: string) => ({ domainId, domainName: `Field ${domainId}`, matchType, courseAnchors: [] });
  const data = { ...baseProps.data, id: "jamb-archaeology", name: "Archaeology", studentName: "Archaeology", domains: [field("D001", "direct"), field("D002", "functional"), field("D003", "adjacent")] };
  const undergraduate = { ...baseProps, data, programmeName: "Archaeology", undergraduateContext: true, secondaryUniversityFlow: false, universitySelectionAllowed: false };

  it("describes a field by the programme, not by what the reader has studied", () => {
    renderBody(undergraduate);
    expect(screen.getByText("Directly connected to this programme")).toBeTruthy();
    expect(screen.getByText("Related to what this programme teaches")).toBeTruthy();
    expect(screen.queryByText(/you studied|You learned/i)).toBeNull();
  });

  it("names what is studied only when it is recorded", () => {
    renderBody(undergraduate);
    expect(screen.queryByText("What this is")).toBeNull();
    expect(screen.queryByText(/You study/)).toBeNull();
    screen.unmount();
    renderBody({ ...undergraduate, data: { ...data, curriculumContract: { status: "available", abilities: [], outcomes: [{ outcomeId: "o1", courseCode: "SOC 301", displayGroup: "sociology_programme", courseTitle: "Research Methods", studentText: "Collect evidence for a research question.", dataState: "source_backed" }] } } });
    expect(screen.getByText(/^You study: /)).toBeTruthy();
  });
});
