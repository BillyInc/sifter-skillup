let mockUser: { id: string; auth_provider?: string } | null = { id: "u1", auth_provider: "email" };
/**
 * Learning-interest events from the guided field selection are attributed to the
 * user whose form is open at selection time (useAuth user at the call), checked
 * against the stored token. A stale tab, or no signed-in user, sends nothing.
 * The REAL request() and recordLearningInterest run; only the domain reads,
 * fetch and the token store are faked.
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
jest.mock("@/hooks/useAuth", () => ({ useAuth: () => ({ user: mockUser }) }));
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
import { cancelPendingOnboardingDraft } from "@/lib/onboardingDraft";
import { harness, jwt, resetHarness, wrote } from "@/lib/testing/staleTabHarness";

const flush = async () => { for (let i = 0; i < 4; i += 1) await act(async () => { await new Promise((r) => setTimeout(r, 0)); }); };

const EVENT = "/api/analytics/learning-interest/event";
describe("guided field selection learning-interest owner", () => {
  beforeEach(() => {
    mockStore.clear();
    mockParams = {};
    mockUser = { id: "u1" };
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

  it("control: the event goes out under the form user's own token", async () => {
    await open();
    await choose();
    const sent = wrote(EVENT);
    expect(sent.length).toBeGreaterThan(0);
    expect(sent.every((r) => r.auth === `Bearer ${jwt("u1")}`)).toBe(true);
    expect(sent.map((r) => JSON.parse(r.body)).some((b) => b.entity_type === "domain" && b.action === "selection_added")).toBe(true);
  });

  it("another tab replaced the stored token with another account's: no event is sent", async () => {
    await open();
    harness.token = jwt("u2");
    await choose();
    expect(wrote(EVENT)).toHaveLength(0);
  });

  it("the form user is the owner: a form for u2 over u1's stored token sends nothing", async () => {
    mockUser = { id: "u2" };
    await open();
    await choose();
    expect(wrote(EVENT)).toHaveLength(0);
  });

  it("no signed-in user: no event is sent", async () => {
    mockUser = null;
    await open();
    await choose();
    expect(wrote(EVENT)).toHaveLength(0);
  });
});
