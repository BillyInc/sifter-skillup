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
  expect(screen.queryByText("Programme mapping pending")).toBeNull();
  expect(screen.getByText("Domain paths are unavailable.")).toBeTruthy();
});
