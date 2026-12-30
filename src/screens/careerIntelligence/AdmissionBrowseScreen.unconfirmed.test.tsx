import React from "react";
import { render } from "@testing-library/react-native";
import { ThemeProvider } from "@/theme";

const mockRouter = { push: jest.fn(), replace: jest.fn(), back: jest.fn() };
let mockParams: Record<string, string> = {};
let mockUser: { id: string } | null = { id: "u1" };
let mockStarting: unknown = null;
const mockGetStartingPoint = jest.fn((..._args: unknown[]) => Promise.resolve(mockStarting));
const mockCheckedWriteHeaders = jest.fn(async (_id?: string | null): Promise<Record<string, string> | undefined> => ({ Authorization: "Bearer checked" }));
class MockSessionChangedError extends Error {}

jest.mock("expo-router", () => ({ useFocusEffect: (run: () => void) => require("react").useEffect(run, [run]), useLocalSearchParams: () => mockParams, useRouter: () => mockRouter }));
jest.mock("@/lib/careerData", () => ({ careerData: { getProgrammesBySubjects: jest.fn(), getSubjectGrades: jest.fn(() => Promise.resolve({ status: "empty", data: null })) } }));
jest.mock("@/lib/api", () => ({ API: {} }));
jest.mock("@/lib/startingPoint", () => ({
  getStartingPoint: (...args: unknown[]) => mockGetStartingPoint(...args),
  readStartingPoint: async (...args: unknown[]) => ({ profile: (await mockGetStartingPoint(...args)) ?? null, answered: true }),
  saveStartingPoint: jest.fn(),
}));
jest.mock("@/lib/onboardingDraft", () => ({
  clearOnboardingDraft: jest.fn(),
  checkedWriteHeaders: (id?: string | null) => mockCheckedWriteHeaders(id),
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
jest.mock("@/lib/exploreNav", () => ({ useExploreNav: () => ({ programme: jest.fn() }) }));
jest.mock("@/lib/provisioningData", () => ({ provisioningData: { getGuidancePath: jest.fn(() => Promise.resolve(null)) } }));

import AdmissionBrowseScreen from "./AdmissionBrowseScreen";

const open = (params: Record<string, string>) => {
  mockParams = { mode: "subjects", admin: "1", class_name: "ss2", stream: "science", user_type: "senior_secondary", focus: "guidance", guidance_target: "self", ...params };
  return render(<ThemeProvider><AdmissionBrowseScreen /></ThemeProvider>);
};
const BLOCKED = "Organisation context unavailable";

describe("admin guidance without a confirmed organisation type", () => {
  it.each([["ss2", "science"], ["jamb", ""], ["undergraduate", ""]])("continues anonymous guidance for %s", async (class_name, stream) => {
    const ui = open({ class_name, stream });
    expect(ui.queryByText(BLOCKED)).toBeNull();
    expect(ui.queryByText("Who are you guiding?")).toBeNull();
  });

  it("asks for the stage, without JS, when the link names a JS one", () => {
    const ui = open({ class_name: "js2" });
    expect(ui.getByText("Who are you guiding?")).toBeTruthy();
    expect(ui.queryByText(/JS ?[123]/)).toBeNull();
  });

  it("stays closed for a named student, no target, or a type it does not know", () => {
    const closed: Record<string, string>[] = [{ guidance_target: "authorised_student", guidance_student_id: "s1" }, { guidance_target: "" }, { guidance_student_id: "s1" }, { admin_type: "employer" }];
    for (const params of closed) {
      const ui = open(params);
      expect(ui.getByText(BLOCKED)).toBeTruthy();
      ui.unmount();
    }
  });
});
