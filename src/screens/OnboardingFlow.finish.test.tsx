/**
 * Finishing onboarding (H2): a failed save must keep the user on the form with
 * an announced error and a Retry, navigate only on success, and never double
 * submit. Draft storage is real (src/lib/onboardingDraft) over an in-memory
 * AsyncStorage; the network and the setup form are fakes.
 */
import React from "react";
import { AccessibilityInfo, StyleSheet } from "react-native";
import { act, fireEvent, render, screen } from "@testing-library/react-native";

import OnboardingFlow, {
  FINISH_ERROR_FORBIDDEN,
  FINISH_ERROR_NAVIGATION,
  FINISH_ERROR_NAVIGATION_ON_DEVICE,
  FINISH_ERROR_NETWORK,
  FINISH_ERROR_SERVER,
  FINISH_ERROR_SESSION,
  REFRESH_USER_TIMEOUT_MS,
} from "@/screens/OnboardingFlow";
import { ApiError } from "@/lib/errors";
import type { StartingPointProfile } from "@/types/onboarding";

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
const mockSaveStartingPoint = jest.fn(async (..._a: unknown[]): Promise<boolean | void> => {});
jest.mock("@/lib/startingPoint", () => ({ saveStartingPoint: (...a: unknown[]) => mockSaveStartingPoint(...a) }));
jest.mock("@/lib/careerData", () => ({ careerData: {} }));
jest.mock("@/lib/provisioningData", () => ({ studentAccountApi: {} }));
const mockSetPending = jest.fn();
jest.mock("@/lib/postAuthRedirect", () => ({ setPendingPostAuthRedirect: (...a: unknown[]) => mockSetPending(...a) }));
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
const FILLED: Partial<StartingPointProfile> = {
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
    ["403", new ApiError("Forbidden", 403), FINISH_ERROR_FORBIDDEN],
    // An organisation's account cannot become a student account: the server's own words.
    ["409", new ApiError("This account belongs to an organisation workspace.", 409), "This account belongs to an organisation workspace."],
  ])("%s: shows an announced error and does not navigate", async (_n, error, copy) => {
    mockComplete.mockRejectedValueOnce(error);
    await flush();
    await press();

    const alert = screen.getByRole("alert");
    expect(alert).toBeTruthy();
    expect(alert.props.accessibilityLiveRegion).toBe("assertive");
    expect(screen.getByText(copy)).toBeTruthy();
    expect(screen.queryByText(/boom|internal|Unauthorized|Forbidden|Network request failed/)).toBeNull();
    expect(mockReplace).not.toHaveBeenCalled();
    expect(mockSetPending).not.toHaveBeenCalled();
    expect(screen.queryByText("Opening your guidance")).toBeNull(); // locked overlay released
    expect(screen.getByTestId("continue")).toBeTruthy(); // still on the form
  });

  it("a refusal offers the way back to the workspace instead of a Retry that cannot work", async () => {
    mockComplete.mockRejectedValueOnce(new ApiError("This account belongs to an organisation workspace.", 409));
    await flush();
    await press();
    expect(screen.queryByText("Retry")).toBeNull();
    fireEvent.press(screen.getByRole("button", { name: "Back to my workspace" }));
    await flush();
    expect(mockComplete.mock.calls.map(([body]) => body.account_type)).toEqual(["student", "institution_admin"]);
    expect(mockReplace.mock.calls).toEqual([["/(admin)/guidance"]]);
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

// The literal wording is asserted (not only the imported constants) so a
// collapsed or swapped message cannot pass by comparing a constant to itself.
describe("failure copy (literal)", () => {
  const cases: [string, unknown, string][] = [
    ["network", new Error("Network request failed"), "We couldn't save your details. Check your connection and try again."],
    ["server", new ApiError("x", 503), "We couldn't save your details right now. Please try again in a moment."],
    ["session (401)", new ApiError("x", 401), "Your session has expired, so your details were not saved. Try again, and if it keeps happening, sign out and sign back in."],
    ["forbidden (403)", new ApiError("x", 403), "Your details were not saved because this account or device isn't permitted to complete this step right now. Please try again in a moment."],
  ];
  it.each(cases)("%s", async (_n, error, text) => {
    mockComplete.mockRejectedValueOnce(error);
    await flush();
    await press();
    expect(screen.getByRole("alert").props.children).toBe(text);
  });

  it("the four messages are distinct and none promises a sign-in button", () => {
    const all = [FINISH_ERROR_NETWORK, FINISH_ERROR_SERVER, FINISH_ERROR_SESSION, FINISH_ERROR_FORBIDDEN];
    expect(new Set(all).size).toBe(4);
    expect(FINISH_ERROR_SESSION).not.toMatch(/Sign in again to continue/);
    expect(FINISH_ERROR_FORBIDDEN).not.toMatch(/session/i);
  });
});

describe("Retry button", () => {
  it("is a 44px minimum target", async () => {
    mockComplete.mockRejectedValueOnce(new Error("offline"));
    await flush();
    await press();
    const retry = screen.getByRole("button", { name: "Retry saving your details" });
    expect(StyleSheet.flatten(retry.props.style).minHeight).toBeGreaterThanOrEqual(44);
  });
});

describe("save failures", () => {
  it("saveStartingPoint rejecting shows the error and never completes the account", async () => {
    mockSaveStartingPoint.mockRejectedValueOnce(new Error("disk full"));
    await flush();
    await press();
    expect(screen.getByRole("alert")).toBeTruthy();
    expect(mockComplete).not.toHaveBeenCalled();
    expect(mockReplace).not.toHaveBeenCalled();
    expect(screen.queryByText("Opening your guidance")).toBeNull();
  });
});

describe("failures after the account is completed", () => {
  const expectCleanSuccess = () => {
    expect(screen.queryByRole("alert")).toBeNull();
    expect(mockReplace).toHaveBeenCalledTimes(1);
    expect(mockComplete).toHaveBeenCalledTimes(1);
  };

  it("refreshUser rejecting: no alert, one navigation, draft still cleared", async () => {
    mockRefreshUser.mockRejectedValueOnce(new Error("refresh failed"));
    await flush();
    await press();
    expectCleanSuccess();
    expect(mockStore.get(KEY)).toBeUndefined();
  });

  it("setPendingPostAuthRedirect throwing: no alert, one navigation, refresh and draft clear still run", async () => {
    mockSetPending.mockImplementationOnce(() => { throw new Error("storage"); });
    await flush();
    await press();
    expectCleanSuccess();
    expect(mockRefreshUser).toHaveBeenCalledTimes(1);
    expect(mockStore.get(KEY)).toBeUndefined();
  });

  it("the draft clear failing: no alert, one navigation", async () => {
    const drafts = jest.requireActual("@/lib/onboardingDraft");
    const spy = jest.spyOn(drafts, "clearOnboardingDraft").mockRejectedValueOnce(new Error("storage"));
    await flush();
    await press();
    spy.mockRestore();
    expectCleanSuccess();
  });
});

describe("refreshUser that never settles", () => {
  afterEach(() => jest.useRealTimers());

  it("navigates once after the timeout, not before, and with no alert", async () => {
    jest.useFakeTimers();
    mockRefreshUser.mockReturnValueOnce(new Promise<void>(() => {}));
    await act(async () => { await Promise.resolve(); });
    fireEvent.press(screen.getByTestId("continue"));
    await act(async () => { await jest.advanceTimersByTimeAsync(REFRESH_USER_TIMEOUT_MS - 1000); });
    expect(mockReplace).not.toHaveBeenCalled();
    expect(screen.getByText("Opening your guidance")).toBeTruthy();

    await act(async () => { await jest.advanceTimersByTimeAsync(1500); });
    expect(mockReplace).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole("alert")).toBeNull();
    expect(screen.queryByText("Opening your guidance")).toBeNull();
    await act(async () => { await jest.advanceTimersByTimeAsync(60000); });
    expect(mockReplace).toHaveBeenCalledTimes(1);
  });

  it("a refresh that settles quickly does not wait for the timeout", async () => {
    jest.useFakeTimers();
    await act(async () => { await Promise.resolve(); });
    fireEvent.press(screen.getByTestId("continue"));
    await act(async () => { await jest.advanceTimersByTimeAsync(10); });
    expect(mockReplace).toHaveBeenCalledTimes(1);
  });
});

describe("router.replace throwing", () => {
  it("releases the overlay, shows a retry-able error, and Retry only repeats the navigation", async () => {
    mockReplace.mockImplementationOnce(() => { throw new Error("no route"); });
    await flush();
    await press();
    expect(screen.getByText(FINISH_ERROR_NAVIGATION)).toBeTruthy();
    expect(screen.getByRole("alert")).toBeTruthy();
    expect(screen.queryByText("Opening your guidance")).toBeNull();
    expect(mockComplete).toHaveBeenCalledTimes(1);

    fireEvent.press(screen.getByRole("button", { name: "Try opening the next screen again" }));
    await flush();
    expect(mockComplete).toHaveBeenCalledTimes(1); // not saved twice
    expect(mockSaveStartingPoint).toHaveBeenCalledTimes(1);
    expect(mockReplace).toHaveBeenCalledTimes(2);
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it.each([[false, FINISH_ERROR_NAVIGATION_ON_DEVICE], [true, FINISH_ERROR_NAVIGATION]])("says where the details are (on the account: %s)", async (onAccount, copy) => {
    mockSaveStartingPoint.mockResolvedValueOnce(onAccount);
    mockReplace.mockImplementationOnce(() => { throw new Error("no route"); });
    await flush();
    await press();
    expect(screen.getByText(copy)).toBeTruthy();
    expect(copy.includes("were saved")).toBe(onAccount);
  });
});

describe("focus after a failure (WCAG 2.4.3)", () => {
  const rn = jest.requireActual("react-native");
  const nativeSpies = () => {
    jest.spyOn(rn, "findNodeHandle").mockReturnValue(7);
    return jest.spyOn(AccessibilityInfo, "setAccessibilityFocus").mockImplementation(() => {});
  };
  afterEach(() => {
    jest.restoreAllMocks();
    rn.Platform.OS = "ios";
  });

  it("native: moves accessibility focus to Retry after a failure and again after a second failure", async () => {
    const spy = nativeSpies();
    mockComplete.mockRejectedValueOnce(new Error("offline")).mockRejectedValueOnce(new Error("offline"));
    await flush();
    await press();
    expect(screen.getByRole("alert")).toBeTruthy();
    expect(spy).toHaveBeenCalledTimes(1);
    expect(spy).toHaveBeenCalledWith(7);

    fireEvent.press(screen.getByRole("button", { name: "Retry saving your details" }));
    await flush();
    expect(screen.getByRole("alert")).toBeTruthy(); // failed again
    expect(spy).toHaveBeenCalledTimes(2);
  });

  it("web: calls focus() on the Retry button after a failure and after a second failure", async () => {
    rn.Platform.OS = "web";
    // The jest host mock for View carries the focus() method the ref exposes.
    const focus = jest.spyOn(rn.View.prototype, "focus").mockImplementation(() => {});
    const native = nativeSpies();
    mockComplete.mockRejectedValueOnce(new Error("offline")).mockRejectedValueOnce(new Error("offline"));
    await flush();
    await press();
    expect(focus).toHaveBeenCalledTimes(1);

    fireEvent.press(screen.getByRole("button", { name: "Retry saving your details" }));
    await flush();
    expect(screen.getByRole("alert")).toBeTruthy();
    expect(focus).toHaveBeenCalledTimes(2);
    expect(native).not.toHaveBeenCalled(); // web uses DOM focus only
  });

  it("does not move focus on success", async () => {
    const spy = nativeSpies();
    await flush();
    await press();
    expect(spy).not.toHaveBeenCalled();
  });
});

describe("a school claim code still to be used", () => {
  const CODE = "PROBE-SS2-0123456789AB";

  it("setup ends on My school with the code, which is never queued in storage", async () => {
    screen.unmount();
    render(<OnboardingFlow initialPersona="senior_secondary" initialProfile={FILLED} claimCode={CODE} />);
    await flush();
    await press();
    expect(mockReplace.mock.calls).toEqual([[`/(tabs)/settings/my-school?claim=${CODE}`]]);
    expect(JSON.stringify([mockSetPending.mock.calls, [...mockStore]])).not.toContain(CODE);
  });

  it("a value that is not a code changes nothing", async () => {
    screen.unmount();
    render(<OnboardingFlow initialPersona="senior_secondary" initialProfile={FILLED} claimCode="../../admin" />);
    await flush();
    await press();
    expect(mockReplace).toHaveBeenCalledTimes(1);
    expect(String(mockReplace.mock.calls[0][0])).not.toMatch(/my-school|admin/);
  });
});
