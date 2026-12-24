import React from "react";
import { act, render, screen } from "@testing-library/react-native";
import { ThemeProvider } from "@/theme";
import { AccountLoading, SLOW_ACCOUNT_MS } from "./AccountLoading";

beforeEach(() => jest.useFakeTimers());
afterEach(() => jest.useRealTimers());

it("shows the app's name and that it is loading, and later what to do", () => {
  render(<ThemeProvider><AccountLoading /></ThemeProvider>);
  expect(screen.getByText("Sifter LevelUp")).toBeTruthy();
  expect(screen.getByText("Loading your account…")).toBeTruthy();
  act(() => { jest.advanceTimersByTime(SLOW_ACCOUNT_MS - 1); });
  expect(screen.queryByText(/longer than usual/)).toBeNull();
  act(() => { jest.advanceTimersByTime(1); });
  expect(screen.getByText(/longer than usual/)).toBeTruthy();
  expect(screen.queryByText("Loading your account…")).toBeNull();
});
