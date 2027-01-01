/**
 * @jest-environment jsdom
 *
 * The quick note as a browser and a screen reader get it: named buttons, no
 * stray Tab stops, Escape closes it and focus goes back to the notes button.
 */
import React, { act } from "react";

jest.mock("react-native", () => jest.requireActual("react-native-web"));
jest.mock("@/hooks/useAuth", () => ({ useAuth: () => ({ user: { id: "u1" } }) }));
jest.mock("../../lib/careerData", () => ({ careerData: { upsertNote: jest.fn() } }));
jest.mock("../../lib/careerCache", () => ({ refusedNote: async () => null, dropRefusedWrite: async () => undefined }));

import { NoteButton } from "./NoteButton";
import { ThemeProvider } from "@/theme";
import { click, flush, mount, q, qa, type Mounted } from "../onboarding/domTestHarness";

let m: Mounted;
const opener = () => q(m.container, "[aria-label='Add a note']")!;
const dialog = () => q(document.body, "[role='dialog'][aria-modal='true']");
const open = async () => {
  m = mount(<ThemeProvider><NoteButton /></ThemeProvider>);
  act(() => opener().focus());
  click(opener());
  await flush();
};
afterEach(() => m.unmount());

it("is a named dialog whose only Tab stops are the box and two real buttons", async () => {
  await open();
  expect(dialog()?.getAttribute("aria-label")).toBe("Add a note");
  expect(qa(dialog()!, "[role='button'], button").map((b) => b.textContent)).toEqual(["Close", "Save note"]);
  const stops = qa(dialog()!, "*").filter((e) => e.tabIndex >= 0);
  // An empty box cannot be saved yet, so Save is not a stop.
  expect(stops.map((e) => e.getAttribute("aria-label") ?? e.textContent)).toEqual(["Your quick note", "Close"]);
  expect(document.activeElement).toBe(q(dialog()!, "textarea"));
});

it.each(["Escape", "Close"])("%s closes it and gives focus back to the notes button", async (way) => {
  await open();
  if (way === "Escape") act(() => { document.activeElement!.dispatchEvent(new KeyboardEvent("keyup", { key: "Escape", bubbles: true })); });
  else click(qa(dialog()!, "[role='button'], button")[0]);
  await flush();
  expect(dialog()).toBeNull();
  expect(document.activeElement).toBe(opener());
});

it("a tap beside it closes it, and a tap on it does not", async () => {
  await open();
  const tap = async (el: Element) => {
    for (const type of ["mousedown", "mouseup"]) act(() => { el.dispatchEvent(new MouseEvent(type, { bubbles: true, cancelable: true, button: 0, buttons: type === "mousedown" ? 1 : 0 })); });
    await flush();
  };
  const backdrop = q(document.body, "[data-testid='quick-note-backdrop']")!;
  await tap(backdrop.firstElementChild!);
  expect(dialog()).toBeTruthy();
  await tap(backdrop);
  expect(dialog()).toBeNull();
});
