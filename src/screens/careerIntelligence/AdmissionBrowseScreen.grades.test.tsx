/**
 * O-level grades on the subject check: what Continue saves after grades are
 * cleared or subjects change. The real request() runs with a stubbed fetch.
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
let mockUser = "u1";
jest.mock("@/hooks/useAuth", () => ({
  useAuth: () => ({ user: { id: mockUser }, refreshUser: jest.fn(async () => {}) }),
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
jest.mock("@/components/onboarding/OlevelGradePicker", () => ({
  OlevelGradePicker: ({ grades, subjects, onChange }: any) => {
    const R = jest.requireActual("react");
    const { Text } = jest.requireActual("react-native");
    const { pruneGrades } = jest.requireActual("@/lib/olevelGrades");
    return R.createElement(Text, { testID: "grades", onPress: () => onChange({ grades: mockEdit, examBody: "waec" }) }, JSON.stringify(pruneGrades(grades, subjects)));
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
import { harness, jwt, resetHarness, wrote } from "@/lib/testing/staleTabHarness";

const mockAll = ["English Language", "Mathematics", "Biology", "Chemistry", "Physics"];
const mockOther = ["English Language", "Mathematics", "Government", "History", "Economics"];
const flush = () => act(async () => { await new Promise((r) => setTimeout(r, 0)); });

beforeEach(() => {
  mockUser = "u1";
  mockStore.clear();
  cancelPendingOnboardingDraft();
  resetHarness(jwt("u1"));
});

const real = (data: unknown) => ({ status: "real", data });
const saved = (grades: Record<string, string>) =>
  harness.responses.push(["/api/student/subject-grades", real({ current: { examBody: "waec", grades }, subjectNames: {} })]);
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
