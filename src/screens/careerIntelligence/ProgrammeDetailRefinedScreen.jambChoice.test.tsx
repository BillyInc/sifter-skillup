/** A curriculum programme with no JAMB programme of its own name never shows another one's subjects or universities as its own: the person chooses, and the choice is its own page. */
import React from "react";
import { fireEvent, render, screen, waitFor } from "@testing-library/react-native";
import { ThemeProvider } from "@/theme";

const real = (data: unknown) => ({ status: "real", data, meta: {} });
const row = (id: string, jambName: string, more: object = {}) => ({ jambProgrammeId: id, jambName, programmeId: "prog-law", ...more });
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
jest.mock("@/components/careerIntelligence/SaveButton", () => jest.requireActual("@/components/careerIntelligence/planSaveDouble"));
let mockJsOn = false;
jest.mock("@/lib/featureFlags", () => ({ featureFlags: { get jsUserTypes() { return mockJsOn; } } }));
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
  expect(screen.queryByText("See universities that offer it")).toBeNull();
  expect(screen.queryByText(/choose a university/i)).toBeNull();
  // The page, and what is saved from it, keep the name the person opened.
  expect(lastSave()).toMatchObject({ entityType: "programme", entityId: "prog-law", label: "Law" });
};

beforeEach(() => {
  mockJsOn = false;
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
  await screen.findByText("We did not find “Law” in our JAMB records under this name, so this page has no admission subjects or universities to show. JAMB may list it under another name. Search with one word of the name to check.");
  // The name search cannot know whether something close exists.
  expect(screen.queryByText(/close to it|closest/)).toBeNull();
  noOtherProgramme();
  expect(screen.queryByRole("button", { name: /this programme:/ })).toBeNull();
  expect(screen.queryByText(/university you chose earlier/i)).toBeNull();
  fireEvent.press(screen.getByRole("button", { name: "Search JAMB programmes" }));
  expect(mockPush).toHaveBeenCalledWith(expect.stringMatching(/\/explore\/admission\?mode=programme&entry=programme_search&user_type=jamb/));
});

it("does not point a JS3 student to subjects the page does not have", async () => {
  mockJsOn = true;
  mockProfile = { userType: "js3" };
  mockRows = [];
  open();
  await screen.findByText(/^We did not find “Law”/);
  await screen.findByText(/^This is a guide/);
  expect(screen.queryByText("What you may need to add")).toBeNull();
  expect(screen.queryByText(/subjects it asks for|No reviewed/)).toBeNull();
});

it("asks which one when JAMB lists the very name twice for this page, and says what tells them apart", async () => {
  mockRows = [row("jamb-b", "LAW", { jambFaculty: "Sciences", degreeType: "B.Sc" }), row("jamb-a", "Law", { jambFaculty: "Arts", degreeType: "B.A" })];
  open();
  await screen.findByText(/JAMB lists more than one programme under “Law”/);
  noOtherProgramme();
  expect(screen.getByText("JAMB lists this one under Arts, as B.A.")).toBeTruthy();
  expect(screen.queryByRole("button", { name: "Search JAMB programmes" })).toBeNull();
  fireEvent.press(screen.getByRole("button", { name: "Choose this programme: LAW. JAMB lists this one under Sciences, as B.Sc." }));
  expect(JSON.stringify(mockPush.mock.calls[0][0])).toContain("jamb-b");
});

it("loads the one recorded for this page when another programme has the same name", async () => {
  mockRows = [row("jamb-other", "LAW", { programmeId: "prog-other" }), row("jamb-law", "Law")];
  open();
  await screen.findByText("Subjects of the other programme");
  expect(mockCareer.getJambProgramme).toHaveBeenCalledWith("jamb-law");
  expect(mockCareer.getJambProgrammeSchools).toHaveBeenCalledWith("jamb-law");
  expect(mockCareer.getJambProgramme).not.toHaveBeenCalledWith("jamb-other");
});

it.each(["searchJambProgrammes", "getJambProgramme"])("says it is loading, not that nothing is recorded, while %s has not answered", async (slow) => {
  mockRows = [row("jamb-law", "Law")];
  let answer = () => undefined as void;
  const real1 = mockCareer[slow].getMockImplementation()!;
  mockCareer[slow].mockImplementationOnce(async (...args: unknown[]) => { await new Promise<void>((done) => { answer = done; }); return real1(...args); });
  open();
  await screen.findByText("Loading the admission subjects and universities for this programme...");
  expect(screen.queryByText(/No verified|No university is recorded/)).toBeNull();
  expect(screen.queryByText("See universities that offer it")).toBeNull();
  answer();
  await screen.findByText("See universities that offer it");
  expect(screen.queryByText(/^Loading the admission/)).toBeNull();
});

it("loads the programme of the very same name without asking", async () => {
  mockRows = [row("jamb-islamic", "Islamic Law"), row("jamb-law", "Law")];
  open();
  await screen.findByText("Subjects of the other programme");
  expect(mockCareer.getJambProgramme).toHaveBeenCalledWith("jamb-law");
  expect(screen.queryByTestId("jamb-programme-choice")).toBeNull();
  expect(screen.getByText("See universities that offer it")).toBeTruthy();
});

it("shows the chosen programme itself, with no question, when opened from its address", async () => {
  open({ jambProgrammeId: "jamb-civil" });
  await screen.findByText("See universities that offer it");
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
  fireEvent.press(screen.getByRole("checkbox", { name: "Save Law" }));
  expect(screen.getByRole("checkbox", { name: "Save Law" }).props.accessibilityState.checked).toBe(true);
  page.rerender(<ThemeProvider><ProgrammeDetailRefinedScreen programmeId="jamb-civil" jambProgrammeId="jamb-civil" /></ThemeProvider>);
  await screen.findByText("See universities that offer it");
  expect(screen.getByRole("checkbox", { name: "Save jamb-civil" }).props.accessibilityState.checked).toBe(false);
});

it("does not ask a graduate, whose page has no admission part", async () => {
  mockProfile = { userType: "graduate" };
  mockRows = [row("jamb-islamic", "Islamic Law")];
  open();
  await waitFor(() => expect(mockCareer.searchJambProgrammes).toHaveBeenCalled());
  await screen.findByText("Only the name of this programme is on record so far.");
  expect(screen.queryByTestId("jamb-programme-choice")).toBeNull();
  expect(mockCareer.getJambProgramme).not.toHaveBeenCalled();
});

it.each([undefined, "jamb-law"])("keeps a university chosen earlier under another of its records (%s)", async (jambProgrammeId) => {
  mockRows = [row("jamb-law", "Law")];
  mockCareer.getSchoolProgrammes = jest.fn(async (id: string) => real(id === "s-old" ? [{ schoolId: "s1" }] : []));
  open({ jambProgrammeId, initialSchoolId: "s-old" });
  await waitFor(() => expect(screen.getAllByText(/Test University/).length).toBeGreaterThan(0));
  expect(mockCareer.getSchoolProgrammes).toHaveBeenCalledWith("s-old");
  // One that is no longer recorded is not swapped for another.
  screen.unmount();
  open({ jambProgrammeId, initialSchoolId: "s-gone" });
  await waitFor(() => expect(mockCareer.getSchoolProgrammes).toHaveBeenCalledWith("s-gone"));
  await screen.findByText("See universities that offer it");
  expect(screen.queryByText(/Test University/)).toBeNull();
});
