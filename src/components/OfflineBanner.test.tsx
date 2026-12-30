/** The offline bar pushes the page down instead of covering the buttons at its top. */
import React from "react";
import { StyleSheet } from "react-native";
import { act, render, screen } from "@testing-library/react-native";

let mockTell: (state: { isConnected: boolean | null; isInternetReachable?: boolean | null }) => void;
jest.mock("@react-native-community/netinfo", () => ({ __esModule: true, default: { addEventListener: (listener: typeof mockTell) => { mockTell = listener; return () => undefined; } } }));
jest.mock("react-native-safe-area-context", () => ({ useSafeAreaInsets: () => ({ top: 40, bottom: 0, left: 0, right: 0 }) }));

import { OfflineBanner } from "./OfflineBanner";

it("takes its own room while offline, below a notch, and goes when online", () => {
  render(<OfflineBanner />);
  act(() => mockTell({ isConnected: false }));
  expect(screen.getByText("No internet connection")).toBeTruthy();
  const bar = StyleSheet.flatten((screen.toJSON() as any).props.style);
  expect(bar.position ?? "relative").toBe("relative");
  expect(bar.paddingTop).toBe(48);
  act(() => mockTell({ isConnected: true, isInternetReachable: true }));
  expect(screen.queryByText("No internet connection")).toBeNull();
});
