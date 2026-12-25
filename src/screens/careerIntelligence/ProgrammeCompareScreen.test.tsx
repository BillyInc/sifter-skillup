/** Programmes are found and compared by every name, also the names that only JAMB lists. */
import React from "react";
import { act, fireEvent, render, screen } from "@testing-library/react-native";
import { ThemeProvider } from "@/theme";

const mockRequest = jest.fn();
let mockIds = "";
const mockOpen = jest.fn();
jest.mock("expo-router", () => { const router = { push: jest.fn(), replace: jest.fn(), back: jest.fn(), canGoBack: () => true }; return { useRouter: () => router, useLocalSearchParams: () => ({ ids: mockIds }) }; });
jest.mock("@/lib/api", () => ({ ...jest.requireActual("@/lib/api"), request: (...a: unknown[]) => mockRequest(...a) }));
jest.mock("@/lib/exploreNav", () => ({ useExploreNav: () => ({ programme: (...a: unknown[]) => mockOpen(...a), domain: jest.fn(), entrepreneurship: jest.fn() }) }));
const mockFocus = jest.fn();
jest.mock("@/screens/myworld/planUi", () => ({ focusOn: (node: unknown) => mockFocus(node) }));

import ProgrammeCompareScreen from "./ProgrammeCompareScreen";

const real = (data: unknown) => ({ status: "real", data });
const link = (id: string, matchType = "direct") => ({ domainId: id, domainName: `Field ${id}`, matchType });
const notFound = { status: "coming_soon", data: null, meta: { notice: "Programme not found." } };
let answers: Record<string, unknown>;
const settle = async () => { for (let i = 0; i < 8; i += 1) await act(async () => { await new Promise((r) => setTimeout(r, 0)); }); };
const show = async () => { render(<ThemeProvider><ProgrammeCompareScreen /></ThemeProvider>); await settle(); };

let test = 0;
const [own, jamb] = [() => `own-${test}`, () => `jamb-${test}`]; // reads are kept, so each test has its own ids
beforeEach(() => {
  test += 1;
  answers = {
    "/api/career/search?q=peace": real({ programmes: [{ id: jamb(), name: "Peace and Conflict Resolution", institutionType: "university" }] }),
    [`/api/career/programmes/${own()}`]: real({ id: own(), name: "Sociology", institutionType: "university", discipline: "Social Sciences", domains: [link("D1")] }),
    [`/api/career/programmes/${jamb()}`]: notFound,
    [`/api/student/jamb-programmes/${jamb()}`]: real({ id: jamb(), jambProgrammeId: jamb(), jambName: "Peace and Conflict Resolution", jambFaculty: "Arts", degreeType: "BA" }),
    [`/api/student/jamb-programmes/${jamb()}/domains`]: real({ domains: [link("D2"), link("D3", "adjacent")] }),
  };
  mockIds = `${own()},${jamb()}`;
  mockOpen.mockClear();
  mockRequest.mockReset().mockImplementation(async (path: string) => { if (!(path in answers)) throw new Error(`no answer for ${path}`); return answers[path]; });
});

it("finds a name that only JAMB lists, and adds it", async () => {
  mockIds = own();
  await show();
  fireEvent.changeText(screen.getByPlaceholderText("Search programme to add"), "peace");
  await act(async () => { await new Promise((r) => setTimeout(r, 300)); });
  await settle();
  fireEvent.press(screen.getByText("Peace and Conflict Resolution"));
  await settle();
  expect(screen.getByText("Field D2")).toBeTruthy();
  expect(screen.getByText("Field D1")).toBeTruthy();
});

it("shows it beside a curriculum programme with its own fields, and opens its own page", async () => {
  await show();
  expect(screen.getByText("Sociology")).toBeTruthy();
  expect(screen.getByText("Peace and Conflict Resolution")).toBeTruthy();
  expect(screen.getByText("Field D3")).toBeTruthy();
  expect(screen.queryByText(/Arts/)).toBeNull(); // JAMB's faculty is not shown to students
  fireEvent.press(screen.getAllByText("Open programme")[1]);
  expect(mockOpen).toHaveBeenCalledWith(expect.anything(), jamb());
});

it("does not say that a programme has no fields when they could not be read", async () => {
  delete answers[`/api/student/jamb-programmes/${jamb()}/domains`];
  await show();
  expect(screen.queryByText(NO_FIELDS)).toBeNull();
  expect(screen.getByText("We could not load the fields of this programme.")).toBeTruthy();
  await removes("Peace and Conflict Resolution");
});

const NO_FIELDS = /^No fields are recorded for this programme yet/;
const removes = async (name: string) => {
  expect(screen.getByText(name)).toBeTruthy();
  fireEvent.press(screen.getByRole("button", { name: `Remove ${name} from the comparison` }));
  await settle();
  expect(screen.queryByText(name)).toBeNull();
  expect(screen.getByText("Add at least two programmes")).toBeTruthy();
};

it("names a programme without field links, opens it and removes it", async () => {
  answers[`/api/student/jamb-programmes/${jamb()}/domains`] = real({ domains: [] });
  await show();
  expect(screen.getByText(NO_FIELDS)).toBeTruthy();
  expect(screen.getAllByText("Functional")).toHaveLength(1);
  fireEvent.press(screen.getAllByText("Open programme")[1]);
  expect(mockOpen).toHaveBeenCalledWith(expect.anything(), jamb());
  await removes("Peace and Conflict Resolution");
});

describe("a programme that could not be read", () => {
  const programme = () => `/api/student/jamb-programmes/${jamb()}`;
  const again = () => screen.queryAllByRole("button", { name: "Retry loading this content" });
  const reads = (path: string) => mockRequest.mock.calls.filter(([asked]) => asked === path).length;
  it.each([
    ["its fields", () => `${programme()}/domains`, undefined],
    ["the programme", programme, undefined],
    ["the programme, as the server says it", programme, { status: "coming_soon", data: null, meta: { notice: "JAMB programme details are temporarily unavailable." } }],
  ])("offers Try again, which reads only that one: %s", async (_name, of, says) => {
    mockFocus.mockClear();
    const answer = answers[of()];
    if (says) answers[of()] = says;
    else delete answers[of()];
    await show();
    expect(again()).toHaveLength(1);
    fireEvent.press(again()[0]); // still not
    // The button is gone while it reads: the keyboard stays on the card, at its name.
    expect(mockFocus.mock.calls.map(([node]) => node?.props?.numberOfLines)).toEqual([2]);
    await settle();
    expect(again()).toHaveLength(1);
    answers[of()] = answer;
    fireEvent.press(again()[0]);
    expect(again()).toHaveLength(0);
    await settle();
    expect(screen.getByText("Field D2")).toBeTruthy();
    expect(screen.getByText("Peace and Conflict Resolution")).toBeTruthy();
    expect(again()).toHaveLength(0);
    expect(reads(`/api/career/programmes/${own()}`)).toBe(1);
  });

  it("is not one that does not exist: that has nothing to try again", async () => {
    answers[programme()] = notFound;
    await show();
    expect(screen.getByText("Name not available")).toBeTruthy();
    expect(again()).toHaveLength(0);
  });

  it("stays out of the comparison when it is removed while it is read again", async () => {
    delete answers[programme()];
    await show();
    mockRequest.mockImplementation(() => new Promise(() => undefined));
    fireEvent.press(again()[0]);
    fireEvent.press(screen.getByRole("button", { name: "Remove this programme from the comparison" }));
    await settle();
    expect(screen.queryByText("Name not available")).toBeNull();
  });
});

it("removes a programme that could not be read, also when its name is not known", async () => {
  answers[`/api/student/jamb-programmes/${jamb()}`] = notFound;
  await show();
  expect(screen.getByText("Name not available")).toBeTruthy();
  fireEvent.press(screen.getByRole("button", { name: "Remove this programme from the comparison" }));
  await settle();
  expect(screen.queryByText("Name not available")).toBeNull();
});

it("keeps the name from the search for a programme that then cannot be read", async () => {
  mockIds = own();
  answers[`/api/student/jamb-programmes/${jamb()}`] = notFound;
  await show();
  fireEvent.changeText(screen.getByPlaceholderText("Search programme to add"), "peace");
  await act(async () => { await new Promise((r) => setTimeout(r, 300)); });
  await settle();
  fireEvent.press(screen.getByText("Peace and Conflict Resolution"));
  await settle();
  await removes("Peace and Conflict Resolution");
});

it("uses the name for students where JAMB's own is another one", async () => {
  answers[`/api/student/jamb-programmes/${jamb()}`] = real({ id: jamb(), jambProgrammeId: jamb(), jambName: "PEACE/CONFLICT RES.", studentName: "Peace and Conflict Resolution", degreeType: "BA" });
  await show();
  expect(screen.queryByText(/PEACE\//)).toBeNull();
  await removes("Peace and Conflict Resolution");
});

it("keeps the others when one of three is removed", async () => {
  mockIds = `${own()},${jamb()},other-${test}`;
  answers[`/api/career/programmes/other-${test}`] = real({ id: `other-${test}`, name: "Law", institutionType: "university", domains: [] });
  delete answers[`/api/student/jamb-programmes/${jamb()}/domains`]; // not kept, so it is read again
  await show();
  mockRequest.mockImplementation(() => new Promise(() => undefined));
  fireEvent.press(screen.getByRole("button", { name: "Remove Law from the comparison" }));
  await settle();
  expect(screen.queryByText("Law")).toBeNull();
  expect(screen.getByText("Sociology")).toBeTruthy();
  expect(screen.getByText("Peace and Conflict Resolution")).toBeTruthy();
});
