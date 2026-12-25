/**
 * Educator finish in a stale tab: the form is open for u1, another tab signed
 * in as u2 and replaced the stored token. Creating the workspace and completing
 * onboarding must send nothing under u2's token, show the session-changed
 * error, and keep the entered answers. Real draft module and adminData;
 * AsyncStorage and the network are in-memory fakes and "localStorage" is one
 * shared token variable.
 */
import React from "react";
import { act, fireEvent, render, screen } from "@testing-library/react-native";

import EducatorOnboarding from "./EducatorOnboarding";
import { saveEducatorProfile } from "@/lib/educatorProfile";
import { FINISH_ERROR_SESSION_CHANGED, cancelPendingOnboardingDraft } from "@/lib/onboardingDraft";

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
const mockNewSession = jwt("u1", 2);
let mockInvitations: object | null = null;
let mockUser: { id: string; email?: string } = { id: "u1" };
let mockGrantedType: string | null = null;
let mockSwapAfterRead: string | null = null; // token that replaces the stored one right after the next token read
let mockOnRequest: ((path: string) => void) | null = null;
const mockSeen: { path: string; method: string; auth: string | null; body: string }[] = [];
const DRAFT = {
  mode: "educator",
  choice: "educator",
  step: 4,
  updatedAt: "2026-01-01T00:00:00.000Z",
  educatorProfile: {
    organizationType: "university",
    organizationName: "Private Probe University",
    role: "dean",
    accessCode: "CODE-1",
    accessGranted: true,
  },
};
jest.mock("@/lib/api", () => {
  const request = jest.fn(async (path: string, opts: any = {}) => {
    const method = (opts.method ?? "GET").toUpperCase();
    const auth = opts.headers?.Authorization ?? (mockStoredToken ? `Bearer ${mockStoredToken}` : null);
    mockSeen.push({ path, method, auth, body: String(opts.body ?? "") });
    mockOnRequest?.(path);
    if (method === "GET" && path.includes("onboarding-draft")) return mockInvitations ? null : DRAFT;
    if (path.includes("/accept")) return { id: "org-b", type: "secondary_school", name: "Hope College", accountType: "educator", role: "counsellor", verificationStatus: "verified", token: mockNewSession };
    if (path.includes("/me/invitations")) return mockInvitations;
    if (path.includes("/api/institutions/verify")) return { id: "org-1", type: "university", ...(mockGrantedType ? { accountType: mockGrantedType } : {}) };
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
      saveToken: async (token: string) => { mockStoredToken = token; },
      completeOnboarding: (data: unknown, headers?: Record<string, string>) =>
        request("/api/users/onboarding-complete", { method: "POST", body: JSON.stringify(data), ...(headers ? { headers } : {}) }),
    },
  };
});
const mockReplace = jest.fn();
const mockRefreshUser = jest.fn(async () => {});
jest.mock("@/hooks/useAuth", () => ({
  useAuth: () => ({ user: mockUser, refreshUser: mockRefreshUser }),
}));
jest.mock("expo-router", () => ({ useRouter: () => ({ replace: mockReplace }) }));
jest.mock("@/lib/educatorProfile", () => ({ saveEducatorProfile: jest.fn() }));
jest.mock("@/lib/accountType", () => ({ setLocalAccountType: jest.fn() }));
jest.mock("@/lib/adminAudience", () => ({ ...jest.requireActual("@/lib/adminAudience"), adminHomeForProfile: jest.fn(() => "/admin") }));
jest.mock("@/components/onboarding/OnboardingBackGuard", () => ({ OnboardingBackGuard: () => null }));
jest.mock("@/components/LocalLegalNotice", () => () => null);
jest.mock("@/components/onboarding/LiveAdmissionSearchField", () => ({ LiveAdmissionSearchField: () => null }));
jest.mock("@/components/onboarding/primitives", () => ({
  Stepper: () => null,
  OptionCard: () => null,
  ChoiceChips: () => null,
  SearchField: () => null,
}));
const mockButtons: Record<string, any> = {};
jest.mock("@/components/ui", () => ({
  SifterButton: (props: any) => { mockButtons[props.label] = props; return null; },
}));

const flush = () => act(async () => { await new Promise((r) => setTimeout(r, 0)); });
const isWrite = (r: { method: string; path: string }) => r.method !== "GET" && !r.path.includes("onboarding-draft");
const writes = () => mockSeen.filter(isWrite);
const wrote = (path: string) => writes().filter((r) => r.path.includes(path));
const finish = async () => { await act(async () => { await mockButtons["Send my claim"].onPress(); }); await flush(); };

async function openTabA() {
  render(<EducatorOnboarding />);
  await flush();
  await flush();
  expect(mockButtons["Send my claim"]?.disabled).toBe(false); // restored to the last step
}

beforeEach(() => {
  mockStore.clear();
  mockGrantedType = null;
  mockInvitations = null;
  mockUser = { id: "u1" };
  mockSeen.length = 0;
  mockReplace.mockClear();
  mockRefreshUser.mockClear();
  for (const k of Object.keys(mockButtons)) delete mockButtons[k];
  mockOnRequest = null;
  mockSwapAfterRead = null;
  cancelPendingOnboardingDraft();
  mockStoredToken = jwt("u1");
});

describe("joining with an invitation", () => {
  it("opens the invited seat as the server decided it, without a claim or a code", async () => {
    mockInvitations = { emailProof: "proof-1", invitations: [{ id: "i1", organizationName: "Hope College", organizationType: "secondary_school", role: "counsellor" }] };
    mockUser = { id: "u1", email: "ngozi@school.test" };
    render(<EducatorOnboarding />);
    await flush();
    await flush();
    await act(async () => { await mockButtons["Email me a code"].onPress(); });
    fireEvent.changeText(screen.getByLabelText("Code from the email"), "123456");
    await act(async () => { await mockButtons["Show my invitations"].onPress(); });
    mockSeen.length = 0;
    await act(async () => { await mockButtons["Join Hope College"].onPress(); });
    await flush();
    expect(writes().map((r) => r.path)).toEqual(["/api/institutions/me/invitations/i1/accept", "/api/users/onboarding-complete"]);
    expect(JSON.parse(writes()[1].body)).toEqual({ account_type: "educator" });
    expect(writes().map((r) => r.auth)).toEqual([`Bearer ${jwt("u1")}`, `Bearer ${mockNewSession}`]);
    expect(JSON.stringify((saveEducatorProfile as jest.Mock).mock.calls)).not.toContain(mockNewSession);
    expect(mockStore.has("@levelup_onboarding_draft_v1:u1")).toBe(false);
    expect(saveEducatorProfile).toHaveBeenLastCalledWith(expect.objectContaining({ organizationId: "org-b", role: "counsellor" }), "u1");
    expect(mockReplace).toHaveBeenCalledWith("/admin");
  });
});

describe("educator finish with another account's token stored (stale tab)", () => {
  it("control: the same user's token creates the workspace and completes, under that token", async () => {
    await openTabA();
    await finish();
    expect(wrote("/api/institutions/verify")).toHaveLength(1);
    expect(wrote("/api/users/onboarding-complete")).toHaveLength(1);
    for (const r of writes()) expect(r.auth).toBe(`Bearer ${jwt("u1")}`);
    expect(mockReplace).toHaveBeenCalledWith("/admin");
  });

  it("does not promise an open workspace: a claim waits for proof", async () => {
    await openTabA();
    expect(screen.getByText(/opens after we have checked proof/)).toBeTruthy();
    expect(screen.getByText("After your proof is approved")).toBeTruthy();
    expect(mockButtons["Open my workspace"]).toBeUndefined();
  });

  it("a former professional's device stack is removed once the claim succeeded, not before", async () => {
    const KEY = "@levelup_professional_stack_v1:u1";
    mockStore.set(KEY, JSON.stringify({ stack: { role: "Nurse", items: [] }, sync: "account" }));
    await openTabA();
    mockOnRequest = (path) => { if (path.includes("institutions/verify")) throw new Error("could not remove your saved work stack"); };
    await finish();
    expect(mockStore.has(KEY)).toBe(true);
    expect(screen.getByText(/could not remove your saved work stack/)).toBeTruthy();
    // Verified, but completion fails: a reload lands in admin, so it must be gone already.
    mockOnRequest = (path) => { if (path.includes("onboarding-complete")) throw new Error("busy"); };
    await finish();
    expect(mockStore.has(KEY)).toBe(false);
    expect(mockReplace).not.toHaveBeenCalled();
  });

  it("completes as the account type the server decided, not the role that was picked", async () => {
    await openTabA(); // a dean, so the form alone would complete as institution_admin
    await finish();
    expect(JSON.parse(wrote("/api/users/onboarding-complete")[0].body)).toEqual({ account_type: "institution_admin" });
    mockSeen.length = 0;
    mockGrantedType = "educator";
    await finish();
    expect(JSON.parse(wrote("/api/users/onboarding-complete")[0].body)).toEqual({ account_type: "educator" });
  });

  it("B's token stored: nothing is sent, the session-changed error shows, answers are kept", async () => {
    await openTabA();
    mockStoredToken = jwt("u2");
    mockSeen.length = 0;
    await finish();
    expect(writes()).toHaveLength(0);
    expect(JSON.stringify(mockSeen)).not.toContain(jwt("u2"));
    expect(JSON.stringify(mockSeen)).not.toContain("Private Probe University");
    expect(screen.getByText(FINISH_ERROR_SESSION_CHANGED)).toBeTruthy();
    expect(FINISH_ERROR_SESSION_CHANGED).not.toMatch(/u1|u2|Bearer|eyJ|Probe|nothing was saved|answers are still/i);
    const alert = screen.getByRole("alert");
    expect(alert.props.accessibilityLiveRegion).toBe("assertive");
    expect(alert.props.children).toBe(FINISH_ERROR_SESSION_CHANGED);
    expect(mockReplace).not.toHaveBeenCalled();
    expect(mockButtons["Send my claim"].loading).toBe(false);
    expect(mockButtons["Send my claim"].disabled).toBe(false); // answers kept, can retry
    const draft = JSON.parse(mockStore.get("@levelup_onboarding_draft_v1:u1") ?? "null");
    expect(draft.educatorProfile.organizationName).toBe("Private Probe University");
  });

  it("the token is swapped to B after the workspace was created: onboarding is not completed", async () => {
    await openTabA();
    mockOnRequest = (path) => { if (path.includes("/api/institutions/verify")) mockStoredToken = jwt("u2"); };
    mockSeen.length = 0;
    await finish();
    expect(wrote("/api/institutions/verify")).toHaveLength(1);
    expect(wrote("/api/institutions/verify")[0].auth).toBe(`Bearer ${jwt("u1")}`);
    expect(wrote("/api/users/onboarding-complete")).toHaveLength(0);
    expect(JSON.stringify(mockSeen)).not.toContain(jwt("u2"));
    expect(screen.getByText(FINISH_ERROR_SESSION_CHANGED)).toBeTruthy();
    expect(mockReplace).not.toHaveBeenCalled();
  });

  it("a refreshed token of the same user still passes and is the one sent", async () => {
    await openTabA();
    mockStoredToken = jwt("u1", 2);
    mockSeen.length = 0;
    await finish();
    expect(writes().length).toBeGreaterThanOrEqual(2);
    for (const r of writes()) expect(r.auth).toBe(`Bearer ${mockNewSession}`);
    expect(mockReplace).toHaveBeenCalledWith("/admin");
  });

  it("opaque tokens: the token the form opened under passes", async () => {
    mockStoredToken = "opaque-session-for-u1";
    await openTabA();
    await finish();
    for (const r of writes()) expect(r.auth).toBe("Bearer opaque-session-for-u1");
    expect(wrote("/api/users/onboarding-complete")).toHaveLength(1);
  });

  it("opaque tokens: a different opaque token than the one the form opened under sends nothing", async () => {
    mockStoredToken = "opaque-session-for-u1";
    await openTabA();
    mockStoredToken = "opaque-session-for-u2";
    mockSeen.length = 0;
    await finish();
    expect(writes()).toHaveLength(0);
    expect(JSON.stringify(mockSeen)).not.toContain("opaque-session-for-u2");
    expect(screen.getByText(FINISH_ERROR_SESSION_CHANGED)).toBeTruthy();
    expect(mockReplace).not.toHaveBeenCalled();
  });

  it("sends exactly the token that was checked, even if the stored token changes between the check and the send", async () => {
    await openTabA();
    mockSeen.length = 0;
    mockSwapAfterRead = jwt("u2"); // tab B signs in right after the check reads the token
    await finish();
    const first = wrote("/api/institutions/verify");
    expect(first).toHaveLength(1);
    expect(first[0].auth).toBe(`Bearer ${jwt("u1")}`);
    expect(JSON.stringify(mockSeen)).not.toContain(jwt("u2"));
  });

  describe("focus moves to the error alert", () => {
    const rn = jest.requireActual("react-native");
    afterEach(() => {
      jest.restoreAllMocks();
      rn.Platform.OS = "ios";
    });

    it("native: moves accessibility focus", async () => {
      jest.spyOn(rn, "findNodeHandle").mockReturnValue(7);
      const native = jest.spyOn(rn.AccessibilityInfo, "setAccessibilityFocus").mockImplementation(() => {});
      await openTabA();
      mockStoredToken = jwt("u2");
      await finish();
      expect(native).toHaveBeenCalledWith(7);
    });

    it("web: calls focus() on the alert", async () => {
      rn.Platform.OS = "web";
      const focus = jest.spyOn(rn.Text.prototype, "focus").mockImplementation(() => {});
      jest.spyOn(rn.AccessibilityInfo, "setAccessibilityFocus").mockImplementation(() => {});
      await openTabA();
      mockStoredToken = jwt("u2");
      await finish();
      expect(focus).toHaveBeenCalled();
    });
  });
});
