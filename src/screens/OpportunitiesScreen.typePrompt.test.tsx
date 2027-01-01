/** Wiring: Opportunities mounts the type-aware prompt for signed-in users only. */
import React from "react";
import { render, screen } from "@testing-library/react-native";

jest.mock("expo-router", () => ({ useRouter: () => ({ push: jest.fn(), replace: jest.fn(), back: jest.fn() }) }));
jest.mock("@expo/vector-icons", () => ({ Feather: () => null }));
jest.mock("@/hooks/useResponsive", () => ({ useResponsive: () => ({ isMobile: true, isDesktop: false, isTablet: false, isWeb: false }) }));
jest.mock("@/components/animations/StaggerReveal", () => ({ StaggerReveal: ({ children }: { children: React.ReactNode }) => children }));
jest.mock("@/components/careerIntelligence", () => {
  const { Text } = require("react-native");
  return {
    DataStateView: () => null, OpportunityCard: () => null, SubscribeButton: () => null, SearchBar: () => null,
    FilterChip: ({ label }: { label: string }) => <Text>{label}</Text>,
  };
});
jest.mock("@/components/careerIntelligence/TypeSurfacePrompt", () => {
  const { Text } = require("react-native");
  return { TypeSurfacePrompt: () => <Text testID="type-prompt">prompt</Text> };
});
jest.mock("@/lib/careerData", () => ({ careerData: { getOpportunities: jest.fn(() => Promise.resolve({ status: "real", data: [] })),
  getScholarships: jest.fn(async () => ({ status: "real", data: [] })), getApplicationWindows: jest.fn(async () => ({ status: "real", data: [] })) } }));
let mockUser: unknown = { id: "u1", auth_provider: "email" };
jest.mock("@/hooks/useAuth", () => ({ useAuth: () => ({ user: mockUser }) }));

import { ThemeProvider } from "@/theme";
import OpportunitiesScreen from "./OpportunitiesScreen";

describe("OpportunitiesScreen type prompt", () => {
  it("mounts the opportunities prompt for a signed-in user", () => {
    mockUser = { id: "u1", auth_provider: "email" };
    render(<ThemeProvider><OpportunitiesScreen /></ThemeProvider>);
    expect(screen.getByTestId("type-prompt")).toBeTruthy();
  });
  it("does not mount it for a guest", () => {
    mockUser = { id: "g", auth_provider: "guest" };
    render(<ThemeProvider><OpportunitiesScreen /></ThemeProvider>);
    expect(screen.queryByTestId("type-prompt")).toBeNull();
  });
  it("does not call the whole list verified", () => {
    mockUser = { id: "u1", auth_provider: "email" };
    render(<ThemeProvider><OpportunitiesScreen /></ThemeProvider>);
    expect(screen.getByText("Local, global and remote opportunities")).toBeTruthy();
    expect(screen.queryByText(/verified/i)).toBeNull();
  });
});

it("only a card whose own record is verified says so", () => {
  const { OpportunityCard } = jest.requireActual("@/components/careerIntelligence/OpportunityCard");
  const card = (meta?: object) => <ThemeProvider><OpportunityCard opportunity={{ id: "o1", title: "Lab assistant", type: "entry_level", scope: "local", workMode: "onsite", organisation: { id: "g1", name: "Test Lab" }, eligibleInstitutionTypes: [], meta }} /></ThemeProvider>;
  const ui = render(card());
  expect(screen.queryByText(/verified/i)).toBeNull();
  ui.rerender(card({ verification: "pending" }));
  expect(screen.queryByText(/verified/i)).toBeNull();
  ui.rerender(card({ verification: "verified" }));
  expect(screen.getByText(/Verified/)).toBeTruthy();
});
