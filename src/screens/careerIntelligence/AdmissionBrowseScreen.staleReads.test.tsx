/**
 * The matcher's READS of a student's saved data under a stale tab. Another tab
 * signed in as u2 and replaced the stored token while this screen is open for
 * u1 (or the screen stays mounted across a user switch). The saved-grades reads
 * and the saved-profile read must send the checked token or nothing, and the
 * previous account's notice counts, picker text and grades must never show for
 * the next one. The REAL request() runs with a stubbed fetch.
 */
import React from "react";
import { act, fireEvent, render, screen } from "@testing-library/react-native";
import { ThemeProvider } from "@/theme";

const mockRouter = { push: jest.fn(), replace: jest.fn(), back: jest.fn() };
let mockParams: Record<string, string> = {};
let mockUserId = "u1";
jest.mock("expo-router", () => ({ useFocusEffect: (run: () => void) => require("react").useEffect(run, [run]), useLocalSearchParams: () => mockParams, useRouter: () => mockRouter }));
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
  useAuth: () => ({ user: { id: mockUserId }, refreshUser: jest.fn(async () => {}) }),
}));
jest.mock("@/components/careerIntelligence", () => ({ invalidateGuidancePathCache: jest.fn() }));
jest.mock("@/components/careerIntelligence/CareerDisclaimer", () => ({ CareerDisclaimer: () => null }));
jest.mock("@/components/careerIntelligence/GradeCheckNote", () => ({ GradeCheckNote: () => null }));
jest.mock("@/components/onboarding/LiveSubjectMultiSelect", () => ({
  LiveSubjectMultiSelect: ({ examType, value, onChange }: { examType: string; value?: string[]; onChange: (v: string[]) => void }) => {
    const { Text, TouchableOpacity, View } = jest.requireActual("react-native");
    const R = jest.requireActual("react");
    return R.createElement(
      View,
      null,
      R.createElement(Text, { testID: `picker-${examType}` }, (value ?? []).join(",")),
      R.createElement(TouchableOpacity, { testID: `type-${examType}`, onPress: () => onChange(["Typed One", "Typed Two"]) }),
    );
  },
  MAX_OLEVEL_SUBJECTS: 6,
}));
jest.mock("@/components/onboarding/OlevelGradePicker", () => ({
  OlevelGradePicker: ({ grades }: { grades: Record<string, string> }) => {
    const { Text } = jest.requireActual("react-native");
    const R = jest.requireActual("react");
    return R.createElement(
      Text,
      { testID: "grade-picker" },
      Object.entries(grades).map(([k, v]) => `${k}:${v}`).join(","),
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
import { cancelPendingOnboardingDraft } from "@/lib/onboardingDraft";
import { harness, jwt, resetHarness } from "@/lib/testing/staleTabHarness";

const flush = () => act(async () => { await new Promise((r) => setTimeout(r, 0)); });
const settle = async () => { await flush(); await flush(); await flush(); };
const real = (data: unknown) => ({ status: "real", data });
const empty = real(null);
const FIVE = "English Language,Mathematics,Biology,Chemistry,Physics";

const ui = () => (
  <ThemeProvider>
    <AdmissionBrowseScreen />
  </ThemeProvider>
);
// The programme lookup (by-subjects) is a separate, pre-existing read that is
// out of scope here; only the saved-data reads are asserted on.
const savedReads = () => harness.seen.filter((r) => r.path.includes("/api/student/starting-point") || r.path.includes("/api/student/subject-grades"));
const reads = (part: string) => harness.seen.filter((r) => r.path.includes(part));
const text = (id: string) => {
  const node = screen.queryByTestId(id);
  const c = node?.props.children;
  return Array.isArray(c) ? c.join("") : (c ?? "");
};

const u1Grades = { current: { examBody: "waec", grades: { Mathematics: "A1", Biology: "B2" } }, subjectNames: {} };
const u1Profile = {
  userType: "jamb",
  ssDoor: "unsure",
  stream: "art",
  olevelSubjects: ["English Language", "Mathematics", "Art", "Government", "Literature"],
  jambSubjects: ["English Language", "Art", "Government", "Literature"],
};

beforeEach(() => {
  mockStore.clear();
  mockUserId = "u1";
  cancelPendingOnboardingDraft();
  resetHarness(jwt("u1"));
});

describe("saved-grades fallback reads under a stale tab", () => {
  beforeEach(() => {
    mockParams = { mode: "subjects", exam_type: "olevel", user_type: "jamb", olevel_subjects: FIVE };
  });

  it("control: both reads go out under the checked token and prefill the grades", async () => {
    harness.responses.push(["/api/student/subject-grades", empty], ["/api/student/starting-point", real({ ...u1Profile, olevelGrades: { Mathematics: "A1" }, olevelExamBody: "waec" })]);
    render(ui());
    await settle();
    expect(reads("/api/student/subject-grades")).toHaveLength(1);
    expect(reads("/api/student/starting-point").length).toBeGreaterThanOrEqual(2); // notice read + grades fallback
    for (const r of [...reads("/api/student/subject-grades"), ...reads("/api/student/starting-point")]) {
      expect(r.auth).toBe(`Bearer ${jwt("u1")}`);
    }
    expect(text("grade-picker")).toBe("Mathematics:A1");
  });

  it("another account's token stored: neither read is sent and nothing is prefilled", async () => {
    harness.responses.push(["/api/student/subject-grades", real(u1Grades)], ["/api/student/starting-point", real({ ...u1Profile, olevelGrades: { Mathematics: "A1" } })]);
    harness.token = jwt("u2");
    render(ui());
    await settle();
    expect(savedReads()).toHaveLength(0);
    expect(text("grade-picker")).toBe("");
  });

  it("a refreshed token of the same user is the one sent", async () => {
    harness.responses.push(["/api/student/subject-grades", real(u1Grades)]);
    harness.token = jwt("u1", 2);
    render(ui());
    await settle();
    expect(reads("/api/student/subject-grades")).toHaveLength(1);
    expect(reads("/api/student/subject-grades")[0].auth).toBe(`Bearer ${jwt("u1", 2)}`);
    expect(text("grade-picker")).toBe("Mathematics:A1,Biology:B2");
  });

  it("the stored token changing right after a check never reaches a request", async () => {
    harness.responses.push(["/api/student/subject-grades", real(u1Grades)], ["/api/student/starting-point", real(u1Profile)]);
    harness.swapAfterRead = jwt("u2");
    render(ui());
    await settle();
    expect(JSON.stringify(savedReads())).not.toContain(jwt("u2"));
    expect(savedReads().length).toBeGreaterThan(0);
    for (const r of savedReads()) expect(r.auth).toBe(`Bearer ${jwt("u1")}`);
  });

  it("sends exactly the checked token on BOTH reads, even if the stored token changes right after the check", async () => {
    // The undergraduate journey skips the profile notice read, so the grades
    // effect is the first token reader and the swap lands between its check
    // and its requests.
    mockParams = { mode: "subjects", exam_type: "olevel", user_type: "jamb", journey_mode: "undergraduate_programmes", olevel_subjects: FIVE };
    harness.responses.push(["/api/student/subject-grades", empty], ["/api/student/starting-point", real({ ...u1Profile, olevelGrades: { Mathematics: "A1" } })]);
    harness.swapAfterRead = jwt("u2");
    render(ui());
    await settle();
    expect(reads("/api/student/subject-grades")).toHaveLength(1);
    expect(reads("/api/student/starting-point")).toHaveLength(1);
    for (const r of savedReads()) expect(r.auth).toBe(`Bearer ${jwt("u1")}`);
    expect(JSON.stringify(savedReads())).not.toContain(jwt("u2"));
    expect(text("grade-picker")).toBe("Mathematics:A1");
  });

  it("early secondary students do not read grades at all", async () => {
    mockParams = { mode: "subjects", exam_type: "olevel", user_type: "senior_secondary", class_name: "ss1", stream: "art" };
    render(ui());
    await settle();
    expect(reads("/api/student/subject-grades")).toHaveLength(0);
  });
});

describe("the screen stays mounted across a user switch", () => {
  const switchTo = async (id: string, token: string | null) => {
    mockUserId = id;
    if (token) harness.token = token;
    harness.seen.length = 0;
    screen.rerender(ui());
  };

  it("the previous account's notice counts are gone while the new read is pending", async () => {
    mockParams = { mode: "programme", entry: "programme_search", user_type: "senior_secondary", class_name: "ss1", stream: "art", journey_mode: "programme_preview" };
    harness.responses.push(["/api/student/starting-point", real({ userType: "senior_secondary", ssClass: "ss1", stream: "art", olevelSubjects: ["English Language", "Mathematics", "Biology"] })]);
    render(ui());
    await settle();
    expect(screen.getByText("Not enough subjects to match yet")).toBeTruthy();
    harness.responses = [["/api/student/starting-point", real({ userType: "senior_secondary", ssClass: "ss1", stream: "art", olevelSubjects: [] })]];
    await switchTo("u2", jwt("u2"));
    // Synchronously after the switch: the read for u2 has not resolved yet.
    expect(screen.queryByTestId("matcher-subject-notice")).toBeNull();
    expect(screen.queryByText(/Not enough subjects/)).toBeNull();
    await settle();
    expect(screen.getByText("No subjects added yet")).toBeTruthy(); // u2's own state
    expect(reads("/api/student/starting-point")[0].auth).toBe(`Bearer ${jwt("u2")}`);
  });

  it("if the new account's read is refused (stale token) nothing of the previous account shows", async () => {
    mockParams = { mode: "programme", entry: "programme_search", user_type: "senior_secondary", class_name: "ss1", stream: "art", journey_mode: "programme_preview" };
    harness.responses.push(["/api/student/starting-point", real({ userType: "senior_secondary", ssClass: "ss1", stream: "art", olevelSubjects: ["English Language", "Mathematics", "Biology"] })]);
    render(ui());
    await settle();
    expect(screen.getByText("Not enough subjects to match yet")).toBeTruthy();
    await switchTo("u2", null); // the stored token is still u1's
    await settle();
    expect(harness.seen).toHaveLength(0);
    expect(screen.queryByTestId("matcher-subject-notice")).toBeNull();
    expect(screen.queryByText(/No subjects added yet|Not enough subjects/)).toBeNull();
  });

  it("picker text seeded from the previous account is cleared, not carried over", async () => {
    mockParams = { mode: "subjects", entry: "subject_match", user_type: "jamb", class_name: "ss3", stream: "art", exam_type: "combined" };
    harness.responses.push(["/api/student/subject-grades", empty], ["/api/student/starting-point", real(u1Profile)]);
    render(ui());
    await settle();
    expect(text("picker-olevel")).toBe("English Language,Mathematics,Art,Government,Literature");
    expect(text("picker-utme")).toBe("English Language,Art,Government,Literature");
    await switchTo("u2", null);
    expect(text("picker-olevel")).toBe("");
    expect(text("picker-utme")).toBe("");
    await settle();
    expect(harness.seen).toHaveLength(0);
    expect(text("picker-olevel")).toBe("");
    expect(text("picker-utme")).toBe("");
  });

  it("the previous account's saved grades are cleared and are not read back as u2's", async () => {
    mockParams = { mode: "subjects", exam_type: "olevel", user_type: "jamb", olevel_subjects: FIVE };
    harness.responses.push(["/api/student/subject-grades", real(u1Grades)]);
    render(ui());
    await settle();
    expect(text("grade-picker")).toBe("Mathematics:A1,Biology:B2");
    await switchTo("u2", null);
    await settle();
    expect(harness.seen).toHaveLength(0);
    expect(text("grade-picker")).toBe("");
  });

  it("lists the route itself supplied are left alone", async () => {
    mockParams = { mode: "subjects", entry: "subject_match", user_type: "jamb", class_name: "ss3", stream: "art", exam_type: "combined", olevel_subjects: "Biology,Chemistry", subjects: "Physics" };
    harness.responses.push(["/api/student/starting-point", real(u1Profile)]);
    render(ui());
    await settle();
    await switchTo("u2", null);
    await settle();
    expect(text("picker-olevel")).toBe("Biology,Chemistry");
    expect(text("picker-utme")).toBe("Physics");
  });
});

describe("seeding is all-or-nothing from one source", () => {
  const base = { mode: "subjects", entry: "subject_match", user_type: "jamb", class_name: "ss3", stream: "art", exam_type: "combined" };
  beforeEach(() => {
    harness.responses.push(["/api/student/subject-grades", empty], ["/api/student/starting-point", real(u1Profile)]);
  });

  it("route supplied neither list: both are seeded from the saved profile", async () => {
    mockParams = { ...base };
    render(ui());
    await settle();
    expect(text("picker-olevel")).toBe("English Language,Mathematics,Art,Government,Literature");
    expect(text("picker-utme")).toBe("English Language,Art,Government,Literature");
  });

  it("route supplied only the O-level list: the UTME list is NOT filled from the saved profile", async () => {
    mockParams = { ...base, olevel_subjects: "Biology,Chemistry" };
    render(ui());
    await settle();
    expect(text("picker-olevel")).toBe("Biology,Chemistry");
    expect(text("picker-utme")).toBe("");
  });

  it("route supplied only the UTME list: the O-level list is NOT filled from the saved profile", async () => {
    mockParams = { ...base, subjects: "Physics" };
    render(ui());
    await settle();
    expect(text("picker-utme")).toBe("Physics");
    expect(text("picker-olevel")).toBe("");
  });
});

describe("a same-user context flip keeps what the student typed (only a real user change resets)", () => {
  it("picker text typed after seeding survives an undergraduateContext flip and back", async () => {
    mockParams = { mode: "subjects", entry: "subject_match", user_type: "jamb", class_name: "ss3", stream: "art", exam_type: "combined" };
    harness.responses.push(["/api/student/subject-grades", empty], ["/api/student/starting-point", real(u1Profile)]);
    const view = render(ui());
    await settle();
    expect(text("picker-olevel")).toBe("English Language,Mathematics,Art,Government,Literature");
    fireEvent.press(screen.getByTestId("type-olevel"));
    fireEvent.press(screen.getByTestId("type-utme"));
    expect(text("picker-olevel")).toBe("Typed One,Typed Two");
    mockParams = { ...mockParams, journey_mode: "undergraduate_programmes" };
    view.rerender(ui());
    await settle();
    mockParams = { ...mockParams, journey_mode: "" };
    view.rerender(ui());
    await settle();
    expect(text("picker-olevel")).toBe("Typed One,Typed Two");
    expect(text("picker-utme")).toBe("Typed One,Typed Two");
  });
});

describe("a read that resolves AFTER a user switch is dropped", () => {
  const u2Profile = { ...u1Profile, olevelSubjects: ["Biology", "Chemistry", "Physics", "Economics", "Civic Education"], jambSubjects: ["Biology", "Chemistry", "Physics", "English Language"] };
  /** Responses are decided when the request is made; delivery waits for `release`. */
  const holdReads = (only?: string) => {
    const state = { on: true, release: () => {} };
    const gate = new Promise<void>((r) => { state.release = r; });
    const orig = global.fetch;
    global.fetch = (async (url: string, init?: RequestInit) => {
      const res = await orig(url, init);
      if (state.on && (only ? String(url).includes(only) : String(url).includes("/api/student/starting-point") || String(url).includes("/api/student/subject-grades"))) await gate;
      return res;
    }) as typeof fetch;
    return state;
  };

  it("an old profile read cannot set the notice or seed the pickers of the next account", async () => {
    mockParams = { mode: "subjects", entry: "subject_match", user_type: "jamb", class_name: "ss3", stream: "art", exam_type: "combined" };
    harness.responses.push(["/api/student/subject-grades", empty], ["/api/student/starting-point", real(u1Profile)]);
    const held = holdReads();
    const view = render(ui());
    await flush();
    mockUserId = "u2";
    harness.token = jwt("u2");
    harness.responses = [["/api/student/subject-grades", empty], ["/api/student/starting-point", real(u2Profile)]];
    held.on = false;
    view.rerender(ui());
    await settle();
    expect(text("picker-olevel")).toBe("Biology,Chemistry,Physics,Economics,Civic Education");
    held.release(); // u1's reads now arrive
    await settle();
    expect(text("picker-olevel")).toBe("Biology,Chemistry,Physics,Economics,Civic Education");
    expect(text("picker-utme")).toBe("Biology,Chemistry,Physics,English Language");
  });

  it("an old profile read cannot bring back the previous account's notice", async () => {
    mockParams = { mode: "programme", entry: "programme_search", user_type: "senior_secondary", class_name: "ss1", stream: "art", journey_mode: "programme_preview" };
    harness.responses.push(["/api/student/starting-point", real({ userType: "senior_secondary", ssClass: "ss1", stream: "art", olevelSubjects: ["English Language", "Mathematics", "Biology"] })]);
    const held = holdReads();
    const view = render(ui());
    await flush();
    mockUserId = "u2";
    harness.token = jwt("u2");
    harness.responses = [["/api/student/starting-point", real({ userType: "senior_secondary", ssClass: "ss1", stream: "art", olevelSubjects: [] })]];
    held.on = false;
    view.rerender(ui());
    await settle();
    expect(screen.getByText("No subjects added yet")).toBeTruthy();
    held.release();
    await settle();
    expect(screen.getByText("No subjects added yet")).toBeTruthy();
    expect(screen.queryByText(/Not enough subjects/)).toBeNull();
  });

  it("an old grades read cannot set the next account's grades", async () => {
    mockParams = { mode: "subjects", exam_type: "olevel", user_type: "jamb", olevel_subjects: FIVE };
    harness.responses.push(["/api/student/subject-grades", real(u1Grades)]);
    const held = holdReads();
    const view = render(ui());
    await flush();
    mockUserId = "u2";
    harness.token = jwt("u2");
    harness.responses = [["/api/student/subject-grades", empty], ["/api/student/starting-point", real(null)]];
    held.on = false;
    view.rerender(ui());
    await settle();
    expect(text("grade-picker")).toBe("");
    held.release();
    await settle();
    expect(text("grade-picker")).toBe("");
  });

  it("an old grades read that finds nothing does not go on to its fallback read", async () => {
    mockParams = { mode: "subjects", exam_type: "olevel", user_type: "jamb", journey_mode: "undergraduate_programmes", olevel_subjects: FIVE };
    harness.responses.push(["/api/student/subject-grades", empty], ["/api/student/starting-point", real({ ...u1Profile, olevelGrades: { Mathematics: "A1" } })]);
    const held = holdReads();
    const view = render(ui());
    await flush();
    mockUserId = "u2";
    harness.token = jwt("u2");
    held.on = false;
    harness.seen.length = 0;
    view.rerender(ui());
    await settle();
    held.release();
    await settle();
    // Only u2's own reads exist: u1's effect must not start a fallback read afterwards.
    expect(reads("/api/student/starting-point").filter((r) => r.auth === `Bearer ${jwt("u1")}`)).toHaveLength(0);
    expect(reads("/api/student/starting-point")).toHaveLength(1);
  });

  it("an old fallback read (after an empty grades read) cannot set the next account's grades", async () => {
    mockParams = { mode: "subjects", exam_type: "olevel", user_type: "jamb", journey_mode: "undergraduate_programmes", olevel_subjects: FIVE };
    harness.responses.push(["/api/student/subject-grades", empty], ["/api/student/starting-point", real({ ...u1Profile, olevelGrades: { Mathematics: "A1" } })]);
    const held = holdReads("/api/student/starting-point");
    const view = render(ui());
    await flush();
    await flush();
    mockUserId = "u2";
    harness.token = jwt("u2");
    harness.responses = [["/api/student/subject-grades", empty], ["/api/student/starting-point", real(null)]];
    held.on = false;
    view.rerender(ui());
    await settle();
    held.release();
    await settle();
    expect(text("grade-picker")).toBe("");
  });

  it("switching while the token check is still pending sends nothing for the old account", async () => {
    mockParams = { mode: "subjects", exam_type: "olevel", user_type: "jamb", journey_mode: "undergraduate_programmes", olevel_subjects: FIVE };
    harness.responses.push(["/api/student/subject-grades", real(u1Grades)]);
    const view = render(ui()); // u1's effect is awaiting its token check
    mockUserId = "u2";
    harness.token = jwt("u2");
    harness.seen.length = 0;
    view.rerender(ui());
    await settle();
    expect(savedReads().filter((r) => r.auth === `Bearer ${jwt("u1")}`)).toHaveLength(0);
  });
});
