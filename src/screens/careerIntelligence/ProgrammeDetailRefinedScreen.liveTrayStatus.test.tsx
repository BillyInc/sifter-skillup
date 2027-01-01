/**
 * A status change reaches the docked / overlaid learning-plan tray. The host
 * (the app-shell dock, or the scaffold's viewport overlay) re-renders ONLY when
 * the screen registers a new renderer, as the real providers do; so the screen
 * must re-register when the tray's status changes. Adding the programme saves
 * the guidance path: the tray first says "Adding to your learning plan…", then the saved
 * message. The tray renders unmocked.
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
let mockUseDock = false;
let mockRenderer: (() => React.ReactNode) | null = null;
let mockBump: (() => void) | null = null;
let mockRegistrations = 0;
const mockOverlay = { setOverlay: (r: (() => React.ReactNode) | null) => { mockRenderer = r; if (r) mockRegistrations += 1; mockBump?.(); } };
const mockDock = { register: (r: () => React.ReactNode) => { mockRenderer = r; mockRegistrations += 1; mockBump?.(); }, dismiss: () => undefined };
jest.mock("@/components/careerIntelligence/PersistentLearningPlanDock", () => ({
  usePersistentLearningPlanDock: () => (mockUseDock ? mockDock : null),
  PersistentLearningPlanDockProvider: ({ children }: { children: React.ReactNode }) => children,
}));
jest.mock("@/components/careerIntelligence/DetailScrollContext", () => ({
  ...jest.requireActual("@/components/careerIntelligence/DetailScrollContext"),
  useDetailViewportOverlay: () => (mockUseDock ? null : mockOverlay),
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
      saveGuidancePath: jest.fn(async () => real({})),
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
import { View } from "react-native";
import { act, fireEvent, render, screen, within } from "@testing-library/react-native";
import { ThemeProvider } from "@/theme";
import ProgrammeDetailRefinedScreen from "./ProgrammeDetailRefinedScreen";
import { cancelPendingOnboardingDraft } from "@/lib/onboardingDraft";
import { jwt, resetHarness } from "@/lib/testing/staleTabHarness";

const flush = async () => { for (let i = 0; i < 6; i += 1) await act(async () => { await new Promise((r) => setTimeout(r, 0)); }); };

/** Re-renders only when the screen registers, like the real dock provider / scaffold. */
function Host() {
  const [, setN] = React.useState(0);
  mockBump = () => setN((n) => n + 1);
  return <View testID="tray-host">{mockRenderer ? mockRenderer() : null}</View>;
}

describe.each([
  ["persistent dock host", true],
  ["viewport overlay host", false],
])("learning-plan tray status through the %s", (_label, useDock) => {
  beforeEach(() => {
    mockStore.clear();
    mockUseDock = useDock;
    mockRenderer = null;
    mockBump = null;
    mockRegistrations = 0;
    mockParams = { resume: "university_offerings", user_type: "jamb" };
    cancelPendingOnboardingDraft();
    resetHarness(jwt("u1"));
  });
  it("a later status change reaches the tray without any other re-render", async () => {
    render(<ThemeProvider><Host /><ProgrammeDetailRefinedScreen programmeId="jamb-1" jambProgrammeId="jamb-1" userType="jamb" /></ThemeProvider>);
    await flush();
    const registrationsBefore = mockRegistrations;
    fireEvent.press(screen.getByRole("checkbox", { name: "Save Sociology" }));
    // While the save is in flight the tray says that, not its own "Added"...
    const host = () => within(screen.getByTestId("tray-host"));
    expect(host().queryByText("Adding to your learning plan…")).toBeTruthy();
    expect(host().queryByText("Sociology added to your learning plan.")).toBeNull();
    // ...then the async save finishes and replaces it.
    await flush();
    expect(host().queryAllByTestId("guided-learning-tray").length).toBeGreaterThan(0);
    expect(host().queryByText("Sociology added to your learning plan.")).toBeTruthy();
    expect(host().queryByText("Adding to your learning plan…")).toBeNull();
    // The press batches selection, mode and "Saving…" into one registration and the
    // saved status adds one more; each
    // distinct status registers at most once (no loop).
    expect(mockRegistrations - registrationsBefore).toBeLessThanOrEqual(2);
  });
  it("does not re-register in a loop while the status is unchanged", async () => {
    render(<ThemeProvider><Host /><ProgrammeDetailRefinedScreen programmeId="jamb-1" jambProgrammeId="jamb-1" userType="jamb" /></ThemeProvider>);
    await flush();
    const settled = mockRegistrations;
    await flush();
    expect(mockRegistrations).toBe(settled);
  });
});
