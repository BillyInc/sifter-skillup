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
import { click, mount, q, qa, type, type Mounted } from "../onboarding/domTestHarness";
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

describe("the chosen scope on a phone", () => {
  const scroll = jest.fn();
  const own = (["offsetWidth", "offsetHeight", "offsetLeft"] as const).map((name) => [name, Object.getOwnPropertyDescriptor(HTMLElement.prototype, name)!] as const);
  const chipsIn = (el: Element) => el.querySelectorAll("[aria-pressed]").length;
  /** jsdom lays nothing out. Here a chip is 100 wide and the row 390, as on a phone. */
  beforeAll(() => {
    (window as any).ResizeObserver = class {
      constructor(private seen: (entries: { target: Element }[]) => void) {}
      observe(target: Element) { void Promise.resolve().then(() => this.seen([{ target }])); }
      unobserve() {}
    };
    const give = (name: string, get: (el: HTMLElement) => number) => Object.defineProperty(HTMLElement.prototype, name, { configurable: true, get(this: HTMLElement) { return get(this); } });
    give("offsetHeight", () => 44);
    give("offsetWidth", (el) => (chipsIn(el) === 1 ? 100 : 390));
    give("offsetLeft", (el) => (chipsIn(el) === 1 ? Array.from(el.parentElement!.children).indexOf(el) * 100 : 0));
    (HTMLElement.prototype as any).scroll = scroll;
  });
  afterAll(() => {
    own.forEach(([name, was]) => Object.defineProperty(HTMLElement.prototype, name, was));
    delete (HTMLElement.prototype as any).scroll;
    delete (window as any).ResizeObserver;
  });
  beforeEach(() => { mockLayout = { isWeb: true, isDesktop: false }; scroll.mockClear(); });
  const settle = () => act(async () => { await new Promise((resolve) => setTimeout(resolve, 20)); });

  it.each([["all", null], ["domains", 24], ["roles", 224], ["opportunities", 624]])("is brought into view, sideways only: %s", async (scope, left) => {
    open({ scope });
    const focused = document.activeElement;
    await settle();
    expect(scroll.mock.lastCall ?? null).toEqual(left === null ? null : [{ left, top: 0, behavior: "auto" }]);
    expect(document.activeElement).toBe(focused);
  });

  it("follows a scope chosen while the search is open", async () => {
    open({ scope: "all" });
    await settle();
    m.rerender(<SearchOverlay visible onClose={onClose} value="" onChangeText={() => undefined} scope="tools" />);
    await settle();
    expect(scroll.mock.lastCall).toEqual([{ left: 424, top: 0, behavior: "auto" }]);
  });

  it("goes back to the left for a scope that was swiped past", async () => {
    // The browser moves the row and says so.
    scroll.mockImplementation(function (this: HTMLElement, { left }: { left: number }) { this.scrollLeft = left; this.dispatchEvent(new Event("scroll")); });
    open({ scope: "opportunities" });
    await settle();
    const choose = async (scope: "roles" | "domains" | "all") => {
      scroll.mockClear();
      m.rerender(<SearchOverlay visible onClose={onClose} value="" onChangeText={() => undefined} scope={scope} />);
      await settle();
      return scroll.mock.calls.map(([to]) => to.left);
    };
    const lefts = [await choose("roles"), await choose("domains"), await choose("all")];
    scroll.mockReset();
    expect(lefts).toEqual([[486], [286], [0]]);
  });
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

it.each([["professional", false], ["graduate", true], [null, true]])("study choices for %s: %s", (userType, offered) => {
  const c = open({ userType });
  const labels = buttons(c).map((el) => el.textContent);
  expect(q(c, "input")!.getAttribute("placeholder")).toBe(offered ? "Search programmes, universities, domains, roles or skills…" : "Search domains, roles or skills…");
  for (const label of ["Programmes", "Universities", "Find a programme", "Check a university"]) expect(labels.includes(label)).toBe(offered);
  for (const label of ["All", "Domains", "Roles", "Skills", "Find skills or tools"]) expect(labels).toContain(label);
});

it("rings the search box in the app's focus colour and drops the browser outline", () => {
  mockLayout = { isWeb: true, isDesktop: false };
  const c = open();
  const input = q(c, "input")!;
  const box = input.parentElement!;
  expect(input.style.outlineStyle).toBe("none"); // inline, so it beats the Vite shell's stylesheet
  act(() => input.blur());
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
    expect(q(m.container, '[role="dialog"][aria-label="Search"]')).toBeTruthy();
    key("Escape");
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(q(m.container, '[role="dialog"]')).toBeNull();
    expect(document.activeElement).toBe(opener);
  });

  it.each([["a phone", false], ["desktop", true]])("starts in the search field on %s", (_name, isDesktop) => {
    mockLayout = { isWeb: true, isDesktop };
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

describe.each([["a phone or tablet", false], ["desktop", true]])("scrolling the results on %s", (_name, isDesktop) => {
  /** Typing changes the text, as it does in the shell. */
  function Typed() {
    const [value, setValue] = React.useState("stub");
    return <SearchOverlay visible onClose={() => undefined} value={value} onChangeText={setValue} results={RESULTS} />;
  }
  const field = () => q(m.container, "input") as HTMLInputElement;
  const list = () => qa(m.container, '[role="dialog"] *').find((el) => getComputedStyle(el).overflowY === "auto")!;
  const send = (el: Element, name: string) => act(() => { el.dispatchEvent(new Event(name, { bubbles: name !== "scroll" })); });
  const inUse = () => document.activeElement === field();
  beforeEach(() => {
    mockLayout = { isWeb: true, isDesktop };
    m = mount(<Typed />);
    expect(inUse()).toBe(true);
  });

  it.each(["pointerdown", "wheel"])("closes the keyboard when the reader scrolls them (%s)", (gesture) => {
    send(buttons(list()).at(-1)!, gesture);
    expect(inUse()).toBe(true); // a touch is not a scroll yet
    send(list(), "scroll");
    expect(inUse()).toBe(false);
  });

  it("keeps the field in use while typing, though shorter results move the list", () => {
    send(list(), "scroll");
    expect(inUse()).toBe(true);
    send(list(), "wheel");
    send(list(), "scroll");
    act(() => field().focus());
    send(list(), "scroll"); // the rest of that scroll
    expect(inUse()).toBe(true);
    for (const text of ["stu", "st", "s"]) {
      type(field(), text);
      send(list(), "scroll");
      expect([field().value, inUse()]).toEqual([text, true]);
    }
  });

  it("forgets a touch that scrolled nothing once the reader types on", () => {
    send(list(), "pointerdown");
    type(field(), "st");
    send(list(), "scroll");
    expect(inUse()).toBe(true);
  });
});

describe("with a phone's keyboard open", () => {
  /** As phone browsers do: the page keeps its height and only the visible part shrinks. */
  const view = Object.assign(new EventTarget(), { height: 844, offsetTop: 0 });
  const keyboard = (height: number, offsetTop = 0) => act(() => { Object.assign(view, { height, offsetTop }); view.dispatchEvent(new Event("resize")); });
  const sheet = (c: HTMLElement) => q(c, '[role="dialog"]')!.parentElement!.style;
  beforeEach(() => {
    mockLayout = { isWeb: true, isDesktop: false };
    Object.assign(view, { height: 844, offsetTop: 0 });
    Object.defineProperty(window, "visualViewport", { configurable: true, value: view });
    Object.defineProperty(document.documentElement, "clientHeight", { configurable: true, value: 844 });
  });
  afterEach(() => {
    delete (window as { visualViewport?: unknown }).visualViewport;
    delete (document.documentElement as { clientHeight?: unknown }).clientHeight;
  });

  it("stays in the part of the page that is visible, and takes the page again afterwards", () => {
    const c = open({ value: "stub", results: RESULTS });
    expect(sheet(c).height).toBe("");
    keyboard(508);
    expect([sheet(c).top, sheet(c).height]).toEqual(["0px", "508px"]);
    keyboard(508, 60);
    expect([sheet(c).top, sheet(c).height]).toEqual(["60px", "508px"]);
    keyboard(844);
    expect(sheet(c).height).toBe("");
  });

  it("leaves the desktop window as it is", () => {
    mockLayout = { isWeb: true, isDesktop: true };
    const c = open({ value: "stub", results: RESULTS });
    expect(document.activeElement).toBe(q(c, "input"));
    keyboard(508);
    expect(sheet(c).height).toBe("");
  });

  it("is left alone when the page was only zoomed in on", () => {
    const c = open({ value: "stub", results: RESULTS });
    act(() => q(c, "input")!.blur());
    keyboard(508);
    expect(sheet(c).height).toBe("");
  });

  it("keeps the field and Close above the scrolling part, and the choices in it only in a browser below the desktop width", () => {
    let c = open({ value: "stub", results: RESULTS });
    const scrolls = (el: Element) => {
      for (let at = el.parentElement; at; at = at.parentElement) if (getComputedStyle(at).overflowY === "auto") return true;
      return false;
    };
    const named = (text: string) => buttons(c).find((el) => el.textContent!.includes(text))!;
    expect(scrolls(q(c, "input")!)).toBe(false);
    expect(scrolls(q(c, '[aria-label="Close, close search"]')!)).toBe(false);
    for (const text of ["See all results", "Find a programme", "Programmes", "Stub 2"]) expect(scrolls(named(text))).toBe(true);
    for (const layout of [{ isWeb: true, isDesktop: true }, { isWeb: false, isDesktop: false }]) {
      mockLayout = layout;
      c = open({ value: "stub", results: RESULTS });
      for (const text of ["See all results", "Find a programme", "Programmes"]) expect(scrolls(named(text))).toBe(false);
      expect(buttons(c).filter((el) => el.textContent!.includes("Find a programme"))).toHaveLength(1);
    }
  });

  it("has a field that an iPhone does not zoom in on", () => {
    expect(px(q(open(), "input")!, "font-size")).toBeGreaterThanOrEqual(16);
  });
});
