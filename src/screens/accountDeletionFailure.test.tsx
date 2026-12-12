/**
 * Account deletion from Settings and Profile (CareerProfileScreen carries the same
 * handler but has no control that opens its delete dialog today): a failed
 * DELETE /api/users/me must leave the user signed in with the dialog open and
 * an accurate alert (retry available), never navigate to sign-in, and never
 * raise an uncaught rejection. A 401 means the session is already gone, so the
 * screen goes to sign-in. Success is unchanged.
 */
import React from "react";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react-native";
import { ThemeProvider } from "@/theme";

const mockReplace = jest.fn();
const mockDeleteAccount = jest.fn();
const mockSignOut = jest.fn();
const mockClearDeleteAttempt = jest.fn();
jest.mock("expo-router", () => ({
  useRouter: () => ({ replace: mockReplace, push: jest.fn(), back: jest.fn(), canGoBack: () => false }),
  useFocusEffect: () => undefined,
  Link: ({ children }: { children: React.ReactNode }) => children,
}));
jest.mock("@/hooks/useAuth", () => ({
  useAuth: () => ({
    user: { id: "u1", email: "a@b.c", auth_provider: "email", account_type: "student", username: "a" },
    signOut: mockSignOut,
    deleteAccount: mockDeleteAccount,
    clearDeleteAttempt: mockClearDeleteAttempt,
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

import SettingsScreen from "./SettingsScreen";
import ProfileScreen from "./ProfileScreen";

const SCREENS: [string, React.ComponentType][] = [
  ["SettingsScreen", SettingsScreen],
  ["ProfileScreen", ProfileScreen],
];

const unhandled = jest.fn();
beforeEach(() => {
  mockReplace.mockClear();
  mockClearDeleteAttempt.mockClear();
  mockSignOut.mockReset().mockResolvedValue(undefined);
  mockDeleteAccount.mockReset().mockResolvedValue(undefined);
  unhandled.mockClear();
  process.on("unhandledRejection", unhandled);
});
afterEach(() => {
  process.off("unhandledRejection", unhandled);
});

describe.each(SCREENS)("%s delete account", (_name, Screen) => {
  const open = async () => {
    render(<ThemeProvider><Screen /></ThemeProvider>);
    await act(async () => { await Promise.resolve(); });
    // The page button; the dialog's confirm button has the same label and appears after.
    fireEvent.press(screen.getAllByText("Delete account")[0]);
    await screen.findByText(/Delete your account\?/);
  };
  const confirm = async () => {
    const buttons = screen.getAllByText(/^(Delete account|Try again)$/);
    await act(async () => { fireEvent.press(buttons[buttons.length - 1]); });
  };

  it("failure: stays signed in, dialog open, alert shown, no navigation, no uncaught rejection", async () => {
    mockDeleteAccount.mockRejectedValueOnce(Object.assign(new Error("Server error"), { status: 500 }));
    await open();
    await confirm();
    const alert = await screen.findByRole("alert");
    expect(alert.props.children).toMatch(/couldn't confirm that your account was deleted.*may already be deleted/);
    expect(screen.getByText(/Delete your account\?/)).toBeTruthy();
    expect(mockReplace).not.toHaveBeenCalled();
    expect(screen.queryByText(/has been deleted|has not been deleted/i)).toBeNull();
    await act(async () => { await new Promise((r) => setTimeout(r, 0)); });
    expect(unhandled).not.toHaveBeenCalled();
  });

  it("failure then retry: Try again re-runs the deletion and then goes to sign-in", async () => {
    mockDeleteAccount.mockRejectedValueOnce(new TypeError("Failed to fetch"));
    await open();
    await confirm();
    expect((await screen.findByRole("alert")).props.children).toMatch(/couldn't confirm that your account was deleted/);
    expect(screen.getByText("Try again")).toBeTruthy();
    await confirm();
    await waitFor(() => expect(mockReplace).toHaveBeenCalledWith("/(auth)/sign-in"));
    expect(mockDeleteAccount).toHaveBeenCalledTimes(2);
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("failure does not forget the attempt, but cancelling the dialog does", async () => {
    mockDeleteAccount.mockRejectedValueOnce(Object.assign(new Error("x"), { status: 500 }));
    await open();
    mockClearDeleteAttempt.mockClear();
    await confirm();
    await screen.findByRole("alert");
    expect(mockClearDeleteAttempt).not.toHaveBeenCalled();
    fireEvent.press(screen.getByText("Cancel"));
    expect(mockClearDeleteAttempt).toHaveBeenCalled();
  });

  it("failure then cancel and reopen: the stale error is gone", async () => {
    mockDeleteAccount.mockRejectedValueOnce(Object.assign(new Error("x"), { status: 503 }));
    await open();
    await confirm();
    await screen.findByRole("alert");
    fireEvent.press(screen.getByText("Cancel"));
    fireEvent.press(screen.getAllByText("Delete account")[0]);
    await screen.findByText(/Delete your account\?/);
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("401: the session is already ended, so it goes to sign-in without an error", async () => {
    mockDeleteAccount.mockRejectedValueOnce(Object.assign(new Error("Unauthorized"), { status: 401 }));
    await open();
    await confirm();
    await waitFor(() => expect(mockReplace).toHaveBeenCalledWith("/(auth)/sign-in"));
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("success: unchanged, one delete then sign-in", async () => {
    await open();
    await confirm();
    await waitFor(() => expect(mockReplace).toHaveBeenCalledWith("/(auth)/sign-in"));
    expect(mockDeleteAccount).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole("alert")).toBeNull();
  });
});
