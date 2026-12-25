/**
 * Two browser tabs share one stored token. Tab A has the onboarding form open
 * for user u1; tab B signs in as u2 and replaces the stored token, but tab A
 * missed the user-swap event. Finishing in tab A must send NOTHING (no starting
 * point, no grades, no onboarding-complete) under B's token, must show the
 * session-changed error, and must keep the learner's answers. The real draft
 * module, startingPoint and careerData run; AsyncStorage and the network are
 * in-memory fakes and "localStorage" is one shared token variable.
 */
import React from "react";
import { act, fireEvent, render, screen } from "@testing-library/react-native";

import OnboardingFlow, { FINISH_ERROR_SESSION_CHANGED } from "@/screens/OnboardingFlow";
import { cancelPendingOnboardingDraft } from "@/lib/onboardingDraft";
import { careerData } from "@/lib/careerData";
import type { StartingPointProfile } from "@/types/onboarding";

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
const fakeForm = ({ value, onChange, onContinue }: any) => {
  const { Text, TouchableOpacity, View } = jest.requireActual("react-native");
  const R = jest.requireActual("react");
  return R.createElement(
    View,
    null,
    R.createElement(Text, { testID: "profile" }, JSON.stringify(value)),
    R.createElement(TouchableOpacity, { testID: "edit", onPress: () => onChange({ stream: "art" }) }, R.createElement(Text, null, "edit")),
    R.createElement(TouchableOpacity, { testID: "continue", onPress: onContinue }, R.createElement(Text, null, "Continue")),
  );
};
jest.mock("@/components/onboarding/SeniorSecondaryExploreSetupForm", () => ({ SeniorSecondaryExploreSetupForm: (p: any) => fakeForm(p) }));
jest.mock("@/components/onboarding/JambSetupForm", () => ({ JambSetupForm: (p: any) => fakeForm(p) }));
jest.mock("@/components/onboarding/CurrentStudentSetupForm", () => ({ CurrentStudentSetupForm: () => null }));

const FILLED: Partial<StartingPointProfile> = {
  userType: "senior_secondary" as const,
  ssClass: "ss1" as const,
  preferredSchool: "Probe School A-private",
  preferredSchoolId: "probe-1",
  intendedProgramme: "Probe Programme",
  intendedJambProgrammeId: "jamb-probe",
  stream: "science",
  olevelSubjects: ["English Language", "Mathematics", "Biology", "Chemistry", "Physics"],
};
const WITH_GRADES: Partial<StartingPointProfile> = {
  ...FILLED,
  userType: "jamb" as const,
  olevelExamBody: "waec" as const,
  olevelGrades: { "English Language": "A1", Mathematics: "B2" },
};
const flush = () => act(async () => { await new Promise((r) => setTimeout(r, 0)); });
const press = async () => { fireEvent.press(screen.getByTestId("continue")); await flush(); await flush(); };
const shown = () => JSON.parse(screen.getByTestId("profile").props.children);
const isWrite = (r: { method: string; path: string }) =>
  r.method !== "GET" && !r.path.includes("onboarding-draft");
const writes = () => mockSeen.filter(isWrite);
const wrote = (path: string) => writes().filter((r) => r.path.includes(path));

async function openTabAFor(profile: Partial<StartingPointProfile>) {
  render(<OnboardingFlow initialPersona={profile.userType as any} initialProfile={profile} />);
  await flush(); // the form mount reads the draft, which binds the session it opened under
}

beforeEach(() => {
  mockStore.clear();
  mockSeen.length = 0;
  mockReplace.mockClear();
  mockRefreshUser.mockClear();
  mockOnRequest = null;
  mockSwapAfterRead = null;
  cancelPendingOnboardingDraft(); // a full wipe also ends every token binding
  mockStoredToken = jwt("u1");
});

describe("student finish with another account's token stored (stale tab)", () => {
  it("control: the same user's token writes starting point and completes, under that token", async () => {
    await openTabAFor(FILLED);
    await press();
    expect(wrote("/api/student/starting-point")).toHaveLength(1);
    expect(wrote("/api/users/onboarding-complete")).toHaveLength(1);
    for (const r of writes()) expect(r.auth).toBe(`Bearer ${jwt("u1")}`);
    expect(mockReplace).toHaveBeenCalled();
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("B's token stored: no write is sent at all, the session-changed error shows, answers are kept", async () => {
    await openTabAFor(FILLED);
    mockStoredToken = jwt("u2"); // tab B signed in; tab A missed the event
    mockSeen.length = 0; // what tab A sent before the swap was legitimately A's
    fireEvent.press(screen.getByTestId("edit"));
    await flush();
    await press();

    expect(writes()).toHaveLength(0);
    expect(JSON.stringify(mockSeen)).not.toContain(jwt("u2"));
    expect(JSON.stringify(mockSeen)).not.toContain("A-private");
    expect(screen.getByText(FINISH_ERROR_SESSION_CHANGED)).toBeTruthy();
    expect(screen.getByRole("alert")).toBeTruthy();
    expect(FINISH_ERROR_SESSION_CHANGED).not.toMatch(/u1|u2|Bearer|eyJ|A-private|nothing was saved|answers are still/i);
    expect(mockReplace).not.toHaveBeenCalled();
    expect(screen.queryByText("Opening your guidance")).toBeNull();
    expect(shown()).toMatchObject({ ...FILLED, stream: "art" }); // local answers kept
    const draft = JSON.parse(mockStore.get("@levelup_onboarding_draft_v1:u1") ?? "null");
    expect(draft.studentProfile).toMatchObject({ preferredSchool: "Probe School A-private" });
  });

  it("the token is swapped to B after the starting point went out: completion is not sent", async () => {
    await openTabAFor(FILLED);
    mockOnRequest = (path) => { if (path.includes("/api/student/starting-point")) mockStoredToken = jwt("u2"); };
    await press();

    expect(wrote("/api/student/starting-point")).toHaveLength(1);
    expect(wrote("/api/student/starting-point")[0].auth).toBe(`Bearer ${jwt("u1")}`);
    expect(wrote("/api/users/onboarding-complete")).toHaveLength(0);
    expect(JSON.stringify(mockSeen)).not.toContain(jwt("u2"));
    expect(screen.getByText(FINISH_ERROR_SESSION_CHANGED)).toBeTruthy();
    expect(mockReplace).not.toHaveBeenCalled();
  });

  it("the token is swapped to B after the starting point: the grades write is not sent either", async () => {
    await openTabAFor(WITH_GRADES);
    mockOnRequest = (path) => { if (path.includes("/api/student/starting-point")) mockStoredToken = jwt("u2"); };
    await press();

    expect(wrote("/api/student/subject-grades")).toHaveLength(0);
    expect(wrote("/api/users/onboarding-complete")).toHaveLength(0);
    expect(JSON.stringify(mockSeen)).not.toContain(jwt("u2"));
    expect(screen.getByText(FINISH_ERROR_SESSION_CHANGED)).toBeTruthy();
  });

  it("grades go out with the checked token for the same user", async () => {
    await openTabAFor(WITH_GRADES);
    await press();
    expect(wrote("/api/student/subject-grades")).toHaveLength(1);
    for (const r of writes()) expect(r.auth).toBe(`Bearer ${jwt("u1")}`);
  });

  it("after reloading as the same user the retry succeeds", async () => {
    await openTabAFor(FILLED);
    mockStoredToken = jwt("u2");
    await press();
    expect(writes()).toHaveLength(0);
    mockStoredToken = jwt("u1", 2);
    fireEvent.press(screen.getByRole("button", { name: /Retry/ }));
    await flush();
    await flush();
    expect(wrote("/api/users/onboarding-complete")).toHaveLength(1);
    expect(mockReplace).toHaveBeenCalled();
  });

  it("a refreshed token of the same user still passes and is the one sent", async () => {
    await openTabAFor(FILLED);
    mockStoredToken = jwt("u1", 2); // silently refreshed JWT, same subject
    await press();
    expect(writes().length).toBeGreaterThanOrEqual(2);
    for (const r of writes()) expect(r.auth).toBe(`Bearer ${jwt("u1", 2)}`);
    expect(mockReplace).toHaveBeenCalled();
  });

  it("opaque tokens: the token the form opened under passes", async () => {
    mockStoredToken = "opaque-session-for-u1";
    await openTabAFor(FILLED);
    await press();
    expect(wrote("/api/users/onboarding-complete")[0].auth).toBe("Bearer opaque-session-for-u1");
    expect(mockReplace).toHaveBeenCalledTimes(1);
  });

  it("opaque tokens: a different opaque token than the one the form opened under sends nothing", async () => {
    mockStoredToken = "opaque-session-for-u1";
    await openTabAFor(FILLED);
    mockStoredToken = "opaque-session-for-u2";
    mockSeen.length = 0;
    await press();
    expect(writes()).toHaveLength(0);
    expect(JSON.stringify(mockSeen)).not.toContain("opaque-session-for-u2");
    expect(screen.getByText(FINISH_ERROR_SESSION_CHANGED)).toBeTruthy();
    expect(mockReplace).not.toHaveBeenCalled();
  });

  it("sends exactly the token that was checked, even if the stored token changes between the check and the send", async () => {
    await openTabAFor(FILLED);
    mockSeen.length = 0;
    mockSwapAfterRead = jwt("u2"); // tab B signs in right after the check reads the token
    await press();
    const first = wrote("/api/student/starting-point");
    expect(first).toHaveLength(1);
    expect(first[0].auth).toBe(`Bearer ${jwt("u1")}`);
    expect(JSON.stringify(mockSeen)).not.toContain(jwt("u2"));
  });

  // careerData.saveStartingPoint swallows every request error, so the check must
  // be evaluated at the call site and handed in: a check moved inside it could
  // never block anything. Pin both facts.
  it("the starting point write receives the checked token from the call site, and careerData itself swallows request errors", async () => {
    const spy = jest.spyOn(careerData, "saveStartingPoint");
    await openTabAFor(FILLED);
    await press();
    expect(spy).toHaveBeenCalledTimes(1);
    expect(spy.mock.calls[0][1]).toEqual({ Authorization: `Bearer ${jwt("u1")}` });
    spy.mockRestore();

    const { request } = jest.requireMock("@/lib/api");
    request.mockRejectedValueOnce(new Error("boom"));
    await expect(careerData.saveStartingPoint(FILLED as StartingPointProfile)).resolves.toBeDefined();
  });
});

describe("which grades the last step saves", () => {
  const CLEARED = { ...WITH_GRADES, olevelGrades: { "English Language": "", Mathematics: "" } };
  const finishWith = async (profile: Partial<StartingPointProfile>) => {
    mockStoredToken = jwt("u1");
    await openTabAFor(profile);
    await press();
    return wrote("subject-grades").map((r) => JSON.parse(r.body));
  };

  it("clearing the last grade that was shown saves an empty set", async () => {
    expect(await finishWith({ ...CLEARED, gradesShown: true })).toEqual([{ exam_body: "waec", grades: {} }]);
  });

  it("no grades and none shown saves nothing: the account may hold some this form could not read", async () => {
    expect(await finishWith(CLEARED)).toEqual([]);
  });

  it("a form that does not ask for grades never clears them", async () => {
    expect(await finishWith({ ...CLEARED, userType: "senior_secondary", gradesShown: true })).toEqual([]);
  });

  it("changing subjects without touching a grade leaves the account's grades alone", async () => {
    expect(await finishWith({ ...WITH_GRADES, olevelSubjects: ["Government"], gradesShown: true })).toEqual([]);
  });

  it("only grades of chosen subjects are saved and kept on this device", async () => {
    expect(await finishWith({ ...WITH_GRADES, olevelSubjects: ["Mathematics"], gradesShown: true })).toEqual([
      { exam_body: "waec", grades: { Mathematics: "B2" } },
    ]);
    expect(JSON.parse(mockStore.get("@levelup_starting_point_v1:u1")!).olevelGrades).toEqual({ Mathematics: "B2" });
  });

  it("the note that grades were on screen is not part of the saved starting point", async () => {
    await finishWith({ ...WITH_GRADES, gradesShown: true });
    const [sent] = wrote("/api/student/starting-point");
    expect(JSON.parse(sent.body)).toHaveProperty("userType", "jamb");
    expect(sent.body).not.toContain("gradesShown");
    expect(mockStore.get("@levelup_starting_point_v1:u1")).not.toContain("gradesShown");
  });
});
