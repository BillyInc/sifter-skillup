/**
 * CareerProfileScreen offers sign-out only (account deletion lives on Settings and Profile).
 */
import React from "react";
import { act, fireEvent, render, screen } from "@testing-library/react-native";
import { ThemeProvider } from "@/theme";

const mockReplace = jest.fn();
const mockSignOut = jest.fn();
jest.mock("expo-router", () => ({
  useRouter: () => ({ replace: mockReplace, push: jest.fn(), back: jest.fn(), canGoBack: () => false }),
  useFocusEffect: () => undefined,
  Link: ({ children }: { children: React.ReactNode }) => children,
}));
jest.mock("@/hooks/useAuth", () => ({
  useAuth: () => ({
    user: { id: "u1", email: "a@b.c", auth_provider: "email", account_type: "student", username: "a" },
    signOut: mockSignOut,
    refreshUser: jest.fn(),
  }),
}));
jest.mock("@/lib/api", () => ({ API: { getAdminMfa: jest.fn().mockResolvedValue({ status: "recommended" }) } }));
jest.mock("@/lib/startingPoint", () => ({ getStartingPoint: jest.fn().mockResolvedValue(null) }));
jest.mock("@/lib/educatorProfile", () => ({ getEducatorProfile: jest.fn().mockResolvedValue(null) }));
jest.mock("@/lib/careerData", () => ({
  careerData: {
    getSavedItems: jest.fn().mockResolvedValue({ status: "ready", data: [] }),
    getAllNotes: jest.fn().mockResolvedValue({ status: "ready", data: [] }),
  },
}));
jest.mock("@/components/account/AvatarPicker", () => () => null);
jest.mock("@/components/account/NameToShowField", () => () => null);
jest.mock("@/screens/TermsScreen", () => () => null);
jest.mock("@/screens/PrivacyScreen", () => () => null);

import CareerProfileScreen from "./CareerProfileScreen";

beforeEach(() => { mockReplace.mockClear(); mockSignOut.mockReset().mockResolvedValue(undefined); });

it("signs out through the dialog and goes to sign-in, with no delete option", async () => {
  render(<ThemeProvider><CareerProfileScreen /></ThemeProvider>);
  await act(async () => { await Promise.resolve(); });
  expect(screen.queryByText(/Delete/)).toBeNull();
  fireEvent.press(screen.getAllByText("Sign out")[0]);
  await screen.findByText("Sign out?");
  const buttons = screen.getAllByText("Sign out");
  await act(async () => { fireEvent.press(buttons[buttons.length - 1]); });
  expect(mockSignOut).toHaveBeenCalledTimes(1);
  expect(mockReplace).toHaveBeenCalledWith("/(auth)/sign-in");
});
