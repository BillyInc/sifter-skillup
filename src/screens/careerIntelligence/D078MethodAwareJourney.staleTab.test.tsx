/**
 * Two tabs, one stored token. The D078 route builder is open for u1; another
 * tab signed in as u2 and replaced the stored token. Choosing a method triggers
 * the autosave of the learning-route draft: it must send NOTHING under u2's
 * token and must show the session-changed alert. The REAL request(),
 * careerData and provisioningData run; only fetch and the token store are faked.
 */
jest.mock("react-native/Libraries/Utilities/useWindowDimensions", () => ({ __esModule: true, default: () => ({ width: 1280, height: 900, scale: 1, fontScale: 1 }) }));
jest.mock("@/theme/motion", () => ({ useReducedMotion: () => true }));
jest.mock("@/hooks/useAuth", () => ({ useAuth: () => ({ user: { id: "u1" } }) }));
jest.mock("react-native-safe-area-context", () => ({
  ...jest.requireActual("react-native-safe-area-context"),
  useSafeAreaInsets: () => ({ top: 0, right: 0, bottom: 0, left: 0 }),
}));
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
import React from "react";
import { act, fireEvent, render, screen } from "@testing-library/react-native";
import { StyleSheet } from "react-native";
import { LightColors, ThemeProvider } from "@/theme";
import { D078MethodAwareJourney } from "./D078MethodAwareJourney";
import { invalidateGuidancePathCache } from "@/components/careerIntelligence/GuidanceReportButton";
import { FINISH_ERROR_SESSION_CHANGED, cancelPendingOnboardingDraft } from "@/lib/onboardingDraft";
import { harness, jwt, resetHarness, wrote } from "@/lib/testing/staleTabHarness";

const flush = async () => { for (let i = 0; i < 4; i += 1) await act(async () => { await new Promise((r) => setTimeout(r, 0)); }); };

describe.each([
  ["own guidance path", undefined, "/api/student/guidance-path"],
  ["an admin-guided student's path", "stu-1", "/api/provisioning/students/stu-1/guidance-path"],
])("D078 route autosave writing %s", (_label, guidanceStudentId, path) => {
  beforeEach(() => {
    mockStore.clear();
    invalidateGuidancePathCache();
    cancelPendingOnboardingDraft();
    resetHarness(jwt("u1"));
  });
  const open = async () => {
    render(<ThemeProvider><D078MethodAwareJourney
      domainKey="D078"
      programmeName="Sociology"
      guidanceContext={{ domainId: "D078", ...(guidanceStudentId ? { guidanceStudentId } : {}) }}
    /></ThemeProvider>);
    await flush();
    harness.seen.length = 0;
  };
  const choose = async () => {
    fireEvent.press(screen.getByRole("button", { name: "Select Interviews" }));
    await flush();
  };

  it("control: the same user's token is the one sent", async () => {
    await open();
    await choose();
    const sent = wrote(path);
    expect(sent.length).toBeGreaterThan(0);
    expect(sent.every((r) => r.auth === `Bearer ${jwt("u1")}`)).toBe(true);
    expect(screen.queryByText(FINISH_ERROR_SESSION_CHANGED)).toBeNull();
  });

  it("another account's token stored: no write is sent and the alert shows", async () => {
    await open();
    harness.token = jwt("u2");
    await choose();
    expect(wrote(path)).toHaveLength(0);
    expect(JSON.stringify(harness.seen)).not.toContain("guided-d078");
    const alert = screen.getByText(FINISH_ERROR_SESSION_CHANGED);
    expect(alert.props.accessibilityRole).toBe("alert");
    expect(alert.props.accessibilityLiveRegion).toBe("assertive");
  });

  it("is announced exactly once with the tray open, and still once when the tray is collapsed to its icon", async () => {
    await open();
    harness.token = jwt("u2");
    await choose();
    expect(screen.getAllByText(FINISH_ERROR_SESSION_CHANGED)).toHaveLength(1);
    expect(screen.getAllByRole("alert")).toHaveLength(1);
    expect(screen.queryByTestId("guided-learning-tray")).toBeTruthy(); // open

    fireEvent.press(screen.getByLabelText("Minimize learning plan tray"));
    await flush();
    expect(screen.queryByTestId("guided-learning-tray")).toBeNull(); // collapsed to the icon
    const alerts = screen.getAllByRole("alert");
    expect(alerts).toHaveLength(1);
    expect(alerts[0].props.children).toBe(FINISH_ERROR_SESSION_CHANGED);
    expect(alerts[0].props.accessibilityLiveRegion).toBe("assertive");
    const dangerStyle = StyleSheet.flatten(alerts[0].props.style);
    expect(dangerStyle.color).toBe(LightColors.accentRole.danger);
    expect(dangerStyle.borderColor).toBe(LightColors.accentRole.danger);
  });
});
