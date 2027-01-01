/** Logging in leaves routing to the page's host, which knows the account type; guests are told what happens. */
import { act, fireEvent, render, screen } from "@testing-library/react-native";
import React from "react";
import { GUEST_SIGN_IN_NOTE } from "../src/lib/authMessages";
import { SIGN_IN_NOTICE_TEXT, clearSignInNotice, setSignInNotice } from "../src/lib/signInNotice";
import { ThemeProvider } from "../src/theme";

const mockReplace = jest.fn();
const mockSignIn = jest.fn();
const mockClaim = jest.fn();
let mockUser: Record<string, unknown> | null = null;
jest.mock("expo-router", () => ({
  useRouter: () => ({ replace: mockReplace, push: jest.fn(), back: jest.fn() }),
  useLocalSearchParams: () => ({}),
  useFocusEffect: () => undefined,
}));
jest.mock("../src/hooks/useAuth", () => ({
  useAuth: () => ({ user: mockUser, signInEmail: (...a: unknown[]) => mockSignIn(...a), signInGuest: jest.fn() }),
}));
jest.mock("../src/lib/provisioningData", () => ({ studentAccountApi: { claim: (...a: unknown[]) => mockClaim(...a) } }));
jest.mock("expo-linear-gradient", () => ({ LinearGradient: () => null }));

// eslint-disable-next-line @typescript-eslint/no-require-imports
const AuthScreen = require("../src/screens/AuthScreen").default;
const show = (props = {}) => render(<ThemeProvider><AuthScreen {...props} /></ThemeProvider>);
const logIn = async () => {
  fireEvent.changeText(screen.getByPlaceholderText("you@example.com"), "a@example.test");
  fireEvent.changeText(screen.getByPlaceholderText("Password"), "not-a-real-one");
  await act(async () => { fireEvent.press(screen.getByRole("button", { name: "Log in" })); });
};

beforeEach(() => {
  mockUser = null;
  mockReplace.mockClear();
  mockSignIn.mockReset().mockResolvedValue(undefined);
  mockClaim.mockReset();
});

it("does not send everyone to the student Home after login", async () => {
  show();
  await logIn();
  expect(mockSignIn).toHaveBeenCalledWith("a@example.test", "not-a-real-one");
  expect(mockReplace).not.toHaveBeenCalled();
});

it("still opens My school when a student claim code fails", async () => {
  mockClaim.mockRejectedValue(new Error("no"));
  show();
  expect(screen.queryByPlaceholderText("SCHOOL-SS1-XXXXXXXX")).toBeNull();
  fireEvent.press(screen.getByText("My school gave me a code"));
  fireEvent.changeText(screen.getByPlaceholderText("SCHOOL-SS1-XXXXXXXX"), "stub-1");
  await logIn();
  expect(mockReplace.mock.calls).toEqual([["/(tabs)/settings/my-school?claim=STUB-1"]]);
});

it("tells a guest, and only a guest, that nothing from guest browsing is added", () => {
  const view = show();
  expect(screen.queryByText(GUEST_SIGN_IN_NOTE)).toBeNull();
  view.unmount();
  mockUser = { id: "g1", auth_provider: "guest" };
  show();
  expect(screen.getByText(GUEST_SIGN_IN_NOTE)).toBeTruthy();
});

it("keeps the notice for the login form when the welcome page opens first", () => {
  jest.useFakeTimers();
  setSignInNotice("session-ended-removed");
  const view = show({ initialMode: "welcome" });
  expect(screen.queryByText(SIGN_IN_NOTICE_TEXT["session-ended-removed"])).toBeNull();
  act(() => { jest.advanceTimersByTime(5000); });
  view.unmount();
  show();
  expect(screen.getByText(SIGN_IN_NOTICE_TEXT["session-ended-removed"])).toBeTruthy();
  clearSignInNotice();
  jest.useRealTimers();
});

it("promises only what an account keeps", () => {
  show();
  expect(screen.getByText("Log in to see what is saved to your account.")).toBeTruthy();
  expect(screen.queryByText(/\bmaps?\b|learning progress/i)).toBeNull();
});
