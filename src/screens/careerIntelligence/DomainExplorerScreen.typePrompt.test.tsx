/** Wiring: only Build (intent="build") mounts the type-aware prompt; Explore does not. */
import React from "react";
import { render, screen } from "@testing-library/react-native";

jest.mock("expo-router", () => ({ useRouter: () => ({ push: jest.fn(), replace: jest.fn(), back: jest.fn() }), useLocalSearchParams: () => ({}) }));
jest.mock("@expo/vector-icons", () => ({ Feather: () => null }));
jest.mock("@/hooks/useResponsive", () => ({ useResponsive: () => ({ isMobile: true, isDesktop: false, isTablet: false, isWeb: false }) }));
jest.mock("@/components/animations", () => ({ StaggerReveal: ({ children }: { children: React.ReactNode }) => children }));
jest.mock("@/components/careerIntelligence", () => {
  const { Text } = require("react-native");
  return {
    DataStateView: () => null, DomainIcon: () => null, GuidanceReportButton: () => null, SearchBar: () => null,
    FilterChip: ({ label }: { label: string }) => <Text>{label}</Text>,
  };
});
jest.mock("@/components/careerIntelligence/CareerDisclaimer", () => ({ __esModule: true, default: () => null }));
jest.mock("@/components/careerIntelligence/TypeSurfacePrompt", () => {
  const { Text } = require("react-native");
  return { TypeSurfacePrompt: ({ surface }: { surface: string }) => <Text testID="type-prompt">{surface}</Text> };
});
jest.mock("@/lib/exploreNav", () => ({ useExploreNav: () => ({ domain: jest.fn(), domains: jest.fn() }) }));
jest.mock("@/lib/careerData", () => ({ careerData: { getDomainClusters: jest.fn(() => Promise.resolve({ status: "real", data: [] })) } }));
jest.mock("@/hooks/useAuth", () => ({ useAuth: () => ({ user: { id: "u1", auth_provider: "email" } }) }));

import { ThemeProvider } from "@/theme";
import { DomainExplorerScreen } from "./DomainExplorerScreen";

describe("DomainExplorerScreen type prompt", () => {
  it("mounts the build prompt on Build", () => {
    render(<ThemeProvider><DomainExplorerScreen intent="build" /></ThemeProvider>);
    expect(screen.getByTestId("type-prompt").props.children).toBe("build");
  });
  it("does not mount it on Explore", () => {
    render(<ThemeProvider><DomainExplorerScreen /></ThemeProvider>);
    expect(screen.queryByTestId("type-prompt")).toBeNull();
  });
});
