/**
 * Two tabs, one stored token. Tab 1 shows user A's opened SS3 setup form with
 * A's typed text. Tab 2 signs in as B: the stored token is replaced and the
 * auth context of tab 1 moves to B. The real gate, the real OnboardingFlow and
 * the real draft module are used; only storage, the network, the auth context
 * and the school form are fakes. Nothing of A may remain on screen or reach B's
 * account, and A's local copy stays under A's key.
 */
import React from "react";
import { act, fireEvent, render, screen } from "@testing-library/react-native";

import AccountTypeGate from "./AccountTypeGate";
import { SERVER_DRAFT_DEBOUNCE_MS, cancelPendingOnboardingDraft } from "@/lib/onboardingDraft";

const mockStore = new Map<string, string>();
jest.mock("@react-native-async-storage/async-storage", () => ({
  __esModule: true,
  default: {
    getItem: async (k: string) => (mockStore.has(k) ? mockStore.get(k)! : null),
    setItem: async (k: string, v: string) => void mockStore.set(k, v),
    removeItem: async (k: string) => void mockStore.delete(k),
    getAllKeys: async () => [...mockStore.keys()],
    multiRemove: async (ks: string[]) => ks.forEach((k) => mockStore.delete(k)),
  },
}));
jest.mock("@react-native-community/netinfo", () => ({
  __esModule: true,
  default: { fetch: jest.fn(), addEventListener: jest.fn(() => () => undefined) },
}));

const jwt = (sub: string) => {
  const b64 = (o: object) => Buffer.from(JSON.stringify(o)).toString("base64").replace(/=+$/, "");
  return `${b64({ alg: "none" })}.${b64({ sub })}.s`;
};
let mockToken = "";
const mockSeen: { method: string; auth: string | null; body: any }[] = [];
jest.mock("@/lib/api", () => ({
  __esModule: true,
  API_BASE: "http://test",
  API: { getToken: jest.fn(async () => mockToken), completeOnboarding: jest.fn() },
  request: jest.fn(async (_p: string, opts: any = {}) => {
    mockSeen.push({
      method: opts.method ?? "GET",
      auth: opts.headers?.Authorization ?? (mockToken ? `Bearer ${mockToken}` : null),
      body: opts.body ? JSON.parse(opts.body) : null,
    });
    return null;
  }),
}));
const mockAuth: { id: string } = { id: "user-a" };
jest.mock("@/hooks/useAuth", () => ({
  useAuth: () => ({ user: { id: mockAuth.id }, refreshUser: jest.fn(async () => {}) }),
}));
jest.mock("@/hooks/useResponsive", () => ({ useResponsive: () => ({ isDesktop: false }) }));
jest.mock("expo-router", () => ({
  useRouter: () => ({ replace: jest.fn() }),
  useLocalSearchParams: () => ({}),
}));
jest.mock("@/components/onboarding/OnboardingBackGuard", () => ({ OnboardingBackGuard: () => null }));
jest.mock("@/lib/startingPoint", () => ({ ...jest.requireActual("@/lib/startingPoint"), saveStartingPoint: jest.fn(async () => {}) }));
jest.mock("@/lib/careerData", () => ({ careerData: {} }));
jest.mock("@/lib/provisioningData", () => ({ studentAccountApi: {} }));
jest.mock("@/lib/postAuthRedirect", () => ({ setPendingPostAuthRedirect: jest.fn() }));
jest.mock("@/components/LocalLegalNotice", () => () => null);
jest.mock("@/components/onboarding/CurrentStudentSetupForm", () => ({ CurrentStudentSetupForm: () => null }));
jest.mock("@/components/onboarding/SeniorSecondaryExploreSetupForm", () => ({ SeniorSecondaryExploreSetupForm: () => null }));
// Shows and edits the school name held by the flow, like the real form does.
jest.mock("@/components/onboarding/JambSetupForm", () => ({
  JambSetupForm: ({ value, onChange }: any) => {
    const { Text, TextInput, View } = jest.requireActual("react-native");
    const R = jest.requireActual("react");
    return R.createElement(
      View,
      null,
      R.createElement(Text, null, `school:${value?.secondarySchoolName ?? ""}`),
      R.createElement(TextInput, { accessibilityLabel: "school", onChangeText: (v: string) => onChange({ secondarySchoolName: v }) }),
    );
  },
}));

const keyFor = (id: string) => `@levelup_onboarding_draft_v1:${id}`;
const local = (id: string) => JSON.parse(mockStore.get(keyFor(id)) ?? "null");
const advance = (ms: number) => act(async () => { await jest.advanceTimersByTimeAsync(ms); });
const putsWith = (text: string) => mockSeen.filter((r) => r.method === "PUT" && JSON.stringify(r.body).includes(text));

beforeEach(() => {
  jest.useFakeTimers();
  mockStore.clear();
  mockSeen.length = 0;
  mockAuth.id = "user-a";
  mockToken = jwt("user-a");
  cancelPendingOnboardingDraft();
});
afterEach(() => {
  cancelPendingOnboardingDraft();
  jest.useRealTimers();
});

async function openAsA() {
  mockStore.set(keyFor("user-a"), JSON.stringify({
    userId: "user-a", mode: "student", choice: "ss3_secondary", step: 1, updatedAt: "2026-01-01T00:00:00.000Z",
    studentProfile: { userType: "ss3_secondary", ssClass: "ss3", secondarySchoolName: "Alpha Private School" },
  }));
  const view = render(<AccountTypeGate />);
  await advance(0); await advance(0); await advance(0);
  return view;
}

describe("a stale tab after another account signed in", () => {
  it("A's opened form is replaced by the chooser for B, and none of A's text reaches B", async () => {
    const view = await openAsA();
    expect(screen.queryByText("school:Alpha Private School")).not.toBeNull();
    fireEvent.changeText(screen.getByLabelText("school"), "Alpha Private School, 12 Alpha Street");
    mockSeen.length = 0;

    // Tab 2 signs in as B: token replaced, this tab's auth context follows.
    mockToken = jwt("user-b");
    mockAuth.id = "user-b";
    view.rerender(<AccountTypeGate />);
    await advance(0); await advance(0); await advance(SERVER_DRAFT_DEBOUNCE_MS * 2);

    expect(screen.queryByText(/Alpha/)).toBeNull(); // form gone, chooser shown
    expect(screen.queryByLabelText("school")).toBeNull();
    expect(putsWith("Alpha")).toHaveLength(0);
    expect(mockSeen.filter((r) => r.auth === `Bearer ${jwt("user-b")}` && r.method !== "GET" && JSON.stringify(r.body ?? "").includes("Alpha"))).toHaveLength(0);
    expect(local("user-b")?.studentProfile?.secondarySchoolName ?? "").not.toContain("Alpha");
    // A's own local copy is untouched (A can resume it after signing back in).
    expect(local("user-a").studentProfile.secondarySchoolName).toBe("Alpha Private School, 12 Alpha Street");
  });

  it("a sign-out in between (A, nobody, B) also ends in the chooser", async () => {
    const view = await openAsA();
    mockSeen.length = 0;
    mockAuth.id = undefined as never;
    mockToken = "";
    view.rerender(<AccountTypeGate />);
    await advance(0);
    mockAuth.id = "user-b";
    mockToken = jwt("user-b");
    view.rerender(<AccountTypeGate />);
    await advance(0); await advance(0); await advance(SERVER_DRAFT_DEBOUNCE_MS * 2);
    expect(screen.queryByText(/Alpha/)).toBeNull();
    expect(putsWith("Alpha")).toHaveLength(0);
    expect(mockSeen.filter((r) => r.method !== "GET" && r.auth === `Bearer ${jwt("user-b")}`)).toHaveLength(0);
  });

  it("typing in the stale form before the tab has noticed sends nothing under B's token", async () => {
    await openAsA();
    mockToken = jwt("user-b"); // token replaced, React state of this tab not yet updated
    mockSeen.length = 0;
    fireEvent.changeText(screen.getByLabelText("school"), "Alpha typed late");
    await advance(SERVER_DRAFT_DEBOUNCE_MS * 2);
    expect(mockSeen.filter((r) => r.method !== "GET")).toHaveLength(0);
    expect(local("user-a").studentProfile.secondarySchoolName).toBe("Alpha typed late");
  });

  it("B's own saved draft is shown for B, not A's", async () => {
    const view = await openAsA();
    mockStore.set(keyFor("user-b"), JSON.stringify({
      userId: "user-b", mode: "student", choice: "ss3_secondary", step: 1, updatedAt: "2026-01-02T00:00:00.000Z",
      studentProfile: { userType: "ss3_secondary", ssClass: "ss3", secondarySchoolName: "Beta College" },
    }));
    mockToken = jwt("user-b");
    mockAuth.id = "user-b";
    view.rerender(<AccountTypeGate />);
    await advance(0); await advance(0); await advance(0);
    expect(screen.queryByText("school:Beta College")).not.toBeNull();
    expect(screen.queryByText(/Alpha/)).toBeNull();
  });

  it("opaque tokens: typing after another session replaced the token sends nothing to that session", async () => {
    mockToken = "opaque-token-a";
    await openAsA(); // mounting the form binds A to opaque-token-a
    mockToken = "opaque-token-b"; // tab 2 signed in as B; this tab's React state has not changed
    mockSeen.length = 0;
    fireEvent.changeText(screen.getByLabelText("school"), "Alpha typed after the swap");
    await advance(SERVER_DRAFT_DEBOUNCE_MS * 2);
    expect(mockSeen.filter((r) => r.method !== "GET")).toHaveLength(0);
    expect(local("user-a").studentProfile.secondarySchoolName).toBe("Alpha typed after the swap");
  });
});
