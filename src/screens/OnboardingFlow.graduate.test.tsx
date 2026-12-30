/**
 * The graduate setup is reachable and saves as its own user type: the graduate
 * form (not the undergraduate one) renders, Continue saves userType "graduate"
 * (a student-side account, no new account type), and the graduate lands on
 * Home. Network and the setup forms are fakes.
 */
import React from "react";
import { act, fireEvent, render, screen } from "@testing-library/react-native";

import OnboardingFlow from "@/screens/OnboardingFlow";

jest.mock("@react-native-async-storage/async-storage", () => ({
  __esModule: true,
  default: { getItem: async () => null, setItem: async () => undefined, removeItem: async () => undefined },
}));
const mockReplace = jest.fn();
const mockComplete = jest.fn();
jest.mock("@/lib/api", () => ({
  request: jest.fn(async () => null),
  API: { completeOnboarding: (...a: unknown[]) => mockComplete(...a) },
}));
jest.mock("@/hooks/useAuth", () => ({
  useAuth: () => ({ user: { id: "u1" }, refreshUser: jest.fn(async () => {}) }),
}));
jest.mock("@/hooks/useResponsive", () => ({ useResponsive: () => ({ isDesktop: false }) }));
jest.mock("expo-router", () => ({ useRouter: () => ({ replace: mockReplace }) }));
jest.mock("@/components/onboarding/OnboardingBackGuard", () => ({ OnboardingBackGuard: () => null }));
const mockSave = jest.fn(async (..._a: unknown[]) => {});
jest.mock("@/lib/startingPoint", () => ({ saveStartingPoint: (...a: unknown[]) => mockSave(...a) }));
jest.mock("@/lib/careerData", () => ({ careerData: {} }));
jest.mock("@/lib/provisioningData", () => ({ studentAccountApi: {} }));
const mockPending = jest.fn();
jest.mock("@/lib/postAuthRedirect", () => ({ setPendingPostAuthRedirect: (...a: unknown[]) => mockPending(...a) }));
jest.mock("@/components/onboarding/SeniorSecondaryExploreSetupForm", () => ({ SeniorSecondaryExploreSetupForm: () => null }));
jest.mock("@/components/onboarding/JambSetupForm", () => ({ JambSetupForm: () => null }));
jest.mock("@/components/onboarding/CurrentStudentSetupForm", () => ({
  CurrentStudentSetupForm: () => {
    const { Text } = jest.requireActual("react-native");
    return jest.requireActual("react").createElement(Text, { testID: "undergrad-form" }, "undergrad");
  },
}));
jest.mock("@/components/onboarding/GraduateSetupForm", () => ({
  GraduateSetupForm: ({ value, onChange, onContinue }: any) => {
    const { Text, TouchableOpacity, View } = jest.requireActual("react-native");
    const R = jest.requireActual("react");
    return R.createElement(
      View,
      null,
      R.createElement(Text, { testID: "graduate-form" }, JSON.stringify(value)),
      R.createElement(
        TouchableOpacity,
        { testID: "pick", onPress: () => onChange({ programmeName: "Sociology", intendedJambProgrammeId: "j1" }) },
        R.createElement(Text, null, "pick"),
      ),
      R.createElement(TouchableOpacity, { testID: "continue", onPress: onContinue }, R.createElement(Text, null, "Continue")),
    );
  },
}));

const flush = () => act(async () => { await new Promise((r) => setTimeout(r, 0)); });

beforeEach(() => {
  jest.clearAllMocks();
  mockComplete.mockResolvedValue({});
});

it("renders the graduate form for the graduate persona and not the undergraduate one", () => {
  render(<OnboardingFlow initialPersona="graduate" initialProfile={{ userType: "graduate" }} />);
  expect(screen.getByTestId("graduate-form")).toBeTruthy();
  expect(screen.queryByTestId("undergrad-form")).toBeNull();
});

it("does not offer a school code to a graduate, but still does to an undergraduate", () => {
  const grad = render(<OnboardingFlow initialPersona="graduate" initialProfile={{ userType: "graduate" }} />);
  expect(screen.queryByText(/school code/i)).toBeNull();
  grad.unmount();
  render(<OnboardingFlow initialPersona="student" initialProfile={{ userType: "student" }} />);
  expect(screen.getByText(/Have a school code\?/)).toBeTruthy();
});

it("still renders the undergraduate form for the student persona", () => {
  render(<OnboardingFlow initialPersona="student" initialProfile={{ userType: "student" }} />);
  expect(screen.getByTestId("undergrad-form")).toBeTruthy();
  expect(screen.queryByTestId("graduate-form")).toBeNull();
});

it("saves userType graduate with the chosen programme, completes as a student-side account and opens Home", async () => {
  render(<OnboardingFlow initialPersona="graduate" initialProfile={{ userType: "graduate" }} />);
  fireEvent.press(screen.getByTestId("pick"));
  fireEvent.press(screen.getByTestId("continue"));
  await flush();
  await flush();
  expect(mockSave).toHaveBeenCalledTimes(1);
  expect(mockSave.mock.calls[0][0]).toMatchObject({
    userType: "graduate",
    programmeName: "Sociology",
    intendedJambProgrammeId: "j1",
  });
  expect(mockSave.mock.calls[0][1]).toBe("u1");
  expect(mockComplete).toHaveBeenCalledTimes(1);
  expect(mockComplete.mock.calls[0][0]).toEqual({ account_type: "student" });
  expect(mockPending.mock.calls[0][0]).toBe("/(tabs)/home");
});

it("a graduate who skips the programme still completes and reaches Home", async () => {
  render(<OnboardingFlow initialPersona="graduate" initialProfile={{ userType: "graduate" }} />);
  fireEvent.press(screen.getByTestId("continue"));
  await flush();
  await flush();
  expect(mockSave.mock.calls[0][0]).toMatchObject({ userType: "graduate" });
  expect((mockSave.mock.calls[0][0] as { intendedJambProgrammeId?: string }).intendedJambProgrammeId).toBeUndefined();
  expect(mockPending.mock.calls[0][0]).toBe("/(tabs)/home");
});
