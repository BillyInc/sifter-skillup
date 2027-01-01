import React from "react";
import { fireEvent, render, waitFor } from "@testing-library/react-native";
import { ThemeProvider } from "@/theme";

const mockRouter = { push: jest.fn(), replace: jest.fn(), back: jest.fn() };
let mockParams: Record<string, string> = {};
let mockUser: { id: string; auth_provider?: string } | null = { id: "u1" };
let mockStarting: unknown = null;
let mockAnswer: Record<string, unknown> = { answered: true };
const mockGetStartingPoint = jest.fn((..._args: unknown[]) => Promise.resolve(mockStarting));
const mockCheckedWriteHeaders = jest.fn(async (_id?: string | null): Promise<Record<string, string> | undefined> => ({ Authorization: "Bearer checked" }));
class MockSessionChangedError extends Error {}

jest.mock("expo-router", () => ({ useFocusEffect: (run: () => void) => require("react").useEffect(run, [run]), useLocalSearchParams: () => mockParams, useRouter: () => mockRouter }));
jest.mock("@/lib/careerData", () => ({ careerData: { getProgrammesBySubjects: jest.fn(), getSubjectGrades: jest.fn(() => Promise.resolve({ status: "empty", data: null })) } }));
let mockJsOn = false;
jest.mock("@/lib/featureFlags", () => ({ featureFlags: { get jsUserTypes() { return mockJsOn; } } }));
jest.mock("@/lib/api", () => ({ API: {} }));
jest.mock("@/lib/startingPoint", () => ({
  getStartingPoint: (...args: unknown[]) => mockGetStartingPoint(...args),
  readStartingPoint: async (...args: unknown[]) => ({ profile: (await mockGetStartingPoint(...args)) ?? null, ...mockAnswer }),
  saveStartingPoint: jest.fn(),
  startingPointOnDevice: async () => null,
}));
jest.mock("@/lib/onboardingDraft", () => ({
  clearOnboardingDraft: jest.fn(),
  checkedWriteHeaders: (id?: string | null) => mockCheckedWriteHeaders(id),
  SessionChangedError: MockSessionChangedError,
  FINISH_ERROR_SESSION_CHANGED: "session changed",
}));
// A fresh user object on every render, as a context consumer can see: the read must key on the id.
jest.mock("@/hooks/useAuth", () => ({ useAuth: () => ({ user: mockUser ? { ...mockUser } : null, refreshUser: jest.fn() }) }));
jest.mock("@/components/careerIntelligence", () => ({ invalidateGuidancePathCache: jest.fn() }));
jest.mock("@/components/careerIntelligence/CareerDisclaimer", () => ({ CareerDisclaimer: () => null }));
jest.mock("@/components/onboarding/LiveSubjectMultiSelect", () => ({
  LiveSubjectMultiSelect: ({ examType, value }: { examType: string; value?: string[] }) => {
    const { Text } = jest.requireActual("react-native");
    const R = jest.requireActual("react");
    return R.createElement(Text, { testID: `picker-${examType}` }, (value ?? []).join(","));
  },
  MAX_OLEVEL_SUBJECTS: 6,
}));
jest.mock("@/lib/exploreNav", () => ({ useExploreNav: () => ({ programme: jest.fn() }) }));
jest.mock("@/lib/adminLearnerAudience", () => ({ adminLearnerAudienceForOrg: () => null }));
jest.mock("@/lib/provisioningData", () => ({ provisioningData: {} }));

import AdmissionBrowseScreen from "./AdmissionBrowseScreen";

const programmeDoor = {
  mode: "programme",
  entry: "programme_search",
  user_type: "senior_secondary",
  class_name: "ss1",
  stream: "art",
  journey_mode: "programme_preview",
};

const renderMatcher = () =>
  render(
    <ThemeProvider>
      <AdmissionBrowseScreen />
    </ThemeProvider>,
  );

describe("matcher reduced-guidance subject notice", () => {
  beforeEach(() => {
    mockRouter.push.mockClear();
    mockRouter.replace.mockClear();
    mockGetStartingPoint.mockClear();
    mockCheckedWriteHeaders.mockClear();
    mockCheckedWriteHeaders.mockImplementation(async () => ({ Authorization: "Bearer checked" }));
    mockUser = { id: "u1" };
    mockParams = { ...programmeDoor };
    mockStarting = { userType: "senior_secondary", ssClass: "ss1", stream: "art", olevelSubjects: ["English Language", "Mathematics"] };
    mockCheckedWriteHeaders.mockImplementation(async () => ({ Authorization: "Bearer checked" }));
  });

  it("tells a student with no added subjects what is still available, and Add subjects opens subject mode", async () => {
    const ui = renderMatcher();
    expect(await ui.findByText("No subjects added yet")).toBeTruthy();
    expect(ui.getByText("Programme and university requirements are still available. Add your subjects to see possible matches.")).toBeTruthy();
    // No match, rank or score is implied for a student without subjects.
    expect(ui.queryByText(/possible match(es)?$/i)).toBeNull();
    expect(ui.queryByText(/%/)).toBeNull();
    fireEvent.press(ui.getByTestId("matcher-subject-notice-action"));
    expect(mockRouter.replace).toHaveBeenCalledWith(expect.stringContaining("/admission?mode=subjects&entry=subject_match&user_type=senior_secondary&class_name=ss1&stream=art&exam_type=olevel"));
    // The screen switches to the subject picker itself; the notice is gone and the saved subjects are the editable starting point.
    await waitFor(() => expect(ui.queryByTestId("matcher-subject-notice")).toBeNull());
  });

  it.each(["js1", "js2", "js3"])("%s: never shows the add-subjects notice, even on the programme door", async (ssClass) => {
    mockStarting = { userType: "senior_secondary", ssClass, olevelSubjects: [] };
    mockParams = { mode: "programme", entry: "programme_search" };
    const ui = renderMatcher();
    await waitFor(() => expect(mockGetStartingPoint).toHaveBeenCalled());
    await new Promise((r) => setTimeout(r, 20));
    expect(ui.queryByTestId("matcher-subject-notice")).toBeNull();
    expect(ui.queryByText(/No subjects added yet|Not enough subjects/)).toBeNull();
  });

  it("calls a partial list not enough to match", async () => {
    mockStarting = { userType: "senior_secondary", ssClass: "ss1", stream: "art", olevelSubjects: ["English Language", "Mathematics", "Art", "Government"] };
    const ui = renderMatcher();
    expect(await ui.findByText("Not enough subjects to match yet")).toBeTruthy();
    expect(ui.getByText(/4 O-level subjects \(5 needed\)/)).toBeTruthy();
  });

  it("is hidden once the saved subjects are enough", async () => {
    mockStarting = { userType: "senior_secondary", ssClass: "ss1", stream: "art", olevelSubjects: ["English Language", "Mathematics", "Art", "Government", "Literature"] };
    const ui = renderMatcher();
    await waitFor(() => expect(mockGetStartingPoint).toHaveBeenCalled());
    expect(ui.queryByTestId("matcher-subject-notice")).toBeNull();
  });

  it("is hidden in subject mode (the picker is the action), for guests, admins and undergraduates", async () => {
    mockParams = { ...programmeDoor, mode: "subjects", entry: "subject_match", journey_mode: "", exam_type: "olevel" };
    const inSubjects = renderMatcher();
    await waitFor(() => expect(mockGetStartingPoint).toHaveBeenCalled());
    expect(inSubjects.queryByTestId("matcher-subject-notice")).toBeNull();
    inSubjects.unmount();

    mockGetStartingPoint.mockClear();
    mockUser = null;
    mockParams = { ...programmeDoor };
    const guest = renderMatcher();
    await guest.findByText("Programme name");
    expect(mockGetStartingPoint).not.toHaveBeenCalled();
    expect(guest.queryByTestId("matcher-subject-notice")).toBeNull();
    guest.unmount();

    mockUser = { id: "u1" };
    mockParams = { ...programmeDoor, admin: "1", admin_type: "secondary_school" };
    const admin = renderMatcher();
    await new Promise((r) => setTimeout(r, 20));
    expect(admin.queryByTestId("matcher-subject-notice")).toBeNull();
    admin.unmount();

    mockStarting = { userType: "student", schoolName: "UNILAG" };
    mockParams = { mode: "school", user_type: "student", journey_mode: "undergraduate_programmes" };
    const ug = renderMatcher();
    await new Promise((r) => setTimeout(r, 20));
    expect(ug.queryByTestId("matcher-subject-notice")).toBeNull();
  });

  it("reads the saved profile under the checked token for this user, once", async () => {
    const ui = renderMatcher();
    await ui.findByText("No subjects added yet");
    expect(mockCheckedWriteHeaders).toHaveBeenCalledWith("u1");
    expect(mockGetStartingPoint).toHaveBeenCalledTimes(1);
    expect(mockGetStartingPoint).toHaveBeenCalledWith("u1", { Authorization: "Bearer checked" });
  });

  it("a stale tab (the stored token belongs to another account) sends no read and shows nothing", async () => {
    mockCheckedWriteHeaders.mockRejectedValue(new MockSessionChangedError());
    const ui = renderMatcher();
    await waitFor(() => expect(mockCheckedWriteHeaders).toHaveBeenCalled());
    await new Promise((r) => setTimeout(r, 20));
    expect(mockGetStartingPoint).not.toHaveBeenCalled();
    expect(ui.queryByTestId("matcher-subject-notice")).toBeNull();
    expect(ui.queryByText(/No subjects added yet|Not enough subjects/)).toBeNull();
  });

  it("programme-door students who were never asked for subjects get no notice", async () => {
    mockStarting = { userType: "jamb", ssDoor: "know_what", intendedJambProgrammeId: "p1" };
    mockParams = { ...programmeDoor, user_type: "jamb" };
    const ui = renderMatcher();
    await waitFor(() => expect(mockGetStartingPoint).toHaveBeenCalled());
    await new Promise((r) => setTimeout(r, 20));
    expect(ui.queryByTestId("matcher-subject-notice")).toBeNull();
  });

  describe("seeding the subject pickers from the saved profile (never from the URL)", () => {
    const subjectsMode = { mode: "subjects", entry: "subject_match", user_type: "jamb", class_name: "ss3", stream: "art", exam_type: "combined" };
    const saved = { userType: "jamb", ssDoor: "unsure", stream: "art", olevelSubjects: ["English Language", "Mathematics", "Art"], jambSubjects: ["English Language", "Art"] };

    it("fills empty pickers with the saved lists, including a partial one", async () => {
      mockParams = { ...subjectsMode };
      mockStarting = saved;
      const ui = renderMatcher();
      await waitFor(() => expect(ui.getByTestId("picker-olevel").props.children).toBe("English Language,Mathematics,Art"));
      expect(ui.getByTestId("picker-utme").props.children).toBe("English Language,Art");
      // Four subjects are not enough to match: nothing is looked up.
      expect(ui.queryByText(/possible match/i)).toBeNull();
    });

    it("does not overwrite lists the route already carries", async () => {
      mockParams = { ...subjectsMode, olevel_subjects: "Biology,Chemistry", subjects: "Physics" };
      mockStarting = saved;
      const ui = renderMatcher();
      await waitFor(() => expect(mockGetStartingPoint).toHaveBeenCalled());
      await new Promise((r) => setTimeout(r, 20));
      expect(ui.getByTestId("picker-olevel").props.children).toBe("Biology,Chemistry");
      expect(ui.getByTestId("picker-utme").props.children).toBe("Physics");
    });

    it("a stale tab seeds nothing", async () => {
      // Early secondary: the older grades-fallback effect (jamb/SS3 only) does not run.
      mockParams = { mode: "subjects", entry: "subject_match", user_type: "senior_secondary", class_name: "ss1", stream: "art", exam_type: "olevel" };
      mockStarting = { userType: "senior_secondary", ssClass: "ss1", stream: "art", olevelSubjects: ["English Language", "Mathematics", "Art"] };
      mockCheckedWriteHeaders.mockRejectedValue(new MockSessionChangedError());
      const ui = renderMatcher();
      await waitFor(() => expect(mockCheckedWriteHeaders).toHaveBeenCalled());
      await new Promise((r) => setTimeout(r, 20));
      expect(ui.getByTestId("picker-olevel").props.children).toBe("");
      expect(mockGetStartingPoint).not.toHaveBeenCalled();
    });
  });
});

describe("search by university", () => {
  beforeEach(() => {
    mockUser = { id: "u1" };
    mockParams = { mode: "school" };
    mockGetStartingPoint.mockClear();
    mockCheckedWriteHeaders.mockImplementation(async () => ({ Authorization: "Bearer checked" }));
  });
  afterEach(() => { mockJsOn = false; });
  const settled = async (ui: ReturnType<typeof renderMatcher>, offered: boolean) => {
    await waitFor(() => expect(mockGetStartingPoint).toHaveBeenCalled());
    await waitFor(() => expect(ui.queryAllByText("My university")).toHaveLength(offered ? 1 : 0));
  };

  it.each([{ userType: "js1" }, { userType: "js3" }, { userType: "senior_secondary", ssClass: "js2" }])("is not offered to a JS student (%j), who gets the programme search", async (saved) => {
    mockJsOn = true;
    mockStarting = saved;
    const ui = renderMatcher();
    await settled(ui, false);
    expect(ui.getByText("Programme name")).toBeTruthy();
  });

  it.each([[true, { userType: "jamb" }], [true, null], [false, { userType: "js3" }]])("stays for everyone else (JS types on: %s, saved: %j)", async (on, saved) => {
    mockJsOn = on;
    mockStarting = saved;
    const ui = renderMatcher();
    await new Promise((r) => setTimeout(r, 20));
    await settled(ui, true);
  });

  describe("while it is not known yet who reads the page", () => {
    const HELD = ["My university", "Your university"];
    // The page brings back what an account last had open, so each test has its own account.
    let accounts = 0;
    beforeEach(() => { accounts += 1; mockAnswer = { answered: true }; mockUser = { id: `reader-${accounts}` }; });
    const seen = (ui: ReturnType<typeof renderMatcher>) => HELD.flatMap((text) => ui.queryAllByText(text)).length;
    const hold = () => {
      let answer: (saved: unknown) => void = () => undefined;
      mockGetStartingPoint.mockImplementationOnce(() => new Promise((r) => { answer = r; }));
      return (saved: unknown) => { mockStarting = saved; answer(saved); };
    };

    it.each([
      ["a school student", { mode: "school" }, { userType: "jamb" }, "Your university"],
      ["a JS student", { mode: "school" }, { userType: "js2" }, "Programme name"],
      ["an undergraduate", { mode: "school", user_type: "student" }, { userType: "student" }, "Your university"],
      ["a JS student on an undergraduate link", { mode: "school", user_type: "student" }, { userType: "js2" }, "Programme name"],
    ])("waits, then shows %s the right search", async (_who, params, saved, label) => {
      mockJsOn = true;
      mockParams = params as Record<string, string>;
      const answer = hold();
      const ui = renderMatcher();
      await waitFor(() => expect(mockGetStartingPoint).toHaveBeenCalled());
      expect(seen(ui)).toBe(0);
      expect(ui.getByText("Loading your profile…")).toBeTruthy();
      answer(saved);
      expect(await ui.findByText(label)).toBeTruthy();
      await new Promise((r) => setTimeout(r, 20));
      expect(ui.queryByText("Loading your profile…")).toBeNull();
      expect(seen(ui) > 0).toBe(label === "Your university");
      // The page's own name follows the account, not the link.
      expect(Boolean(ui.queryByText("Explore your university programmes"))).toBe(saved.userType === "student");
    });

    it("an undergraduate link shows no note about school subjects", async () => {
      mockJsOn = true;
      mockParams = { mode: "school", user_type: "student" };
      mockStarting = { userType: "senior_secondary", ssClass: "ss1", stream: "art", olevelSubjects: [] };
      const ui = renderMatcher();
      await ui.findByText("Your university");
      expect(ui.queryByTestId("matcher-subject-notice")).toBeNull();
    });

    it("starts again for the next account", async () => {
      mockJsOn = true;
      mockStarting = { userType: "jamb" };
      const ui = renderMatcher();
      await ui.findByText("Your university");
      hold();
      mockUser = { id: "next" };
      ui.rerender(<ThemeProvider><AdmissionBrowseScreen /></ThemeProvider>);
      expect(seen(ui)).toBe(0);
    });

    it.each([
      ["nothing on this device", null, false],
      ["a copy on this device", { userType: "jamb" }, true],
      ["a JS copy on this device", { userType: "js1" }, false],
    ])("the account does not answer, with %s", async (_what, copy, offered) => {
      mockJsOn = true;
      mockAnswer = { answered: false };
      mockStarting = copy;
      const ui = renderMatcher();
      await waitFor(() => expect(ui.queryAllByText("Loading your profile…").length).toBe(0));
      await new Promise((r) => setTimeout(r, 20));
      expect(seen(ui) > 0).toBe(offered);
      expect(Boolean(ui.queryByText(/^We could not load your profile/))).toBe(copy === null);
    });

    it.each([["js2", false], ["ss2", true]])("a claimed account without setup is read by the stage %s its school recorded", async (stage, offered) => {
      mockJsOn = true;
      mockStarting = null;
      mockAnswer = { answered: true, schoolRecord: { schoolId: "s1", stage } };
      const ui = renderMatcher();
      await ui.findByText(offered ? "Your university" : "Programme name");
      await new Promise((r) => setTimeout(r, 20));
      expect(seen(ui) > 0).toBe(offered);
    });

    it("says so when the profile cannot be read, and keeps the other searches", async () => {
      mockJsOn = true;
      mockCheckedWriteHeaders.mockRejectedValue(new MockSessionChangedError());
      const ui = renderMatcher();
      expect(await ui.findByText("We could not load your profile. Reload this page to try again.")).toBeTruthy();
      expect(seen(ui)).toBe(0);
      expect(ui.getByText("Programme")).toBeTruthy();
    });

    it.each([
      ["a guest", { id: "g1", auth_provider: "guest" }, {}, true],
      ["somebody who is not signed in", null, {}, true],
      ["an administrator", { id: "a1" }, { admin: "1", admin_type: "university" }, true],
      ["everybody while JS types are off", { id: "off" }, {}, false],
    ])("does not keep %s waiting", async (_who, user, params, on) => {
      mockJsOn = on;
      mockUser = user;
      mockParams = { mode: "school", ...params } as Record<string, string>;
      hold();
      const ui = renderMatcher();
      expect(ui.queryByText("Loading your profile…")).toBeNull();
      mockGetStartingPoint.mockReset();
      mockGetStartingPoint.mockImplementation(() => Promise.resolve(mockStarting));
    });
  });
});
