import React from "react";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react-native";
import { ThemeProvider } from "@/theme";
import { clearAdminResume } from "@/lib/adminResume";
import { DeleteAccountSection } from "./DeleteAccountSection";

const mockReplace = jest.fn();
const mockDeleteAccount = jest.fn();
jest.mock("expo-router", () => ({ useRouter: () => ({ replace: mockReplace }) }));
jest.mock("@/hooks/useAuth", () => ({
  useAuth: () => ({ user: { id: "u1" }, deleteAccount: mockDeleteAccount }),
}));
jest.mock("@/lib/adminResume", () => ({ clearAdminResume: jest.fn().mockResolvedValue(undefined) }));

const wrap = () => render(<ThemeProvider><DeleteAccountSection /></ThemeProvider>);

beforeEach(() => {
  mockReplace.mockClear();
  mockDeleteAccount.mockReset().mockResolvedValue(undefined);
  (clearAdminResume as jest.Mock).mockClear();
});

describe("DeleteAccountSection", () => {
  it("does nothing until the confirmation is accepted", () => {
    wrap();
    expect(screen.getByText("Your account")).toBeTruthy();
    fireEvent.press(screen.getByRole("button", { name: "Delete account" }));
    expect(screen.getByText("Delete this account?")).toBeTruthy();
    expect(screen.getByText(/24-hour recovery cooldown starts immediately/)).toBeTruthy();
    expect(mockDeleteAccount).not.toHaveBeenCalled();
    fireEvent.press(screen.getByRole("button", { name: "Cancel" }));
    expect(mockDeleteAccount).not.toHaveBeenCalled();
    expect(screen.queryByText("Delete this account?")).toBeNull();
  });

  it("deletes once, clears the device resume entry and returns to sign-in", async () => {
    wrap();
    fireEvent.press(screen.getByRole("button", { name: "Delete account" }));
    const confirm = screen.getByRole("button", { name: "Confirm delete account" });
    // Two taps before React re-renders the disabled state: only one may delete.
    await act(async () => {
      fireEvent.press(confirm);
      fireEvent.press(confirm);
    });
    await waitFor(() => expect(mockReplace).toHaveBeenCalledWith("/(auth)/sign-in"));
    expect(mockDeleteAccount).toHaveBeenCalledTimes(1);
    expect(clearAdminResume).toHaveBeenCalledWith("u1");
  });
});
