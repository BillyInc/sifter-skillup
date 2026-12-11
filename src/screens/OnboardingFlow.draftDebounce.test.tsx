/**
 * OnboardingFlow patches its draft on every keystroke in the school field. The
 * local copy follows each keystroke; the server PUT is debounced, flushed on a
 * step change and on unmount, and never fires after a sign-out or user switch.
 * Real draft storage; AsyncStorage, the network and the setup form are fakes.
 */
import React from "react";
import { act, fireEvent, render, screen } from "@testing-library/react-native";

import OnboardingFlow from "@/screens/OnboardingFlow";
import { SERVER_DRAFT_DEBOUNCE_MS, cancelPendingOnboardingDraft } from "@/lib/onboardingDraft";
import { beginSignOut, completeSignOut, prepareSignIn } from "@/lib/sessionLifecycle";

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
jest.mock("@/lib/api", () => ({
  __esModule: true,
  API_BASE: "http://test",
  request: jest.fn(async () => null),
  API: { completeOnboarding: jest.fn(), getToken: jest.fn(async () => mockToken) },
}));
let mockToken = "tok-a";
const mockAuth: { id: string } = { id: "u1" };
jest.mock("@/hooks/useAuth", () => ({
  useAuth: () => ({ user: { id: mockAuth.id }, refreshUser: jest.fn(async () => {}) }),
}));
jest.mock("@/hooks/useResponsive", () => ({ useResponsive: () => ({ isDesktop: false }) }));
jest.mock("expo-router", () => ({ useRouter: () => ({ replace: jest.fn() }) }));
jest.mock("@/components/onboarding/OnboardingBackGuard", () => ({ OnboardingBackGuard: () => null }));
jest.mock("@/lib/startingPoint", () => ({ ...jest.requireActual("@/lib/startingPoint"), saveStartingPoint: jest.fn(async () => {}) }));
jest.mock("@/lib/careerData", () => ({ careerData: {} }));
jest.mock("@/lib/provisioningData", () => ({ studentAccountApi: {} }));
jest.mock("@/lib/postAuthRedirect", () => ({ setPendingPostAuthRedirect: jest.fn() }));
jest.mock("@/components/onboarding/JambSetupForm", () => ({ JambSetupForm: () => null }));
jest.mock("@/components/onboarding/CurrentStudentSetupForm", () => ({ CurrentStudentSetupForm: () => null }));
jest.mock("@/components/onboarding/SeniorSecondaryExploreSetupForm", () => ({
  SeniorSecondaryExploreSetupForm: ({ onChange }: { onChange: (p: object) => void }) => {
    const { TextInput } = jest.requireActual("react-native");
    const R = jest.requireActual("react");
    return R.createElement(TextInput, {
      accessibilityLabel: "school",
      onChangeText: (v: string) => onChange({ secondarySchoolName: v }),
    });
  },
}));

const request = () => jest.requireMock("@/lib/api").request as jest.Mock;
const puts = () => request().mock.calls.filter(([, o]) => o?.method === "PUT");
const lastPutSchool = () => JSON.parse(puts().slice(-1)[0][1].body).studentProfile.secondarySchoolName;
const stored = (id: string) => JSON.parse(mockStore.get(`@levelup_onboarding_draft_v1:${id}`) ?? "null");
const advance = (ms: number) => act(async () => { await jest.advanceTimersByTimeAsync(ms); });
const typeBurst = async (names: string[]) => {
  for (const n of names) {
    fireEvent.changeText(screen.getByLabelText("school"), n);
    await advance(50);
  }
};

beforeEach(async () => {
  jest.useFakeTimers();
  mockStore.clear();
  mockAuth.id = "u1";
  mockToken = "tok-a";
  request().mockClear();
  cancelPendingOnboardingDraft();
});
afterEach(() => {
  cancelPendingOnboardingDraft();
  jest.useRealTimers();
});

async function mount() {
  const view = render(<OnboardingFlow initialPersona="senior_secondary" initialProfile={{ ssClass: "ss3" } as never} onBackToChoices={() => {}} />);
  await advance(0); // draft load + the first (immediate) write
  await advance(0);
  request().mockClear();
  return view;
}

describe("OnboardingFlow school typeahead draft writes", () => {
  it("a burst of keystrokes keeps local state immediate and sends one PUT", async () => {
    await mount();
    await typeBurst(["I", "Ib", "Iba", "Ibad", "Ibadan Grammar"]);
    expect(stored("u1").studentProfile.secondarySchoolName).toBe("Ibadan Grammar");
    expect(puts()).toHaveLength(0);
    await advance(SERVER_DRAFT_DEBOUNCE_MS);
    expect(puts()).toHaveLength(1);
    expect(lastPutSchool()).toBe("Ibadan Grammar");
  });

  it("unmounting (Back / leave) flushes the pending write once", async () => {
    const view = await mount();
    await typeBurst(["Ib", "Ibadan Grammar"]);
    expect(puts()).toHaveLength(0);
    view.unmount();
    await advance(0);
    expect(puts()).toHaveLength(1);
    expect(lastPutSchool()).toBe("Ibadan Grammar");
    await advance(SERVER_DRAFT_DEBOUNCE_MS * 2);
    expect(puts()).toHaveLength(1);
  });

  it("a sign-out (including unmount afterwards) never sends the pending write", async () => {
    const view = await mount();
    await typeBurst(["Ib", "Ibadan Grammar"]);
    await act(async () => { await beginSignOut(); await completeSignOut({ userId: "u1" }); });
    view.unmount();
    await advance(SERVER_DRAFT_DEBOUNCE_MS * 2);
    expect(puts().filter(([, o]) => o.method === "PUT")).toHaveLength(0);
    expect(stored("u1")).toBeNull(); // no resurrected local draft either
  });

  // AccountTypeGate keys the flow by user id, so a switch is an unmount + mount.
  const flowFor = (id: string) => (
    <OnboardingFlow key={id} initialPersona="senior_secondary" initialProfile={{ ssClass: "ss3" } as never} onBackToChoices={() => {}} />
  );

  it("a user switch (sign-in lifecycle cancels first) sends nothing for the first user", async () => {
    const view = render(flowFor("u1"));
    await advance(0); await advance(0);
    request().mockClear();
    await typeBurst(["Ib", "Ibadan Grammar"]);
    await act(async () => { await prepareSignIn({ id: "u2", auth_provider: "email" }); });
    mockToken = "tok-b";
    mockAuth.id = "u2";
    view.rerender(flowFor("u2"));
    await advance(SERVER_DRAFT_DEBOUNCE_MS * 2);
    expect(JSON.stringify(puts().map(([, o]) => o.body))).not.toContain("Ibadan Grammar");
    expect(stored("u1").studentProfile.secondarySchoolName).toBe("Ibadan Grammar"); // local copy kept
  });

  it("even without the lifecycle, the first user's flushed write is never sent under another token", async () => {
    const view = render(flowFor("u1"));
    await advance(0); await advance(0);
    request().mockClear();
    await typeBurst(["Ib", "Ibadan Grammar"]);
    mockToken = "tok-b";
    mockAuth.id = "u2";
    view.rerender(flowFor("u2"));
    await advance(SERVER_DRAFT_DEBOUNCE_MS * 2);
    // The stored token is no longer the one u1's form was opened under: the
    // flush on unmount is skipped (it used to be re-sent pinned to tok-a), and
    // u1's local copy is kept for their next session.
    const carrying = puts().filter(([, o]) => String(o.body).includes("Ibadan Grammar"));
    expect(carrying).toHaveLength(0);
    expect(stored("u1").studentProfile.secondarySchoolName).toBe("Ibadan Grammar");
  });
});
