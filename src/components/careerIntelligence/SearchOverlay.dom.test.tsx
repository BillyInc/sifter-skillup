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

describe("for a keyboard or screen reader", () => {
  beforeEach(() => { mockLayout = { isWeb: true, isDesktop: false }; onClose.mockClear(); });
  const key = (name: string) => act(() => { (document.activeElement ?? document.body).dispatchEvent(new KeyboardEvent("keydown", { key: name, bubbles: true, cancelable: true })); });
  const pressed = (c: HTMLElement) => qa(c, '[aria-pressed="true"]').map((el) => el.textContent);

  /** Opens from a button, as the shell does. `picked` closes it the way opening a result does. */
  function Host({ onPicked }: { onPicked?: () => void }) {
    const [shown, setShown] = React.useState(false);
    return <>
      <button onClick={() => setShown(true)}>opener</button>
      <SearchOverlay visible={shown} onClose={() => { onClose(); setShown(false); }} value="stub" onChangeText={() => undefined} results={RESULTS}
        onResultPress={() => { setShown(false); onPicked?.(); }} />
    </>;
  }
  const openFromButton = () => {
    m = mount(<Host />);
    const opener = q(m.container, "button")!;
    act(() => opener.focus());
    click(opener);
    return opener;
  };

  it("says which scope and which task are selected", () => {
    expect(pressed(open({ scope: "roles" }))).toEqual(["Roles"]);
    m.unmount();
    expect(pressed(open({ intent: "opportunities" }))).toEqual(["Find opportunities"]);
  });

  it("closes on Escape and gives focus back to what opened it", () => {
    const opener = openFromButton();
    const dialog = q(m.container, '[role="dialog"][aria-label="Search"]')!;
    expect(document.activeElement).toBe(dialog); // not the field: no keyboard over the choices
    key("Escape");
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(q(m.container, '[role="dialog"]')).toBeNull();
    expect(document.activeElement).toBe(opener);
  });

  it("starts in the search field on desktop", () => {
    mockLayout = { isWeb: true, isDesktop: true };
    openFromButton();
    expect(document.activeElement).toBe(q(m.container, "input"));
  });

  it("hears Escape, and keeps Shift+Tab inside, from the search field too", () => {
    const opener = openFromButton();
    const field = q(m.container, "input")!;
    act(() => field.focus());
    act(() => { field.dispatchEvent(new KeyboardEvent("keydown", { key: "Tab", shiftKey: true, bubbles: true, cancelable: true })); });
    expect(document.activeElement).not.toBe(field);
    expect(q(m.container, '[role="dialog"]')!.contains(document.activeElement)).toBe(true);
    act(() => field.focus());
    key("Escape");
    expect(q(m.container, '[role="dialog"]')).toBeNull();
    expect(document.activeElement).toBe(opener);
  });

  it("does not take focus back when a result was opened: the new page needs it", () => {
    const opener = openFromButton();
    click(buttons(m.container).find((el) => el.textContent!.includes("Stub 1"))!);
    expect(q(m.container, '[role="dialog"]')).toBeNull();
    expect(document.activeElement).not.toBe(opener);
  });

  it("listens for Escape only while it is open", () => {
    m = mount(<SearchOverlay visible={false} onClose={onClose} value="" onChangeText={() => undefined} />);
    key("Escape");
    expect(onClose).not.toHaveBeenCalled();
  });
});
