/** Programme search: the exact name comes first, and opening one keeps the results in the history. */
import React from "react";
import { fireEvent, render } from "@testing-library/react-native";
import { ThemeProvider } from "@/theme";

const mockRouter = { push: jest.fn(), replace: jest.fn(), back: jest.fn() };
const mockParams: Record<string, string> = { mode: "programme", q: "computer", focus: "guidance", user_type: "senior_secondary", class_name: "ss1" };
const mockUser: { id: string } | null = { id: "u1" };
const mockStarting: unknown = { userType: "senior_secondary", ssClass: "ss1" };
const mockAnswer = { answered: true };
const mockGetStartingPoint = jest.fn((..._args: unknown[]) => Promise.resolve(mockStarting));
class MockSessionChangedError extends Error {}

jest.mock("expo-router", () => ({ useFocusEffect: (run: () => void) => require("react").useEffect(run, [run]), useLocalSearchParams: () => mockParams, useRouter: () => mockRouter }));
jest.mock("@/lib/careerData", () => ({ careerData: { searchJambProgrammes: jest.fn(async () => ({ status: "real", data: [{ id: "p2", jambProgrammeId: "p2", jambName: "Computer Engineering" }, { id: "p1", jambProgrammeId: "p1", jambName: "Computer" }] })), getSubjectGrades: jest.fn(() => Promise.resolve({ status: "empty", data: null })) } }));
jest.mock("@/lib/featureFlags", () => ({ featureFlags: { jsUserTypes: false } }));
jest.mock("@/lib/api", () => ({ API: {} }));
jest.mock("@/lib/startingPoint", () => ({
  getStartingPoint: (...args: unknown[]) => mockGetStartingPoint(...args),
  readStartingPoint: async (...args: unknown[]) => ({ profile: (await mockGetStartingPoint(...args)) ?? null, ...mockAnswer }),
  saveStartingPoint: jest.fn(),
}));
jest.mock("@/lib/onboardingDraft", () => ({
  clearOnboardingDraft: jest.fn(),
  checkedWriteHeaders: async () => undefined,
  SessionChangedError: MockSessionChangedError,
  FINISH_ERROR_SESSION_CHANGED: "session changed",
}));
// A fresh user object on every render, as a context consumer can see: the read must key on the id.
jest.mock("@/hooks/useAuth", () => ({ useAuth: () => ({ user: mockUser ? { ...mockUser } : null, refreshUser: jest.fn() }) }));
jest.mock("@/components/careerIntelligence", () => ({ invalidateGuidancePathCache: jest.fn() }));
jest.mock("@/components/careerIntelligence/CareerDisclaimer", () => ({ CareerDisclaimer: () => null }));
jest.mock("@/components/onboarding/LiveSubjectMultiSelect", () => ({
  LiveSubjectMultiSelect: ({ examType, value }: { examType: string; value?: string[] }) => {
    const { Text } = jest.requireActual("react-native");
    const R = jest.requireActual("react");
    return R.createElement(Text, { testID: `picker-${examType}` }, (value ?? []).join(","));
  },
  MAX_OLEVEL_SUBJECTS: 6,
}));
jest.mock("@/lib/adminLearnerAudience", () => ({ adminLearnerAudienceForOrg: () => null }));
jest.mock("@/lib/provisioningData", () => ({ provisioningData: {} }));

import AdmissionBrowseScreen from "./AdmissionBrowseScreen";

it.each(["programme_search", "programme_and_university"])("opens a programme from setup guidance (%s) so that Back returns to the results", async (entry) => {
  mockParams.entry = entry;
  mockRouter.push.mockClear();
  const ui = render(<ThemeProvider><AdmissionBrowseScreen /></ThemeProvider>);
  await ui.findByText("Computer Engineering");
  const actions = ui.getAllByText("Select");
  expect(ui.getAllByText(/^Computer( Engineering)?$/).map((node) => node.props.children)).toEqual(["Computer", "Computer Engineering"]);
  fireEvent.press(actions[0]);
  expect(mockRouter.push).toHaveBeenCalledWith(expect.stringMatching(/explore\/programme\/p1\?.*focus=guidance/));
  expect(mockRouter.replace).not.toHaveBeenCalled();
});
