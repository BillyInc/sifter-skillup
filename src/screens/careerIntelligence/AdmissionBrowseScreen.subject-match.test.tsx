import React from "react";
import { Text } from "react-native";
import { fireEvent, render, waitFor } from "@testing-library/react-native";

const mockRouter = { push: jest.fn(), replace: jest.fn(), back: jest.fn() };
const mockExploreNav = { programme: jest.fn() };
const mockGetProgrammesBySubjects = jest.fn();
const mockParams = {
  mode: "subjects",
  exam_type: "olevel",
  user_type: "senior_secondary",
  class_name: "ss1",
  stream: "science",
  journey_mode: "guided_subject_discovery",
  subjects: "",
  olevel_subjects: "English Language,Mathematics,Biology,Chemistry,Physics",
};

jest.mock("expo-router", () => ({ useFocusEffect: (run: () => void) => require("react").useEffect(run, [run]), useLocalSearchParams: () => mockParams, useRouter: () => mockRouter }));
jest.mock("@/lib/careerData", () => ({ careerData: { getProgrammesBySubjects: (...args: unknown[]) => mockGetProgrammesBySubjects(...args) } }));
jest.mock("@/lib/api", () => ({ API: {} }));
jest.mock("@/lib/startingPoint", () => ({ getStartingPoint: jest.fn(), readStartingPoint: jest.fn(), saveStartingPoint: jest.fn() }));
jest.mock("@/lib/onboardingDraft", () => ({ clearOnboardingDraft: jest.fn() }));
jest.mock("@/hooks/useAuth", () => ({ useAuth: () => ({ user: null, refreshUser: jest.fn() }) }));
jest.mock("@/components/careerIntelligence", () => ({ invalidateGuidancePathCache: jest.fn() }));
jest.mock("@/components/careerIntelligence/CareerDisclaimer", () => ({ CareerDisclaimer: () => null }));
jest.mock("@/components/onboarding/LiveSubjectMultiSelect", () => ({ LiveSubjectMultiSelect: () => null, MAX_OLEVEL_SUBJECTS: 6 }));
jest.mock("@/lib/exploreNav", () => ({ useExploreNav: () => mockExploreNav }));
jest.mock("@/lib/adminLearnerAudience", () => ({ adminLearnerAudienceForOrg: () => null }));
jest.mock("@/lib/provisioningData", () => ({ provisioningData: {} }));
jest.mock("@expo/vector-icons", () => ({ Feather: () => null }));
jest.mock("@/theme", () => ({
  Brand: { primary: "#f80", primaryDeep: "#a50" },
  FontSize: { xs: 10, sm: 12, md: 14, lg: 16 },
  FontWeight: { bold: "700", heavy: "800" },
  Radius: { sm: 6, md: 8 },
  Spacing: { xs: 3, sm: 6, md: 10, lg: 14, xl: 18 },
  CompassFonts: {},
  Navy: { base: "#000B22", text: "#fff", soft: "#ccc", link: "#8ab8ff", line: "#26355c" },
  webContainer: () => ({}),
  useTheme: () => ({ colors: {
    accent: "#f80", bg: "#fff", border: "#ddd", card: "#fff", goldSoft: "#fcf3dd",
    surface: { subtle: "#eee" }, accentRole: { action: "#05a", fill: "#a50", onFill: "#fff" }, borderRole: { subtle: "#ddd" }, textRole: { primary: "#111", secondary: "#333", muted: "#666" }, success: "#0a0", warning: "#a50", text: "#111", textInverse: "#fff", textMuted: "#666", textSoft: "#333",
  } }),
}));

import AdmissionBrowseScreen from "./AdmissionBrowseScreen";

describe("AdmissionBrowseScreen subject-match programme rows", () => {
  beforeEach(() => {
    mockGetProgrammesBySubjects.mockReset();
    mockExploreNav.programme.mockReset();
    mockGetProgrammesBySubjects.mockResolvedValue({
      status: "real",
      data: [{
        id: "jamb-sociology",
        jambProgrammeId: "jamb-sociology",
        jambName: "Sociology",
        matchedSubjectCount: 5,
        matchedSubjects: ["English Language", "Mathematics", "Biology", "Chemistry", "Physics"],
        matchBasis: "national_and_university_specific",
        universitySpecificMatchSchoolIds: ["uni-local-match"],
        schoolOfferings: [
          { schoolId: "uni-national-match", schoolName: "National University", programmeName: "Sociology", universityEligibilityStatus: "none" },
          { schoolId: "uni-local-match", schoolName: "Local University", programmeName: "Sociology", universityEligibilityStatus: "eligible_local_rule" },
          { schoolId: "uni-local-gap", schoolName: "Gap University", programmeName: "Sociology", universityEligibilityStatus: "local_rule_gap" },
        ],
      }],
      meta: {},
    });
  });

  it("shows programme results before university names and carries matching university scope to the programme preview", async () => {
    const ui = render(<AdmissionBrowseScreen />);

    await waitFor(() => expect(ui.getByText("Sociology")).toBeTruthy());
    expect(ui.getByRole("button", { name: "See this programme Sociology" })).toBeTruthy();
    expect(ui.queryByText("National University")).toBeNull();
    expect(ui.queryByText("Local University")).toBeNull();
    expect(ui.queryByText("Gap University")).toBeNull();

    fireEvent.press(ui.getByRole("button", { name: "See this programme Sociology" }));

    await waitFor(() => expect(mockExploreNav.programme).toHaveBeenCalled());
    const [, programmeId, context] = mockExploreNav.programme.mock.calls[0];
    expect(programmeId).toBe("jamb-sociology");
    expect(context).toEqual(expect.objectContaining({
      userType: "senior_secondary",
      className: "ss1",
      stream: "science",
      subjectMatchOlevel: ["English Language", "Mathematics", "Biology", "Chemistry", "Physics"],
      subjectMatchScopeApplied: true,
      subjectMatchSchoolIds: ["uni-national-match", "uni-local-match"],
      subjectMatchBasis: "national_and_university_specific",
    }));
  });

  it("does not point to a programme name box that is not on the subjects screen", async () => {
    mockGetProgrammesBySubjects.mockResolvedValueOnce({ status: "real", data: [], meta: {} });
    const ui = render(<AdmissionBrowseScreen />);
    await waitFor(() => expect(ui.getByText("None of the stored programme rules accept this subject combination. You can change a subject and try again.")).toBeTruthy());
    expect(ui.queryByText(/programme name above/)).toBeNull();
  });

  it("the shared actionBtn style (Find, Search, Continue, See this programme) is a 44px target", () => {
    // The Continue button needs the full subject-selection flow to render, so the
    // shared style that carries the rule is checked directly.
    const source = require("fs").readFileSync(require("path").join(__dirname, "AdmissionBrowseScreen.tsx"), "utf8") as string;
    const block = /actionBtn: \{([\s\S]*?)\n  \},/.exec(source)?.[1] ?? "";
    expect(block).toMatch(/minHeight: 44/);
    // and the Continue button really uses that style
    expect(source).toMatch(/accessibilityLabel="Continue"[\s\S]{0,400}styles\.actionBtn/);
  });

  it("uses the exact offered programme name without exposing its university before programme selection", async () => {
    mockGetProgrammesBySubjects.mockResolvedValueOnce({
      status: "real",
      data: [{
        id: "jamb-sociology",
        jambProgrammeId: "jamb-sociology",
        jambName: null,
        studentName: null,
        matchedSubjectCount: 5,
        matchedSubjects: [],
        matchBasis: "university_specific",
        universitySpecificMatchSchoolIds: ["uni-ilorin"],
        schoolOfferings: [{
          schoolId: "uni-ilorin",
          schoolName: "ILORIN",
          programmeName: "Sociology",
          studentName: "Sociology",
          universityEligibilityStatus: "eligible_local_rule",
        }],
      }],
      meta: {},
    });

    const ui = render(<AdmissionBrowseScreen />);
    await waitFor(() => expect(ui.getByText("Sociology")).toBeTruthy());
    expect(ui.getByRole("button", { name: "See this programme Sociology" })).toBeTruthy();
    expect(ui.queryByText("Programme")).toBeNull();
    expect(ui.queryByText("ILORIN")).toBeNull();

    fireEvent.press(ui.getByRole("button", { name: "See this programme Sociology" }));
    await waitFor(() => expect(mockExploreNav.programme).toHaveBeenCalled());
    expect(mockExploreNav.programme).toHaveBeenCalledWith(expect.anything(), "jamb-sociology", expect.objectContaining({
      subjectMatchBasis: "university_specific",
      subjectMatchScopeApplied: true,
      subjectMatchSchoolIds: ["uni-ilorin"],
    }));
  });

  it("labels each row with its grade check and never hides a row", async () => {
    mockGetProgrammesBySubjects.mockResolvedValueOnce({
      status: "real",
      data: ["met", "not_met", "unknown"].map((status, n) => ({
        id: `p${n}`, jambProgrammeId: `p${n}`, jambName: `Programme ${n}`,
        matchedSubjectCount: 5, matchedSubjects: [], matchBasis: "olevel",
        eligibilityStatus: status === "not_met" ? "olevel_grade_not_met" : undefined,
        gradeCheck: { status, conditions: [{ kind: "credit_subject", status, required: "r", note: `Reason ${status}.` }] },
      })),
      meta: {},
    });
    const ui = render(<AdmissionBrowseScreen />);
    await waitFor(() => expect(ui.getByText("Programme 2")).toBeTruthy());
    expect(ui.getByText("Programme 0")).toBeTruthy();
    expect(ui.getByText("Programme 1")).toBeTruthy();
    expect(ui.getByText("Grades meet this requirement")).toBeTruthy();
    expect(ui.getAllByText("Grades may not meet this requirement").length).toBeGreaterThan(0);
    expect(ui.getByText("Add your grade to check")).toBeTruthy();
    expect(ui.getByText(/A grade you entered may be too low/)).toBeTruthy();
  });
});
