/**
 * The session-changed alert is announced once, with the plan tray rendered
 * unmocked, on both tray paths: in-body (no dock) and the persistent dock.
 * Two tabs, one stored token. The programme page is open for u1; another tab
 * signed in as u2 and replaced the stored token. Choosing a university and
 * adding the programme to the learning plan both save the guidance path: they
 * must send NOTHING under u2's token and must show the session-changed alert.
 * The REAL request() and the REAL saveGuidancePath functions run; only the
 * programme reads, fetch and the token store are faked.
 */
let mockParams: Record<string, string> = {};
jest.mock("@/components/careerIntelligence/SaveButton", () => jest.requireActual("@/components/careerIntelligence/planSaveDouble"));
jest.mock("react-native/Libraries/Utilities/useWindowDimensions", () => ({ __esModule: true, default: () => ({ width: 1280, height: 900, scale: 1, fontScale: 1 }) }));
jest.mock("expo-router", () => ({
  useFocusEffect: (run: () => void) => jest.requireActual("react").useEffect(run, [run]),
  useLocalSearchParams: () => mockParams,
  usePathname: () => "/explore/programme/jamb-1",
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
jest.mock("@/hooks/useAuth", () => ({ useAuth: () => ({ user: { id: "u1", auth_provider: "email" } }) }));
jest.mock("@/hooks/useResponsive", () => ({ useResponsive: () => ({ isMobile: true, isDesktop: false }) }));
jest.mock("@/lib/exploreNav", () => ({
  ADMIN_EXPLORE_BASE: "/(admin)/workspace-explore",
  useExploreNav: () => ({ base: "/explore", domain: jest.fn(), programme: jest.fn() }),
}));
jest.mock("@expo/vector-icons", () => ({ Feather: () => null }));
let mockDockRenderer: (() => React.ReactNode) | null = null;
let mockUseDock = false;
jest.mock("@/components/careerIntelligence/PersistentLearningPlanDock", () => ({
  usePersistentLearningPlanDock: () => (mockUseDock ? { register: (r: () => React.ReactNode) => { mockDockRenderer = r; }, dismiss: () => undefined } : null),
  PersistentLearningPlanDockProvider: ({ children }: { children: React.ReactNode }) => children,
}));
// No scaffold overlay: the in-body tray renders in place with its current status.
jest.mock("@/components/careerIntelligence/DetailScrollContext", () => ({
  ...jest.requireActual("@/components/careerIntelligence/DetailScrollContext"),
  useDetailViewportOverlay: () => null,
}));
jest.mock("@/lib/careerData", () => {
  const actual = jest.requireActual("@/lib/careerData");
  const school = { schoolId: "sch-1", officialName: "Test University", schoolName: "Test University", jambName: "Sociology", studentName: "Sociology" };
  const real = (data: unknown) => ({ status: "real", data, meta: {} });
  return {
    ...actual,
    careerData: {
      ...actual.careerData,
      getGuidancePath: jest.fn(async () => real(null)),
      getJambProgramme: jest.fn(async () => real({ jambName: "Sociology", studentName: "Sociology", requirements: null })),
      getJambProgrammeDomains: jest.fn(async () => real({ domains: [] })),
      getJambProgrammeSchools: jest.fn(async () => real([school])),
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
import { act, fireEvent, render } from "@testing-library/react-native";
import { StyleSheet } from "react-native";
import { LightColors, ThemeProvider } from "@/theme";
import ProgrammeDetailRefinedScreen from "./ProgrammeDetailRefinedScreen";
import { FINISH_ERROR_SESSION_CHANGED, cancelPendingOnboardingDraft } from "@/lib/onboardingDraft";
import { harness, jwt, resetHarness, wrote } from "@/lib/testing/staleTabHarness";

const flush = async () => { for (let i = 0; i < 4; i += 1) await act(async () => { await new Promise((r) => setTimeout(r, 0)); }); };

describe.each([
  ["in-body tray (no dock)", false],
  ["persistent dock tray", true],
])("session-changed alert with the %s", (_label, useDock) => {
  beforeEach(() => {
    mockStore.clear();
    mockUseDock = useDock;
    mockDockRenderer = null;
    mockParams = { resume: "university_offerings", user_type: "jamb" };
    cancelPendingOnboardingDraft();
    resetHarness(jwt("u1"));
  });
  it("is announced exactly once across the page and the tray", async () => {
    const main = render(<ThemeProvider><ProgrammeDetailRefinedScreen programmeId="jamb-1" jambProgrammeId="jamb-1" userType="jamb" /></ThemeProvider>);
    await flush();
    harness.token = jwt("u2");
    harness.seen.length = 0;
    fireEvent.press(main.getByRole("checkbox", { name: "Save Sociology" }));
    await flush();
    expect(wrote("guidance-path")).toHaveLength(0);
    // A dock host renders the registered tray each time it renders.
    const host = useDock && mockDockRenderer ? render(<ThemeProvider>{mockDockRenderer()}</ThemeProvider>) : null;
    const tray = host ? host.queryAllByTestId("guided-learning-tray") : main.queryAllByTestId("guided-learning-tray");
    expect(tray.length).toBeGreaterThan(0); // the tray really is on screen
    const alerts = [...main.queryAllByRole("alert"), ...(host ? host.queryAllByRole("alert") : [])];
    expect(alerts.map((a) => a.props.children)).toEqual([FINISH_ERROR_SESSION_CHANGED]);
    expect(alerts[0].props.accessibilityLiveRegion).toBe("assertive");
    const dangerStyle = StyleSheet.flatten(alerts[0].props.style);
    expect(dangerStyle.color).toBe(LightColors.accentRole.danger);
    expect(dangerStyle.borderColor).toBe(LightColors.accentRole.danger);
  });
});
