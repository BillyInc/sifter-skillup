/**
 * lastDraftStep decides whether a draft write is immediate (a step change) or
 * debounced (a keystroke). When the form is re-rendered for another user the
 * step resets to 1, so the new user's FIRST draft write must be immediate even
 * if the previous user was also on step 1; otherwise it would wait out the
 * debounce, and be lost if the tab is closed. Draft storage is real; only
 * AsyncStorage and the network are in-memory fakes.
 */
import React from "react";
import { act, render } from "@testing-library/react-native";

import EducatorOnboarding from "./EducatorOnboarding";

const mockStore = new Map<string, string>();
jest.mock("@react-native-async-storage/async-storage", () => ({
  __esModule: true,
  default: {
    getItem: async (k: string) => (mockStore.has(k) ? mockStore.get(k)! : null),
    setItem: async (k: string, v: string) => void mockStore.set(k, v),
    removeItem: async (k: string) => void mockStore.delete(k),
  },
}));
// Each draft GET takes the next queued promise (null when the queue is empty).
const mockGets: Promise<any>[] = [];
const mockAuth: { id: string } = { id: "u1" };
jest.mock("@/lib/api", () => ({
  request: jest.fn(async (_path: string, opts?: { method?: string }) =>
    !opts?.method ? (mockGets.shift() ?? null) : null,
  ),
  API: { completeOnboarding: jest.fn() },
}));
jest.mock("@/hooks/useAuth", () => ({
  useAuth: () => ({ user: { id: mockAuth.id }, refreshUser: jest.fn() }),
}));
jest.mock("expo-router", () => ({ useRouter: () => ({ replace: jest.fn() }) }));
jest.mock("@/lib/educatorProfile", () => ({ saveEducatorProfile: jest.fn() }));
jest.mock("@/lib/accountType", () => ({ setLocalAccountType: jest.fn() }));
jest.mock("@/lib/adminData", () => ({ adminData: {} }));
jest.mock("@/lib/adminAudience", () => ({ adminHomeForProfile: jest.fn() }));
jest.mock("@/components/onboarding/OnboardingBackGuard", () => ({ OnboardingBackGuard: () => null }));
jest.mock("@/components/LocalLegalNotice", () => () => null);
jest.mock("@/components/onboarding/LiveAdmissionSearchField", () => ({ LiveAdmissionSearchField: () => null }));
jest.mock("@/components/onboarding/primitives", () => ({
  Stepper: () => null,
  OptionCard: () => null,
  ChoiceChips: () => null,
  SearchField: () => null,
}));
jest.mock("@/components/ui", () => ({ SifterButton: () => null }));

const keyFor = (id: string) => `@levelup_onboarding_draft_v1:${id}`;
const draftFor = (name: string, step: number) => ({
  mode: "educator",
  choice: "educator",
  step,
  updatedAt: "2026-01-01T00:00:00.000Z",
  educatorProfile: { organizationType: "university", organizationName: name, accessGranted: false },
});
const request = () => jest.requireMock("@/lib/api").request as jest.Mock;
const puts = () => request().mock.calls.filter(([, o]) => o?.method === "PUT");
const gets = () => request().mock.calls.filter(([, o]) => !o?.method);
const putBodies = () => puts().map(([, o]) => String(o.body));
const saved = (id: string) => JSON.parse(mockStore.get(keyFor(id)) ?? "null");
const flush = () => act(async () => { await new Promise((r) => setTimeout(r, 0)); });
function deferred<T>() {
  let resolve!: (v: T) => void;
  const promise = new Promise<T>((r) => { resolve = r; });
  return { promise, resolve };
}

beforeEach(() => {
  mockStore.clear();
  mockGets.length = 0;
  mockAuth.id = "u1";
  request().mockClear();
});

describe("EducatorOnboarding lastDraftStep on an in-place user switch", () => {
  it("the new user's first draft write is sent at once, not debounced, when both users are on step 1", async () => {
    mockGets.push(Promise.resolve(draftFor("First User Uni", 1)));
    const view = render(<EducatorOnboarding />);
    await flush();
    await flush();
    expect(saved("u1").step).toBe(1);

    request().mockClear();
    mockGets.push(Promise.resolve(null)); // u2 has no draft yet
    mockAuth.id = "u2";
    view.rerender(<EducatorOnboarding />);
    await flush();
    await flush();
    // No timers were advanced: only an immediate write can be here.
    const sent = puts().map(([, o]) => JSON.parse(String(o.body)));
    expect(sent.length).toBeGreaterThan(0);
    expect(sent.every((b) => b.step === 1 && b.educatorProfile.organizationName === "")).toBe(true);
    expect(putBodies().join("")).not.toContain("First User Uni");
  });
});
