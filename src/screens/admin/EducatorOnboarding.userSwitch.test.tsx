/**
 * A mounted EducatorOnboarding that is re-rendered for a different user must
 * never write the previous user's profile under the new user's draft, before or
 * after the new user's draft GET settles. Draft storage is real; only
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

async function mountAsFirstUserWithDraft(view: { current?: ReturnType<typeof render> }) {
  mockGets.push(Promise.resolve(draftFor("First User Uni", 2)));
  view.current = render(<EducatorOnboarding />);
  await flush();
  await flush();
  expect(saved("u1").educatorProfile.organizationName).toBe("First User Uni");
}

describe("EducatorOnboarding user switch on a mounted form", () => {
  it("never writes the first user's profile under the second user, while the second GET is pending or after it settles with no draft", async () => {
    const view: { current?: ReturnType<typeof render> } = {};
    await mountAsFirstUserWithDraft(view);
    request().mockClear();

    const gate = deferred<any>();
    mockGets.push(gate.promise);
    mockAuth.id = "u2";
    view.current!.rerender(<EducatorOnboarding />);
    await flush();
    await flush();
    // Second user's GET is in flight: nothing may be written for them yet.
    expect(gets()).toHaveLength(1);
    expect(mockStore.get(keyFor("u2"))).toBeUndefined();
    expect(putBodies().join("")).not.toContain("First User Uni");

    await act(async () => { gate.resolve(null); await new Promise((r) => setTimeout(r, 0)); });
    await flush();
    await flush();
    // Second user has no draft: they get a clean one, never the first user's data.
    expect(putBodies().join("")).not.toContain("First User Uni");
    expect(JSON.stringify(saved("u2"))).not.toContain("First User Uni");
    expect(saved("u2").step).toBe(1);
    expect(saved("u2").educatorProfile.organizationName).toBe("");
    expect(saved("u1").educatorProfile.organizationName).toBe("First User Uni"); // untouched
  });

  it("restores the second user's own draft and writes only that", async () => {
    const view: { current?: ReturnType<typeof render> } = {};
    await mountAsFirstUserWithDraft(view);
    request().mockClear();

    const gate = deferred<any>();
    mockGets.push(gate.promise);
    mockAuth.id = "u2";
    view.current!.rerender(<EducatorOnboarding />);
    await flush();
    await act(async () => { gate.resolve(draftFor("Second User Uni", 3)); await new Promise((r) => setTimeout(r, 0)); });
    await flush();
    await flush();

    expect(putBodies().join("")).not.toContain("First User Uni");
    expect(saved("u2").step).toBe(3);
    expect(saved("u2").educatorProfile.organizationName).toBe("Second User Uni");
    expect(JSON.parse(puts().slice(-1)[0][1].body).educatorProfile.organizationName).toBe("Second User Uni");
  });

  it("a same-user rerender does not re-fetch or loop", async () => {
    const view: { current?: ReturnType<typeof render> } = {};
    await mountAsFirstUserWithDraft(view);
    const getCount = gets().length;
    await flush();
    const putCount = puts().length;
    for (let i = 0; i < 3; i++) view.current!.rerender(<EducatorOnboarding />);
    await flush();
    await flush();
    expect(gets()).toHaveLength(getCount);
    expect(puts()).toHaveLength(putCount);
  });
});
