/**
 * @jest-environment jsdom
 *
 * The pinned learning tray must never cover, or take presses and focus from, an
 * open dialog. jsdom does no layout: the buttons were hit-tested on the served
 * Expo export; these pin the layer, `inert` and the focus return behind it.
 */
import React, { act, useState } from "react";

jest.mock("react-native", () => jest.requireActual("react-native-web"));

import { Modal, Text, View } from "react-native";
import { click, flush, mount, q, type Mounted } from "../onboarding/domTestHarness";
import { PersistentLearningPlanDockPortal } from "./PersistentLearningPlanDockPortal.web";

let open: (kind: "modal" | "search" | null) => void;
let page: HTMLElement;

function App({ docked = true }: { docked?: boolean }) {
  const [kind, setKind] = useState<"modal" | "search" | null>(null);
  open = setKind;
  return (
    <PersistentLearningPlanDockPortal dock={docked ? <button id="in-dock" onClick={() => setKind("modal")}>Remove</button> : null}>
      <button id="in-page">Page</button>
      {/* Like the search panel: drawn inside the page, not in a layer of its own. */}
      {kind === "search" ? <View {...({ role: "dialog", "aria-modal": true } as object)}><Text>Search</Text></View> : null}
      <Modal visible={kind === "modal"} transparent><button id="in-modal">Keep it</button></Modal>
    </PersistentLearningPlanDockPortal>
  );
}

let m: Mounted;
const dock = () => q(document.body, "[data-testid='persistent-learning-plan-dock-viewport-anchor']")!;
const el = (id: string) => document.getElementById(id)!;
const show = async (kind: Parameters<typeof open>[0]) => {
  act(() => open(kind));
  await flush();
};

beforeEach(async () => {
  jest.spyOn(HTMLElement.prototype, "getClientRects").mockReturnValue([{}] as unknown as DOMRectList);
  // jsdom has no `inert`: a browser refuses focus inside it.
  const focus = HTMLElement.prototype.focus;
  jest.spyOn(HTMLElement.prototype, "focus").mockImplementation(function (this: HTMLElement, ...args) {
    if (!this.closest("[inert]")) focus.apply(this, args);
  });
  m = mount(<App />);
  page = m.container;
  page.id = "root";
  await flush();
});
afterEach(() => {
  m.unmount();
  jest.restoreAllMocks();
});

it("is below a Modal's layer and above the page", async () => {
  await show("modal");
  let layer: HTMLElement | null = el("in-modal");
  while (layer && !Number(getComputedStyle(layer).zIndex)) layer = layer.parentElement;
  expect(Number(dock().style.zIndex)).toBeGreaterThan(0);
  expect(Number(getComputedStyle(layer!).zIndex)).toBeGreaterThan(Number(dock().style.zIndex));
});

it("is inert, but still drawn, while a Modal is open", async () => {
  expect(dock().hasAttribute("inert")).toBe(false);
  await show("modal");
  expect(dock().hasAttribute("inert")).toBe(true);
  expect(dock().style.visibility).toBe("");
  await show(null);
  expect(dock().hasAttribute("inert")).toBe(false);
});

it("steps aside for a dialog drawn inside the page, which no layer can lift above it", async () => {
  await show("search");
  expect(dock().hasAttribute("inert")).toBe(true);
  expect(dock().style.visibility).toBe("hidden");
  await show(null);
  expect(dock().hasAttribute("inert")).toBe(false);
  expect(dock().style.visibility).toBe("");
});

it("ignores a dialog on a page that is not showing", async () => {
  jest.spyOn(HTMLElement.prototype, "getClientRects").mockReturnValue([] as unknown as DOMRectList);
  await show("search");
  expect(dock().hasAttribute("inert")).toBe(false);
});

it("is ready when it arrives while a dialog is already open", async () => {
  m.rerender(<App docked={false} />);
  await show("modal");
  m.rerender(<App />);
  await flush();
  expect(dock().hasAttribute("inert")).toBe(true);
});

it("a dialog opened from the tray gives focus back to its button", async () => {
  act(() => el("in-dock").focus());
  click(el("in-dock"));
  await flush();
  expect(document.activeElement?.id).toBe("in-modal");
  await show(null);
  expect(document.activeElement?.id).toBe("in-dock");
});

it("a dialog opened from the page does not send focus to the tray", async () => {
  act(() => el("in-dock").focus());
  act(() => el("in-page").focus());
  await show("search");
  act(() => (document.activeElement as HTMLElement).blur());
  await show(null);
  expect(document.activeElement).toBe(document.body);
});

it("leaves focus alone when the closing dialog has already moved it", async () => {
  act(() => el("in-dock").focus());
  await show("search");
  act(() => el("in-page").focus());
  await show(null);
  expect(document.activeElement?.id).toBe("in-page");
});

it("watches dialogs when the tray first appears after the page", async () => {
  m.unmount();
  m = mount(<App docked={false} />);
  await flush();
  m.rerender(<App />);
  await flush();
  expect(dock().hasAttribute("inert")).toBe(false);
  await show("modal");
  expect(dock().hasAttribute("inert")).toBe(true);
});

it("notices a dialog that was already drawn and only then became modal", async () => {
  const panel = page.appendChild(document.createElement("div"));
  await flush();
  expect(dock().hasAttribute("inert")).toBe(false);
  await act(async () => panel.setAttribute("aria-modal", "true"));
  await flush();
  expect(dock().hasAttribute("inert")).toBe(true);
  await act(async () => panel.removeAttribute("aria-modal"));
  await flush();
  expect(dock().hasAttribute("inert")).toBe(false);
});

it("stops watching the page once the tray has gone", async () => {
  m.unmount();
  const observe = jest.spyOn(MutationObserver.prototype, "observe");
  const disconnect = jest.spyOn(MutationObserver.prototype, "disconnect");
  const add = jest.spyOn(document, "addEventListener");
  const remove = jest.spyOn(document, "removeEventListener");
  const focusin = (spy: jest.SpyInstance) => spy.mock.calls.filter(([type]) => type === "focusin").map(([, listener]) => listener);
  m = mount(<App />);
  await flush();
  const watching = observe.mock.instances[observe.mock.calls.findIndex(([target]) => target === document.body)];
  expect(watching).toBeDefined();
  expect(focusin(add)).toHaveLength(1);
  expect(disconnect.mock.instances).not.toContain(watching);

  m.rerender(<App docked={false} />);
  await flush();
  expect(disconnect.mock.instances).toContain(watching);
  expect(focusin(remove)).toEqual(focusin(add));
});
