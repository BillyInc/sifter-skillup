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
    DomainIcon: () => null, GuidanceReportButton: () => null, SearchBar: () => null,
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

import { ThemeProvider } from "@/theme";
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
