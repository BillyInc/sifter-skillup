/**
 * @jest-environment jsdom
 *
 * The search overlay on web: readable and touchable on a phone, compact on
 * desktop, and one app focus ring instead of the browser's box.
 */
import React, { act } from "react";

jest.mock("react-native", () => jest.requireActual("react-native-web"));
let mockLayout = { isWeb: true, isDesktop: false };
jest.mock("../../hooks/useResponsive", () => ({ useResponsive: () => mockLayout }));
jest.mock("./SaveButton", () => ({ SaveButton: () => null }));

import { SearchOverlay } from "./SearchComponents";
import { click, mount, q, qa, type Mounted } from "../onboarding/domTestHarness";
import { LightColors } from "../../theme";

const RESULTS = [{ label: "Domains", items: Array.from({ length: 3 }, (_, i) => ({ id: `d${i}`, type: "domain" as const, title: `Stub ${i}`, subtitle: "Cluster", contextHint: "Hint", meta: "Meta", source: "Source", actionLabel: "Open" })) }];
const onClose = jest.fn();
let m: Mounted;
const open = (props: object = {}) => {
  m = mount(<SearchOverlay visible onClose={onClose} value="" onChangeText={() => undefined} suggestions={["Law"]} recentSearches={["Art"]} onOpenExplore={() => undefined} onSignIn={() => undefined} {...props} />);
  return m.container;
};
afterEach(() => m.unmount());

const px = (el: Element, prop: string) => parseFloat(getComputedStyle(el).getPropertyValue(prop)) || 0;
const buttons = (c: HTMLElement) => qa(c, 'button, [role="button"], [tabindex="0"]').filter((el) => el.textContent);
const small = (c: HTMLElement) => qa(c, "*").filter((el) => Array.from(el.childNodes).some((n) => n.nodeType === 3 && n.textContent!.trim())
  && px(el, "font-size") > 0 && px(el, "font-size") < 12).map((el) => el.textContent);

const STATES: [string, object][] = [
  ["idle", {}],
  ["task chosen", { intent: "programme_guidance" }],
  ["results", { value: "stub", results: RESULTS }],
  ["guest results", { value: "stub", results: RESULTS, isGuest: true }],
  ["no results", { value: "stub", isGuest: true }],
];

describe.each(STATES)("on a phone, %s", (_name, props) => {
  beforeEach(() => { mockLayout = { isWeb: true, isDesktop: false }; });
  it("has no text under 12px and no control under 44px", () => {
    const c = open(props);
    expect(small(c)).toEqual([]);
    const controls = buttons(c);
    expect(controls.length).toBeGreaterThan(1);
    expect(controls.filter((el) => px(el, "min-height") < 44).map((el) => el.textContent)).toEqual([]);
  });
});

it("says Close on a phone and Esc on desktop, and closes", () => {
  mockLayout = { isWeb: true, isDesktop: false };
  let c = open();
  const close = q(c, '[aria-label="Close, close search"]')!;
  expect(close.textContent).toBe("Close");
  click(close);
  expect(onClose).toHaveBeenCalledTimes(1);
  m.unmount();
  mockLayout = { isWeb: true, isDesktop: true };
  c = open();
  expect(q(c, '[aria-label="Esc, close search"]')!.textContent).toBe("Esc");
});

it("keeps desktop chips compact and wraps them so none is cut off", () => {
  mockLayout = { isWeb: true, isDesktop: true };
  const c = open();
  for (const label of ["Find a programme", "Programmes"]) { // one from each row
    const chip = buttons(c).find((el) => el.textContent === label)!;
    expect(px(chip, "min-height")).toBe(30);
    expect(getComputedStyle(chip.parentElement!).flexWrap).toBe("wrap");
  }
});

it("rings the search box in the app's focus colour and drops the browser outline", () => {
  mockLayout = { isWeb: true, isDesktop: false };
  const c = open();
  const input = q(c, "input")!;
  const box = input.parentElement!;
  expect(input.style.outlineStyle).toBe("none"); // inline, so it beats the Vite shell's stylesheet
  expect(box.style.outlineStyle).toBe("");
  act(() => input.focus());
  expect(box.style.outlineStyle).toBe("solid");
  expect(box.style.outlineWidth).toBe("3px");
  const probe = document.createElement("i");
  probe.style.color = LightColors.borderRole.focus;
  expect(box.style.outlineColor).toBe(probe.style.color);
  act(() => input.blur());
  expect(box.style.outlineStyle).toBe("");
});
