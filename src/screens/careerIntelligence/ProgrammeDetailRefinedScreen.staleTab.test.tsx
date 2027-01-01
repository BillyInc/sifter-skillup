/**
 * Two tabs, one stored token. The programme page is open for u1; another tab
 * signed in as u2 and replaced the stored token. Choosing a university and
 * adding the programme to the learning plan both save the guidance path: they
 * must send NOTHING under u2's token and must show the session-changed alert.
 * The REAL request() and the REAL saveGuidancePath functions run; only the
 * programme reads, fetch and the token store are faked.
 */
let mockParams: Record<string, string> = {};
jest.mock("@/components/careerIntelligence/SaveButton", () => jest.requireActual("@/components/careerIntelligence/planSaveDouble"));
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
import { act, fireEvent, render, screen } from "@testing-library/react-native";
import { ThemeProvider } from "@/theme";
import ProgrammeDetailRefinedScreen from "./ProgrammeDetailRefinedScreen";
import { FINISH_ERROR_SESSION_CHANGED, cancelPendingOnboardingDraft } from "@/lib/onboardingDraft";
import { harness, jwt, resetHarness, wrote } from "@/lib/testing/staleTabHarness";

const flush = async () => { for (let i = 0; i < 4; i += 1) await act(async () => { await new Promise((r) => setTimeout(r, 0)); }); };

describe.each([
  ["own guidance path", undefined, "/api/student/guidance-path"],
  ["an admin-guided student's path", "stu-1", "/api/provisioning/students/stu-1/guidance-path"],
])("programme page writing %s", (_label, guidanceStudentId, path) => {
  beforeEach(() => {
    mockStore.clear();
    mockParams = { resume: "university_offerings", user_type: "jamb" };
    cancelPendingOnboardingDraft();
    resetHarness(jwt("u1"));
  });
  const open = async () => {
    render(<ThemeProvider><ProgrammeDetailRefinedScreen
      programmeId="jamb-1"
      jambProgrammeId="jamb-1"
      userType="jamb"
      guidanceStudentId={guidanceStudentId}
    /></ThemeProvider>);
    await flush();
    harness.seen.length = 0;
  };
  const alertShown = () => {
    // Announced once, even while the plan tray (which also has a status line) is open.
    const alerts = screen.getAllByText(FINISH_ERROR_SESSION_CHANGED);
    expect(alerts).toHaveLength(1);
    const alert = alerts[0];
    expect(alert.props.accessibilityRole).toBe("alert");
    expect(alert.props.accessibilityLiveRegion).toBe("assertive");
  };

  describe("choosing a university", () => {
    const choose = async () => {
      fireEvent.press(screen.getByText("See this university's requirements"));
      await flush();
    };
    it("control: the same user's token is the one sent", async () => {
      await open();
      await choose();
      const sent = wrote(path);
      expect(sent).toHaveLength(1);
      expect(sent[0].auth).toBe(`Bearer ${jwt("u1")}`);
      expect(screen.queryByText(FINISH_ERROR_SESSION_CHANGED)).toBeNull();
    });
    it("another account's token stored: no write is sent and the alert shows", async () => {
      await open();
      harness.token = jwt("u2");
      await choose();
      expect(wrote(path)).toHaveLength(0);
      alertShown();
    });
  });

  describe("adding the programme to the learning plan", () => {
    const choose = async () => {
      fireEvent.press(screen.getByRole("checkbox", { name: /^(Save Sociology|Select Sociology programme)$/ }));
      await flush();
    };
    it("control: the same user's token is the one sent", async () => {
      await open();
      await choose();
      const sent = wrote(path);
      expect(sent).toHaveLength(1);
      expect(sent[0].auth).toBe(`Bearer ${jwt("u1")}`);
      expect(screen.queryByText(FINISH_ERROR_SESSION_CHANGED)).toBeNull();
    });
    it("another account's token stored: no write is sent and the alert shows", async () => {
      await open();
      harness.token = jwt("u2");
      await choose();
      expect(wrote(path)).toHaveLength(0);
      alertShown();
    });
  });

  it("session-only guidance writes nothing, so a stale token shows no session alert", async () => {
    mockParams = { resume: "university_offerings", user_type: "jamb", guidance_target: "session_only" };
    render(<ThemeProvider><ProgrammeDetailRefinedScreen programmeId="jamb-1" jambProgrammeId="jamb-1" userType="jamb" guidanceTarget="session_only" /></ThemeProvider>);
    await flush();
    harness.token = jwt("u2");
    harness.seen.length = 0;
    fireEvent.press(screen.getByText("See this university's requirements"));
    await flush();
    expect(wrote("guidance-path")).toHaveLength(0);
    expect(screen.queryByText(FINISH_ERROR_SESSION_CHANGED)).toBeNull();
  });
});
