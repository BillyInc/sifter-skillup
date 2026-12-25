/** An administrator's page saves by itself while guiding a student. It must never empty what the student already has. */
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
  adminLearnerAudienceForOrg: (type?: string) => type ? jest.requireActual("@/lib/adminLearnerAudience").adminLearnerAudienceForOrg(type) : null,
  learnerStageLabel: () => "",
}));
jest.mock("@expo/vector-icons", () => ({ Feather: () => null }));

import AdmissionBrowseScreen from "./AdmissionBrowseScreen";
import { cancelPendingOnboardingDraft } from "@/lib/onboardingDraft";
import { harness, jwt, resetHarness, wrote } from "@/lib/testing/staleTabHarness";

const flush = () => act(async () => { await new Promise((r) => setTimeout(r, 0)); });
const settle = async () => { await flush(); await flush(); await flush(); };

const ui = () => (
  <ThemeProvider>
    <AdmissionBrowseScreen />
  </ThemeProvider>
);

const PATH = "/api/provisioning/students/stu-1/guidance-path";
const open = async (saved: unknown) => {
  harness.responses = [[PATH, saved]];
  render(ui());
  await settle();
  await act(async () => { await new Promise((r) => setTimeout(r, 450)); });
  await settle();
};
const sent = () => wrote(PATH).map((r) => JSON.parse(r.body));

beforeEach(() => {
  mockStore.clear();
  mockUserId = "admin-1";
  mockParams = { guidance_student_id: "stu-1", user_type: "senior_secondary" };
  cancelPendingOnboardingDraft();
  resetHarness(jwt("admin-1"));
});

it("sends only its own fields, and no subjects when it shows none", async () => {
  await open({ path: { programme: { id: "p", name: "Law" }, notes: ["x"], subjects: { olevel: ["Biology"] }, academicContext: { class: "ss2", schoolName: "Test School" } }, updated_at: "2026-12-01T10:00:00+00:00" });
  expect(sent().length).toBeGreaterThan(0);
  for (const { path, ...rest } of sent()) {
    const body = path ?? rest;
    expect(Object.keys(body).filter((key) => !["academicContext", "discoveryDoor", "resume"].includes(key))).toEqual([]);
    expect(body.academicContext).toMatchObject({ schoolName: "Test School" });
  }
});

it("sends the subjects once some are entered", async () => {
  mockParams = { ...mockParams, mode: "subjects" };
  await open({ path: { subjects: { utme: ["Government"] } }, updated_at: "2026-12-01T10:00:00+00:00" });
  const type = screen.queryByTestId("type-olevel") ?? screen.getByTestId("type-utme");
  fireEvent.press(type);
  await act(async () => { await new Promise((r) => setTimeout(r, 450)); });
  await settle();
  const last = sent().at(-1)!;
  const { subjects } = last.path ?? last;
  expect(Object.values(subjects)).toContainEqual(["Typed One", "Typed Two"]);
});

it("keeps the stored O-level subjects when only UTME ones are on the page", async () => {
  mockParams = { ...mockParams, user_type: "jamb", mode: "subjects" };
  await open({ path: { subjects: { olevel: ["Biology", "Physics"] } }, updated_at: "2026-12-01T10:00:00+00:00" });
  expect(sent().every(({ path, ...rest }) => !(path ?? rest).subjects)).toBe(true);
  fireEvent.press(screen.getByTestId("type-utme"));
  await act(async () => { await new Promise((r) => setTimeout(r, 450)); });
  await settle();
  const last = sent().at(-1)!;
  expect((last.path ?? last).subjects).toEqual({ olevel: ["Biology", "Physics"], utme: ["Typed One", "Typed Two"] });
});

it("keeps a stored stream that this page does not offer", async () => {
  mockParams = { ...mockParams, class_name: "ss2", admin: "1", admin_type: "secondary_school" };
  await open({ path: { academicContext: { class: "ss2", stream: "Humanities" }, resume: { contextClass: "ss2", stream: "Humanities" } }, updated_at: "2026-12-01T10:00:00+00:00" });
  const last = sent().at(-1)!;
  expect((last.path ?? last).resume.stream).toBe(""); // the page does not show it
  expect((last.path ?? last).academicContext).toMatchObject({ class: "ss2", stream: "Humanities" });
});

it("saves nothing after the student's guidance could not be loaded, until it is", async () => {
  const real = global.fetch;
  let down = true;
  let slow = Promise.resolve();
  global.fetch = (async (url: string, init?: RequestInit) => {
    if (down && String(url).includes(PATH) && (init?.method ?? "GET") === "GET") throw new TypeError("Network request failed");
    if (String(url).includes(PATH) && (init?.method ?? "GET") === "GET") await slow;
    return real(url as never, init as never);
  }) as typeof fetch;
  await open({ path: { subjects: { olevel: ["Biology"] } } });
  expect(sent()).toEqual([]);
  expect(screen.getByText(/could not load this student's saved guidance/)).toBeTruthy();
  down = false;
  let answer = () => {};
  slow = new Promise((resolve) => { answer = resolve; });
  fireEvent.press(screen.getByRole("button", { name: "Load this student's saved guidance again" }));
  await act(async () => { await new Promise((r) => setTimeout(r, 450)); });
  expect(sent()).toEqual([]); // still waiting for the student's own guidance
  answer();
  await settle();
  await act(async () => { await new Promise((r) => setTimeout(r, 450)); });
  expect(screen.queryByText(/could not load this student's saved guidance/)).toBeNull();
  expect(sent().length).toBeGreaterThan(0);
});
