/** Guest 429 cooldown on the auth screen: one button, a countdown, and an announcement. */
import React from "react";
import { render, screen, fireEvent, act, waitFor } from "@testing-library/react-native";
import { ThemeProvider } from "../src/theme";

const mockSignInGuest = jest.fn();
const mockReplace = jest.fn();

jest.mock("expo-router", () => ({
  useRouter: () => ({ replace: mockReplace, push: jest.fn(), back: jest.fn() }),
  useLocalSearchParams: () => ({}),
  useFocusEffect: () => undefined,
}));
jest.mock("../src/hooks/useAuth", () => ({
  useAuth: () => ({ signInEmail: jest.fn(), signInGuest: (...a: unknown[]) => mockSignInGuest(...a) }),
}));
jest.mock("../src/lib/provisioningData", () => ({ studentAccountApi: {} }));
jest.mock("expo-linear-gradient", () => ({ LinearGradient: ({ children }: any) => children }));

// eslint-disable-next-line @typescript-eslint/no-require-imports
const AuthScreen = require("../src/screens/AuthScreen").default;
// eslint-disable-next-line @typescript-eslint/no-require-imports
const { RateLimitedError } = require("../src/lib/rateLimit");

const renderScreen = () =>
  render(
    <ThemeProvider>
      <AuthScreen initialMode="welcome" />
    </ThemeProvider>,
  );

const guestButton = (name: RegExp | string) => screen.getByRole("button", { name });

describe("AuthScreen guest cooldown", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    jest.useFakeTimers();
  });
  afterEach(() => jest.useRealTimers());

  const throttle = async (seconds: number) => {
    mockSignInGuest.mockRejectedValueOnce(new RateLimitedError(seconds));
    await act(async () => {
      fireEvent.press(guestButton("Continue as Guest"));
    });
  };

  it("folds the retry into the single guest button, disabled with a countdown", async () => {
    renderScreen();
    await throttle(3);

    expect(screen.queryByRole("button", { name: "Continue as Guest" })).toBeNull();
    const btn = guestButton("Try again in 3s");
    expect(btn.props.accessibilityState).toMatchObject({ disabled: true });
    expect(screen.getAllByRole("button", { name: /guest|try again/i })).toHaveLength(1);
    expect(screen.getByText(/Too many people are starting guest sessions/)).toBeTruthy();

    // A press during the cooldown does not call the API.
    fireEvent.press(btn);
    expect(mockSignInGuest).toHaveBeenCalledTimes(1);
  });

  it("re-enables, clears the stale error and announces once when the wait ends", async () => {
    renderScreen();
    await throttle(2);
    expect(screen.getByTestId("guest-announcement").props.children).toBe("");

    await act(async () => {
      jest.advanceTimersByTime(1000);
    });
    expect(screen.getByTestId("guest-announcement").props.children).toBe(""); // not per-second
    expect(screen.getByRole("button", { name: "Try again in 1s" })).toBeTruthy();

    await act(async () => {
      jest.advanceTimersByTime(1000);
    });
    const btn = guestButton("Try again");
    expect(btn.props.accessibilityState).toMatchObject({ disabled: false });
    expect(screen.queryByText(/Too many people are starting guest sessions/)).toBeNull();
    expect(screen.getByTestId("guest-announcement").props.children).toBe("You can try again now.");
    expect(screen.getByTestId("guest-announcement").props.accessibilityLiveRegion).toBe("polite");
  });

  it("keeps the same button mounted while the retry is in flight", async () => {
    renderScreen();
    await throttle(1);
    await act(async () => {
      jest.advanceTimersByTime(1000);
    });
    const before = guestButton("Try again");

    let resolve!: () => void;
    mockSignInGuest.mockReturnValueOnce(new Promise<void>((r) => (resolve = r)));
    await act(async () => {
      fireEvent.press(before);
    });
    // Loading: the button is still there (disabled), not swapped out.
    const during = screen.getByRole("button", { name: "Try again" });
    expect(during.props.accessibilityState).toMatchObject({ disabled: true });
    expect(screen.getAllByRole("button", { name: /guest|try again/i })).toHaveLength(1);
    expect(screen.getByTestId("guest-announcement").props.children).toBe(""); // cleared on retry

    await act(async () => {
      resolve();
    });
    await waitFor(() => expect(mockReplace).toHaveBeenCalledWith("/(tabs)/explore"));
  });

  it("returns to a fresh cooldown if the retry is throttled again", async () => {
    renderScreen();
    await throttle(1);
    await act(async () => {
      jest.advanceTimersByTime(1000);
    });
    mockSignInGuest.mockRejectedValueOnce(new RateLimitedError(5));
    await act(async () => {
      fireEvent.press(guestButton("Try again"));
    });
    expect(guestButton("Try again in 5s").props.accessibilityState).toMatchObject({ disabled: true });
  });
});
