/**
 * Two tabs, one stored token. The educator form is open for u1 at the access
 * code step; another tab signed in as u2. Validating the code must send
 * NOTHING under u2's token (the code and organisation name are u1's), must show
 * the session-changed alert, and must not unlock the next step. The REAL
 * request() runs with a stubbed fetch, so the Authorization header override is
 * what is asserted, not a mock of request.
 */
import React from "react";
import { act, render, screen } from "@testing-library/react-native";

import EducatorOnboarding from "./EducatorOnboarding";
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
const mockReplace = jest.fn();
jest.mock("@/hooks/useAuth", () => ({
  useAuth: () => ({ user: { id: "u1" }, refreshUser: jest.fn(async () => {}) }),
}));
jest.mock("expo-router", () => ({ useRouter: () => ({ replace: mockReplace }) }));
jest.mock("@/lib/educatorProfile", () => ({ saveEducatorProfile: jest.fn() }));
jest.mock("@/lib/accountType", () => ({ setLocalAccountType: jest.fn() }));
jest.mock("@/lib/adminAudience", () => ({ adminHomeForProfile: jest.fn(() => "/admin") }));
jest.mock("@/components/onboarding/OnboardingBackGuard", () => ({ OnboardingBackGuard: () => null }));
jest.mock("@/components/LocalLegalNotice", () => () => null);
jest.mock("@/components/onboarding/LiveAdmissionSearchField", () => ({ LiveAdmissionSearchField: () => null }));
jest.mock("@/components/onboarding/primitives", () => ({
  Stepper: () => null,
  OptionCard: () => null,
  ChoiceChips: () => null,
  SearchField: () => null,
}));
const mockButtons: Record<string, any> = {};
jest.mock("@/components/ui", () => ({
  SifterButton: (props: any) => { mockButtons[props.label] = props; return null; },
}));

const DRAFT = {
  mode: "educator",
  choice: "educator",
  step: 2,
  updatedAt: "2026-01-01T00:00:00.000Z",
  educatorProfile: {
    organizationType: "university",
    organizationName: "Private Probe University",
    role: "dean",
    accessCode: "CODE-PRIVATE-1",
    accessGranted: false,
  },
};
const UNLOCK = "Unlock admin setup ->";
const flush = () => act(async () => { await new Promise((r) => setTimeout(r, 0)); });
const unlock = async () => { await act(async () => { await mockButtons[UNLOCK].onPress(); }); await flush(); };

async function openTabA() {
  render(<EducatorOnboarding />);
  await flush();
  await flush();
  expect(mockButtons[UNLOCK]).toBeDefined(); // restored to the access-code step
}

beforeEach(() => {
  mockStore.clear();
  mockReplace.mockClear();
  for (const k of Object.keys(mockButtons)) delete mockButtons[k];
  cancelPendingOnboardingDraft();
  resetHarness(jwt("u1"));
  harness.responses.push(["onboarding-draft", DRAFT], ["/api/institutions/access-code/validate", { accepted: true, accessTier: "owner_code" }]);
});

describe("educator access-code validation with another account's token stored (stale tab)", () => {
  it("control: the same user's token validates the code, under that token", async () => {
    await openTabA();
    await unlock();
    const sent = wrote("/api/institutions/access-code/validate");
    expect(sent).toHaveLength(1);
    expect(sent[0].auth).toBe(`Bearer ${jwt("u1")}`);
    expect(sent[0].body).toContain("CODE-PRIVATE-1");
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("B's token stored: nothing is sent, no u1 data or u2 token reaches fetch, the alert shows", async () => {
    await openTabA();
    harness.token = jwt("u2");
    harness.seen.length = 0;
    await unlock();

    expect(writes()).toHaveLength(0);
    expect(harness.seen.filter((r) => r.path.includes("access-code"))).toHaveLength(0);
    const everything = JSON.stringify(harness.seen);
    expect(everything).not.toContain(jwt("u2"));
    expect(everything).not.toContain("CODE-PRIVATE-1");
    expect(everything).not.toContain("Private Probe University");
    const alert = screen.getByRole("alert");
    expect(alert.props.children).toBe(FINISH_ERROR_SESSION_CHANGED);
    expect(alert.props.accessibilityLiveRegion).toBe("assertive");
    expect(FINISH_ERROR_SESSION_CHANGED).not.toMatch(/u1|u2|Bearer|eyJ|Probe|CODE/i);
    expect(mockButtons["Open my workspace"]).toBeUndefined(); // did not advance to the next step
  });

  it("a refreshed token of the same user still passes and is the one sent", async () => {
    await openTabA();
    harness.token = jwt("u1", 2);
    harness.seen.length = 0;
    await unlock();
    const sent = wrote("/api/institutions/access-code/validate");
    expect(sent).toHaveLength(1);
    expect(sent[0].auth).toBe(`Bearer ${jwt("u1", 2)}`);
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("opaque tokens: the token the form opened under passes", async () => {
    harness.token = "opaque-session-for-u1";
    await openTabA();
    await unlock();
    expect(wrote("/api/institutions/access-code/validate")[0].auth).toBe("Bearer opaque-session-for-u1");
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("opaque tokens: a different opaque token than the one the form opened under sends nothing", async () => {
    harness.token = "opaque-session-for-u1";
    await openTabA();
    harness.token = "opaque-session-for-u2";
    harness.seen.length = 0;
    await unlock();
    expect(writes()).toHaveLength(0);
    expect(JSON.stringify(harness.seen)).not.toContain("opaque-session-for-u2");
    expect(screen.getByRole("alert").props.children).toBe(FINISH_ERROR_SESSION_CHANGED);
  });

  it("sends exactly the token that was checked, even if the stored token changes right after the check", async () => {
    await openTabA();
    harness.seen.length = 0;
    harness.swapAfterRead = jwt("u2");
    await unlock();
    const sent = wrote("/api/institutions/access-code/validate");
    expect(sent).toHaveLength(1);
    expect(sent[0].auth).toBe(`Bearer ${jwt("u1")}`);
    expect(JSON.stringify(harness.seen)).not.toContain(jwt("u2"));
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
      await unlock();
      expect(native).toHaveBeenCalledWith(7);
    });
    it("web: calls focus() on the alert", async () => {
      rn.Platform.OS = "web";
      const focus = jest.spyOn(rn.Text.prototype, "focus").mockImplementation(() => {});
      await openTabA();
      harness.token = jwt("u2");
      await unlock();
      expect(focus).toHaveBeenCalled();
    });
  });
});
