/**
 * Two tabs, one stored token. The guided field selection is open for u1;
 * another tab signed in as u2 and replaced the stored token. Choosing a domain
 * autosaves the route draft: it must send NOTHING under u2's token and must
 * show the session-changed alert. The REAL request() and the REAL
 * careerData.saveGuidancePath / provisioningData.saveGuidancePath run; only
 * the domain reads, fetch and the token store are faked.
 */
let mockParams: Record<string, string> = {};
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
import { ThemeProvider } from "@/theme";
import GuidedFieldSelectionScreen from "./GuidedFieldSelectionScreen";
import { FINISH_ERROR_SESSION_CHANGED, cancelPendingOnboardingDraft } from "@/lib/onboardingDraft";
import { harness, jwt, resetHarness, wrote } from "@/lib/testing/staleTabHarness";

const flush = async () => { for (let i = 0; i < 4; i += 1) await act(async () => { await new Promise((r) => setTimeout(r, 0)); }); };

describe.each([
  ["own guidance path", {}, "/api/student/guidance-path"],
  ["an admin-guided student's path", { guidance_student_id: "stu-1", guidance_target: "authorised_student" }, "/api/provisioning/students/stu-1/guidance-path"],
])("guided field selection writing %s", (_label, params, path) => {
  beforeEach(() => {
    mockStore.clear();
    mockParams = params as Record<string, string>;
    cancelPendingOnboardingDraft();
    resetHarness(jwt("u1"));
  });
  const open = async () => {
    render(<ThemeProvider><GuidedFieldSelectionScreen /></ThemeProvider>);
    await flush();
    harness.seen.length = 0;
  };
  const choose = async () => {
    fireEvent.press(screen.getByText("Add secondary"));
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
    expect(JSON.stringify(harness.seen)).not.toContain("D001\",\"name\"");
    const alerts = screen.getAllByText(FINISH_ERROR_SESSION_CHANGED);
    expect(alerts).toHaveLength(1);
    const alert = alerts[0];
    expect(alert.props.accessibilityRole).toBe("alert");
    expect(alert.props.accessibilityLiveRegion).toBe("assertive");
  });

  it("moving to the next step (an explicit save) with another account's token stored sends nothing and shows the alert", async () => {
    await open();
    fireEvent.press(screen.getByText("Add secondary")); // u1's own token: allowed
    await flush();
    harness.token = jwt("u2");
    harness.seen.length = 0;
    fireEvent.press(screen.getByText("Choose roles"));
    await flush();
    expect(wrote(path)).toHaveLength(0);
    const alerts = screen.getAllByText(FINISH_ERROR_SESSION_CHANGED);
    expect(alerts).toHaveLength(1);
    expect(alerts[0].props.accessibilityRole).toBe("alert");
  });

  it("control: moving to the next step under the same user's token sends it", async () => {
    await open();
    fireEvent.press(screen.getByText("Add secondary"));
    await flush();
    harness.seen.length = 0;
    fireEvent.press(screen.getByText("Choose roles"));
    await flush();
    const sent = wrote(path);
    expect(sent.length).toBeGreaterThan(0);
    expect(sent.every((r) => r.auth === `Bearer ${jwt("u1")}`)).toBe(true);
  });
});
