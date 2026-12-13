let mockUser: { id: string; auth_provider?: string } | null = { id: "u1", auth_provider: "email" };
/**
 * Learning-interest events from the D078 route builder are attributed to the user
 * whose form is open at selection time (useAuth user at the call), checked
 * against the stored token. A stale tab, or no signed-in user, sends nothing.
 * The REAL request() and recordLearningInterest run; only fetch and the token
 * store are faked.
 */
jest.mock("@/theme/motion", () => ({ useReducedMotion: () => true }));
jest.mock("@/hooks/useAuth", () => ({ useAuth: () => ({ user: mockUser }) }));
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
import { ThemeProvider } from "@/theme";
import { D078MethodAwareJourney } from "./D078MethodAwareJourney";
import { invalidateGuidancePathCache } from "@/components/careerIntelligence/GuidanceReportButton";
import { cancelPendingOnboardingDraft } from "@/lib/onboardingDraft";
import { harness, jwt, resetHarness, wrote } from "@/lib/testing/staleTabHarness";

const flush = async () => { for (let i = 0; i < 4; i += 1) await act(async () => { await new Promise((r) => setTimeout(r, 0)); }); };

const EVENT = "/api/analytics/learning-interest/event";
describe("D078 route builder learning-interest owner", () => {
  beforeEach(() => {
    mockStore.clear();
    mockUser = { id: "u1" };
    invalidateGuidancePathCache();
    cancelPendingOnboardingDraft();
    resetHarness(jwt("u1"));
  });
  const open = async () => {
    render(<ThemeProvider><D078MethodAwareJourney domainKey="D078" programmeName="Sociology" guidanceContext={{ domainId: "D078" }} /></ThemeProvider>);
    await flush();
    harness.seen.length = 0;
  };
  const choose = async () => {
    fireEvent.press(screen.getByRole("button", { name: "Select Interviews" }));
    await flush();
  };

  it("control: the event goes out under the form user's own token", async () => {
    await open();
    await choose();
    const sent = wrote(EVENT);
    expect(sent.length).toBeGreaterThan(0);
    expect(sent.every((r) => r.auth === `Bearer ${jwt("u1")}`)).toBe(true);
    expect(sent.map((r) => JSON.parse(r.body).action)).toContain("selection_added");
  });

  it("another tab replaced the stored token with another account's: no event is sent", async () => {
    await open();
    harness.token = jwt("u2");
    await choose();
    expect(wrote(EVENT)).toHaveLength(0);
    expect(JSON.stringify(harness.seen)).not.toContain("u2.");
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
