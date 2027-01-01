/** Guest 429 cooldown on the auth screen: one button, a countdown, and an announcement. */
import React from "react";
import { AccessibilityInfo, Platform } from "react-native";
import { render, screen, fireEvent, act, waitFor } from "@testing-library/react-native";
import { ThemeProvider } from "../src/theme";

const mockSignInGuest = jest.fn();
const mockReplace = jest.fn();
const mockFocusGuest = jest.fn();

// Expose a focus() on the guest button's ref so focus restoration is observable.
jest.mock("../src/components/ui", () => {
  const actual = jest.requireActual("../src/components/ui");
  return {
    ...actual,
    SifterButton: (props: any) => {
      if (props.buttonRef) props.buttonRef.current = { focus: mockFocusGuest };
      return actual.SifterButton({ ...props, buttonRef: undefined });
    },
  };
});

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

  // Each tick's timer is scheduled by an effect, so advance one second per act.
  const advance = async (seconds: number) => {
    for (let i = 0; i < seconds; i++) {
      await act(async () => {
        jest.advanceTimersByTime(1000);
      });
    }
  };

  const throttle = async (seconds: number) => {
    mockSignInGuest.mockRejectedValueOnce(new RateLimitedError(seconds));
    await act(async () => {
      fireEvent.press(guestButton("Search"));
    });
  };

  it("has one page heading", () => {
    renderScreen();
    expect(screen.getAllByRole("header").filter((node) => node.props["aria-level"] !== 2)).toHaveLength(1);
  });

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
    // The stale text is replaced (not left, not silently dropped) by one neutral line.
    expect(screen.queryByText(/Too many people are starting guest sessions/)).toBeNull();
    // Visible note (the live region is a second, screen-reader-only node).
    expect(screen.getAllByText("You can try again now.")).toHaveLength(2);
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

  describe("iOS VoiceOver announcements", () => {
    const original = Platform.OS;
    let announce: jest.SpyInstance;
    beforeEach(() => {
      (Platform as any).OS = "ios";
      announce = jest.spyOn(AccessibilityInfo, "announceForAccessibility").mockImplementation(() => undefined);
    });
    afterEach(() => {
      (Platform as any).OS = original;
      announce.mockRestore();
    });

    it("announces the throttle at the start and the release at the end, never per tick", async () => {
      renderScreen();
      await throttle(3);
      expect(announce).toHaveBeenCalledTimes(1);
      expect(announce).toHaveBeenLastCalledWith(expect.stringMatching(/Too many people are starting guest sessions/));
      await advance(2);
      expect(announce).toHaveBeenCalledTimes(1);
      await advance(1);
      expect(announce).toHaveBeenCalledTimes(2);
      expect(announce).toHaveBeenLastCalledWith("You can try again now.");
    });
  });

  it("does not use announceForAccessibility on Android, where the live region speaks", async () => {
    const original = Platform.OS;
    (Platform as any).OS = "android";
    const announce = jest.spyOn(AccessibilityInfo, "announceForAccessibility").mockImplementation(() => undefined);
    try {
      renderScreen();
      await throttle(1);
      await act(async () => {
        jest.advanceTimersByTime(1000);
      });
      expect(announce).not.toHaveBeenCalled();
      expect(screen.getByTestId("guest-announcement").props.accessibilityLiveRegion).toBe("polite");
    } finally {
      (Platform as any).OS = original;
      announce.mockRestore();
    }
  });

  it("clears the ready note on the next guest attempt", async () => {
    renderScreen();
    await throttle(1);
    await act(async () => {
      jest.advanceTimersByTime(1000);
    });
    expect(screen.getAllByText("You can try again now.").length).toBeGreaterThan(0);
    mockSignInGuest.mockReturnValueOnce(new Promise(() => undefined));
    await act(async () => {
      fireEvent.press(guestButton("Try again"));
    });
    expect(screen.queryByText("You can try again now.")).toBeNull();
    expect(screen.getByTestId("guest-announcement").props.children).toBe("");
  });

  describe("leaving the welcome screen during a cooldown", () => {
    const original = Platform.OS;
    let announce: jest.SpyInstance;
    beforeEach(() => {
      (Platform as any).OS = "ios";
      announce = jest.spyOn(AccessibilityInfo, "announceForAccessibility").mockImplementation(() => undefined);
    });
    afterEach(() => {
      (Platform as any).OS = original;
      announce.mockRestore();
    });

    it("expiry while in login mode does not announce or wipe the login error", async () => {
      renderScreen();
      await throttle(2);
      expect(announce).toHaveBeenCalledTimes(1); // the throttle, announced once
      await act(async () => {
        fireEvent.press(guestButton("Log in"));
      });
      await act(async () => {
        fireEvent.press(guestButton("Log in")); // empty email: a login error
      });
      expect(screen.getByText("Enter your email address.")).toBeTruthy();

      await advance(2); // the guest cooldown runs out while on the login form
      expect(screen.getByText("Enter your email address.")).toBeTruthy();
      expect(announce).toHaveBeenCalledTimes(1);
      expect(announce).not.toHaveBeenCalledWith("You can try again now.");
      expect(screen.queryByText("You can try again now.")).toBeNull();
      expect(mockFocusGuest).not.toHaveBeenCalled();
    });

    it("a login attempt after expiry leaves no ready note behind", async () => {
      renderScreen();
      await throttle(1);
      await advance(1);
      expect(screen.getAllByText("You can try again now.").length).toBeGreaterThan(0);
      await act(async () => {
        fireEvent.press(guestButton("Log in"));
      });
      await act(async () => {
        fireEvent.press(guestButton("Log in"));
      });
      expect(screen.queryByText("You can try again now.")).toBeNull();
      expect(screen.getByText("Enter your email address.")).toBeTruthy();
    });
  });

  describe("web focus restoration", () => {
    const original = Platform.OS;
    const g = globalThis as any;
    afterEach(() => {
      (Platform as any).OS = original;
      delete g.document;
    });

    it("focuses the guest button at expiry when focus was on the body", async () => {
      (Platform as any).OS = "web";
      const body = {};
      g.document = { body, activeElement: body };
      renderScreen();
      await throttle(1);
      expect(mockFocusGuest).not.toHaveBeenCalled();
      await advance(1);
      expect(mockFocusGuest).toHaveBeenCalledTimes(1);
    });

    it("leaves focus alone when the user moved it elsewhere", async () => {
      (Platform as any).OS = "web";
      g.document = { body: {}, activeElement: {} };
      renderScreen();
      await throttle(1);
      await advance(1);
      expect(mockFocusGuest).not.toHaveBeenCalled();
    });

    it("never touches focus on native", async () => {
      renderScreen();
      await throttle(1);
      await advance(1);
      expect(mockFocusGuest).not.toHaveBeenCalled();
    });
  });
});
