/** The field list: opened on one field, on a name it does not have, and from Explore or Build. */
import React from "react";
import { act, fireEvent, render, screen } from "@testing-library/react-native";

const mockSetParams = jest.fn();
let mockParams: Record<string, string | string[]> = {};
let mockElite = false;
jest.mock("expo-router", () => ({ useRouter: () => ({ push: jest.fn(), setParams: mockSetParams }), useLocalSearchParams: () => mockParams }));
jest.mock("@expo/vector-icons", () => ({ Feather: () => null }));
jest.mock("@/hooks/useResponsive", () => ({ useResponsive: () => ({ isMobile: true, isDesktop: false }) }));
jest.mock("@/components/animations", () => ({ StaggerReveal: ({ children }: { children: React.ReactNode }) => children }));
jest.mock("@/components/careerIntelligence", () => {
  const { Text } = require("react-native");
  return {
    DataStateView: ({ state, children }: { state: { data?: unknown }; children: (d: unknown) => React.ReactNode }) => <>{state.data ? children(state.data) : null}</>,
    DomainIcon: () => null, GuidanceReportButton: () => null,
    SearchBar: ({ onChangeText }: { onChangeText: (text: string) => void }) => <Text testID="filter-box" onPress={() => onChangeText("nurs")} />,
    FilterChip: ({ label, active, onPress }: { label: string; active: boolean; onPress: () => void }) => <Text testID={active ? "chosen" : `chip-${label}`} onPress={onPress}>{label}</Text>,
  };
});
jest.mock("@/components/careerIntelligence/CareerDisclaimer", () => ({ __esModule: true, default: () => null }));
jest.mock("@/components/careerIntelligence/TypeSurfacePrompt", () => ({ TypeSurfacePrompt: () => null }));
jest.mock("@/lib/exploreNav", () => ({ useExploreNav: () => ({}) }));
jest.mock("@/lib/careerData", () => ({
  careerData: { getDomainClusters: () => Promise.resolve({ status: "real", data: [
    { cluster: "Health & Biomedical", domains: [{ id: "D1", name: "Nursing", eliteFlag: mockElite }] },
    { cluster: "Legal & Compliance", domains: [{ id: "D2", name: "Legal Practice" }] },
  ] }) },
}));
jest.mock("@/hooks/useAuth", () => ({ useAuth: () => ({ user: { id: "u1", auth_provider: "email" } }) }));

import { ScrollView } from "react-native";
import { Spacing, ThemeProvider } from "@/theme";
import { DomainExplorerScreen } from "./DomainExplorerScreen";

const mount = async (field?: string | string[], intent?: "build") => {
  mockParams = field === undefined ? {} : { field };
  render(<ThemeProvider><DomainExplorerScreen intent={intent} /></ThemeProvider>);
  await act(async () => { await new Promise((r) => setTimeout(r, 0)); });
};
const shown = () => ["Nursing", "Legal Practice"].filter((name) => screen.queryByText(name));
const chosen = () => screen.getByTestId("chosen").props.children;
beforeEach(() => { mockSetParams.mockClear(); mockElite = false; });

it.each(["Legal & Compliance", " legal & compliance ", ["Legal & Compliance", "x"]])("opens on the asked field (%j), and says how to leave it", async (field) => {
  await mount(field);
  expect(shown()).toEqual(["Legal Practice"]);
  expect(chosen()).toBe("Legal & Compliance");
  expect(screen.getByText("Showing Legal & Compliance only.")).toBeTruthy();
  fireEvent.press(screen.getByText("Show all fields"));
  expect(mockSetParams).toHaveBeenCalledWith({ field: undefined });
});

it.each(["ICT", "elite"])("shows every field and says so for a name it does not have (%s)", async (field) => {
  await mount(field);
  expect(shown()).toHaveLength(2);
  expect(chosen()).toBe("All");
  expect(screen.getByText(/That field is not in the list right now/)).toBeTruthy();
  expect(screen.queryByText("Show all fields")).toBeNull();
});

it.each([undefined, ""])("shows every field with no message when none is asked for (%j)", async (field) => {
  await mount(field);
  expect(shown()).toHaveLength(2);
  expect(screen.queryByText(/That field|Showing/)).toBeNull();
});

it("keeps the Elite filter when something qualifies", async () => {
  mockElite = true;
  await mount("elite");
  expect(shown()).toEqual(["Nursing"]);
  expect(screen.getByText("Showing Elite only.")).toBeTruthy();
});

it("a chosen filter goes into the address, so Back and a refresh keep it", async () => {
  await mount();
  fireEvent.press(screen.getByTestId("chip-Health & Biomedical"));
  expect(mockSetParams).toHaveBeenCalledWith({ field: "Health & Biomedical" });
});

it.each([[undefined, "EXPLORE", "BUILD"], ["build" as const, "BUILD", "EXPLORE"]])("the heading matches how the person arrived (%s)", async (intent, heading, other) => {
  await mount(undefined, intent);
  expect(screen.getByText(heading)).toBeTruthy();
  expect(screen.queryByText(other)).toBeNull();
});

it.each([[undefined, /2 domains across 2 clusters/, /Showing \d/], ["Legal & Compliance", /Showing 1 of 2 domains\./, /across/]])("counts what it shows (%j)", async (field, says, not) => {
  await mount(field);
  expect(screen.getByText(says)).toBeTruthy();
  expect(screen.queryByText(not)).toBeNull();
});

it("counts what the filter box leaves", async () => {
  await mount();
  fireEvent.press(screen.getByTestId("filter-box"));
  expect(shown()).toEqual(["Nursing"]);
  expect(screen.getByText(/Showing 1 of 2 domains\./)).toBeTruthy();
});

describe("the row of fields", () => {
  const scrollTo = jest.fn();
  const own = ScrollView.prototype.scrollTo;
  const at = (id: string, x: number, width: number) => fireEvent(screen.getByTestId(id), "layout", { nativeEvent: { layout: { x, y: 0, width, height: 32 } } });
  const open = async (field: string) => {
    await mount(field);
    (ScrollView.prototype as { scrollTo: unknown }).scrollTo = scrollTo;
    scrollTo.mockClear();
  };
  afterEach(() => { ScrollView.prototype.scrollTo = own; });

  it("brings the chosen one into view, whichever is measured first", async () => {
    await open("Legal & Compliance");
    at("field-chips", 0, 300);
    expect(scrollTo).not.toHaveBeenCalled();
    at("field-chip-Health & Biomedical", 900, 150); // not the chosen one
    expect(scrollTo).not.toHaveBeenCalled();
    at("field-chip-Legal & Compliance", 700, 150);
    expect(scrollTo).toHaveBeenLastCalledWith({ x: 550 + Spacing.lg, animated: false });
    screen.unmount();
    await open("Legal & Compliance");
    at("field-chip-Legal & Compliance", 700, 150);
    at("field-chips", 0, 300);
    expect(scrollTo).toHaveBeenLastCalledWith({ x: 550 + Spacing.lg, animated: false });
  });

  it("follows a new choice on a page that is already open", async () => {
    await open("Health & Biomedical");
    at("field-chips", 0, 300);
    at("field-chip-Health & Biomedical", 100, 150);
    at("field-chip-Legal & Compliance", 260, 150);
    expect(scrollTo).not.toHaveBeenCalled();
    mockParams = { field: "Legal & Compliance" };
    screen.rerender(<ThemeProvider><DomainExplorerScreen /></ThemeProvider>);
    expect(scrollTo).toHaveBeenLastCalledWith({ x: 110 + Spacing.lg, animated: false });
  });

  it("does not move when it is in view, and goes back for one on the left", async () => {
    await open("Legal & Compliance");
    at("field-chips", 0, 300);
    at("field-chip-Legal & Compliance", 100, 150);
    expect(scrollTo).not.toHaveBeenCalled();
    fireEvent.scroll(screen.getByTestId("field-chips"), { nativeEvent: { contentOffset: { x: 400, y: 0 } } });
    at("field-chip-Legal & Compliance", 101, 150);
    expect(scrollTo).toHaveBeenLastCalledWith({ x: 101 - Spacing.lg, animated: false });
  });
});
