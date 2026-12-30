/**
 * JS1 / JS2 / JS3 through OnboardingFlow: the JS form renders (and no other),
 * finish saves userType js1-js3 with no stream/subjects/programme/grades even if
 * a stale draft carried them, completes as a student-side account, and opens
 * Explore (never an admission route). A failed save shows the existing finish
 * error and does not navigate. Network and the setup forms are fakes.
 */
import React from "react";
import { act, fireEvent, render, screen } from "@testing-library/react-native";

import OnboardingFlow, { nextHrefForStartingPoint, onboardingDraftChoiceKey } from "@/screens/OnboardingFlow";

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
  GraduateSetupForm: () => {
    const { Text } = jest.requireActual("react-native");
    return jest.requireActual("react").createElement(Text, { testID: "graduate-form" }, "graduate");
  },
}));
jest.mock("@/components/onboarding/JuniorSecondarySetupForm", () => ({
  JuniorSecondarySetupForm: ({ value, onChange, onContinue }: any) => {
    const { Text, TouchableOpacity, View } = jest.requireActual("react-native");
    const R = jest.requireActual("react");
    return R.createElement(
      View,
      null,
      R.createElement(Text, { testID: "js-form" }, JSON.stringify(value)),
      R.createElement(
        TouchableOpacity,
        { testID: "pick", onPress: () => onChange({ secondarySchoolId: "s1", secondarySchoolName: "Probe JSS", interestAreas: ["Drawing"] }) },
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
  mockSave.mockResolvedValue(undefined);
});

it.each(["js1", "js2", "js3"] as const)("%s: renders the JS form and not the SS, undergraduate or graduate forms", (stage) => {
  render(<OnboardingFlow initialPersona={stage} initialProfile={{ userType: stage }} />);
  expect(screen.getByTestId("js-form")).toBeTruthy();
  expect(screen.queryByTestId("undergrad-form")).toBeNull();
  expect(screen.queryByTestId("graduate-form")).toBeNull();
});

it.each(["js1", "js2", "js3"] as const)("%s: saves the user type with school and interests only, completes as a student and opens Explore", async (stage) => {
  render(<OnboardingFlow initialPersona={stage} initialProfile={{ userType: stage }} />);
  fireEvent.press(screen.getByTestId("pick"));
  fireEvent.press(screen.getByTestId("continue"));
  await flush();
  await flush();
  expect(mockSave).toHaveBeenCalledTimes(1);
  const saved = mockSave.mock.calls[0][0] as Record<string, unknown>;
  expect(saved).toMatchObject({ userType: stage, secondarySchoolId: "s1", interestAreas: ["Drawing"] });
  for (const k of ["ssClass", "stream", "olevelSubjects", "jambSubjects", "olevelGrades", "intendedProgramme", "intendedJambProgrammeId", "ssDoor"]) {
    expect(k in saved).toBe(false);
  }
  expect(mockSave.mock.calls[0][1]).toBe("u1");
  expect(mockComplete.mock.calls[0][0]).toEqual({ account_type: "student" });
  expect(mockPending.mock.calls[0][0]).toBe("/(tabs)/explore");
  expect(mockReplace).toHaveBeenCalledWith("/(tabs)/explore");
});

it("a JS student with nothing filled in still completes", async () => {
  render(<OnboardingFlow initialPersona="js2" initialProfile={{ userType: "js2" }} />);
  fireEvent.press(screen.getByTestId("continue"));
  await flush();
  await flush();
  expect(mockSave.mock.calls[0][0]).toMatchObject({ userType: "js2" });
  expect(mockReplace).toHaveBeenCalledWith("/(tabs)/explore");
});

it("strips a stream, subjects and programme that a stale profile carried before saving", async () => {
  render(
    <OnboardingFlow
      initialPersona="js3"
      initialProfile={{
        userType: "js3",
        ssClass: "ss1",
        stream: "science",
        olevelSubjects: ["Mathematics"],
        intendedProgramme: "Law",
        intendedJambProgrammeId: "p1",
      }}
    />,
  );
  fireEvent.press(screen.getByTestId("continue"));
  await flush();
  await flush();
  const saved = mockSave.mock.calls[0][0] as Record<string, unknown>;
  expect(saved.userType).toBe("js3");
  for (const k of ["ssClass", "stream", "olevelSubjects", "intendedProgramme", "intendedJambProgrammeId"]) {
    expect(k in saved).toBe(false);
  }
});

it("a failed save shows the finish error, does not complete and does not navigate", async () => {
  mockSave.mockRejectedValueOnce(new Error("offline"));
  render(<OnboardingFlow initialPersona="js1" initialProfile={{ userType: "js1" }} />);
  fireEvent.press(screen.getByTestId("continue"));
  await flush();
  await flush();
  expect(screen.getByText(/couldn't save your details/i)).toBeTruthy();
  expect(mockComplete).not.toHaveBeenCalled();
  expect(mockReplace).not.toHaveBeenCalled();
});

it("a double press saves once", async () => {
  render(<OnboardingFlow initialPersona="js1" initialProfile={{ userType: "js1" }} />);
  fireEvent.press(screen.getByTestId("continue"));
  fireEvent.press(screen.getByTestId("continue"));
  await flush();
  await flush();
  expect(mockSave).toHaveBeenCalledTimes(1);
});

it("a school code is still offered to a JS student (school owners provision JS stages)", () => {
  render(<OnboardingFlow initialPersona="js1" initialProfile={{ userType: "js1" }} />);
  expect(screen.getByText(/Have a school code\?/)).toBeTruthy();
});

describe("nextHrefForStartingPoint and onboardingDraftChoiceKey", () => {
  it.each(["js1", "js2", "js3"] as const)("%s goes to Explore with no admission, programme or subject parameters", (stage) => {
    const href = nextHrefForStartingPoint({ userType: stage, stream: "science", olevelSubjects: ["Mathematics"], intendedJambProgrammeId: "p1" } as any);
    expect(href).toBe("/(tabs)/explore");
  });
  it("other user types are unchanged", () => {
    expect(nextHrefForStartingPoint({ userType: "graduate" } as any)).toBe("/(tabs)/home");
    expect(nextHrefForStartingPoint({ userType: "senior_secondary", ssClass: "ss1" } as any)).toContain("/(tabs)/explore/admission");
  });
  it("the draft key of a JS stage is its own user type", () => {
    for (const s of ["js1", "js2", "js3"]) {
      expect(onboardingDraftChoiceKey({ userType: s as any })).toBe(s);
      expect(onboardingDraftChoiceKey(undefined, s)).toBe(s);
    }
    expect(onboardingDraftChoiceKey({ userType: "senior_secondary" })).toBeUndefined();
  });
});
