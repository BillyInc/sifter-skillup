/** A curriculum programme with no JAMB programme of its own name never shows another one's subjects or universities as its own: the person chooses, and the choice is its own page. */
import React from "react";
import { fireEvent, render, screen, waitFor } from "@testing-library/react-native";
import { ThemeProvider } from "@/theme";

const real = (data: unknown) => ({ status: "real", data, meta: {} });
const row = (id: string, jambName: string) => ({ jambProgrammeId: id, jambName, programmeId: "prog-law" });
let mockRows: ReturnType<typeof row>[] = [];
let mockProfile: { userType: string } | null = null;
const mockPush = jest.fn();
const mockScaffold = jest.fn();
const mockCareer: Record<string, jest.Mock> = {
  getProgrammeForStudent: jest.fn(async (id: string) => real({ id, name: "Law", studentName: "Islamic Law", studentNames: ["Islamic Law"], domains: [] })),
  searchJambProgrammes: jest.fn(async () => real(mockRows)),
  getJambProgramme: jest.fn(async (id: string) => real({ jambName: id, studentName: id, requirements: { utmeSubjects: "Subjects of the other programme" } })),
  getJambProgrammeDomains: jest.fn(async () => real({ domains: [] })),
  getJambProgrammeSchools: jest.fn(async () => real([{ schoolId: "s1", officialName: "Test University", schoolName: "Test University" }])),
  getSavedItems: jest.fn(async () => real([])),
};
jest.mock("expo-router", () => ({
  useRouter: () => ({ push: mockPush, replace: jest.fn(), back: jest.fn(), canGoBack: () => false }),
  useLocalSearchParams: () => ({}),
  usePathname: () => "/explore/programme/x",
  useFocusEffect: () => undefined,
}));
jest.mock("@expo/vector-icons", () => ({ Feather: () => null }));
jest.mock("@/lib/careerData", () => ({
  ...jest.requireActual("@/lib/careerData"),
  careerData: new Proxy({}, { get: (_t, name) => mockCareer[String(name)] ?? (async () => ({ status: "coming_soon" })) }),
}));
jest.mock("@/lib/startingPoint", () => ({ getStartingPoint: jest.fn(async () => mockProfile) }));
jest.mock("@/hooks/useAuth", () => ({ useAuth: () => ({ user: { id: "u1", auth_provider: "email" } }) }));
jest.mock("@/components/careerIntelligence", () => {
  const actual = jest.requireActual("@/components/careerIntelligence");
  const R = jest.requireActual("react");
  return { ...actual, DetailScaffold: (props: any) => { mockScaffold(props); return R.createElement(actual.DetailScaffold, props); } };
});

import ProgrammeDetailRefinedScreen from "./ProgrammeDetailRefinedScreen";

const open = (props: { jambProgrammeId?: string; initialSchoolId?: string } = {}) =>
  render(<ThemeProvider><ProgrammeDetailRefinedScreen programmeId="prog-law" {...props} /></ThemeProvider>);
const lastSave = () => mockScaffold.mock.calls.at(-1)![0].save;
const noOtherProgramme = () => {
  expect(mockCareer.getJambProgramme).not.toHaveBeenCalled();
  expect(mockCareer.getJambProgrammeSchools).not.toHaveBeenCalled();
  expect(screen.queryByText("View universities")).toBeNull();
  expect(screen.queryByText(/choose a university/i)).toBeNull();
  // The page, and what is saved from it, keep the name the person opened.
  expect(lastSave()).toEqual({ entityType: "programme", entityId: "prog-law", label: "Law" });
};

beforeEach(() => {
  mockPush.mockClear();
  mockProfile = { userType: "jamb" };
  Object.values(mockCareer).forEach((fn) => fn.mockClear());
});

it("asks which one when there are several, and opens the chosen one at its own address", async () => {
  mockRows = [row("jamb-islamic", "Islamic Law"), row("jamb-civil", "Civil Law")];
  open();
  await screen.findByText(/JAMB lists more than one programme under “Law”/);
  noOtherProgramme();
  fireEvent.press(screen.getByRole("button", { name: "Choose this programme: Civil Law" }));
  expect(mockPush).toHaveBeenCalledTimes(1);
  const target = mockPush.mock.calls[0][0];
  const text = typeof target === "string" ? target : JSON.stringify(target);
  expect(text).toContain("/programme/jamb-civil");
  expect(text).toContain("jamb_programme_id=jamb-civil");
  expect(text).not.toContain("prog-law");
});

it("names the only close one plainly and opens it only when asked", async () => {
  mockRows = [row("jamb-islamic", "Islamic Law")];
  open();
  await screen.findByText("Our JAMB records have no programme named “Law”. The closest one we found is “Islamic Law”. Open it if that is the one you mean.");
  noOtherProgramme();
  fireEvent.press(screen.getByRole("button", { name: "Open this programme: Islamic Law" }));
  expect(mockPush).toHaveBeenCalledTimes(1);
});

it("says so when there is none", async () => {
  mockRows = [];
  open({ initialSchoolId: "s1" });
  await screen.findByText(/no programme named “Law” or one close to it/);
  noOtherProgramme();
  expect(screen.queryByRole("button", { name: /this programme:/ })).toBeNull();
  expect(screen.queryByText(/university you chose earlier/i)).toBeNull();
});

it("loads the programme of the very same name without asking", async () => {
  mockRows = [row("jamb-islamic", "Islamic Law"), row("jamb-law", "Law")];
  open();
  await screen.findByText("Subjects of the other programme");
  expect(mockCareer.getJambProgramme).toHaveBeenCalledWith("jamb-law");
  expect(screen.queryByTestId("jamb-programme-choice")).toBeNull();
  expect(screen.getByText("View universities")).toBeTruthy();
});

it("shows the chosen programme itself, with no question, when opened from its address", async () => {
  open({ jambProgrammeId: "jamb-civil" });
  await screen.findByText("View universities");
  expect(mockCareer.searchJambProgrammes).not.toHaveBeenCalled();
  expect(lastSave()).toMatchObject({ entityId: "jamb-civil" });
});

it("a failed search is said to have failed, with a way to try again, and not as nothing recorded", async () => {
  mockCareer.searchJambProgrammes.mockResolvedValueOnce({ status: "error", data: null });
  mockRows = [row("jamb-law", "Law")];
  open();
  await screen.findByText("The subjects for this programme could not be loaded.");
  expect(screen.queryByTestId("jamb-programme-choice")).toBeNull();
  expect(screen.queryByText(/No verified/)).toBeNull();
  fireEvent.press(screen.getByRole("button", { name: "Try again" }));
  await screen.findByText("Subjects of the other programme");
});

it("a page that goes on to another programme does not show it as already selected", async () => {
  mockRows = [row("jamb-civil", "Civil Law")];
  const page = open();
  await screen.findByTestId("jamb-programme-choice");
  fireEvent.press(screen.getByRole("checkbox", { name: "Select Law programme" }));
  expect(screen.getByRole("checkbox", { name: /Law programme/ }).props.accessibilityState.checked).toBe(true);
  page.rerender(<ThemeProvider><ProgrammeDetailRefinedScreen programmeId="jamb-civil" jambProgrammeId="jamb-civil" /></ThemeProvider>);
  await screen.findByText("View universities");
  expect(screen.getByRole("checkbox", { name: /jamb-civil programme/ }).props.accessibilityState.checked).toBe(false);
});

it("does not ask a graduate, whose page has no admission part", async () => {
  mockProfile = { userType: "graduate" };
  mockRows = [row("jamb-islamic", "Islamic Law")];
  open();
  await waitFor(() => expect(mockCareer.searchJambProgrammes).toHaveBeenCalled());
  await screen.findByText("What this programme covers");
  expect(screen.queryByTestId("jamb-programme-choice")).toBeNull();
  expect(mockCareer.getJambProgramme).not.toHaveBeenCalled();
});
