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
function openLearningPlanTray() {
  expect(screen.queryByTestId("guided-learning-tray")).toBeNull();
  fireEvent.press(screen.getByRole("button", { name: /^Open learning plan tray/ }));
  expect(screen.getByTestId("guided-learning-tray")).toBeTruthy();
}

describe("programme preview and university downstream", () => {
  beforeEach(() => mockExploreNav.domain.mockReset());

  it("shows the general programme preview without domain cards before university selection", () => {
    renderBody(baseProps);

    expect(screen.getByText("Before you choose a university")).toBeTruthy();
    expect(screen.getByText("General UTME subjects")).toBeTruthy();
    expect(screen.getByText("View universities")).toBeTruthy();
    expect(screen.queryByText("What this programme can lead to")).toBeNull();
    expect(screen.queryByText("See how Sociology continues in this field")).toBeNull();
    fireEvent.press(screen.getByText("View universities"));
    expect(baseProps.onChooseSchool).toHaveBeenCalled();
  });

  it("places the compact Books entry after the programme overview", () => {
    const rendered = renderBody({ ...baseProps, undergraduateContext: true, universitySelectionAllowed: false });
    expect(screen.getByTestId("programme-books-link")).toBeTruthy();
    const renderedTree = JSON.stringify(rendered.toJSON());
    expect(renderedTree.indexOf("Programme overview")).toBeGreaterThanOrEqual(0);
    expect(renderedTree.indexOf("Programme overview")).toBeLessThan(renderedTree.indexOf("Books"));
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
    expect(screen.getByText("What this programme covers")).toBeTruthy();
    expect(screen.queryByText("What you will study")).toBeNull();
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
    expect(screen.getByText("What you will study")).toBeTruthy();
    expect(screen.queryByText("What this programme covers")).toBeNull();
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
    expect(screen.getByText("General programme subjects, before this university's own conditions")).toBeTruthy();
    fireEvent.press(screen.getByRole("button", { name: "See how Sociology continues in this field" }));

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

    expect(screen.getByText("What this programme can lead to")).toBeTruthy();
    expect(screen.queryByText("See how Sociology continues in this field")).toBeNull();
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
    expect(screen.getByText(/No reviewed field path is stored/)).toBeTruthy();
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

  it("points to themes only when there are some", () => {
    renderBody(undergraduate);
    expect(screen.queryByText(/The themes below/)).toBeNull();
    expect(screen.getByText("Read about Archaeology and the fields it can lead to.")).toBeTruthy();
  });
});
