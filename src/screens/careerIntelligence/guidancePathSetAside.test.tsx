/**
 * A path that was set aside is not sent again by itself: the learner chooses in
 * My World. The screens that save paths must say so, and must not promise that
 * it will save or sync later. Only a pending save may say that.
 */
jest.mock("react-native/Libraries/Utilities/useWindowDimensions", () => ({ __esModule: true, default: () => ({ width: 1280, height: 900, scale: 1, fontScale: 1 }) }));
jest.mock("@/theme/motion", () => ({ useReducedMotion: () => true }));
jest.mock("@/hooks/useAuth", () => ({ useAuth: () => ({ user: { id: "u1" } }) }));
jest.mock("react-native-safe-area-context", () => ({
  ...jest.requireActual("react-native-safe-area-context"),
  useSafeAreaInsets: () => ({ top: 0, right: 0, bottom: 0, left: 0 }),
}));
jest.mock("expo-router", () => ({
  useLocalSearchParams: () => ({}),
  usePathname: () => "/explore/guided",
  useRouter: () => ({ push: jest.fn(), replace: jest.fn(), back: jest.fn(), canGoBack: () => false }),
}));
jest.mock("expo-secure-store", () => require("@/lib/testing/staleTabHarness").secureStoreMock);
jest.mock("@/lib/deviceId", () => ({ getOrCreateDeviceId: jest.fn().mockResolvedValue("device-1") }));
jest.mock("@/lib/config", () => ({ API_BASE: "https://example.invalid" }));
jest.mock("@/lib/exploreNav", () => ({ useExploreNav: () => ({ base: "/explore", domain: jest.fn() }) }));
jest.mock("expo-clipboard", () => ({ setStringAsync: jest.fn() }));
const mockSave = jest.fn();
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
      saveGuidancePath: (...args: unknown[]) => mockSave(...args),
      getGuidancePath: async () => ({ status: "real", data: null }),
      getDomainClusters: async () => ({ status: "real", data: [{ domains: [{ id: "D001" }] }] }),
      getDomainV2ForStudent: async () => ({ status: "real", data: domain }),
    },
  };
});
const mockDocument = jest.fn();
jest.mock("@/lib/provisioningData", () => ({
  ...jest.requireActual("@/lib/provisioningData"),
  openStudentDocument: (...args: unknown[]) => mockDocument(...args),
}));

import React from "react";
import { act, fireEvent, render, screen } from "@testing-library/react-native";
import { ThemeProvider } from "@/theme";
import { cancelPendingOnboardingDraft } from "@/lib/onboardingDraft";
import { jwt, resetHarness } from "@/lib/testing/staleTabHarness";
import { D078MethodAwareJourney } from "./D078MethodAwareJourney";
import GuidedFieldSelectionScreen from "./GuidedFieldSelectionScreen";

const SET_ASIDE = "Saved on this device only. Open My World to choose which one to keep.";
const LATER = /will save when|will sync|sync later/;
const flush = async () => { for (let i = 0; i < 4; i += 1) await act(async () => { await new Promise((r) => setTimeout(r, 0)); }); };
const press = async (target: Parameters<typeof fireEvent.press>[0]) => { fireEvent.press(target); await flush(); };

beforeEach(() => {
  jest.clearAllMocks();
  cancelPendingOnboardingDraft();
  resetHarness(jwt("u1"));
});

const openD078 = async () => {
  render(<ThemeProvider><D078MethodAwareJourney domainKey="D078" programmeName="Sociology" guidanceContext={{ domainId: "D078" }} /></ThemeProvider>);
  await flush();
  await press(screen.getByRole("button", { name: "Select Interviews" }));
};
const openFields = async () => {
  render(<ThemeProvider><GuidedFieldSelectionScreen /></ThemeProvider>);
  await flush();
  await press(screen.getByText("Add secondary"));
};

describe.each([["D078 route", openD078], ["field selection", openFields]])("%s autosave", (_name, open) => {
  it("says where to choose when the path was set aside", async () => {
    mockSave.mockResolvedValue({ status: "coming_soon", data: null, meta: { notice: SET_ASIDE } });
    await open();
    expect(screen.getAllByText(SET_ASIDE).length).toBeGreaterThan(0);
    expect(screen.queryByText(LATER)).toBeNull();
  });

  it("control: a pending path is sent later, and says so", async () => {
    mockSave.mockResolvedValue({ status: "pending", data: null });
    await open();
    expect(screen.getAllByText("Held on this device. It will save when you are online.").length).toBeGreaterThan(0);
  });
});

describe.each(["Save", "Print / download"])("the D078 tray's %s button", (label) => {
  it("says where to choose when the path was set aside", async () => {
    mockSave.mockResolvedValue({ status: "coming_soon", data: null, meta: { notice: SET_ASIDE } });
    await openD078();
    mockSave.mockClear();
    await press(screen.getByLabelText(label));
    expect(mockSave).toHaveBeenCalledTimes(1);
    expect(screen.getAllByText(SET_ASIDE).length).toBeGreaterThan(0);
    expect(screen.queryByText(LATER)).toBeNull();
    expect(mockDocument).not.toHaveBeenCalled();
  });

  it("control: a pending path is sent later, and says so", async () => {
    mockSave.mockResolvedValue({ status: "pending", data: null });
    await openD078();
    await press(screen.getByLabelText(label));
    expect(screen.getAllByText(LATER).length).toBeGreaterThan(0);
  });
});
