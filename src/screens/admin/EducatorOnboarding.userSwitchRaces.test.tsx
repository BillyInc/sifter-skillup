/**
 * Race and full-profile coverage for a mounted EducatorOnboarding that is
 * re-rendered for a different user. Each test pins one guard in the user-switch
 * reset/load effect (see the comment above each test). Draft storage is real;
 * only AsyncStorage and the network are in-memory fakes. Draft GETs are held
 * open per call so tests control the order in which they settle.
 */
import React from "react";
import { act, fireEvent, render } from "@testing-library/react-native";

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
  // Pressable so a test can pick an organisation type (pickOrg) mid-load.
  OptionCard: ({ title, onPress }: any) => {
    const { Text, TouchableOpacity } = jest.requireActual("react-native");
    const R = jest.requireActual("react");
    return R.createElement(TouchableOpacity, { onPress }, R.createElement(Text, null, title));
  },
  ChoiceChips: () => null,
  SearchField: () => null,
}));
jest.mock("@/components/ui", () => ({ SifterButton: () => null }));

const keyFor = (id: string) => `@levelup_onboarding_draft_v1:${id}`;
const fullProfile = {
  organizationType: "university",
  organizationName: "Alpha University",
  organizationAddress: "1 Alpha Road, Alpha Town, Lagos",
  organizationId: "school-alpha-id",
  role: "dean",
  workEmail: "dean@alpha.example",
  registryCode: "NUC-ALPHA-77",
  accessCode: "ALPHA-ACCESS-9",
  accessGranted: true,
};
// Identifying values only: organizationType is an enum a later pick may legitimately set.
const { organizationType: _type, accessGranted: _granted, ...alphaIdentifying } = fullProfile;
const ALPHA_VALUES = Object.values(alphaIdentifying) as string[];
const draftFor = (profile: Record<string, unknown>, step: number) => ({
  mode: "educator",
  choice: "educator",
  step,
  updatedAt: "2026-01-01T00:00:00.000Z",
  educatorProfile: profile,
});
const request = () => jest.requireMock("@/lib/api").request as jest.Mock;
const puts = () => request().mock.calls.filter(([, o]) => o?.method === "PUT");
const gets = () => request().mock.calls.filter(([, o]) => !o?.method);
const putBodies = () => puts().map(([, o]) => String(o.body));
const saved = (id: string) => JSON.parse(mockStore.get(keyFor(id)) ?? "null");
const flush = async () => {
  await act(async () => { await new Promise((r) => setTimeout(r, 0)); });
  await act(async () => { await new Promise((r) => setTimeout(r, 0)); });
};
function deferred<T>() {
  let resolve!: (v: T) => void;
  const promise = new Promise<T>((r) => { resolve = r; });
  return { promise, resolve };
}
const settle = async (d: { resolve: (v: any) => void }, v: any) => {
  await act(async () => { d.resolve(v); await new Promise((r) => setTimeout(r, 0)); });
  await flush();
};
const switchTo = async (view: ReturnType<typeof render>, id: string) => {
  mockAuth.id = id;
  view.rerender(<EducatorOnboarding />);
  await flush();
};
const blankProfile = {
  organizationName: "",
  organizationAddress: "",
  workEmail: "",
  registryCode: "",
  accessCode: "",
  accessGranted: false,
};

beforeEach(() => {
  mockStore.clear();
  mockGets.length = 0;
  mockAuth.id = "u1";
  request().mockClear();
});

describe("EducatorOnboarding user switch races", () => {
  // Pins `setLoadedFor(null)` in the reset: without it, A -> B(pending) -> A
  // would see A's old "loaded" marker again and PUT a blank form under A's key
  // before A's own GET settles.
  it("A -> B(pending) -> A(pending) writes nothing, and never blanks A's draft, until A's GET settles", async () => {
    mockGets.push(Promise.resolve(draftFor({ ...fullProfile, accessGranted: false }, 2)));
    const view = render(<EducatorOnboarding />);
    await flush();
    const before = mockStore.get(keyFor("u1"));
    expect(saved("u1").educatorProfile.organizationName).toBe("Alpha University");
    request().mockClear();

    const gateB = deferred<any>();
    const gateA2 = deferred<any>();
    mockGets.push(gateB.promise, gateA2.promise);
    await switchTo(view, "u2");
    await switchTo(view, "u1");
    expect(gets()).toHaveLength(2);
    expect(puts()).toHaveLength(0);
    expect(mockStore.get(keyFor("u1"))).toBe(before);
    expect(mockStore.get(keyFor("u2"))).toBeUndefined();

    // B's now-stale GET settling must not unlock writes for A either.
    await settle(gateB, null);
    expect(puts()).toHaveLength(0);
    expect(mockStore.get(keyFor("u1"))).toBe(before);
    expect(mockStore.get(keyFor("u2"))).toBeUndefined();

    await settle(gateA2, draftFor({ ...fullProfile, accessGranted: false }, 2));
    expect(saved("u1").step).toBe(2);
    expect(saved("u1").educatorProfile.organizationName).toBe("Alpha University");
    expect(saved("u1").educatorProfile.workEmail).toBe("dean@alpha.example");
    for (const body of putBodies()) {
      expect(JSON.parse(body).educatorProfile.organizationName).toBe("Alpha University");
    }
    expect(mockStore.get(keyFor("u2"))).toBeUndefined();
  });

  // Pins the `if (!active) return` stale-GET check. Without it a GET that was
  // started for the previous user restores their data into the new user's form
  // (or, arriving last, marks the draft as loaded for the wrong user and blocks
  // the new user's saves).
  it("drops a stale GET for the previous user whichever order held GETs settle in", async () => {
    const alphaDraft = draftFor(fullProfile, 3);
    const betaDraft = draftFor({ organizationType: "secondary_school", organizationName: "Beta College" }, 1);
    for (const staleLast of [true, false]) {
      for (const betaHasDraft of [true, false]) {
        mockStore.clear();
        mockGets.length = 0;
        mockAuth.id = "u1";
        request().mockClear();

        const gateA = deferred<any>();
        const gateB = deferred<any>();
        mockGets.push(gateA.promise, gateB.promise);
        const view = render(<EducatorOnboarding />); // A's GET still in flight
        await flush();
        await switchTo(view, "u2");
        expect(gets()).toHaveLength(2);

        const betaValue = betaHasDraft ? betaDraft : null;
        if (staleLast) {
          await settle(gateB, betaValue);
          await settle(gateA, alphaDraft);
        } else {
          await settle(gateA, alphaDraft);
          await settle(gateB, betaValue);
        }
        // B's form holds only B's data (or is blank) ...
        const expected = betaHasDraft
          ? { step: 1, profile: { ...blankProfile, organizationType: "secondary_school", organizationName: "Beta College" } }
          : { step: 1, profile: blankProfile };
        expect(saved("u2").step).toBe(expected.step);
        expect(saved("u2").educatorProfile).toEqual(expected.profile);
        const all = putBodies().join("") + JSON.stringify(saved("u2"));
        for (const v of ALPHA_VALUES) expect(all).not.toContain(v);
        // ... and B's saves are not blocked by the stale GET settling last:
        // a later edit must still be persisted under B.
        fireEvent.press(view.getByText("University"));
        await flush();
        expect(saved("u2").educatorProfile.organizationType).toBe("university");
        expect(saved("u2").educatorProfile.organizationName).toBe("");
        for (const body of putBodies()) {
          for (const v of ALPHA_VALUES) expect(body).not.toContain(v);
        }
        view.unmount();
      }
    }
  });

  it("scrambled release of three held GETs (A, B, A again) applies only the latest and writes only for it", async () => {
    const g1 = deferred<any>();
    const g2 = deferred<any>();
    const g3 = deferred<any>();
    mockGets.push(g1.promise, g2.promise, g3.promise);
    const view = render(<EducatorOnboarding />);
    await flush();
    await switchTo(view, "u2");
    await switchTo(view, "u1");
    expect(gets()).toHaveLength(3);

    await settle(g2, draftFor({ organizationType: "secondary_school", organizationName: "Beta College" }, 2));
    await settle(g1, draftFor({ ...fullProfile, organizationName: "Alpha Stale" }, 3));
    // Neither stale GET may unlock a write, nor leak into the form.
    // (getOnboardingDraft itself caches each GET result locally; that is not a form write.)
    expect(puts()).toHaveLength(0);

    await settle(g3, draftFor({ ...fullProfile, organizationName: "Alpha Fresh" }, 3));
    expect(saved("u1").step).toBe(3);
    expect(saved("u1").educatorProfile.organizationName).toBe("Alpha Fresh");
    expect(puts().length).toBeGreaterThan(0);
    const all = putBodies().join("");
    expect(all).not.toContain("Beta College");
    expect(all).not.toContain("Alpha Stale");
  });

  // Pins `organisationChosenDuringLoad.current = false` in the reset: an
  // organisation picked while the previous user's draft was loading must not
  // suppress restoring the new user's own draft.
  it("restores the new user's draft after an organisation was picked during the previous user's load", async () => {
    const gateA = deferred<any>();
    const gateB = deferred<any>();
    mockGets.push(gateA.promise, gateB.promise);
    const view = render(<EducatorOnboarding />);
    await flush();
    fireEvent.press(view.getByText("University")); // pickOrg while A's GET is pending
    await flush();
    await switchTo(view, "u2");
    await settle(gateA, draftFor(fullProfile, 3)); // stale, ignored
    expect(puts()).toHaveLength(0);

    await settle(gateB, draftFor({ organizationType: "secondary_school", organizationName: "Beta College" }, 2));
    expect(saved("u2").step).toBe(2);
    expect(saved("u2").educatorProfile.organizationName).toBe("Beta College");
    expect(saved("u2").educatorProfile.organizationType).toBe("secondary_school");
  });

  it("still lets an organisation picked during the new user's own load win over their draft", async () => {
    mockGets.push(Promise.resolve(null));
    const view = render(<EducatorOnboarding />);
    await flush();
    const gateB = deferred<any>();
    mockGets.push(gateB.promise);
    await switchTo(view, "u2");
    fireEvent.press(view.getByText("Tutorial centre / JAMB lesson provider"));
    await flush();
    await settle(gateB, draftFor({ organizationType: "university", organizationName: "Beta University" }, 2));
    expect(saved("u2").educatorProfile.organizationType).toBe("tutorial_centre");
    expect(saved("u2").educatorProfile.organizationName).toBe("");
    expect(saved("u2").step).toBe(1);
  });

  // Pins every per-field reset (workEmail, accessGranted, accessCode, role, ...):
  // the whole saved JSON for B is asserted, not just orgName and step.
  it("a full first-user profile never reaches the second user in any PUT body or in storage", async () => {
    mockGets.push(Promise.resolve(draftFor(fullProfile, 3)));
    const view = render(<EducatorOnboarding />);
    await flush();
    const alphaSaved = saved("u1");
    expect(alphaSaved.educatorProfile).toEqual(fullProfile);
    expect(alphaSaved.step).toBe(3);
    request().mockClear();

    const gateB = deferred<any>();
    mockGets.push(gateB.promise);
    await switchTo(view, "u2");
    expect(puts()).toHaveLength(0);
    await settle(gateB, null);

    expect(puts().length).toBeGreaterThan(0);
    const bodies = putBodies();
    for (const body of bodies) {
      for (const v of ALPHA_VALUES) expect(body).not.toContain(v);
      expect(JSON.parse(body)).toMatchObject({ step: 1, educatorProfile: blankProfile });
      expect(JSON.parse(body).educatorProfile).toEqual(blankProfile);
    }
    expect(saved("u2")).toMatchObject({ mode: "educator", choice: "educator", step: 1 });
    expect(saved("u2").educatorProfile).toEqual(blankProfile);
    // The first user's stored profile is untouched.
    expect(saved("u1")).toEqual(alphaSaved);
  });
});
