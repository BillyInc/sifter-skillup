/**
 * @jest-environment jsdom
 *
 * The docked learning-plan tray on web grows up from the bottom of the screen.
 * On a short screen it must stop below the top edge, or its Minimize, Expand and
 * Close buttons cannot be reached. Real layout was measured on the served Expo
 * export; these pin the numbers behind it.
 */
import React, { useLayoutEffect } from "react";

jest.mock("react-native", () => {
  // jsdom has no matchMedia, which the reduced-motion hook subscribes to.
  (globalThis as any).matchMedia = (() => ({ matches: false, addEventListener: () => undefined, removeEventListener: () => undefined, addListener: () => undefined, removeListener: () => undefined }));
  return jest.requireActual("react-native-web");
});
let mockSize = { width: 390, height: 844, scale: 2, fontScale: 1 };
jest.mock("react-native-web/dist/cjs/exports/useWindowDimensions", () => ({ __esModule: true, default: () => mockSize }));
jest.mock("./PersistentLearningPlanDockPortal", () => jest.requireActual("./PersistentLearningPlanDockPortal.web"));
jest.mock("./SaveButton", () => ({ SaveButton: () => null }));

import { PersistentLearningPlanDockProvider, usePersistentLearningPlanDock } from "./PersistentLearningPlanDock";
import { GuidedLearningTray, type D078TrayContext, type GuidedLearningTrayMode } from "./GuidedLearningTray";
import { buildLearningPlanStackSet } from "../../lib/guidedLearningPlan";
import { click, mount, q, type Mounted } from "../onboarding/domTestHarness";

const ROUTE: D078TrayContext = {
  routeLabel: "Programme route", programmeLabel: "Stub", programmeSelected: true, choices: [], foundations: [], selectedItems: [],
  active: true, onRemoveChoice: () => undefined, onRemoveItem: () => undefined,
};
const COLLAPSED = 136; // above the tab bar and the notes button
const OPEN = 70; // above the tab bar only

function Page({ mode, style }: { mode: GuidedLearningTrayMode; style?: object }) {
  const dock = usePersistentLearningPlanDock();
  useLayoutEffect(() => {
    dock?.register(() => <GuidedLearningTray stackSet={buildLearningPlanStackSet({ routes: [] })} d078Route={ROUTE} initialMode={mode} style={style} onSave={() => undefined} onDismiss={dock.dismiss} />, "k");
  }, [dock, mode, style]);
  return null;
}
let m: Mounted;
const show = (size: [number, number], mode: GuidedLearningTrayMode, { style, phone = true, top = 0, section }: { style?: object; phone?: boolean; top?: number; section?: string } = {}) => {
  mockSize = { width: size[0], height: size[1], scale: 2, fontScale: 1 };
  const tree = (at?: string) => <PersistentLearningPlanDockProvider section={at} {...(phone ? { viewportBottom: COLLAPSED, openViewportBottom: OPEN, viewportTop: top } : {})}><Page mode={mode} style={style} /></PersistentLearningPlanDockProvider>;
  m = mount(tree(section));
  return (next: string) => m.rerender(tree(next));
};
afterEach(() => m.unmount());

const anchor = () => q(document.body, '[data-testid="persistent-learning-plan-dock-viewport-anchor"]')!;
/** Distance from the bottom of the screen to the dock: the fixed wrapper's own plus the layer's. */
const bottomOf = () => parseFloat(anchor().style.bottom) + parseFloat(getComputedStyle(anchor().firstElementChild!.firstElementChild!).bottom);
const tray = () => q(document.body, '[data-testid="guided-learning-tray"]')!;
const trayPx = (prop: "maxHeight" | "minHeight") => parseFloat(getComputedStyle(tray())[prop]);
const press = (label: RegExp) => click(Array.from(document.querySelectorAll("[aria-label]")).find((e) => label.test(e.getAttribute("aria-label")!)) as HTMLElement);

const SHORT: [number, number][] = [[844, 390], [896, 414], [360, 512], [320, 568], [667, 375], [740, 360], [568, 320], [360, 640]];

describe.each(SHORT)("on a %ix%i screen", (w, h) => {
  it.each(["compact", "mid", "full"] as const)("the %s tray ends below the top edge and scrolls inside", (mode) => {
    // The largest size a screen asks for (D078's expanded tray).
    show([w, h], mode, { style: mode === "full" ? { height: "78vh", maxHeight: "78vh", minHeight: 320 } : undefined });
    expect(bottomOf()).toBe(OPEN);
    expect(bottomOf() + trayPx("maxHeight")).toBeLessThanOrEqual(h - 8);
    expect(trayPx("minHeight")).toBe(0);
    const body = q(document.body, '[data-testid="guided-learning-tray-body"]')!;
    // The header stays put; everything else, the Save row included, scrolls as one.
    expect(body.contains(q(document.body, '[aria-label="Minimize learning plan tray"]'))).toBe(false);
    expect(body.contains(q(document.body, '[aria-label="Save"]'))).toBe(true);
  });
});

it.each(["compact", "mid"] as const)("the %s tray is never wider than its dock", (mode) => {
  show([390, 844], mode);
  expect(getComputedStyle(tray()).maxWidth).toBe("100%");
});

it("raises only the collapsed dock above the notes button", () => {
  show([844, 390], "icon");
  expect(bottomOf()).toBe(COLLAPSED);
  press(/^Open learning plan tray/);
  expect(bottomOf()).toBe(OPEN);
  press(/^Minimize/);
  expect(bottomOf()).toBe(COLLAPSED);
});

it("forgets an open tray that was closed, so the next collapsed dock is raised", () => {
  show([390, 844], "mid");
  expect(bottomOf()).toBe(OPEN);
  press(/^Close/);
  expect(tray()).toBeNull();
  m.unmount();
  show([390, 844], "icon");
  expect(bottomOf()).toBe(COLLAPSED);
});

it("leaves the tray's own size alone where there is room", () => {
  show([390, 844], "mid", { style: { maxHeight: 280 } });
  expect(trayPx("maxHeight")).toBe(280);
  expect(q(document.body, '[data-testid="guided-learning-tray-body"]')).toBeNull();
});

it("keeps the tray below a notch", () => {
  show([360, 512], "full", { top: 40 });
  expect(OPEN + trayPx("maxHeight")).toBeLessThanOrEqual(512 - 40 - 8);
});

it.each([[1280, 420, 32], [740, 360, 98]])("without a phone shell the tray stays where it was at %ix%i, and fits", (w, h, bottom) => {
  show([w, h], "full", { phone: false });
  expect(bottomOf()).toBe(bottom);
  expect(bottom + trayPx("maxHeight")).toBeLessThanOrEqual(h - 8);
});

it.each(["icon", "compact"] as const)("only the %s tray takes presses, not the empty boxes that place it", (mode) => {
  show([390, 844], mode);
  const box = anchor().firstElementChild!;
  const layer = box.firstElementChild!;
  const takesPresses = (el: Element) => getComputedStyle(el).pointerEvents;
  expect([anchor(), box, layer].map(takesPresses)).not.toContain("auto");
  const drawn = tray() ?? q(document.body, '[aria-label="Close learning plan tray"]')!.parentElement!;
  expect(takesPresses(drawn)).toBe("auto");
});

it("on a phone an open tray closes to its button when the learner goes to another part of the app", () => {
  const goTo = show([390, 844], "mid", { section: "explore" });
  goTo("explore");
  expect(tray()).toBeTruthy();
  goTo("myworld");
  expect(tray()).toBeNull();
  expect(bottomOf()).toBe(COLLAPSED);
  // It can be opened there, and stays open until the learner moves again.
  press(/^Open learning plan tray/);
  goTo("myworld");
  expect(tray()).toBeTruthy();
});

it("on a wide screen it stays open: it does not cover the page", () => {
  const goTo = show([1280, 800], "mid", { section: "explore" });
  goTo("myworld");
  expect(tray()).toBeTruthy();
});
