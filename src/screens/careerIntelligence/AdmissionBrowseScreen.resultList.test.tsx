/** The programmes found from a student's subjects: number, order, search, steps and the way back. */
import React from "react";
import { act, fireEvent, render, screen } from "@testing-library/react-native";
import { ThemeProvider } from "@/theme";
import { resetBrowseStateMemory } from "@/lib/browseSessionState";

const mockProgramme = jest.fn();
let mockFound: Record<string, unknown>[] = [];
let mockAnswer: unknown = null;
const mockAsked = jest.fn();
const PARAMS = {
  mode: "subjects", exam_type: "olevel", user_type: "senior_secondary", class_name: "ss1", stream: "science",
  journey_mode: "guided_subject_discovery", olevel_subjects: "English Language,Mathematics,Biology,Chemistry,Physics",
};
let mockParams: Record<string, string> = PARAMS;
jest.mock("expo-router", () => ({ useFocusEffect: (run: () => void) => require("react").useEffect(run, [run]), useLocalSearchParams: () => mockParams, useRouter: () => ({ push: jest.fn(), replace: jest.fn(), back: jest.fn() }) }));
jest.mock("@/lib/careerData", () => ({ careerData: { getProgrammesBySubjects: async (...a: unknown[]) => { mockAsked(...a); return mockAnswer ?? { status: "real", data: mockFound, meta: {} }; } } }));
jest.mock("@/lib/api", () => ({ API: {} }));
jest.mock("@/lib/startingPoint", () => ({ getStartingPoint: jest.fn(), readStartingPoint: jest.fn(), saveStartingPoint: jest.fn() }));
jest.mock("@/lib/onboardingDraft", () => ({ clearOnboardingDraft: jest.fn() }));
jest.mock("@/hooks/useAuth", () => ({ useAuth: () => ({ user: null, refreshUser: jest.fn() }) }));
jest.mock("@/components/careerIntelligence", () => ({ invalidateGuidancePathCache: jest.fn() }));
jest.mock("@/components/careerIntelligence/CareerDisclaimer", () => ({ CareerDisclaimer: () => null }));
jest.mock("@/components/onboarding/LiveSubjectMultiSelect", () => ({ LiveSubjectMultiSelect: () => null, MAX_OLEVEL_SUBJECTS: 6 }));
jest.mock("@/lib/exploreNav", () => ({ useExploreNav: () => ({ programme: mockProgramme }) }));
jest.mock("@/lib/adminLearnerAudience", () => ({ adminLearnerAudienceForOrg: () => null }));
jest.mock("@/lib/provisioningData", () => ({ provisioningData: {} }));
jest.mock("@expo/vector-icons", () => ({ Feather: () => null }));

import AdmissionBrowseScreen from "./AdmissionBrowseScreen";

const row = (name: string, more = {}) => ({ id: name, jambProgrammeId: name, jambName: name, matchedSubjectCount: 5, matchedSubjects: [], matchBasis: "olevel", ...more });
const many = (count: number) => Array.from({ length: count }, (_, i) => row(`Programme ${String(i + 1).padStart(3, "0")}`));
const show = async () => {
  const ui = render(<ThemeProvider><AdmissionBrowseScreen /></ThemeProvider>);
  await screen.findAllByRole("button", { name: /^See this programme/ });
  return ui;
};
const names = () => screen.getAllByRole("button", { name: /^See this programme/ }).map((el) => String(el.props.accessibilityLabel).replace("See this programme ", ""));
const field = () => screen.getByLabelText("Search these programmes");

beforeEach(() => { resetBrowseStateMemory(); mockParams = PARAMS; mockAnswer = null; mockAsked.mockClear(); });

it("puts capitals, mixed case and accents in one A to Z, with a gap last", async () => {
  mockFound = [row("ZOOLOGY"), row("biochemistry"), row("Écology"), row("Anatomy", { matchBasis: "combined", eligibilityStatus: "utme_match_olevel_gap" }), row("Botany"), row("AGRICULTURE"), row("Forestry", { matchedSubjectCount: 9 })];
  await show();
  expect(names()).toEqual(["AGRICULTURE", "biochemistry", "Botany", "Écology", "Forestry", "ZOOLOGY", "Anatomy"]);
  expect(screen.getByRole("header", { name: "7 programmes" })).toBeTruthy();
  expect(screen.queryByLabelText("Search these programmes")).toBeNull();
});

it("shows 20 at a time until all are listed", async () => {
  mockFound = many(47).reverse();
  await show();
  expect(screen.getByRole("header", { name: "47 programmes" })).toBeTruthy();
  expect(names()).toHaveLength(20);
  expect(names()[0]).toBe("Programme 001");
  fireEvent.press(screen.getByRole("button", { name: "Show 20 more programmes, 27 left" }));
  expect(names()).toHaveLength(40);
  fireEvent.press(screen.getByRole("button", { name: "Show 7 more programmes, 7 left" }));
  expect(names()).toHaveLength(47);
  expect(screen.queryByText(/^Show \d+ more/)).toBeNull();
});

it("searches within the programmes found, in any word order", async () => {
  mockFound = [...many(30), row("MARINE Engineering"), row("Engineering"), row("Civil Engineering")];
  await show();
  fireEvent.changeText(field(), "engineering");
  expect(names()).toEqual(["Engineering", "Civil Engineering", "MARINE Engineering"]);
  expect(screen.getByRole("header", { name: "3 of 33 programmes" })).toBeTruthy();
  fireEvent.changeText(field(), "engineering, mar");
  expect(names()).toEqual(["MARINE Engineering"]);
  fireEvent.changeText(field(), "nothing like it");
  expect(screen.queryAllByRole("button", { name: /^See this programme/ })).toHaveLength(0);
  expect(screen.getByText(/None of these programmes has that name/)).toBeTruthy();
  fireEvent.press(screen.getByRole("button", { name: "Clear programme search" }));
  expect(names()).toHaveLength(20);
});

it("brings the same list back after a programme was opened, but not for other subjects", async () => {
  mockFound = many(70);
  let ui = await show();
  fireEvent.changeText(field(), "programme");
  fireEvent.press(screen.getByRole("button", { name: /^Show 20 more/ }));
  fireEvent.press(screen.getByRole("button", { name: "See this programme Programme 033" }));
  expect(mockProgramme).toHaveBeenCalled();
  ui.unmount();

  ui = await show();
  expect(field().props.value).toBe("programme");
  expect(names()).toHaveLength(40);
  ui.unmount();

  mockParams = { ...PARAMS, olevel_subjects: "English Language,Mathematics,Economics,Government,Commerce" };
  await show();
  expect(field().props.value).toBe("");
  expect(names()).toHaveLength(20);
});

it.each([
  ["an O-level gap", ["utme_match_olevel_gap"], "Programmes with an O-level gap come last."],
  ["a grade", ["olevel_grade_not_met"], "Programmes with a grade that may not meet the requirement come last."],
  ["both", ["olevel_grade_not_met", "utme_match_olevel_gap"], "Programmes with an O-level gap or a grade that may not meet the requirement come last."],
  ["neither", ["olevel_grade_check_required"], null],
])("puts programmes with %s last and says why", async (_name, statuses, line) => {
  const last = statuses.map((eligibilityStatus, i) => row(`Aardvark ${i}`, { matchBasis: "combined", eligibilityStatus }));
  mockFound = [...last, ...many(10)];
  await show();
  expect(names().slice(line ? -last.length : 0, line ? undefined : last.length)).toEqual(last.map((item) => item.id));
  mockFound = [...last, ...many(25)];
  screen.unmount();
  mockParams = { ...PARAMS, olevel_subjects: "English Language,Mathematics,Economics,Government,Commerce" };
  await show();
  expect(screen.getByText(`Listed A to Z.${line ? ` ${line}` : ""}`)).toBeTruthy();
});

it("does not call programmes last when all of them have a gap", async () => {
  mockFound = many(25).map((item) => ({ ...item, matchBasis: "combined", eligibilityStatus: "olevel_grade_not_met" }));
  await show();
  expect(screen.getByText("Listed A to Z.")).toBeTruthy();
});

describe("when the subjects could not be checked", () => {
  const settle = () => act(async () => { await new Promise((resolve) => setTimeout(resolve, 0)); });
  const open = async () => { render(<ThemeProvider><AdmissionBrowseScreen /></ThemeProvider>); await settle(); await settle(); };

  it.each([
    ["offline", "error", "Subject-to-programme matching is temporarily unavailable. Please try again."],
    ["after another failure", "error", undefined],
    ["when the server could not answer", "coming_soon", "Subject matching is temporarily unavailable. You can still browse programmes by name, compare universities and read university requirements."],
  ])("%s it says so, does not blame the data, and tries again with the same subjects", async (_when, status, notice) => {
    mockAnswer = { status, data: null, meta: { notice } };
    await open();
    expect(screen.getByText("We could not check your subjects")).toBeTruthy();
    expect(screen.queryByText(/not complete|unavailable|No programme|None of the stored/)).toBeNull();
    mockAnswer = null;
    mockFound = many(3);
    fireEvent.press(screen.getByRole("button", { name: "Try matching my subjects again" }));
    await settle();
    expect(names()).toHaveLength(3);
    expect(screen.queryByText("We could not check your subjects")).toBeNull();
    expect(mockAsked.mock.calls[1]).toEqual(mockAsked.mock.calls[0]);
  });

  it("still says that the data is not complete when that is the answer", async () => {
    mockAnswer = { status: "coming_soon", data: null, meta: { notice: "The structured subject rules are incomplete." } };
    await open();
    expect(screen.getByText("Subject matching is unavailable")).toBeTruthy();
    expect(screen.queryByText("We could not check your subjects")).toBeNull();
    expect(screen.queryByRole("button", { name: "Try matching my subjects again" })).toBeNull();
  });
});
