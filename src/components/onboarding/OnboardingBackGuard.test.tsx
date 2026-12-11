/**
 * Hardware back. Only Android has a hardware back button: iOS has none, and
 * react-native-web's BackHandler logs "not supported on web" when a listener is
 * added, so the guard must not register one there. Where it is registered, a
 * press opens the leave dialog instead of leaving the screen.
 */
import React from "react";
import { BackHandler, Platform } from "react-native";
import { act, fireEvent, render } from "@testing-library/react-native";

jest.mock("@react-navigation/native", () => ({
  useNavigation: () => ({ addListener: () => () => undefined, dispatch: jest.fn() }),
}));
let mockUser: { id: string; auth_provider: string } | null = { id: "u1", auth_provider: "email" };
jest.mock("@/hooks/useAuth", () => ({
  useAuth: () => ({ user: mockUser, signOut: jest.fn(), deleteAccount: jest.fn() }),
}));

import { OnboardingBackGuard } from "./OnboardingBackGuard";

function withPlatform(os: "android" | "ios", run: () => void) {
  const restore = jest.replaceProperty(Platform, "OS", os);
  try {
    run();
  } finally {
    restore.restore();
  }
}

describe("OnboardingBackGuard hardware back", () => {
  let add: jest.SpyInstance;
  beforeEach(() => {
    mockUser = { id: "u1", auth_provider: "email" };
    add = jest.spyOn(BackHandler, "addEventListener");
  });
  afterEach(() => add.mockRestore());

  it("registers no BackHandler listener on iOS (the web case is in the DOM suite)", () => {
    withPlatform("ios", () => {
      render(<OnboardingBackGuard />);
    });
    expect(add).not.toHaveBeenCalled();
  });

  it("on Android consumes the press and opens the leave dialog; removes the listener on unmount", () => {
    const remove = jest.fn();
    let press: (() => boolean | null | undefined) | undefined;
    add.mockImplementation((_event: string, cb: () => boolean) => {
      press = cb;
      return { remove };
    });
    let view!: ReturnType<typeof render>;
    withPlatform("android", () => {
      view = render(<OnboardingBackGuard />);
    });
    expect(add).toHaveBeenCalledWith("hardwareBackPress", expect.any(Function));
    expect(view.queryByText("Leave onboarding?")).toBeNull();

    let consumed: boolean | null | undefined;
    act(() => {
      consumed = press!();
    });
    expect(consumed).toBe(true); // the default back action does not run
    expect(view.getByText("Leave onboarding?")).toBeTruthy();

    fireEvent.press(view.getByText("Continue onboarding"));
    expect(view.queryByText("Leave onboarding?")).toBeNull();

    view.unmount();
    expect(remove).toHaveBeenCalledTimes(1);
  });

  it("does nothing for a guest", () => {
    mockUser = { id: "g1", auth_provider: "guest" };
    withPlatform("android", () => {
      render(<OnboardingBackGuard />);
    });
    expect(add).not.toHaveBeenCalled();
  });
});
