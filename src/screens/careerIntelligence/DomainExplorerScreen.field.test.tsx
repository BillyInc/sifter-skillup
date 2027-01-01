/** The field list: opened on one field, on a name it does not have, and from Explore or Build. */
import React from "react";
import { act, fireEvent, render, screen } from "@testing-library/react-native";

const mockSetParams = jest.fn();
const mockOpen = jest.fn();
let mockParams: Record<string, string | string[]> = {};
let mockElite = false;
jest.mock("expo-router", () => ({ useRouter: () => ({ push: jest.fn(), setParams: mockSetParams }), useLocalSearchParams: () => mockParams }));
jest.mock("@expo/vector-icons", () => ({ Feather: () => null }));
jest.mock("@/components/careerIntelligence", () => {
  const { Text } = require("react-native");
  return {
    DataStateView: ({ state, children }: { state: { data?: unknown }; children: (d: unknown) => React.ReactNode }) => <>{state.data ? children(state.data) : null}</>,
    DomainIcon: () => null,
    SearchBar: ({ onChangeText }: { onChangeText: (text: string) => void }) => <Text testID="filter-box" onPress={() => onChangeText("nurs")} />,
  };
});
jest.mock("@/components/careerIntelligence/CareerDisclaimer", () => ({ __esModule: true, default: () => null }));
jest.mock("@/lib/exploreNav", () => ({ useExploreNav: () => ({ domain: mockOpen }) }));
jest.mock("@/lib/careerData", () => ({
  careerData: { getDomainClusters: () => Promise.resolve({ status: "real", data: [
    { cluster: "Health & Biomedical", domains: [{ id: "D1", name: "Nursing", eliteFlag: mockElite }, { id: "D3", name: "Medicine" }] },
    { cluster: "Legal & Compliance", domains: [{ id: "D2", name: "Legal Practice" }] },
  ] }) },
}));
jest.mock("@/hooks/useAuth", () => ({ useAuth: () => ({ user: { id: "u1", auth_provider: "email" } }) }));

import { ThemeProvider } from "@/theme";
import { DomainExplorerScreen } from "./DomainExplorerScreen";

const mount = async (field?: string | string[]) => {
  mockParams = field === undefined ? {} : { field };
  render(<ThemeProvider><DomainExplorerScreen /></ThemeProvider>);
  await act(async () => { await new Promise((r) => setTimeout(r, 0)); });
};
const shown = () => ["Nursing", "Legal Practice"].filter((name) => screen.queryByText(name));
const group = (name: string) => screen.getByRole("button", { name: new RegExp(`^${name}, `) });
beforeEach(() => { mockSetParams.mockClear(); mockElite = false; });

it.each(["Legal & Compliance", " legal & compliance ", ["Legal & Compliance", "x"]])("opens on the asked field (%j), and says how to leave it", async (field) => {
  await mount(field);
  expect(shown()).toEqual(["Legal Practice"]);
  expect(screen.getByText("Showing Legal & Compliance only.")).toBeTruthy();
  fireEvent.press(screen.getByText("Show all fields"));
  expect(mockSetParams).toHaveBeenCalledWith({ field: undefined });
});

it.each(["ICT", "elite"])("shows every field and says so for a name it does not have (%s)", async (field) => {
  await mount(field);
  expect(group("Health & Biomedical")).toBeTruthy();
  expect(group("Legal & Compliance")).toBeTruthy();
  expect(screen.getByText(/That field is not in the list right now/)).toBeTruthy();
  expect(screen.queryByText("Show all fields")).toBeNull();
});

it.each([undefined, ""])("shows every field with no message when none is asked for (%j)", async (field) => {
  await mount(field);
  expect(screen.getAllByRole("button")).toHaveLength(2);
  expect(screen.queryByText(/That field|Showing/)).toBeNull();
});

it("keeps the Elite filter when something qualifies", async () => {
  mockElite = true;
  await mount("elite");
  expect(shown()).toEqual(["Nursing"]);
  expect(screen.getByText("Showing Elite only.")).toBeTruthy();
});

it("starts as a list of groups; one opens in place, and its fields open their page", async () => {
  await mount();
  expect(group("Health & Biomedical").props.accessibilityState?.expanded ?? group("Health & Biomedical").props["aria-expanded"]).toBe(false);
  expect(screen.getByText("Nursing · Medicine")).toBeTruthy(); // says what is inside
  expect(shown()).toEqual(["Legal Practice"]); // the one field of its group, as the line under it
  fireEvent.press(group("Health & Biomedical"));
  fireEvent.press(screen.getByText("Nursing"));
  expect(mockOpen).toHaveBeenCalledWith(expect.anything(), "D1");
  fireEvent.press(group("Health & Biomedical"));
  expect(screen.queryByText("Nursing")).toBeNull();
});

it.each([[undefined, /3 fields across 2 groups/, /Showing \d/], ["Legal & Compliance", /Showing 1 of 3 fields\./, /across/]])("counts what it shows (%j)", async (field, says, not) => {
  await mount(field);
  expect(screen.getByText(says)).toBeTruthy();
  expect(screen.queryByText(not)).toBeNull();
});

it("counts what the filter box leaves", async () => {
  await mount();
  fireEvent.press(screen.getByTestId("filter-box"));
  expect(shown()).toEqual(["Nursing"]);
  expect(screen.getByText(/Showing 1 of 3 fields\./)).toBeTruthy();
});

it("shows a field without a summary by its name alone", async () => {
  await mount("Health & Biomedical");
  expect(screen.getByText("Nursing")).toBeTruthy();
  expect(screen.queryByText(/not available/)).toBeNull();
});
