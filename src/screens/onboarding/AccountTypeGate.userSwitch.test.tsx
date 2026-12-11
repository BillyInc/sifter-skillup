/**
 * When the signed-in user changes while the educator form is mounted, no render
 * (not even the first commit, before any effect runs) may show the previous
 * user's fields. Draft storage is real; only AsyncStorage and the network are
 * in-memory fakes.
 */
import React from "react";
import { act, render } from "@testing-library/react-native";

import AccountTypeGate from "./AccountTypeGate";

const mockStore = new Map<string, string>();
jest.mock("@react-native-async-storage/async-storage", () => ({
  __esModule: true,
  default: {
    getItem: async (k: string) => (mockStore.has(k) ? mockStore.get(k)! : null),
    setItem: async (k: string, v: string) => void mockStore.set(k, v),
    removeItem: async (k: string) => void mockStore.delete(k),
  },
}));
// Every draft GET for the second user is held until the test releases it.
const mockHeld: { u2?: Promise<any> } = {};
const mockAuth: { id: string } = { id: "u1" };
jest.mock("@/lib/api", () => ({
  request: jest.fn(async (_path: string, opts?: { method?: string }) =>
    !opts?.method && mockAuth.id === "u2" ? (mockHeld.u2 ?? null) : null,
  ),
  API: { completeOnboarding: jest.fn() },
}));
jest.mock("@/hooks/useAuth", () => ({
  useAuth: () => ({ user: { id: mockAuth.id }, refreshUser: jest.fn() }),
}));
jest.mock("@/hooks/useResponsive", () => ({ useResponsive: () => ({ isDesktop: false }) }));
jest.mock("expo-router", () => ({
  useRouter: () => ({ replace: jest.fn() }),
  useLocalSearchParams: () => ({}),
}));
jest.mock("@/components/onboarding/OnboardingBackGuard", () => ({ OnboardingBackGuard: () => null }));
jest.mock("@/screens/OnboardingFlow", () => ({
  __esModule: true,
  default: () => null,
  onboardingDraftChoiceKey: () => null,
}));
jest.mock("@/lib/educatorProfile", () => ({ saveEducatorProfile: jest.fn() }));
jest.mock("@/lib/accountType", () => ({ setLocalAccountType: jest.fn() }));
jest.mock("@/lib/adminData", () => ({ adminData: {} }));
jest.mock("@/lib/adminAudience", () => ({ adminHomeForProfile: jest.fn() }));
jest.mock("@/components/LocalLegalNotice", () => () => null);
// Logs every render of the organisation field together with the user it was
// rendered for, and shows the value so the DOM reflects it too.
const mockRenders: { user: string; name: string; address: string }[] = [];
jest.mock("@/components/onboarding/LiveAdmissionSearchField", () => ({
  LiveAdmissionSearchField: ({ value, registerAddress }: any) => {
    const { Text } = jest.requireActual("react-native");
    const R = jest.requireActual("react");
    mockRenders.push({ user: mockAuth.id, name: value, address: registerAddress });
    return R.createElement(Text, null, `org:${value}`);
  },
}));
jest.mock("@/components/onboarding/primitives", () => ({
  Stepper: () => null,
  OptionCard: () => null,
  ChoiceChips: () => null,
  SearchField: () => null,
}));
jest.mock("@/components/ui", () => ({ SifterButton: () => null }));

const keyFor = (id: string) => `@levelup_onboarding_draft_v1:${id}`;
const flush = async () => {
  await act(async () => { await new Promise((r) => setTimeout(r, 0)); });
  await act(async () => { await new Promise((r) => setTimeout(r, 0)); });
};

beforeEach(() => {
  mockStore.clear();
  mockRenders.length = 0;
  mockAuth.id = "u1";
  mockHeld.u2 = undefined;
});

describe("educator form on a user change", () => {
  it("never renders the previous user's fields for the new user, even on the first commit", async () => {
    mockStore.set(
      keyFor("u1"),
      JSON.stringify({
        mode: "educator", choice: "educator", step: 1, updatedAt: "2026-01-01T00:00:00.000Z",
        educatorProfile: {
          organizationType: "university",
          organizationName: "Alpha University",
          organizationAddress: "1 Alpha Road, Alpha Town, Lagos",
          accessGranted: false,
        },
      }),
    );
    const view = render(<AccountTypeGate />);
    await flush();
    expect(view.queryByText("org:Alpha University")).not.toBeNull();
    expect(mockRenders.some((r) => r.user === "u1" && r.name === "Alpha University")).toBe(true);

    let release!: (v: any) => void;
    mockHeld.u2 = new Promise((r) => { release = r; });
    mockRenders.length = 0;
    mockAuth.id = "u2";
    view.rerender(<AccountTypeGate />);
    await flush();

    // Every render made for the second user, including the first commit. The
    // remounted form has no organisation type yet, so it may render no field.
    for (const r of mockRenders.filter((x) => x.user === "u2")) {
      expect(r.name).toBe("");
      expect(r.address ?? "").not.toContain("Alpha");
    }
    expect(view.queryByText("org:Alpha University")).toBeNull();
    expect(mockStore.get(keyFor("u2"))).toBeUndefined(); // nothing written while their GET is pending

    await act(async () => { release(null); await new Promise((r) => setTimeout(r, 0)); });
    await flush();
    expect(view.queryByText("org:Alpha University")).toBeNull();
    expect(JSON.stringify(JSON.parse(mockStore.get(keyFor("u2")) ?? "null"))).not.toContain("Alpha");
    expect(JSON.parse(mockStore.get(keyFor("u1"))!).educatorProfile.organizationName).toBe("Alpha University");
  });
});
