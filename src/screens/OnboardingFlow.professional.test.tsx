/**
 * The professional setup is reachable and saves as its own user type: the
 * professional form renders, Continue saves userType "professional"
 * (a student-side account, no new account type), and the professional lands on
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
jest.mock("@/components/onboarding/GraduateSetupForm", () => ({ GraduateSetupForm: () => null }));
jest.mock("@/components/onboarding/ProfessionalSetupForm", () => ({
  ProfessionalSetupForm: ({ value, onChange, onContinue }: any) => {
    const { Text, TouchableOpacity, View } = jest.requireActual("react-native");
    const R = jest.requireActual("react");
    return R.createElement(
      View,
      null,
      R.createElement(Text, { testID: "professional-form" }, JSON.stringify(value)),
      R.createElement(
        TouchableOpacity,
        { testID: "pick", onPress: () => onChange({ professionalStack: { role: "Nurse", items: ["Triage"] }, professionalGoal: "explore_transition" }) },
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

const PRO = { userType: "professional" } as const;

it("renders the professional form for the professional persona only", () => {
  render(<OnboardingFlow initialPersona="professional" initialProfile={PRO} />);
  expect(screen.getByTestId("professional-form")).toBeTruthy();
  expect(screen.queryByTestId("undergrad-form")).toBeNull();
});

it("offers no school code to a professional", () => {
  render(<OnboardingFlow initialPersona="professional" initialProfile={PRO} />);
  expect(screen.queryByText(/school code/i)).toBeNull();
});

it("saves userType professional with the device-only stack, completes as a student-side account and opens Home", async () => {
  render(<OnboardingFlow initialPersona="professional" initialProfile={PRO} />);
  fireEvent.press(screen.getByTestId("pick"));
  fireEvent.press(screen.getByTestId("continue"));
  await flush();
  await flush();
  expect(mockSave).toHaveBeenCalledTimes(1);
  expect(mockSave.mock.calls[0][0]).toMatchObject({
    userType: "professional",
    professionalStack: { role: "Nurse", items: ["Triage"] },
    professionalGoal: "explore_transition",
  });
  expect(mockSave.mock.calls[0][1]).toBe("u1");
  expect(mockComplete.mock.calls[0][0]).toEqual({ account_type: "student" });
  expect(mockPending.mock.calls[0][0]).toBe("/(tabs)/home");
});

it("a change of type that was not saved is reported and onboarding is not completed", async () => {
  const { TypeChangeNotSavedError } = jest.requireActual("@/lib/startingPoint");
  mockSave.mockRejectedValueOnce(new TypeChangeNotSavedError());
  render(<OnboardingFlow initialPersona="professional" initialProfile={PRO} />);
  fireEvent.press(screen.getByTestId("continue"));
  await flush();
  expect(screen.getByText(/couldn't confirm the change, so your work stack may still be saved. Try again, or choose another starting point/)).toBeTruthy();
  expect(mockComplete).not.toHaveBeenCalled();
  expect(mockReplace).not.toHaveBeenCalled();
});
