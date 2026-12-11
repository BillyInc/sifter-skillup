import React from "react";
import { fireEvent, render, waitFor } from "@testing-library/react-native";
import { ThemeProvider } from "@/theme";

const mockRouter = { push: jest.fn(), replace: jest.fn(), back: jest.fn() };
let mockParams: Record<string, string> = {};
let mockUser: { id: string } | null = { id: "u1" };
let mockStarting: unknown = null;
const mockGetStartingPoint = jest.fn(() => Promise.resolve(mockStarting));

jest.mock("expo-router", () => ({ useLocalSearchParams: () => mockParams, useRouter: () => mockRouter }));
jest.mock("@/lib/careerData", () => ({ careerData: { getProgrammesBySubjects: jest.fn(), getSubjectGrades: jest.fn(() => Promise.resolve({ status: "empty", data: null })) } }));
jest.mock("@/lib/api", () => ({ API: {} }));
jest.mock("@/lib/startingPoint", () => ({
  getStartingPoint: () => mockGetStartingPoint(),
  saveStartingPoint: jest.fn(),
}));
jest.mock("@/lib/onboardingDraft", () => ({ clearOnboardingDraft: jest.fn() }));
jest.mock("@/hooks/useAuth", () => ({ useAuth: () => ({ user: mockUser, refreshUser: jest.fn() }) }));
jest.mock("@/components/careerIntelligence", () => ({ invalidateGuidancePathCache: jest.fn() }));
jest.mock("@/components/careerIntelligence/CareerDisclaimer", () => ({ CareerDisclaimer: () => null }));
jest.mock("@/components/onboarding/LiveSubjectMultiSelect", () => ({ LiveSubjectMultiSelect: () => null, MAX_OLEVEL_SUBJECTS: 6 }));
jest.mock("@/lib/exploreNav", () => ({ useExploreNav: () => ({ programme: jest.fn() }) }));
jest.mock("@/lib/adminLearnerAudience", () => ({ adminLearnerAudienceForOrg: () => null }));
jest.mock("@/lib/provisioningData", () => ({ provisioningData: {} }));

import AdmissionBrowseScreen from "./AdmissionBrowseScreen";

const programmeDoor = {
  mode: "programme",
  entry: "programme_search",
  user_type: "senior_secondary",
  class_name: "ss1",
  stream: "art",
  journey_mode: "programme_preview",
};

const renderMatcher = () =>
  render(
    <ThemeProvider>
      <AdmissionBrowseScreen />
    </ThemeProvider>,
  );

describe("matcher reduced-guidance subject notice", () => {
  beforeEach(() => {
    mockRouter.push.mockClear();
    mockRouter.replace.mockClear();
    mockGetStartingPoint.mockClear();
    mockUser = { id: "u1" };
    mockParams = { ...programmeDoor };
    mockStarting = { userType: "senior_secondary", ssClass: "ss1", stream: "art", olevelSubjects: ["English Language", "Mathematics"] };
  });

  it("tells a student with no added subjects what is still available, and Add subjects opens subject mode", async () => {
    const ui = renderMatcher();
    expect(await ui.findByText("No subjects added yet")).toBeTruthy();
    expect(ui.getByText("Programme and university requirements are still available. Add your subjects to see possible matches.")).toBeTruthy();
    // No match, rank or score is implied for a student without subjects.
    expect(ui.queryByText(/possible match(es)?$/i)).toBeNull();
    expect(ui.queryByText(/%/)).toBeNull();
    fireEvent.press(ui.getByTestId("matcher-subject-notice-action"));
    expect(mockRouter.replace).toHaveBeenCalledWith(expect.stringContaining("/admission?mode=subjects&entry=subject_match&user_type=senior_secondary&class_name=ss1&stream=art&exam_type=olevel"));
    // The screen switches to the subject picker itself; the notice is gone and the saved subjects are the editable starting point.
    await waitFor(() => expect(ui.queryByTestId("matcher-subject-notice")).toBeNull());
  });

  it("calls a partial list not enough to match", async () => {
    mockStarting = { userType: "senior_secondary", ssClass: "ss1", stream: "art", olevelSubjects: ["English Language", "Mathematics", "Art", "Government"] };
    const ui = renderMatcher();
    expect(await ui.findByText("Not enough subjects to match yet")).toBeTruthy();
    expect(ui.getByText(/4 O-level subjects \(5 needed\)/)).toBeTruthy();
  });

  it("is hidden once the saved subjects are enough", async () => {
    mockStarting = { userType: "senior_secondary", ssClass: "ss1", stream: "art", olevelSubjects: ["English Language", "Mathematics", "Art", "Government", "Literature"] };
    const ui = renderMatcher();
    await waitFor(() => expect(mockGetStartingPoint).toHaveBeenCalled());
    expect(ui.queryByTestId("matcher-subject-notice")).toBeNull();
  });

  it("is hidden in subject mode (the picker is the action), for guests, admins and undergraduates", async () => {
    mockParams = { ...programmeDoor, mode: "subjects", entry: "subject_match", journey_mode: "", exam_type: "olevel" };
    const inSubjects = renderMatcher();
    await waitFor(() => expect(mockGetStartingPoint).toHaveBeenCalled());
    expect(inSubjects.queryByTestId("matcher-subject-notice")).toBeNull();
    inSubjects.unmount();

    mockGetStartingPoint.mockClear();
    mockUser = null;
    mockParams = { ...programmeDoor };
    const guest = renderMatcher();
    await guest.findByText("Programme name");
    expect(mockGetStartingPoint).not.toHaveBeenCalled();
    expect(guest.queryByTestId("matcher-subject-notice")).toBeNull();
    guest.unmount();

    mockUser = { id: "u1" };
    mockParams = { ...programmeDoor, admin: "1", admin_type: "secondary_school" };
    const admin = renderMatcher();
    await new Promise((r) => setTimeout(r, 20));
    expect(admin.queryByTestId("matcher-subject-notice")).toBeNull();
    admin.unmount();

    mockStarting = { userType: "student", schoolName: "UNILAG" };
    mockParams = { mode: "school", user_type: "student", journey_mode: "undergraduate_programmes" };
    const ug = renderMatcher();
    await new Promise((r) => setTimeout(r, 20));
    expect(ug.queryByTestId("matcher-subject-notice")).toBeNull();
  });
});
