/**
 * O-level grades on the subject check: what Continue saves after grades are
 * cleared or subjects change. The real request() runs with a stubbed fetch.
 */
import React from "react";
import { act, fireEvent, render, screen } from "@testing-library/react-native";

const mockRouter = { push: jest.fn(), replace: jest.fn(), back: jest.fn() };
let mockParams: Record<string, string> = {};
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
let mockUser = "u1";
let mockProvider: string | undefined;
jest.mock("@/hooks/useAuth", () => ({
  useAuth: () => ({ user: { id: mockUser, auth_provider: mockProvider }, refreshUser: jest.fn(async () => {}) }),
}));
jest.mock("@/components/careerIntelligence", () => ({ invalidateGuidancePathCache: jest.fn() }));
jest.mock("@/components/careerIntelligence/CareerDisclaimer", () => ({ CareerDisclaimer: () => null }));
jest.mock("@/components/careerIntelligence/GradeCheckNote", () => ({ GradeCheckNote: () => null }));
jest.mock("@/components/onboarding/LiveSubjectMultiSelect", () => ({
  MAX_OLEVEL_SUBJECTS: 6,
  LiveSubjectMultiSelect: ({ onChange }: any) => {
    const R = jest.requireActual("react");
    const { Text } = jest.requireActual("react-native");
    return [["all", mockAll], ["other", mockOther]].map(([name, subjects]) =>
      R.createElement(Text, { key: name, testID: `subjects-${name}`, onPress: () => onChange(subjects) }, name));
  },
}));
// The grade picker shows its grades and sets what `mockEdit` holds.
let mockEdit: Record<string, string> = {};
let mockBody: string | undefined;
jest.mock("@/components/onboarding/OlevelGradePicker", () => ({
  OlevelGradePicker: ({ grades, subjects, examBody, onChange }: any) => {
    const R = jest.requireActual("react");
    const { Text } = jest.requireActual("react-native");
    const { pruneGrades } = jest.requireActual("@/lib/olevelGrades");
    return R.createElement(Text, { testID: "grades", onPress: () => onChange({ grades: mockEdit, examBody: mockBody ?? examBody }) }, JSON.stringify(pruneGrades(grades, subjects)));
  },
}));
jest.mock("@/hooks/useBrowseScroll", () => ({ useBrowseScroll: () => ({ ref: { current: null }, onScroll: () => {}, onContentSizeChange: () => {}, onLayout: () => {} }) }));
jest.mock("@/lib/exploreNav", () => ({ useExploreNav: () => ({ programme: jest.fn() }) }));
jest.mock("@expo/vector-icons", () => ({ Feather: () => null }));

import AdmissionBrowseScreen from "./AdmissionBrowseScreen";
import * as draft from "@/lib/onboardingDraft";
import { harness, jwt, resetHarness, wrote } from "@/lib/testing/staleTabHarness";

const mockAll = ["English Language", "Mathematics", "Biology", "Chemistry", "Physics"];
const mockOther = ["English Language", "Mathematics", "Government", "History", "Economics"];
const flush = () => act(async () => { await new Promise((r) => setTimeout(r, 0)); });

beforeEach(() => {
  mockUser = "u1";
  mockBody = undefined;
  mockStore.clear();
  draft.cancelPendingOnboardingDraft();
  resetHarness(jwt("u1"));
});

const real = (data: unknown) => ({ status: "real", data });
const saved = (grades: Record<string, string>, examBody = "waec") =>
  harness.responses.push(["/api/student/subject-grades", real({ current: { examBody, grades }, subjectNames: {} })]);
const open = async () => {
  mockParams = { mode: "subjects", exam_type: "olevel", user_type: "jamb", olevel_subjects: mockAll.join(",") };
  const ui = render(<AdmissionBrowseScreen />);
  await flush();
  await flush();
  return ui;
};
const tap = async (id: string) => { fireEvent.press(screen.getByTestId(id)); await flush(); };
const edit = async (grades: Record<string, string>) => { mockEdit = grades; await tap("grades"); };
const shown = () => JSON.parse(screen.getByTestId("grades").props.children);
const notice = () => screen.queryByText(/will be removed/)?.props.children ?? null;
const cont = async () => {
  harness.seen.length = 0;
  fireEvent.press(screen.getByRole("button", { name: "Continue" }));
  await flush();
  await flush();
  return wrote("/api/student/subject-grades").map((r) => JSON.parse(r.body).grades);
};

it("clearing the last saved grade saves an empty set, once", async () => {
  saved({ Biology: "B3" });
  await open();
  expect(shown()).toEqual({ Biology: "B3" });
  await edit({});
  expect(await cont()).toEqual([{}]);
  expect(await cont()).toEqual([]);
});

it("no grades saved and none entered sends nothing", async () => {
  await open();
  await edit({ Biology: "B3" });
  await edit({});
  expect(await cont()).toEqual([]);
});

it("changing subjects names the grades that would go, and brings them back with the subject", async () => {
  saved({ Mathematics: "A1", Biology: "B3" });
  await open();
  await tap("subjects-other");
  expect(notice()).toContain("Biology (B3)");
  await tap("subjects-all");
  expect(shown()).toEqual({ Mathematics: "A1", Biology: "B3" });
  expect(notice()).toBeNull();
  expect(await cont()).toEqual([]);
  await tap("subjects-other");
  expect(await cont()).toEqual([{ Mathematics: "A1" }]);
  expect(notice()).toBeNull();
});

it("changing every graded subject leaves the account's grades alone", async () => {
  saved({ Biology: "B3" });
  await open();
  await tap("subjects-other");
  expect(notice()).toBeNull();
  expect(await cont()).toEqual([]);
});

it("a grade entered before the saved ones arrive joins them", async () => {
  let answer: () => void = () => undefined;
  const gate = new Promise<void>((r) => { answer = r; });
  saved({ Mathematics: "A1", Biology: "B3" });
  const fetchNow = global.fetch;
  global.fetch = (async (url: any, init: any) => {
    if (String(url).includes("subject-grades") && (init?.method ?? "GET") === "GET") await gate;
    return fetchNow(url, init);
  }) as typeof fetch;
  try {
    await open();
    await edit({ Biology: "C6" });
    answer();
    await flush();
    await flush();
    expect(shown()).toEqual({ Mathematics: "A1", Biology: "C6" });
  } finally {
    global.fetch = fetchNow;
  }
});

describe("saved grades that this page does not have", () => {
  const NOT_READ = /^We could not read the grades saved in your account/;
  // The next grade reads fail, or wait for `gate`.
  let original: typeof fetch;
  let failing = false;
  let gate: Promise<void> | null = null;
  beforeEach(() => {
    failing = false;
    gate = null;
    original = global.fetch;
    global.fetch = (async (url: any, init: any) => {
      if (String(url).includes("subject-grades") && (init?.method ?? "GET") === "GET") {
        if (gate) await gate;
        if (failing) return { ok: false, status: 503, headers: { get: () => null }, text: async () => "{}" };
      }
      return original(url, init);
    }) as typeof fetch;
  });
  afterEach(() => { global.fetch = original; });

  it("after a failed read, says so, uses the entered grades for the check and saves none", async () => {
    saved({ Biology: "B3", Chemistry: "C4" });
    failing = true;
    await open();
    expect(screen.getByText(NOT_READ)).toBeTruthy();
    await edit({ Mathematics: "A1" });
    expect(await cont()).toEqual([]);
    expect(harness.seen.some((r) => r.path.includes("by-subjects") && `${r.path}${r.body}`.includes("A1"))).toBe(true);
    expect(shown()).toEqual({ Mathematics: "A1" });
    // Cleared by hand: still nothing to replace the unknown set with.
    await edit({});
    expect(await cont()).toEqual([]);
  });

  it("an answer that says the read failed counts as a failed read", async () => {
    harness.responses.push(["/api/student/subject-grades", { status: "coming_soon", data: { current: null }, meta: { notice: "Saved grades are temporarily unavailable." } }]);
    await open();
    expect(screen.getByText(NOT_READ)).toBeTruthy();
    await edit({ Mathematics: "A1" });
    expect(await cont()).toEqual([]);
  });

  it("a server without a grade store has nothing to miss", async () => {
    harness.responses.push(["/api/student/subject-grades", { status: "coming_soon", data: { current: null }, meta: { notice: "Saving grades is not available yet." } }]);
    await open();
    expect(screen.queryByText(NOT_READ)).toBeNull();
  });

  it("Try again brings the saved grades in beside the entered ones, and Continue saves them all", async () => {
    saved({ Biology: "B3", Chemistry: "C4" });
    failing = true;
    await open();
    await edit({ Mathematics: "A1", Biology: "C6" });
    await cont();
    failing = false;
    harness.seen.length = 0;
    fireEvent.press(screen.getByRole("button", { name: "Try reading my saved grades again" }));
    await flush();
    await flush();
    expect(screen.queryByText(NOT_READ)).toBeNull();
    expect(shown()).toEqual({ Mathematics: "A1", Biology: "C6", Chemistry: "C4" });
    expect(wrote("/api/student/subject-grades")).toEqual([]);
    expect(await cont()).toEqual([{ Mathematics: "A1", Biology: "C6", Chemistry: "C4" }]);
  });

  it.each([
    ["saves them together once they arrive", mockAll, [{ Mathematics: "A1", Biology: "B3" }]],
    ["names one that would go, and waits for the next Continue", mockOther, []],
  ])("Continue before the saved grades arrive: %s", async (_name, subjects, sent) => {
    let answer: () => void = () => undefined;
    gate = new Promise<void>((r) => { answer = r; });
    saved({ Biology: "B3" });
    await open();
    if (subjects === mockOther) await tap("subjects-other");
    await edit({ Mathematics: "A1" });
    expect(await cont()).toEqual([]);
    answer();
    await flush();
    await flush();
    expect(wrote("/api/student/subject-grades").map((r) => JSON.parse(r.body).grades)).toEqual(sent);
    expect(Boolean(notice())).toBe(subjects === mockOther);
  });

  it.each([
    ["the grades", () => edit({ Mathematics: "F9" })],
    ["the subjects", () => tap("subjects-other")],
  ])("changing %s after Continue asks for a new Continue", async (_what, change) => {
    let answer: () => void = () => undefined;
    gate = new Promise<void>((r) => { answer = r; });
    await open();
    await edit({ Mathematics: "A1" });
    await cont();
    await change();
    answer();
    await flush();
    await flush();
    expect(wrote("/api/student/subject-grades")).toEqual([]);
  });

  it("the exam chosen before the saved grades arrive stays chosen", async () => {
    let answer: () => void = () => undefined;
    gate = new Promise<void>((r) => { answer = r; });
    saved({ Biology: "B3" });
    await open();
    mockBody = "neco";
    await edit({ Mathematics: "A1" });
    await cont();
    answer();
    await flush();
    await flush();
    expect(wrote("/api/student/subject-grades").map((r) => JSON.parse(r.body))).toEqual([
      expect.objectContaining({ exam_body: "neco", grades: { Mathematics: "A1", Biology: "B3" } }),
    ]);
  });

  it("saves once when the saved grades arrive while Continue is still being prepared", async () => {
    let answer: () => void = () => undefined;
    gate = new Promise<void>((r) => { answer = r; });
    saved({ Biology: "B3" });
    await open();
    await edit({ Mathematics: "A1" });
    let ready: () => void = () => undefined;
    const real_ = draft.checkedWriteHeaders;
    const check = jest.spyOn(draft, "checkedWriteHeaders").mockImplementationOnce(async (id) => {
      await new Promise<void>((r) => { ready = r; });
      return real_(id);
    });
    await cont();
    answer();
    await flush();
    await flush();
    ready();
    await flush();
    await flush();
    check.mockRestore();
    expect(wrote("/api/student/subject-grades").map((r) => JSON.parse(r.body).grades)).toEqual([{ Mathematics: "A1", Biology: "B3" }]);
  });

  it("Continue before a read that fails saves nothing later either", async () => {
    let answer: () => void = () => undefined;
    gate = new Promise<void>((r) => { answer = r; });
    failing = true;
    await open();
    await edit({ Mathematics: "A1" });
    await cont();
    answer();
    await flush();
    await flush();
    expect(wrote("/api/student/subject-grades")).toEqual([]);
    failing = false;
    gate = null;
    fireEvent.press(screen.getByRole("button", { name: "Try reading my saved grades again" }));
    await flush();
    await flush();
    expect(wrote("/api/student/subject-grades")).toEqual([]);
  });

  it("a Continue by one account saves nothing for the next", async () => {
    let answer: () => void = () => undefined;
    gate = new Promise<void>((r) => { answer = r; });
    const ui = await open();
    await edit({ Biology: "B3" });
    await cont();
    mockUser = "u2";
    harness.token = jwt("u2");
    ui.rerender(<AdmissionBrowseScreen />);
    await flush();
    await edit({ Biology: "C5" }); // entered, but Continue was not pressed
    answer();
    await flush();
    await flush();
    expect(wrote("/api/student/subject-grades")).toEqual([]);
    expect(shown()).toEqual({ Biology: "C5" });
  });

  it("the next account's saved grades are waited for too", async () => {
    const ui = await open();
    mockBody = "other"; // chosen by the first account only
    await edit({});
    mockBody = undefined;
    let answer: () => void = () => undefined;
    gate = new Promise<void>((r) => { answer = r; });
    saved({ Chemistry: "C4" }, "neco");
    mockUser = "u2";
    harness.token = jwt("u2");
    ui.rerender(<AdmissionBrowseScreen />);
    await flush();
    await edit({ Biology: "C5" });
    expect(await cont()).toEqual([]);
    answer();
    await flush();
    await flush();
    expect(wrote("/api/student/subject-grades").map((r) => JSON.parse(r.body))).toEqual([
      expect.objectContaining({ exam_body: "neco", grades: { Biology: "C5", Chemistry: "C4" } }),
    ]);
  });

  it("does not speak of an account to a guest", async () => {
    mockProvider = "guest";
    failing = true;
    await open();
    expect(screen.queryByText(NOT_READ)).toBeNull();
    mockProvider = undefined;
  });
});

it("grades entered by one account are not shown to the next", async () => {
  const ui = await open();
  await edit({ Biology: "B3" });
  expect(shown()).toEqual({ Biology: "B3" });
  mockUser = "u2";
  harness.token = jwt("u2");
  ui.rerender(<AdmissionBrowseScreen />);
  await flush();
  await flush();
  expect(shown()).toEqual({});
});

describe("an administrator who guides a student", () => {
  const NOTE = "Grades entered here are the student's. They are used for this check only and are not saved, so enter them again next time.";
  const guided = (id?: string) => ({
    mode: "subjects", exam_type: "olevel", user_type: "jamb", olevel_subjects: mockAll.join(","),
    admin: "1", admin_type: "tutorial_centre", class_name: "jamb",
    ...(id ? { guidance_student_id: id, guidance_target: "authorised_student" } : { guidance_target: "self" }),
  });
  const openFor = async (id?: string) => {
    mockParams = guided(id);
    const ui = render(<AdmissionBrowseScreen />);
    await flush();
    await flush();
    return ui;
  };
  const gradeCalls = () => harness.seen.filter((r) => r.path.includes("subject-grades") || r.path.includes("starting-point"));

  it.each([["a student", "s1"], ["someone without an account", undefined]])("for %s: the check uses the typed grades, and the administrator's own are not read or changed", async (_who, id) => {
    saved({ Biology: "B3" });
    await openFor(id);
    expect(gradeCalls()).toEqual([]);
    expect(shown()).toEqual({});
    expect(screen.getByText(NOTE)).toBeTruthy();
    await edit({ Mathematics: "A1" });
    expect(await cont()).toEqual([]);
    expect(harness.seen.some((r) => r.path.includes("by-subjects") && r.body.includes("A1"))).toBe(true);
    expect(gradeCalls()).toEqual([]);
    await edit({});
    expect(await cont()).toEqual([]);
    // No grade is removed from anywhere, so none is announced.
    await edit({ Biology: "B3", Mathematics: "A1" });
    await tap("subjects-other");
    expect(notice()).toBeNull();
  });

  it("what is saved for the student has the matches without the grades, and an older copy is shown without them", async () => {
    const check = { status: "not_met", conditions: [{ status: "not_met", required: "Credit in Mathematics", explanation: "Your Mathematics grade (E8) is below a credit (C6).", entered: "E8" }] };
    const row = { id: "p1", jambProgrammeId: "p1", jambName: "Nursing", matchBasis: "olevel", matchedSubjectCount: 5, matchedSubjects: mockAll, eligibilityStatus: "olevel_grade_not_met", gradeCheck: check };
    harness.responses.push(["by-subjects", real([row])]);
    await openFor("s1");
    await edit({ Mathematics: "E8" });
    await cont();
    expect(screen.getByText(/A grade you entered may be too low/)).toBeTruthy();
    const stored = async () => {
      harness.seen.length = 0;
      await act(async () => { await new Promise((r) => setTimeout(r, 450)); });
      return wrote("/api/provisioning/students/s1/guidance-path").map((r) => r.body).join();
    };
    const matches = await stored();
    expect(matches).toContain("Nursing");
    fireEvent.press(screen.getByRole("button", { name: "See this programme Nursing" }));
    const chosen = await stored();
    expect(JSON.parse(chosen).path.resume.selected.jambName).toBe("Nursing");
    expect(matches + chosen).not.toMatch(/E8|gradeCheck|olevel_grade_not_met/);
    screen.unmount();

    harness.responses.unshift(["/api/provisioning/students/s1/guidance-path", { path: { resume: { mode: "subjects", olevelSubjectText: mockAll.join(", "), candidates: [row], selected: null } } }]);
    await openFor("s1");
    expect(screen.getAllByText(/Nursing/).length).toBeGreaterThan(0);
    expect(screen.queryByText(/A grade you entered may be too low/)).toBeNull();
  });

  it("the next student starts without the last one's grades", async () => {
    const ui = await openFor("s1");
    await edit({ Mathematics: "A1" });
    expect(shown()).toEqual({ Mathematics: "A1" });
    mockParams = guided("s2");
    ui.rerender(<AdmissionBrowseScreen />);
    await flush();
    expect(shown()).toEqual({});
  });

  it("a page that already read the account's own grades neither shows nor changes them for a student", async () => {
    saved({ Biology: "B3" });
    mockParams = { mode: "subjects", exam_type: "olevel", user_type: "jamb", class_name: "jamb", olevel_subjects: mockAll.join(",") };
    const ui = render(<AdmissionBrowseScreen />);
    await flush();
    await flush();
    expect(shown()).toEqual({ Biology: "B3" });
    mockParams = guided("s1");
    ui.rerender(<AdmissionBrowseScreen />);
    await flush();
    expect(shown()).toEqual({});
    await edit({ Mathematics: "A1" });
    expect(await cont()).toEqual([]);
  });

  it("a student's own page has no such note", async () => {
    await open();
    expect(screen.queryByText(NOTE)).toBeNull();
  });
});
