/**
 * Settings is shared by students and administrators. Administrators open it from
 * their workspace menu, so its Back returns there and not to a student profile.
 */
import React from "react";
import { act, fireEvent, render, screen } from "@testing-library/react-native";
import { ThemeProvider } from "@/theme";

const mockRouter = { push: jest.fn(), replace: jest.fn() };
jest.mock("expo-router", () => ({ useRouter: () => mockRouter }));
let mockUser: Record<string, unknown>;
jest.mock("@/hooks/useAuth", () => ({
  useAuth: () => ({ user: mockUser, signOut: jest.fn(), deleteAccount: jest.fn(), clearDeleteAttempt: jest.fn(), refreshUser: jest.fn() }),
}));
jest.mock("@/lib/api", () => ({ API: { getAdminMfa: jest.fn().mockResolvedValue({ status: "recommended" }) } }));
const mockProfile = jest.fn();
jest.mock("@/lib/educatorProfile", () => ({ getEducatorProfile: (id: string) => mockProfile(id) }));
const mockResume = jest.fn();
jest.mock("@/lib/adminResume", () => ({ getAdminResume: (id: string) => mockResume(id) }));
jest.mock("@/components/account/AvatarPicker", () => () => null);
jest.mock("@/components/account/NameToShowField", () => () => null);
jest.mock("@/screens/TermsScreen", () => () => null);
jest.mock("@/screens/PrivacyScreen", () => () => null);

/* eslint-disable import/first */
import SettingsScreen from "./SettingsScreen";
/* eslint-enable import/first */

const pressBack = async (label: string) => {
  render(<ThemeProvider><SettingsScreen /></ThemeProvider>);
  await act(async () => undefined);
  fireEvent.press(screen.getByLabelText(label));
};

beforeEach(() => {
  jest.clearAllMocks();
  mockProfile.mockResolvedValue({ organizationType: "university" });
  mockResume.mockResolvedValue(null);
});

it.each([
  ["institution_admin", {}], ["educator", {}], ["student", { is_internal_staff: true }],
])("a person with a workspace (%s) goes back to it", async (account_type, extra) => {
  mockUser = { id: "u1", auth_provider: "email", account_type, ...extra };
  await pressBack("Back to my workspace");
  expect(screen.getByText("‹ Back to my workspace")).toBeTruthy();
  expect(screen.queryByText("‹ Back to Profile")).toBeNull();
  // The page is named as the menu row that opens it.
  expect(screen.getByText("Account settings")).toBeTruthy();
  expect(mockRouter.replace).toHaveBeenCalledWith("/(admin)/dashboard");
});

it("returns to the workspace page they were on", async () => {
  mockUser = { id: "u1", auth_provider: "email", account_type: "institution_admin" };
  mockResume.mockResolvedValue({ href: "/(admin)/analytics" });
  await pressBack("Back to my workspace");
  expect(mockRouter.replace).toHaveBeenCalledWith("/(admin)/analytics");
});

it("Back waits until the workspace page they were on is known", async () => {
  mockUser = { id: "u1", auth_provider: "email", account_type: "institution_admin" };
  let known: (v: unknown) => void = () => undefined;
  mockResume.mockReturnValue(new Promise((r) => { known = r; }));
  await pressBack("Back to my workspace");
  expect(mockRouter.replace).not.toHaveBeenCalled();
  await act(async () => { known({ href: "/(admin)/students" }); });
  fireEvent.press(screen.getByLabelText("Back to my workspace"));
  expect(mockRouter.replace).toHaveBeenCalledWith("/(admin)/students");
});

it("a student still goes back to their profile", async () => {
  mockUser = { id: "u1", auth_provider: "email", account_type: "student" };
  await pressBack("Back to profile");
  expect(screen.getByText("‹ Back to Profile")).toBeTruthy();
  expect(mockRouter.replace).toHaveBeenCalledWith("/(tabs)/profile");
  expect(mockProfile).not.toHaveBeenCalled();
});
