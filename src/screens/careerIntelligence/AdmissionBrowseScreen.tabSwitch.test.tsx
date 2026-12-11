/**
 * Two tabs, one stored token. The admission hub is open for u1; another tab
 * signed in as u2 and replaced the stored token. The writes this screen makes
 * (O-level grades, and the admin-guided student's resumable checkpoint) must
 * send NOTHING under u2's token, must show the session-changed alert, and must
 * not look up programmes with u1's subjects under u2. The REAL request() runs
 * with a stubbed fetch, so the Authorization header override is asserted.
 *
 * The final-choice writes in finalizeAdmissionChoice (starting point, guidance
 * path, onboarding-complete) are guarded the same way but that function is not
 * reachable from the rendered screen today (openUniversityDetails has no
 * caller), so they cannot be driven from a test here.
 */
import React from "react";
import { act, fireEvent, render, screen } from "@testing-library/react-native";

const mockRouter = { push: jest.fn(), replace: jest.fn(), back: jest.fn() };
let mockParams: Record<string, string> = {};
jest.mock("expo-router", () => ({ useLocalSearchParams: () => mockParams, useRouter: () => mockRouter }));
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
jest.mock("@/hooks/useAuth", () => ({
  useAuth: () => ({ user: { id: "u1" }, refreshUser: jest.fn(async () => {}) }),
}));
jest.mock("@/components/careerIntelligence", () => ({ invalidateGuidancePathCache: jest.fn() }));
jest.mock("@/components/careerIntelligence/CareerDisclaimer", () => ({ CareerDisclaimer: () => null }));
jest.mock("@/components/careerIntelligence/GradeCheckNote", () => ({ GradeCheckNote: () => null }));
jest.mock("@/components/onboarding/LiveSubjectMultiSelect", () => ({ LiveSubjectMultiSelect: () => null, MAX_OLEVEL_SUBJECTS: 6 }));
// The grade picker is replaced by one button that enters u1's private grades.
jest.mock("@/components/onboarding/OlevelGradePicker", () => ({
  OlevelGradePicker: ({ onChange }: any) => {
    const { Text, TouchableOpacity } = jest.requireActual("react-native");
    const R = jest.requireActual("react");
    return R.createElement(
      TouchableOpacity,
      { testID: "enter-grades", onPress: () => onChange({ grades: { Mathematics: "A1", Biology: "B2" }, examBody: "waec" }) },
      R.createElement(Text, null, "enter grades"),
    );
  },
}));
jest.mock("@/hooks/useBrowseScroll", () => ({ useBrowseScroll: () => ({ ref: { current: null }, onScroll: () => {}, onContentSizeChange: () => {}, onLayout: () => {} }) }));
jest.mock("@/lib/exploreNav", () => ({ useExploreNav: () => ({ programme: jest.fn() }) }));
jest.mock("@/lib/adminLearnerAudience", () => ({
  adminLearnerAudienceForOrg: () => null,
  learnerStageLabel: () => "",
}));
jest.mock("@expo/vector-icons", () => ({ Feather: () => null }));

import AdmissionBrowseScreen from "./AdmissionBrowseScreen";
import { FINISH_ERROR_SESSION_CHANGED, bindOnboardingDraftOwner, cancelPendingOnboardingDraft } from "@/lib/onboardingDraft";
import { harness, jwt, resetHarness, writes, wrote } from "@/lib/testing/staleTabHarness";

const SUBJECTS = "English Language,Mathematics,Biology,Chemistry,Physics";
const flush = () => act(async () => { await new Promise((r) => setTimeout(r, 0)); });
const wait = (ms: number) => act(async () => { await new Promise((r) => setTimeout(r, ms)); });

beforeEach(() => {
  mockStore.clear();
  cancelPendingOnboardingDraft();
  resetHarness(jwt("u1"));
});

describe("O-level grades write with another account's token stored (stale tab)", () => {
  beforeEach(() => {
    mockParams = { mode: "subjects", exam_type: "olevel", user_type: "jamb", olevel_subjects: SUBJECTS };
  });
  const open = async () => {
    render(<AdmissionBrowseScreen />);
    await flush();
    await flush();
    fireEvent.press(screen.getByTestId("enter-grades"));
    await flush();
  };
  const cont = async () => { fireEvent.press(screen.getByRole("button", { name: "Continue" })); await flush(); await flush(); };

  it("control: the same user's token saves the grades, under that token", async () => {
    await open();
    harness.seen.length = 0;
    await cont();
    const sent = wrote("/api/student/subject-grades");
    expect(sent).toHaveLength(1);
    expect(sent[0].auth).toBe(`Bearer ${jwt("u1")}`);
    expect(sent[0].body).toContain("B2");
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("B's token stored: no request at all is sent, the alert shows", async () => {
    await open();
    harness.token = jwt("u2");
    harness.seen.length = 0;
    await cont();
    expect(harness.seen).toHaveLength(0); // no grades write, and no lookup with u1's subjects under u2
    const alert = screen.getByRole("alert");
    expect(alert.props.children).toBe(FINISH_ERROR_SESSION_CHANGED);
    expect(alert.props.accessibilityLiveRegion).toBe("assertive");
    expect(FINISH_ERROR_SESSION_CHANGED).not.toMatch(/u1|u2|Bearer|eyJ|B2|Biology/i);
    expect(screen.queryByText("ActivityIndicator")).toBeNull();
  });

  it("a refreshed token of the same user still passes and is the one sent", async () => {
    await open();
    harness.token = jwt("u1", 2);
    harness.seen.length = 0;
    await cont();
    const sent = wrote("/api/student/subject-grades");
    expect(sent).toHaveLength(1);
    expect(sent[0].auth).toBe(`Bearer ${jwt("u1", 2)}`);
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("opaque tokens: the bound token passes", async () => {
    harness.token = "opaque-session-for-u1";
    await bindOnboardingDraftOwner("u1");
    await open();
    harness.seen.length = 0;
    await cont();
    expect(wrote("/api/student/subject-grades")[0].auth).toBe("Bearer opaque-session-for-u1");
  });

  it("opaque tokens: a different opaque token than the bound one sends nothing", async () => {
    harness.token = "opaque-session-for-u1";
    await bindOnboardingDraftOwner("u1");
    await open();
    harness.token = "opaque-session-for-u2";
    harness.seen.length = 0;
    await cont();
    expect(harness.seen).toHaveLength(0);
    expect(screen.getByRole("alert").props.children).toBe(FINISH_ERROR_SESSION_CHANGED);
  });

  it("sends exactly the token that was checked, even if the stored token changes right after the check", async () => {
    await open();
    harness.seen.length = 0;
    harness.swapAfterRead = jwt("u2");
    await cont();
    const sent = wrote("/api/student/subject-grades");
    expect(sent).toHaveLength(1);
    expect(sent[0].auth).toBe(`Bearer ${jwt("u1")}`);
    // The programme lookup that follows is a read-style POST with no override;
    // it is not a stored write and is out of scope here (see the PR notes).
    expect(JSON.stringify(wrote("/api/student/subject-grades"))).not.toContain(jwt("u2"));
  });

  it("a later attempt as the same user clears the alert and saves", async () => {
    await open();
    harness.token = jwt("u2");
    await cont();
    expect(screen.getByRole("alert")).toBeTruthy();
    harness.token = jwt("u1", 3);
    harness.seen.length = 0;
    await cont();
    expect(wrote("/api/student/subject-grades")).toHaveLength(1);
    expect(screen.queryByRole("alert")).toBeNull();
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
      await open();
      harness.token = jwt("u2");
      await cont();
      expect(native).toHaveBeenCalledWith(7);
    });
    it("web: calls focus() on the alert", async () => {
      rn.Platform.OS = "web";
      const focus = jest.spyOn(rn.Text.prototype, "focus").mockImplementation(() => {});
      await open();
      harness.token = jwt("u2");
      await cont();
      expect(focus).toHaveBeenCalled();
    });
  });
});

describe("admin-guided student checkpoint autosave with another account's token stored (stale tab)", () => {
  beforeEach(() => {
    mockParams = {
      mode: "subjects",
      exam_type: "olevel",
      user_type: "senior_secondary",
      class_name: "ss1",
      olevel_subjects: SUBJECTS,
      guidance_student_id: "stu-private-1",
      guidance_target: "authorised_student",
    };
    harness.responses.push(["/guidance-path", { path: {} }], ["/api/student/programmes", []]);
  });
  const openAndHydrate = async () => {
    render(<AdmissionBrowseScreen />);
    await flush();
    await flush();
  };
  const checkpoints = () => wrote("/guidance-path").filter((r) => r.method === "PUT");

  it("control: the same user's token saves the checkpoint, under that token", async () => {
    await openAndHydrate();
    await wait(500);
    expect(checkpoints().length).toBeGreaterThanOrEqual(1);
    for (const r of checkpoints()) expect(r.auth).toBe(`Bearer ${jwt("u1")}`);
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("B's token stored when the timer fires: the checkpoint is not sent and the alert shows", async () => {
    await openAndHydrate();
    harness.token = jwt("u2");
    harness.seen.length = 0;
    await wait(500);
    expect(checkpoints()).toHaveLength(0);
    expect(JSON.stringify(writes())).not.toContain(jwt("u2"));
    expect(JSON.stringify(writes())).not.toContain("stu-private-1");
    expect(screen.getByRole("alert").props.children).toBe(FINISH_ERROR_SESSION_CHANGED);
  });

  it("a refreshed token of the same user still passes and is the one sent", async () => {
    await openAndHydrate();
    harness.token = jwt("u1", 2);
    harness.seen.length = 0;
    await wait(500);
    expect(checkpoints().length).toBeGreaterThanOrEqual(1);
    for (const r of checkpoints()) expect(r.auth).toBe(`Bearer ${jwt("u1", 2)}`);
  });

  it("opaque tokens: bound passes, a different opaque token sends nothing", async () => {
    harness.token = "opaque-session-for-u1";
    await bindOnboardingDraftOwner("u1");
    await openAndHydrate();
    await wait(500);
    for (const r of checkpoints()) expect(r.auth).toBe("Bearer opaque-session-for-u1");
    expect(checkpoints().length).toBeGreaterThanOrEqual(1);
  });

  it("opaque tokens: a different opaque token than the bound one sends nothing", async () => {
    harness.token = "opaque-session-for-u1";
    await bindOnboardingDraftOwner("u1");
    await openAndHydrate();
    harness.token = "opaque-session-for-u2";
    harness.seen.length = 0;
    await wait(500);
    expect(checkpoints()).toHaveLength(0);
    expect(JSON.stringify(harness.seen)).not.toContain("opaque-session-for-u2");
    expect(screen.getByRole("alert").props.children).toBe(FINISH_ERROR_SESSION_CHANGED);
  });
});
