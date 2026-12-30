/** The real toast with real save buttons: the message on screen always matches the last action. */
import React from "react";
import { act, fireEvent, render, screen } from "@testing-library/react-native";
import { ThemeProvider } from "@/theme";

jest.mock("@/hooks/useAuth", () => ({ useAuth: () => ({ user: { id: "u1", auth_provider: "email" } }) }));
jest.mock("@react-native-community/netinfo", () => ({
  __esModule: true,
  default: { addEventListener: jest.fn(() => () => undefined), fetch: jest.fn() },
}));
const mockSave = jest.fn();
const mockRemove = jest.fn();
jest.mock("../../lib/careerData", () => ({
  careerData: {
    getSavedItems: async () => ({ status: "real", data: [] }),
    saveItem: (...a: unknown[]) => mockSave(...a),
    removeSavedItem: (...a: unknown[]) => mockRemove(...a),
  },
}));

import { showToast, ToastProvider } from "./Toast";
import { SaveButton } from "./SaveButton";

const SAVED = "Saved to My World.";
const REMOVED = "Removed from My World.";
const FAILED = "Couldn't save that. Try again.";
const wait = async (ms: number) => { await act(async () => { jest.advanceTimersByTime(ms); }); };
const press = async (name: string) => {
  await act(async () => { fireEvent.press(screen.getByRole("button", { name })); });
  await wait(0);
};
const shown = () => [SAVED, REMOVED, FAILED, "Other news"].filter((message) => screen.queryByText(message));

beforeEach(async () => {
  jest.useFakeTimers();
  mockSave.mockResolvedValue({ status: "real", data: { id: "s1" } });
  mockRemove.mockResolvedValue({ status: "real", data: null });
  render(
    <ThemeProvider><ToastProvider>
      <SaveButton entityType="programme" entityId="p-1" label="Sociology" compact />
      <SaveButton entityType="programme" entityId="p-2" label="Law" compact />
    </ToastProvider></ThemeProvider>,
  );
  await wait(0);
});
afterEach(() => jest.useRealTimers());

it("save, remove, save: ends with the save, and nothing older follows it", async () => {
  await press("Sociology, save");
  expect(shown()).toEqual([SAVED]);
  await wait(700);
  await press("Sociology, saved");
  expect(shown()).toEqual([REMOVED]);
  await wait(700);
  await press("Sociology, save");
  expect(shown()).toEqual([SAVED]);
  await wait(2900);
  expect(shown()).toEqual([SAVED]);
  for (let waited = 0; waited < 4000; waited += 200) {
    await wait(200);
    expect(shown()).not.toContain(REMOVED);
  }
  expect(shown()).toEqual([]);
});

it("save, then a quick remove: the first message goes when the button is pressed", async () => {
  await press("Sociology, save");
  let answer!: (value: unknown) => void;
  mockRemove.mockReturnValue(new Promise((resolve) => { answer = resolve; }));
  await press("Sociology, saved");
  await wait(250);
  expect(shown()).toEqual([]); // Not known yet, so nothing is claimed.
  await act(async () => { answer({ status: "real", data: null }); });
  await wait(0);
  expect(shown()).toEqual([REMOVED]);
});

it("another item's newer result replaces an earlier confirmation", async () => {
  await press("Sociology, save");
  await press("Law, save");
  await press("Law, saved");
  expect(shown()).toEqual([REMOVED]);
  await press("Sociology, saved");
  await press("Sociology, save");
  expect(shown()).toEqual([SAVED]);
  await wait(3300);
  expect(shown()).toEqual([]);
});

it("a failure stays until it is read, unless the same item is tried again", async () => {
  mockSave.mockResolvedValueOnce({ status: "error", data: null, meta: { notice: FAILED } });
  await press("Sociology, save");
  await press("Law, save");
  expect(shown()).toEqual([FAILED]);
  await press("Sociology, save");
  expect(shown()).toEqual([SAVED]);
});

it("drops a waiting message of the same button, and leaves other messages alone", async () => {
  act(() => showToast("Other news", "warning", 1000));
  await press("Sociology, save");
  await press("Sociology, saved");
  expect(shown()).toEqual(["Other news"]);
  await wait(1000);
  await wait(300);
  expect(shown()).toEqual([REMOVED]);
  await wait(3000);
  await wait(300);
  expect(shown()).toEqual([]);
});
