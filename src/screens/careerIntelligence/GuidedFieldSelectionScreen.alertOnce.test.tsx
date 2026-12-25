/**
 * The session-changed alert is announced exactly once, with the learning tray
 * rendered unmocked: the page alert is the only role=alert; the tray's status
 * line must not repeat it. (Two tabs, one stored token: the guided field selection is open for u1;
 * another tab signed in as u2 and replaced the stored token. Choosing a domain
 * autosaves the route draft: it must send NOTHING under u2's token and must
 * show the session-changed alert. The REAL request() and the REAL
 * careerData.saveGuidancePath / provisioningData.saveGuidancePath run; only
 * the domain reads, fetch and the token store are faked.)
 */
let mockParams: Record<string, string> = {};
jest.mock("react-native/Libraries/Utilities/useWindowDimensions", () => ({ __esModule: true, default: () => ({ width: 1280, height: 900, scale: 1, fontScale: 1 }) }));
jest.mock("expo-router", () => ({
  useLocalSearchParams: () => mockParams,
  usePathname: () => "/explore/guided",
  useRouter: () => ({ push: jest.fn(), replace: jest.fn(), back: jest.fn(), canGoBack: () => false }),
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
jest.mock("@/hooks/useAuth", () => ({ useAuth: () => ({ user: { id: "u1" } }) }));
jest.mock("@/lib/exploreNav", () => ({ useExploreNav: () => ({ base: "/explore", domain: jest.fn(), subgroup: jest.fn(), role: jest.fn(), programme: jest.fn() }) }));
jest.mock("@expo/vector-icons", () => ({ Feather: () => null }));
jest.mock("expo-clipboard", () => ({ setStringAsync: jest.fn() }));
jest.mock("@/lib/careerData", () => {
  const actual = jest.requireActual("@/lib/careerData");
  const domain = {
    id: "D001", name: "Test Domain", clusters: [], institutionType: [], eliteDomain: false, foundationSkills: [],
    tools: { distinctive: [], common: [] }, gatewayCertifications: [], roleHintCertifications: [], subgroups: [], roles: [],
  };
  return {
    ...actual,
    careerData: {
      ...actual.careerData,
      getGuidancePath: jest.fn(async () => ({ status: "real", data: null })),
      getDomainClusters: jest.fn(async () => ({ status: "real", data: [{ domains: [{ id: "D001" }] }] })),
      getDomainV2ForStudent: jest.fn(async () => ({ status: "real", data: domain })),
    },
  };
});
jest.mock("@/lib/provisioningData", () => {
  const actual = jest.requireActual("@/lib/provisioningData");
  return {
    ...actual,
    provisioningData: { ...actual.provisioningData, getGuidancePath: jest.fn(async () => ({ path: {} })) },
  };
});

import React from "react";
import { act, fireEvent, render, screen } from "@testing-library/react-native";
import { StyleSheet } from "react-native";
import { LightColors, ThemeProvider } from "@/theme";
import GuidedFieldSelectionScreen from "./GuidedFieldSelectionScreen";
import { FINISH_ERROR_SESSION_CHANGED, cancelPendingOnboardingDraft } from "@/lib/onboardingDraft";
import { harness, jwt, resetHarness, wrote } from "@/lib/testing/staleTabHarness";

const flush = async () => { for (let i = 0; i < 4; i += 1) await act(async () => { await new Promise((r) => setTimeout(r, 0)); }); };


describe("session-changed alert with the guided learning tray", () => {
  beforeEach(() => {
    mockStore.clear();
    mockParams = {};
    cancelPendingOnboardingDraft();
    resetHarness(jwt("u1"));
  });
  it("is announced exactly once across the page and the tray", async () => {
    render(<ThemeProvider><GuidedFieldSelectionScreen /></ThemeProvider>);
    await flush();
    harness.token = jwt("u2");
    harness.seen.length = 0;
    fireEvent.press(screen.getByText("Add secondary"));
    await flush();
    expect(wrote("/api/student/guidance-path")).toHaveLength(0);
    expect(screen.queryAllByTestId("guided-learning-tray").length).toBeGreaterThan(0); // the tray really is on screen
    const alerts = screen.queryAllByRole("alert");
    expect(alerts.map((a) => a.props.children)).toEqual([FINISH_ERROR_SESSION_CHANGED]);
    expect(alerts[0].props.accessibilityLiveRegion).toBe("assertive");
    const dangerStyle = StyleSheet.flatten(alerts[0].props.style);
    expect(dangerStyle.color).toBe(LightColors.accentRole.danger);
    expect(dangerStyle.borderColor).toBe(LightColors.accentRole.danger);
    expect(screen.getAllByText(FINISH_ERROR_SESSION_CHANGED)).toHaveLength(1);
  });
});
