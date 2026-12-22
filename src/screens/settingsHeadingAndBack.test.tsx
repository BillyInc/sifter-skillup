/**
 * Settings is headed "Settings", and the in-page Back on My school and
 * Application windows always leads somewhere: through history when there is
 * some, otherwise to the page's own parent (opened from a link or refreshed).
 */
import React from "react";
import { act, fireEvent, render, screen } from "@testing-library/react-native";
import { ThemeProvider } from "@/theme";

const mockRouter = { push: jest.fn(), replace: jest.fn(), back: jest.fn(), canGoBack: jest.fn() };
let mockProvider = "email";
jest.mock("expo-router", () => ({
  useRouter: () => mockRouter,
  useLocalSearchParams: () => ({}),
  useFocusEffect: () => undefined,
}));
jest.mock("@/hooks/useAuth", () => ({
  useAuth: () => ({
    user: { id: "u1", email: "a@b.c", auth_provider: mockProvider, account_type: "student" },
    signOut: jest.fn(),
    deleteAccount: jest.fn(),
    clearDeleteAttempt: jest.fn(),
    refreshUser: jest.fn(),
  }),
}));
jest.mock("@/lib/api", () => ({ API: { getAdminMfa: jest.fn().mockResolvedValue({ status: "recommended" }) } }));
jest.mock("@/lib/provisioningData", () => ({
  studentAccountApi: { listConsentRequests: jest.fn().mockResolvedValue([]) },
}));
jest.mock("@/lib/careerData", () => ({
  careerData: { getApplicationWindows: jest.fn().mockResolvedValue({ status: "real", data: [] }) },
}));
jest.mock("@/components/careerIntelligence", () => ({
  DataStateView: () => null,
  ApplicationWindowCard: () => null,
  SubscribeButton: () => null,
}));
jest.mock("@/components/careerIntelligence/CareerDisclaimer", () => () => null);
jest.mock("@/components/account/AvatarPicker", () => () => null);
jest.mock("@/components/account/NameToShowField", () => () => null);
jest.mock("@/screens/TermsScreen", () => () => null);
jest.mock("@/screens/PrivacyScreen", () => () => null);

import SettingsScreen from "./SettingsScreen";
import MySchoolScreen from "./MySchoolScreen";
import ApplicationWindowsScreen from "./careerIntelligence/ApplicationWindowsScreen";

const show = async (Screen: React.ComponentType) => {
  render(<ThemeProvider><Screen /></ThemeProvider>);
  await act(async () => { await Promise.resolve(); });
};

beforeEach(() => {
  Object.values(mockRouter).forEach((fn) => fn.mockReset());
  mockProvider = "email";
});

describe("Settings heading", () => {
  it.each(["email", "guest"])("is 'Settings' for a %s user, once, with no theme sentence", async (provider) => {
    mockProvider = provider;
    await show(SettingsScreen);
    expect(screen.getAllByRole("header").map((node) => node.props.children)).toEqual(["Settings"]);
    expect(screen.getAllByText("Settings")).toHaveLength(1);
    expect(screen.queryByText(/opt-in/i)).toBeNull();
  });

  it("does not offer controls the page does not have", async () => {
    await show(SettingsScreen);
    expect(screen.getByText(/^Change how the app looks/)).toBeTruthy();
    expect(screen.queryByText(/notification/i)).toBeNull();
  });

  it("does not promise a guest account or school settings", async () => {
    mockProvider = "guest";
    await show(SettingsScreen);
    expect(screen.queryByText(/^Change how the app looks/)).toBeNull();
    expect(screen.getByText("Guest settings")).toBeTruthy();
  });
});

describe.each([
  ["My school", MySchoolScreen, "/(tabs)/settings"],
  ["Application windows", ApplicationWindowsScreen, "/(tabs)/opportunities"],
] as [string, React.ComponentType, string][])("%s Back", (_name, Screen, parent) => {
  it("is a single labelled button that goes back through history", async () => {
    mockRouter.canGoBack.mockReturnValue(true);
    await show(Screen);
    fireEvent.press(screen.getByRole("button", { name: "Back" }));
    expect(mockRouter.back).toHaveBeenCalledTimes(1);
    expect(mockRouter.replace).not.toHaveBeenCalled();
  });

  it("goes to its parent page when there is no history", async () => {
    mockRouter.canGoBack.mockReturnValue(false);
    await show(Screen);
    fireEvent.press(screen.getByRole("button", { name: "Back" }));
    expect(mockRouter.back).not.toHaveBeenCalled();
    expect(mockRouter.replace).toHaveBeenCalledWith(parent);
  });
});
