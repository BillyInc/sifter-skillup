/**
 * JS1-JS3 with the real draft module, startingPoint and careerData (AsyncStorage
 * and the network are in-memory fakes): the interests a minor typed never go
 * over the network (draft PUT or starting-point POST), a stale tab sends
 * nothing and leaves no device marker, a stale draft's stream/subjects are
 * stripped when it is merged back in, and a failed save leaves the pending
 * "device only" marker.
 */
import React from "react";
import { act, fireEvent, render, screen } from "@testing-library/react-native";

import OnboardingFlow, { FINISH_ERROR_SESSION_CHANGED } from "@/screens/OnboardingFlow";
import { cancelPendingOnboardingDraft, flushOnboardingDraft } from "@/lib/onboardingDraft";
import { careerData } from "@/lib/careerData";
import { readInterests, readPendingJsChoice } from "@/lib/juniorSecondary";

const mockStore = new Map<string, string>();
jest.mock("@react-native-async-storage/async-storage", () => ({
  __esModule: true,
  default: {
    getItem: async (k: string) => (mockStore.has(k) ? mockStore.get(k)! : null),
    setItem: async (k: string, v: string) => void mockStore.set(k, v),
    removeItem: async (k: string) => void mockStore.delete(k),
  },
}));

const jwt = (sub: string, n = 1) => {
  const b64 = (o: object) => Buffer.from(JSON.stringify(o)).toString("base64").replace(/=+$/, "").replace(/\+/g, "-").replace(/\//g, "_");
  return `${b64({ alg: "HS256" })}.${b64({ sub, n })}.sig${n}`;
};
let mockStoredToken: string | null = null;
let mockSwapAfterRead: string | null = null; // token that replaces the stored one right after the next token read
let mockOnRequest: ((path: string) => void) | null = null;
const mockSeen: { path: string; method: string; auth: string | null; body: string }[] = [];
jest.mock("@/lib/api", () => {
  // Like the real request(): the stored token is attached unless the caller
  // overrides Authorization through options.headers.
  const request = jest.fn(async (path: string, opts: any = {}) => {
    const auth = opts.headers?.Authorization ?? (mockStoredToken ? `Bearer ${mockStoredToken}` : null);
    mockSeen.push({ path, method: (opts.method ?? "GET").toUpperCase(), auth, body: String(opts.body ?? "") });
    mockOnRequest?.(path);
    return null;
  });
  return {
    __esModule: true,
    request,
    API: {
      getToken: jest.fn(async () => {
        const read = mockStoredToken;
        if (mockSwapAfterRead) { mockStoredToken = mockSwapAfterRead; mockSwapAfterRead = null; }
        return read;
      }),
      completeOnboarding: (data: unknown, headers?: Record<string, string>) =>
        request("/api/users/onboarding-complete", { method: "POST", body: JSON.stringify(data), ...(headers ? { headers } : {}) }),
    },
  };
});
const mockReplace = jest.fn();
const mockRefreshUser = jest.fn(async () => {});
jest.mock("@/hooks/useAuth", () => ({
  useAuth: () => ({ user: { id: "u1" }, refreshUser: mockRefreshUser }),
}));
jest.mock("@/hooks/useResponsive", () => ({ useResponsive: () => ({ isDesktop: false }) }));
jest.mock("expo-router", () => ({ useRouter: () => ({ replace: mockReplace }) }));
jest.mock("@/components/onboarding/OnboardingBackGuard", () => ({ OnboardingBackGuard: () => null }));
jest.mock("@/lib/provisioningData", () => ({ studentAccountApi: {} }));
jest.mock("@/lib/postAuthRedirect", () => ({ setPendingPostAuthRedirect: jest.fn() }));
jest.mock("@/components/onboarding/JuniorSecondarySetupForm", () => ({
  JuniorSecondarySetupForm: ({ value, onChange, onContinue }: any) => {
    const { Text, TouchableOpacity, View } = jest.requireActual("react-native");
    const R = jest.requireActual("react");
    return R.createElement(
      View,
      null,
      R.createElement(Text, { testID: "profile" }, JSON.stringify(value)),
      R.createElement(
        TouchableOpacity,
        { testID: "edit", onPress: () => onChange({ interestAreas: ["Drawing-private"], secondarySchoolName: "Probe JSS" }) },
        R.createElement(Text, null, "edit"),
      ),
      R.createElement(TouchableOpacity, { testID: "continue", onPress: onContinue }, R.createElement(Text, null, "Continue")),
    );
  },
}));
jest.mock("@/components/onboarding/SeniorSecondaryExploreSetupForm", () => ({ SeniorSecondaryExploreSetupForm: () => null }));
jest.mock("@/components/onboarding/JambSetupForm", () => ({ JambSetupForm: () => null }));
jest.mock("@/components/onboarding/CurrentStudentSetupForm", () => ({ CurrentStudentSetupForm: () => null }));

const flush = () => act(async () => { await new Promise((r) => setTimeout(r, 0)); });
const press = async () => { fireEvent.press(screen.getByTestId("continue")); await flush(); await flush(); };
const shown = () => JSON.parse(screen.getByTestId("profile").props.children);
const writes = () => mockSeen.filter((r) => r.method !== "GET");
const bodiesTo = (path: string) => writes().filter((r) => r.path.includes(path)).map((r) => r.body);
const DRAFT_KEY = "@levelup_onboarding_draft_v1:u1";

async function open(userType = "js2", extra: Record<string, unknown> = {}) {
  render(<OnboardingFlow initialPersona={userType as any} initialProfile={{ userType, ...extra } as any} />);
  await flush();
}

beforeEach(() => {
  mockStore.clear();
  mockSeen.length = 0;
  mockReplace.mockClear();
  mockRefreshUser.mockClear();
  mockOnRequest = null;
  mockSwapAfterRead = null;
  cancelPendingOnboardingDraft();
  mockStoredToken = jwt("u1");
});

describe("interests are device-only", () => {
  it("typed interests reach no server request, but stay in the device draft and the device interests key", async () => {
    await open("js2");
    fireEvent.press(screen.getByTestId("edit"));
    await flush();
    await flushOnboardingDraft("u1");
    expect(mockStore.get(DRAFT_KEY)).toContain("Drawing-private"); // the device copy of the draft keeps them
    await press();
    expect(writes().length).toBeGreaterThan(0);
    for (const r of writes()) expect(r.body).not.toMatch(/Drawing-private|interestAreas/);
    expect(bodiesTo("/api/student/starting-point")).toHaveLength(1);
    expect(bodiesTo("/api/student/starting-point")[0]).toContain("Probe JSS"); // the school still goes
    // every draft PUT: no interests either
    for (const b of bodiesTo("onboarding-draft")) expect(b).not.toMatch(/Drawing-private|interestAreas/);
    expect(await readInterests("u1")).toEqual(["Drawing-private"]);
  });

  it("the server draft keeps its other fields (school, stage) for a JS profile", async () => {
    await open("js3");
    fireEvent.press(screen.getByTestId("edit"));
    await flush();
    await flushOnboardingDraft("u1");
    const puts = bodiesTo("onboarding-draft");
    expect(puts.length).toBeGreaterThan(0);
    expect(JSON.parse(puts[puts.length - 1]).studentProfile).toMatchObject({ userType: "js3", secondarySchoolName: "Probe JSS" });
  });
});

describe("a failed server save", () => {
  it("leaves the device-only pending marker (the fake network returns no 'real' state)", async () => {
    await open("js1");
    await press();
    expect(await readPendingJsChoice("u1")).toBe("js1");
    expect(mockReplace).toHaveBeenCalled();
  });
});

describe("stale tab", () => {
  it("B's token stored: no request, no pending marker, no interests key; answers kept", async () => {
    await open("js2");
    fireEvent.press(screen.getByTestId("edit"));
    await flush();
    mockStoredToken = jwt("u2");
    mockSeen.length = 0;
    await press();
    expect(writes()).toHaveLength(0);
    expect(await readPendingJsChoice("u1")).toBeNull();
    expect(await readInterests("u1")).toEqual([]);
    expect(screen.getByText(FINISH_ERROR_SESSION_CHANGED)).toBeTruthy();
    expect(mockReplace).not.toHaveBeenCalled();
    expect(shown()).toMatchObject({ userType: "js2", interestAreas: ["Drawing-private"] });
  });
});

describe("a stale draft merged into a JS stage", () => {
  const staleDraft = {
    mode: "student", choice: "js3", step: 1, updatedAt: "2026-01-01T00:00:00.000Z",
    studentProfile: {
      userType: "js3", ssClass: "ss1", stream: "science", olevelSubjects: ["Mathematics"],
      intendedProgramme: "Law", intendedJambProgrammeId: "p1", secondarySchoolName: "Probe JSS",
      interestAreas: ["Drawing", "call 08031234567"],
    },
  };
  it("strips stream, subjects and programme (and a contact-like interest) when it is resumed", async () => {
    mockStore.set(DRAFT_KEY, JSON.stringify(staleDraft));
    await open("js3");
    await flush();
    const p = shown();
    expect(p).toMatchObject({ userType: "js3", secondarySchoolName: "Probe JSS", interestAreas: ["Drawing"] });
    for (const k of ["ssClass", "stream", "olevelSubjects", "intendedProgramme", "intendedJambProgrammeId"]) {
      expect(k in p).toBe(false);
    }
  });
});
