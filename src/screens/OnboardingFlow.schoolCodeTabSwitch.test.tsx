/**
 * Two tabs, one stored token. The student form is open for u1 and the school
 * code is entered; another tab signed in as u2. Linking the school must send
 * NOTHING under u2's token (the code is u1's), must show the session-changed
 * alert, and must keep the code. The REAL request() runs with a stubbed fetch,
 * so the Authorization header override is what is asserted.
 */
import React from "react";
import { act, fireEvent, render, screen } from "@testing-library/react-native";

import OnboardingFlow from "@/screens/OnboardingFlow";
import { FINISH_ERROR_SESSION_CHANGED, cancelPendingOnboardingDraft } from "@/lib/onboardingDraft";
import { harness, jwt, resetHarness, writes, wrote } from "@/lib/testing/staleTabHarness";

jest.mock("expo-secure-store", () => require("@/lib/testing/staleTabHarness").secureStoreMock);
jest.mock("@/lib/deviceId", () => ({ getOrCreateDeviceId: jest.fn().mockResolvedValue("device-1") }));
jest.mock("@/lib/config", () => ({ API_BASE: "https://example.invalid" }));
const mockStore = new Map<string, string>();
jest.mock("@react-native-async-storage/async-storage", () => ({
  __esModule: true,
  default: {
    getItem: async (k: string) => (mockStore.has(k) ? mockStore.get(k)! : null),
    setItem: async (k: string, v: string) => void mockStore.set(k, v),
    removeItem: async (k: string) => void mockStore.delete(k),
  },
}));
jest.mock("@/hooks/useAuth", () => ({
  useAuth: () => ({ user: { id: "u1" }, refreshUser: jest.fn(async () => {}) }),
}));
jest.mock("@/hooks/useResponsive", () => ({ useResponsive: () => ({ isDesktop: false }) }));
jest.mock("expo-router", () => ({ useRouter: () => ({ replace: jest.fn() }) }));
jest.mock("@/components/onboarding/OnboardingBackGuard", () => ({ OnboardingBackGuard: () => null }));
jest.mock("@/lib/postAuthRedirect", () => ({ setPendingPostAuthRedirect: jest.fn() }));
jest.mock("@/components/onboarding/SeniorSecondaryExploreSetupForm", () => ({ SeniorSecondaryExploreSetupForm: () => null }));
jest.mock("@/components/onboarding/JambSetupForm", () => ({ JambSetupForm: () => null }));
jest.mock("@/components/onboarding/CurrentStudentSetupForm", () => ({ CurrentStudentSetupForm: () => null }));

const CODE = "SCHOOL-PRIVATE1";
const flush = () => act(async () => { await new Promise((r) => setTimeout(r, 0)); });

async function openTabA() {
  render(<OnboardingFlow initialPersona={"senior_secondary" as any} initialProfile={{ userType: "senior_secondary" as const, ssClass: "ss1" as const }} />);
  await flush(); // the form mount reads the draft, which binds the session it opened under
  fireEvent.press(screen.getByText(/Have a school code/));
  fireEvent.changeText(screen.getByPlaceholderText("SCHOOL-XXXXXXXX"), CODE);
  await flush();
}
const link = async () => { fireEvent.press(screen.getByRole("button", { name: "Link school code" })); await flush(); await flush(); };

beforeEach(() => {
  mockStore.clear();
  cancelPendingOnboardingDraft();
  resetHarness(jwt("u1"));
  harness.responses.push(["/api/provisioning/students/affiliate", { school_id: "s1", school_name: "Some School", consent_required: false }]);
});

describe("student school-code link with another account's token stored (stale tab)", () => {
  it("control: the same user's token links the school, under that token", async () => {
    await openTabA();
    await link();
    const sent = wrote("/api/provisioning/students/affiliate");
    expect(sent).toHaveLength(1);
    expect(sent[0].auth).toBe(`Bearer ${jwt("u1")}`);
    expect(sent[0].body).toContain(CODE);
    expect(screen.getByText("Linked to Some School.")).toBeTruthy();
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("B's token stored: nothing is sent, no code or u2 token reaches fetch, the alert shows", async () => {
    await openTabA();
    harness.token = jwt("u2");
    harness.seen.length = 0;
    await link();

    expect(writes()).toHaveLength(0);
    expect(harness.seen.filter((r) => r.path.includes("affiliate"))).toHaveLength(0);
    const everything = JSON.stringify(harness.seen);
    expect(everything).not.toContain(jwt("u2"));
    expect(everything).not.toContain(CODE);
    const alert = screen.getByRole("alert");
    expect(alert.props.children).toBe(FINISH_ERROR_SESSION_CHANGED);
    expect(alert.props.accessibilityLiveRegion).toBe("assertive");
    expect(FINISH_ERROR_SESSION_CHANGED).not.toMatch(/u1|u2|Bearer|eyJ|SCHOOL/i);
    expect(screen.queryByText(/^Linked to/)).toBeNull();
    expect(screen.getByDisplayValue(CODE)).toBeTruthy(); // the code is kept
  });

  it("a refreshed token of the same user still passes and is the one sent", async () => {
    await openTabA();
    harness.token = jwt("u1", 2);
    harness.seen.length = 0;
    await link();
    const sent = wrote("/api/provisioning/students/affiliate");
    expect(sent).toHaveLength(1);
    expect(sent[0].auth).toBe(`Bearer ${jwt("u1", 2)}`);
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("opaque tokens: the token the form opened under passes", async () => {
    harness.token = "opaque-session-for-u1";
    await openTabA();
    await link();
    expect(wrote("/api/provisioning/students/affiliate")[0].auth).toBe("Bearer opaque-session-for-u1");
  });

  it("opaque tokens: a different opaque token than the one the form opened under sends nothing", async () => {
    harness.token = "opaque-session-for-u1";
    await openTabA();
    harness.token = "opaque-session-for-u2";
    harness.seen.length = 0;
    await link();
    expect(writes()).toHaveLength(0);
    expect(JSON.stringify(harness.seen)).not.toContain("opaque-session-for-u2");
    expect(screen.getByRole("alert").props.children).toBe(FINISH_ERROR_SESSION_CHANGED);
  });

  it("sends exactly the token that was checked, even if the stored token changes right after the check", async () => {
    await openTabA();
    harness.seen.length = 0;
    harness.swapAfterRead = jwt("u2");
    await link();
    const sent = wrote("/api/provisioning/students/affiliate");
    expect(sent).toHaveLength(1);
    expect(sent[0].auth).toBe(`Bearer ${jwt("u1")}`);
    expect(JSON.stringify(harness.seen)).not.toContain(jwt("u2"));
  });

  it("editing the code clears the session-changed alert", async () => {
    await openTabA();
    harness.token = jwt("u2");
    await link();
    expect(screen.getByRole("alert")).toBeTruthy();
    fireEvent.changeText(screen.getByPlaceholderText("SCHOOL-XXXXXXXX"), "SCHOOL-PRIVATE2");
    expect(screen.queryByRole("alert")).toBeNull();
  });

  describe("focus moves to the error alert", () => {
    const rn = jest.requireActual("react-native");
    afterEach(() => {
      jest.restoreAllMocks();
      rn.Platform.OS = "ios";
    });
    it("native: moves accessibility focus", async () => {
      jest.spyOn(rn, "findNodeHandle").mockReturnValue(7);
      const native = jest.spyOn(rn.AccessibilityInfo, "setAccessibilityFocus").mockImplementation(() => {});
      await openTabA();
      harness.token = jwt("u2");
      await link();
      expect(native).toHaveBeenCalledWith(7);
    });
    it("web: calls focus() on the alert", async () => {
      rn.Platform.OS = "web";
      const focus = jest.spyOn(rn.Text.prototype, "focus").mockImplementation(() => {});
      await openTabA();
      harness.token = jwt("u2");
      await link();
      expect(focus).toHaveBeenCalled();
    });
  });
});
