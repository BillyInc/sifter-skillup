/** Opportunities shows a filter, a search box or a link only when it has something behind it. */
import React from "react";
import { act, fireEvent, render, screen } from "@testing-library/react-native";

const mockPush = jest.fn();
const mockOpportunities = jest.fn();
let mockScholarships: unknown = { status: "real", data: [] };
let mockWindows: unknown = { status: "real", data: [] };
jest.mock("expo-router", () => ({ useRouter: () => ({ push: mockPush }) }));
jest.mock("@expo/vector-icons", () => ({ Feather: () => null }));
jest.mock("@/hooks/useAuth", () => ({ useAuth: () => ({ user: { id: "u1", auth_provider: "email" } }) }));
jest.mock("@/components/careerIntelligence/TypeSurfacePrompt", () => ({ TypeSurfacePrompt: () => null }));
jest.mock("@/components/careerIntelligence", () => {
  const { Text } = require("react-native");
  return {
    ...jest.requireActual("@/components/careerIntelligence/RedesignPrimitives"),
    DataStateView: jest.requireActual("@/components/careerIntelligence/DataStateView").DataStateView,
    OpportunityCard: ({ opportunity }: { opportunity: { title: string } }) => <Text>{opportunity.title}</Text>,
    SubscribeButton: () => null,
  };
});
jest.mock("@/lib/careerData", () => ({
  careerData: {
    getOpportunities: (filter: unknown) => mockOpportunities(filter),
    getScholarships: async () => mockScholarships,
    getApplicationWindows: async () => mockWindows,
  },
}));

import { ThemeProvider } from "@/theme";
import OpportunitiesScreen from "./OpportunitiesScreen";

const item = (id: string, over = {}) => ({ id, title: `Role ${id}`, organisation: { id: "g", name: `Org ${id}` }, type: "internship", scope: "local", ...over });
const show = async (data: unknown[]) => {
  mockOpportunities.mockResolvedValue({ status: "real", data });
  render(<ThemeProvider><OpportunitiesScreen /></ThemeProvider>);
  await act(async () => undefined);
};
const SEARCH = "Search by title or organisation";

beforeEach(() => {
  jest.clearAllMocks();
  mockScholarships = mockWindows = { status: "real", data: [] };
});

it("with nothing listed shows no controls, and offers a way on", async () => {
  await show([]);
  for (const text of ["Scope", "Type", "Likelihood", "Scholarships", "Application windows"]) expect(screen.queryByText(text)).toBeNull();
  expect(screen.queryByPlaceholderText(SEARCH)).toBeNull();
  expect(screen.getByText("No opportunities yet")).toBeTruthy();
  fireEvent.press(screen.getByText("Browse fields and jobs"));
  expect(mockPush).toHaveBeenCalledWith("/(tabs)/explore/domains");
});

it("offers only the filters that can tell the listings apart", async () => {
  await show([item("a"), item("b", { scope: "remote" })]);
  expect(screen.getByText("Local")).toBeTruthy();
  expect(screen.getByText("Remote")).toBeTruthy();
  expect(screen.queryByText("Global")).toBeNull();
  expect(screen.queryByText("Type")).toBeNull();
  await act(async () => { fireEvent.press(screen.getByText("Remote")); });
  expect(mockOpportunities).toHaveBeenLastCalledWith({ scope: "remote", limit: 100 });
  expect(screen.getByText("Local")).toBeTruthy(); // the choices stay while one is used
});

it("searches titles and organisations, and a search with no match can be undone", async () => {
  await show([item("a"), item("b")]);
  fireEvent.changeText(screen.getByPlaceholderText(SEARCH), "org b");
  expect(screen.queryByText("Role a")).toBeNull();
  expect(screen.getByText("Role b")).toBeTruthy();
  fireEvent.changeText(screen.getByPlaceholderText(SEARCH), "zzz");
  expect(screen.getByText("No opportunities match that.")).toBeTruthy();
  fireEvent.press(screen.getByText("Show all opportunities"));
  expect(screen.getByText("Role a")).toBeTruthy();
});

it("links to scholarships and windows when they have entries, or could not be read", async () => {
  mockScholarships = { status: "real", data: [{ id: "s" }] };
  mockWindows = { status: "error", data: null };
  await show([]);
  expect(screen.getByText("Scholarships")).toBeTruthy();
  expect(screen.getByText("Application windows")).toBeTruthy();
});

it("keeps a filter that one listing meets and another does not, even when the other has no choice of its own", async () => {
  await show([item("a", { likelihood: "high" }), item("b", { likelihood: "low" })]);
  expect(screen.getByText("High")).toBeTruthy();
});

it("with a full list offers every filter and says that the search covers the newest only", async () => {
  await show(Array.from({ length: 100 }, (_, n) => item(`n${n}`)));
  expect(screen.getByText("Global")).toBeTruthy();
  fireEvent.changeText(screen.getByPlaceholderText(SEARCH), "zzz");
  expect(screen.getByText(/searches the newest 100 listings/)).toBeTruthy();
});
