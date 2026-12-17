const mockStore = new Map<string, string>();
jest.mock("@react-native-async-storage/async-storage", () => ({
  __esModule: true,
  default: {
    getItem: async (k: string) => (mockStore.has(k) ? mockStore.get(k)! : null),
    setItem: async (k: string, v: string) => void mockStore.set(k, v),
    removeItem: async (k: string) => void mockStore.delete(k),
  },
}));
import React from "react";
import { act, render, screen } from "@testing-library/react-native";
import { JS_DEVICE_ONLY_NOTE, JsDeviceOnlyNote } from "./JsDeviceOnlyNote";
import { encodePendingJsMarker, notifyPendingJsChange, pendingKey } from "@/lib/juniorSecondary";

jest.mock("@/theme", () => ({
  FontSize: { xs: 12 },
  useTheme: () => ({ colors: { textRole: { muted: "#666" } } }),
}));

beforeEach(() => mockStore.clear());

it("shows the note after a failed save and hides it once a retry clears the marker, without remounting", async () => {
  render(<JsDeviceOnlyNote userId="u1" />);
  await act(async () => {});
  expect(screen.queryByText(JS_DEVICE_ONLY_NOTE)).toBeNull();
  mockStore.set(pendingKey("u1"), encodePendingJsMarker("js2"));
  await act(async () => { notifyPendingJsChange("u1"); });
  expect(screen.getByText(JS_DEVICE_ONLY_NOTE)).toBeTruthy();
  mockStore.delete(pendingKey("u1"));
  await act(async () => { notifyPendingJsChange("u1"); });
  expect(screen.queryByText(JS_DEVICE_ONLY_NOTE)).toBeNull();
});

it("ignores a change for another user", async () => {
  mockStore.set(pendingKey("u1"), encodePendingJsMarker("js2"));
  render(<JsDeviceOnlyNote userId="u1" />);
  await act(async () => {});
  mockStore.delete(pendingKey("u1"));
  await act(async () => { notifyPendingJsChange("u2"); });
  expect(screen.getByText(JS_DEVICE_ONLY_NOTE)).toBeTruthy();
});
