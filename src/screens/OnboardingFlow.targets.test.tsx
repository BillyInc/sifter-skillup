/**
 * Hit size of the OnboardingFlow chrome: "Back to user selection", the school
 * code Show toggle and its Hide button, each at least 44 px. Setup forms and
 * the network are fakes; styles are read off the rendered controls.
 */
import React from "react";
import { StyleSheet } from "react-native";
import { fireEvent, render, screen } from "@testing-library/react-native";

import OnboardingFlow from "@/screens/OnboardingFlow";
import { TOUCH_TARGET_MIN } from "@/theme/touchTarget";

jest.mock("@react-native-async-storage/async-storage", () => ({
  __esModule: true,
  default: { getItem: async () => null, setItem: async () => undefined, removeItem: async () => undefined },
}));
jest.mock("@/lib/api", () => ({ request: jest.fn(async () => null), API: { completeOnboarding: jest.fn() } }));
jest.mock("@/hooks/useAuth", () => ({ useAuth: () => ({ user: { id: "u1" }, refreshUser: jest.fn(async () => {}) }) }));
jest.mock("@/hooks/useResponsive", () => ({ useResponsive: () => ({ isDesktop: false }) }));
jest.mock("expo-router", () => ({ useRouter: () => ({ replace: jest.fn() }) }));
jest.mock("@/components/onboarding/OnboardingBackGuard", () => ({ OnboardingBackGuard: () => null }));
jest.mock("@/lib/startingPoint", () => ({ saveStartingPoint: jest.fn(async () => {}) }));
jest.mock("@/lib/careerData", () => ({ careerData: {} }));
jest.mock("@/lib/provisioningData", () => ({ studentAccountApi: {} }));
jest.mock("@/lib/postAuthRedirect", () => ({ setPendingPostAuthRedirect: jest.fn() }));
jest.mock("@/components/onboarding/SeniorSecondaryExploreSetupForm", () => ({ SeniorSecondaryExploreSetupForm: () => null }));
jest.mock("@/components/onboarding/JambSetupForm", () => ({ JambSetupForm: () => null }));
jest.mock("@/components/onboarding/CurrentStudentSetupForm", () => ({ CurrentStudentSetupForm: () => null }));

const flat = (node: { props: { style?: unknown } }) => StyleSheet.flatten(node.props.style as never) as Record<string, any>;

beforeEach(() => {
  render(<OnboardingFlow initialPersona="senior_secondary" onBackToChoices={() => {}} />);
});

describe("OnboardingFlow progress", () => {
  it("does not render a meaningless single-step 'Step 1 of 1' stepper", () => {
    expect(screen.queryByText(/Step \d+ of \d+/)).toBeNull();
  });
});

describe("OnboardingFlow control sizes", () => {
  it("Back to user selection is a button at least 44 high", () => {
    expect(flat(screen.getByRole("button", { name: "Back to user selection" })).minHeight).toBeGreaterThanOrEqual(TOUCH_TARGET_MIN);
  });

  it("the school code toggle is at least 44 high", () => {
    expect(flat(screen.getByRole("button", { name: /Have a school code/ })).minHeight).toBeGreaterThanOrEqual(TOUCH_TARGET_MIN);
  });

  it("Hide school code is at least 44 x 44", () => {
    fireEvent.press(screen.getByRole("button", { name: /Have a school code/ }));
    const hide = flat(screen.getByRole("button", { name: "Hide school code" }));
    expect(hide.minHeight).toBeGreaterThanOrEqual(TOUCH_TARGET_MIN);
    expect(hide.minWidth).toBeGreaterThanOrEqual(TOUCH_TARGET_MIN);
  });
});
