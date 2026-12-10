/**
 * Finishing onboarding (H2): a failed save must keep the user on the form with
 * an announced error and a Retry, navigate only on success, and never double
 * submit. Draft storage is real (src/lib/onboardingDraft) over an in-memory
 * AsyncStorage; the network and the setup form are fakes.
 */
import React from "react";
import { act, fireEvent, render, screen } from "@testing-library/react-native";

import OnboardingFlow, {
  FINISH_ERROR_NETWORK,
  FINISH_ERROR_SERVER,
  FINISH_ERROR_SESSION,
} from "@/screens/OnboardingFlow";
import { ApiError } from "@/lib/errors";

const mockStore = new Map<string, string>();
jest.mock("@react-native-async-storage/async-storage", () => ({
  __esModule: true,
  default: {
    getItem: async (k: string) => (mockStore.has(k) ? mockStore.get(k)! : null),
    setItem: async (k: string, v: string) => void mockStore.set(k, v),
    removeItem: async (k: string) => void mockStore.delete(k),
  },
}));
const mockReplace = jest.fn();
let mockOnContinue: () => void = () => {};
const mockRefreshUser = jest.fn(async () => {});
const mockComplete = jest.fn();
jest.mock("@/lib/api", () => ({
  request: jest.fn(async () => null),
  API: { completeOnboarding: (...a: unknown[]) => mockComplete(...a) },
}));
jest.mock("@/hooks/useAuth", () => ({
  useAuth: () => ({ user: { id: "u1" }, refreshUser: mockRefreshUser }),
}));
jest.mock("@/hooks/useResponsive", () => ({ useResponsive: () => ({ isDesktop: false }) }));
jest.mock("expo-router", () => ({ useRouter: () => ({ replace: mockReplace }) }));
jest.mock("@/components/onboarding/OnboardingBackGuard", () => ({ OnboardingBackGuard: () => null }));
const mockSaveStartingPoint = jest.fn(async () => {});
jest.mock("@/lib/startingPoint", () => ({ saveStartingPoint: (...a: unknown[]) => mockSaveStartingPoint(...a) }));
jest.mock("@/lib/careerData", () => ({ careerData: {} }));
jest.mock("@/lib/provisioningData", () => ({ studentAccountApi: {} }));
const mockSetPending = jest.fn();
jest.mock("@/lib/postAuthRedirect", () => ({ setPendingPostAuthRedirect: (...a: unknown[]) => mockSetPending(...a) }));
jest.mock("@/components/onboarding/primitives", () => ({ Stepper: () => null }));
jest.mock("@/components/onboarding/SeniorSecondaryExploreSetupForm", () => ({
  SeniorSecondaryExploreSetupForm: ({ value, onChange, onContinue }: any) => {
    const { Text, TouchableOpacity, View } = jest.requireActual("react-native");
    const R = jest.requireActual("react");
    mockOnContinue = onContinue;
    return R.createElement(
      View,
      null,
      R.createElement(Text, { testID: "profile" }, JSON.stringify(value)),
      R.createElement(TouchableOpacity, { testID: "edit", onPress: () => onChange({ stream: "art" }) }, R.createElement(Text, null, "edit")),
      R.createElement(TouchableOpacity, { testID: "continue", onPress: onContinue }, R.createElement(Text, null, "Continue")),
    );
  },
}));
jest.mock("@/components/onboarding/JambSetupForm", () => ({ JambSetupForm: () => null }));
jest.mock("@/components/onboarding/CurrentStudentSetupForm", () => ({ CurrentStudentSetupForm: () => null }));

const KEY = "@levelup_onboarding_draft_v1:u1";
const FILLED = {
  userType: "senior_secondary" as const,
  ssClass: "ss1" as const,
  preferredSchool: "Probe School",
  preferredSchoolId: "probe-1",
  intendedProgramme: "Probe Programme",
  intendedJambProgrammeId: "jamb-probe",
  stream: "science",
  olevelSubjects: ["English Language", "Mathematics", "Biology", "Chemistry", "Physics"],
};
const flush = () => act(async () => { await new Promise((r) => setTimeout(r, 0)); });
const shown = () => JSON.parse(screen.getByTestId("profile").props.children);
const press = async () => { fireEvent.press(screen.getByTestId("continue")); await flush(); };

function deferred() {
  let resolve!: () => void;
  let reject!: (e: unknown) => void;
  const promise = new Promise<void>((res, rej) => { resolve = res; reject = rej; });
  return { promise, resolve, reject };
}

beforeEach(() => {
  mockStore.clear();
  jest.clearAllMocks();
  mockComplete.mockResolvedValue({});
  render(<OnboardingFlow initialPersona="senior_secondary" initialProfile={FILLED} />);
});

describe("failed finish", () => {
  it.each([
    ["offline / timeout (no response)", new Error("Network request failed"), FINISH_ERROR_NETWORK],
    ["500", new ApiError("boom <html>internal</html>", 500), FINISH_ERROR_SERVER],
    ["401", new ApiError("Unauthorized", 401), FINISH_ERROR_SESSION],
  ])("%s: shows an announced error and does not navigate", async (_n, error, copy) => {
    mockComplete.mockRejectedValueOnce(error);
    await flush();
    await press();

    const alert = screen.getByRole("alert");
    expect(alert).toBeTruthy();
    expect(alert.props.accessibilityLiveRegion).toBe("assertive");
    expect(screen.getByText(copy)).toBeTruthy();
    expect(screen.queryByText(/boom|internal|Unauthorized|Network request failed/)).toBeNull();
    expect(mockReplace).not.toHaveBeenCalled();
    expect(mockSetPending).not.toHaveBeenCalled();
    expect(screen.queryByText("Opening your guidance")).toBeNull(); // locked overlay released
    expect(screen.getByTestId("continue")).toBeTruthy(); // still on the form
  });

  it("keeps the entered data and the saved draft", async () => {
    mockComplete.mockRejectedValueOnce(new Error("offline"));
    await flush();
    fireEvent.press(screen.getByTestId("edit"));
    await flush();
    await press();

    expect(shown()).toMatchObject({ ...FILLED, stream: "art" });
    const draft = JSON.parse(mockStore.get(KEY) ?? "null");
    expect(draft.studentProfile).toMatchObject({ ...FILLED, stream: "art" });
  });

  it("Retry re-submits the same payload, then navigates exactly once and clears the draft", async () => {
    mockComplete.mockRejectedValueOnce(new Error("offline"));
    await flush();
    await press();
    expect(mockSaveStartingPoint).toHaveBeenCalledTimes(1);
    const first = (mockSaveStartingPoint.mock.calls[0] as any[])[0];

    fireEvent.press(screen.getByRole("button", { name: "Retry saving your details" }));
    await flush();

    expect(mockComplete).toHaveBeenCalledTimes(2);
    const second = (mockSaveStartingPoint.mock.calls[1] as any[])[0];
    expect(second).toEqual(first);
    expect(mockReplace).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole("alert")).toBeNull();
    expect(mockStore.get(KEY)).toBeUndefined(); // success clears the draft
  });

  it("a failure never reaches the draft-clearing or redirect-queueing success path", async () => {
    mockComplete.mockRejectedValueOnce(new Error("offline"));
    await flush();
    await press();
    expect(mockRefreshUser).not.toHaveBeenCalled();
    expect(mockStore.get(KEY)).toBeDefined();
  });
});

describe("in-flight and success", () => {
  it("a double press makes exactly one request and navigates once", async () => {
    const gate = deferred();
    mockComplete.mockReturnValueOnce(gate.promise);
    await flush();
    act(() => { mockOnContinue(); mockOnContinue(); }); // same tick, before any re-render
    await flush();
    fireEvent.press(screen.getByTestId("continue"));
    expect(screen.getByText("Opening your guidance")).toBeTruthy();
    expect(mockComplete).toHaveBeenCalledTimes(1);
    expect(mockSaveStartingPoint).toHaveBeenCalledTimes(1);

    await act(async () => { gate.resolve(); });
    await flush();
    expect(mockComplete).toHaveBeenCalledTimes(1);
    expect(mockReplace).toHaveBeenCalledTimes(1);
  });

  it("a double press while the first attempt is failing still sends one request", async () => {
    const gate = deferred();
    mockComplete.mockReturnValueOnce(gate.promise);
    await flush();
    act(() => { mockOnContinue(); mockOnContinue(); });
    await act(async () => { gate.reject(new Error("offline")); });
    await flush();
    expect(mockComplete).toHaveBeenCalledTimes(1);
    expect(screen.getByRole("alert")).toBeTruthy();
  });

  it("success navigates once and shows no error", async () => {
    await flush();
    await press();
    expect(mockComplete).toHaveBeenCalledWith({ account_type: "student" });
    expect(mockSetPending).toHaveBeenCalledTimes(1);
    expect(mockReplace).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("clears the previous error as soon as a new attempt starts", async () => {
    mockComplete.mockRejectedValueOnce(new Error("offline"));
    const gate = deferred();
    await flush();
    await press();
    expect(screen.getByRole("alert")).toBeTruthy();
    mockComplete.mockReturnValueOnce(gate.promise);
    fireEvent.press(screen.getByRole("button", { name: "Retry saving your details" }));
    await flush();
    expect(screen.queryByRole("alert")).toBeNull();
    await act(async () => { gate.resolve(); });
  });
});
