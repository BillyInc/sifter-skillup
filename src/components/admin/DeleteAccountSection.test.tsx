import React from "react";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react-native";
import { ThemeProvider } from "@/theme";
import { clearAdminResume } from "@/lib/adminResume";
import { DeleteAccountSection } from "./DeleteAccountSection";

const mockReplace = jest.fn();
const mockDeleteAccount = jest.fn();
const mockClearDeleteAttempt = jest.fn();
jest.mock("expo-router", () => ({ useRouter: () => ({ replace: mockReplace }) }));
jest.mock("@/hooks/useAuth", () => ({
  useAuth: () => ({ user: { id: "u1" }, deleteAccount: mockDeleteAccount, clearDeleteAttempt: mockClearDeleteAttempt }),
}));
jest.mock("@/lib/adminResume", () => ({ clearAdminResume: jest.fn().mockResolvedValue(undefined) }));

const wrap = () => render(<ThemeProvider><DeleteAccountSection /></ThemeProvider>);

beforeEach(() => {
  mockReplace.mockClear();
  mockDeleteAccount.mockReset().mockResolvedValue(undefined);
  mockClearDeleteAttempt.mockClear();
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

  describe("when deletion fails", () => {
    const unhandled = jest.fn();
    beforeEach(() => {
      unhandled.mockClear();
      process.on("unhandledRejection", unhandled);
    });
    afterEach(() => {
      process.off("unhandledRejection", unhandled);
    });
    const openAndConfirm = async () => {
      wrap();
      fireEvent.press(screen.getByRole("button", { name: "Delete account" }));
      await act(async () => {
        fireEvent.press(screen.getByRole("button", { name: "Confirm delete account" }));
      });
    };

    it("stays signed in with the dialog open, shows an accurate alert and does not claim deletion", async () => {
      mockDeleteAccount.mockRejectedValueOnce(Object.assign(new Error("Server error"), { status: 500 }));
      await openAndConfirm();
      const alert = await screen.findByRole("alert");
      expect(alert.props.children).toMatch(/couldn't confirm that your account was deleted.*may already be deleted/);
      expect(screen.getByText("Delete this account?")).toBeTruthy();
      expect(mockReplace).not.toHaveBeenCalled();
      expect(clearAdminResume).not.toHaveBeenCalled();
      expect(screen.queryByText(/has been deleted|has not been deleted/i)).toBeNull();
      await act(async () => { await new Promise((r) => setTimeout(r, 0)); });
      expect(unhandled).not.toHaveBeenCalled();
    });

    it.each([["a timeout", new Error("The request took too long. Please try again.")], ["a network error", new TypeError("Failed to fetch")]])("uses the hedged copy for %s, never claiming nothing was deleted", async (_n, err) => {
      mockDeleteAccount.mockRejectedValueOnce(err);
      await openAndConfirm();
      const text = (await screen.findByRole("alert")).props.children as string;
      expect(text).toMatch(/couldn't confirm that your account was deleted/);
      expect(text).not.toMatch(/has not been deleted|not deleted/i);
      expect(mockReplace).not.toHaveBeenCalled();
    });

    it("offers Try again, which re-runs the deletion and then signs out as before", async () => {
      mockDeleteAccount.mockRejectedValueOnce(Object.assign(new Error("x"), { status: 500 }));
      await openAndConfirm();
      await screen.findByRole("alert");
      // WCAG 2.5.3: the accessible name contains the visible text.
      const retry = screen.getByRole("button", { name: /Try again/ });
      expect(screen.getByText("Try again")).toBeTruthy();
      expect(retry.props.accessibilityLabel).toContain("Try again");
      await act(async () => { fireEvent.press(retry); });
      await waitFor(() => expect(mockReplace).toHaveBeenCalledWith("/(auth)/sign-in"));
      expect(mockDeleteAccount).toHaveBeenCalledTimes(2);
      expect(clearAdminResume).toHaveBeenCalledWith("u1");
      expect(screen.queryByRole("alert")).toBeNull();
      expect(screen.queryByText("Delete this account?")).toBeNull();
    });

    it("starts a fresh attempt whenever the dialog is opened, cancelled or closed", async () => {
      wrap();
      fireEvent.press(screen.getByRole("button", { name: "Delete account" }));
      expect(mockClearDeleteAttempt).toHaveBeenCalledTimes(1);
      fireEvent.press(screen.getByRole("button", { name: "Cancel" }));
      expect(mockClearDeleteAttempt).toHaveBeenCalledTimes(2);
    });

    it("clears the error when the dialog is cancelled and reopened", async () => {
      mockDeleteAccount.mockRejectedValueOnce(Object.assign(new Error("x"), { status: 500 }));
      await openAndConfirm();
      await screen.findByRole("alert");
      fireEvent.press(screen.getByRole("button", { name: "Cancel" }));
      fireEvent.press(screen.getByRole("button", { name: "Delete account" }));
      expect(screen.queryByRole("alert")).toBeNull();
      expect(screen.queryByText("Try again")).toBeNull();
    });

    it("still ignores a double tap while the failing request is in flight", async () => {
      let reject!: (e: unknown) => void;
      mockDeleteAccount.mockImplementationOnce(() => new Promise((_, r) => { reject = r; }));
      wrap();
      fireEvent.press(screen.getByRole("button", { name: "Delete account" }));
      const confirm = screen.getByRole("button", { name: "Confirm delete account" });
      await act(async () => { fireEvent.press(confirm); fireEvent.press(confirm); });
      expect(mockDeleteAccount).toHaveBeenCalledTimes(1);
      await act(async () => { reject(Object.assign(new Error("x"), { status: 500 })); });
      await screen.findByRole("alert");
    });

    it("on a 401 (session already ended) goes to sign-in without an error", async () => {
      mockDeleteAccount.mockRejectedValueOnce(Object.assign(new Error("Unauthorized"), { status: 401 }));
      await openAndConfirm();
      await waitFor(() => expect(mockReplace).toHaveBeenCalledWith("/(auth)/sign-in"));
      expect(clearAdminResume).toHaveBeenCalledWith("u1");
      expect(screen.queryByRole("alert")).toBeNull();
      expect(screen.queryByText("Delete this account?")).toBeNull();
    });
  });
});
