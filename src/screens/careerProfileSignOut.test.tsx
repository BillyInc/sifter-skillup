/**
 * CareerProfileScreen offers sign-out only (account deletion lives on Settings and Profile),
 * lets a guest end the guest session, and does not ask a finished user to start onboarding.
 */
import React from "react";
import { act, fireEvent, render, screen } from "@testing-library/react-native";
import { ThemeProvider } from "@/theme";

const mockReplace = jest.fn();
const mockSignOut = jest.fn();
jest.mock("expo-router", () => ({
  useRouter: () => ({ replace: mockReplace, push: jest.fn(), back: jest.fn(), canGoBack: () => false }),
  useFocusEffect: (effect: () => void) => jest.requireActual("react").useEffect(effect, [effect]),
  Link: ({ children }: { children: React.ReactNode }) => children,
}));
const account = { id: "u1", email: "a@b.c", auth_provider: "email", account_type: "student", username: "a", onboarding_completed: true };
let mockUser: Record<string, unknown> = account;
jest.mock("@/hooks/useAuth", () => ({
  useAuth: () => ({
    user: mockUser,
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
import { getStartingPoint } from "@/lib/startingPoint";

beforeEach(() => { mockUser = account; mockReplace.mockClear(); mockSignOut.mockReset().mockResolvedValue(undefined); });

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

const show = () => render(<ThemeProvider><CareerProfileScreen /></ThemeProvider>);
const flush = () => act(async () => { await Promise.resolve(); });

it("says it is loading, not \"Start onboarding\", until the starting point is read", async () => {
  let finish: (value: unknown) => void = () => undefined;
  (getStartingPoint as jest.Mock).mockReturnValueOnce(new Promise((resolve) => { finish = resolve; }));
  show();
  await flush();
  expect(screen.getByText("Loading your starting point\u2026")).toBeTruthy();
  expect(screen.queryByText("Start onboarding")).toBeNull();
  await act(async () => { finish({ userType: "graduate" }); });
  expect(screen.getByText("Update your starting point")).toBeTruthy();
  expect(screen.queryByText("Loading your starting point\u2026")).toBeNull();
});

it("does not ask a finished user to start again when nothing could be read", async () => {
  (getStartingPoint as jest.Mock).mockRejectedValueOnce(new Error("offline"));
  show();
  await flush();
  expect(screen.getByText("Set your starting point")).toBeTruthy();
  expect(screen.queryByText("Start onboarding")).toBeNull();
});

it("still offers onboarding to someone who has not finished it", async () => {
  mockUser = { ...account, onboarding_completed: false };
  show();
  await flush();
  expect(screen.getByText("Start onboarding")).toBeTruthy();
});

it("lets a guest end the guest session", async () => {
  mockUser = { id: "g1", auth_provider: "guest", onboarding_completed: true };
  show();
  await act(async () => { fireEvent.press(screen.getByText("End guest session")); });
  expect(mockSignOut).toHaveBeenCalledTimes(1);
  expect(mockReplace).toHaveBeenCalledWith("/(auth)/sign-in");
});
