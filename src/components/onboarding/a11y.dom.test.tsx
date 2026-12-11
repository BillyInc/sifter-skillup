/**
 * @jest-environment jsdom
 *
 * DOM-level checks (react-native-web in jsdom) for the shared onboarding a11y
 * helpers. The native test renderer cannot see the `aria-*` attributes the web
 * build emits, which is where an earlier survivor hid.
 */
import React from "react";

jest.mock("react-native", () => jest.requireActual("react-native-web"));
jest.mock("../careerIntelligence/ComingSoon", () => ({ LockedPill: () => null }));

import { Pressable, StyleSheet, Text, View } from "react-native";
import { OptionCard, SearchField } from "./primitives";
import { LiveStatus, SpacePressable, a11yState, listboxRole, visuallyHiddenStyle, webNoTabStop } from "./a11y";
import { key, mount, q } from "./domTestHarness";

describe("a11yState web mirrors", () => {
  it("emits aria-checked, aria-selected, aria-expanded and aria-busy for true and false", () => {
    const m = mount(
      <>
        <Pressable role="checkbox" nativeID="on" {...a11yState({ checked: true, selected: true, expanded: true, busy: true })} />
        <Pressable role="checkbox" nativeID="off" {...a11yState({ checked: false, selected: false, expanded: false, busy: false })} />
      </>,
    );
    const on = q(m.container, "#on")!;
    expect(on.getAttribute("aria-checked")).toBe("true");
    expect(on.getAttribute("aria-selected")).toBe("true");
    expect(on.getAttribute("aria-expanded")).toBe("true");
    expect(on.getAttribute("aria-busy")).toBe("true");
    const off = q(m.container, "#off")!;
    expect(off.getAttribute("aria-checked")).toBe("false");
    expect(off.getAttribute("aria-selected")).toBe("false");
    expect(off.getAttribute("aria-expanded")).toBe("false");
    expect(off.getAttribute("aria-busy")).toBe("false");
    m.unmount();
  });

  it("emits aria-disabled on a plain element and omits attributes that were not given", () => {
    const m = mount(<View nativeID="v" role="button" {...a11yState({ disabled: true })} />);
    const el = q(m.container, "#v")!;
    expect(el.getAttribute("aria-disabled")).toBe("true");
    for (const attr of ["aria-checked", "aria-selected", "aria-expanded", "aria-busy"]) {
      expect(el.hasAttribute(attr)).toBe(false);
    }
    m.unmount();
  });

  it("a state helper result is a plain function of its input (no stray keys)", () => {
    expect(Object.keys(a11yState({ checked: true }))).toEqual(
      expect.arrayContaining(["accessibilityState", "aria-checked", "aria-selected", "aria-expanded", "aria-disabled", "aria-busy"]),
    );
    expect(a11yState({ checked: true }).accessibilityState).toEqual({ checked: true });
  });
});

describe("LiveStatus", () => {
  it("is a polite status region that stays mounted when the message is empty", () => {
    const m = mount(<LiveStatus message="" />);
    const el = q(m.container, '[role="status"]')!;
    expect(el).toBeTruthy();
    expect(el.getAttribute("aria-live")).toBe("polite");
    m.rerender(<LiveStatus message="3 results available" />);
    expect(q(m.container, '[role="status"]')).toBe(el);
    expect(el.textContent).toBe("3 results available");
    m.unmount();
  });

  it("is visually hidden on web without leaving the accessibility tree", () => {
    const m = mount(<LiveStatus message="x" />);
    const el = q(m.container, '[role="status"]')!;
    expect(el.hasAttribute("aria-hidden")).toBe(false);
    expect(el.className).toMatch(/r-position/);
    expect(el.className).toMatch(/r-opacity/);
    m.unmount();
  });
});

describe("SpacePressable on web", () => {
  const setup = (props: Record<string, unknown> = {}) => {
    const onPress = jest.fn();
    const m = mount(
      <SpacePressable role="checkbox" nativeID="c" onPress={onPress} {...props}>
        <Text nativeID="inner">label</Text>
      </SpacePressable>,
    );
    return { onPress, m, el: q(m.container, "#c")!, inner: q(m.container, "#inner")! };
  };

  it("activates on Space, prevents the page scroll, and ignores key repeat", () => {
    const { onPress, m, el } = setup();
    const event = key(el, " ");
    expect(event.defaultPrevented).toBe(true);
    expect(onPress).toHaveBeenCalledTimes(1);
    key(el, " ", { repeat: true });
    expect(onPress).toHaveBeenCalledTimes(1);
    key(el, "a");
    expect(onPress).toHaveBeenCalledTimes(1);
    m.unmount();
  });

  it("ignores Space that bubbles up from a child (target is not currentTarget)", () => {
    const { onPress, m, inner } = setup();
    const event = key(inner, " ");
    expect(onPress).not.toHaveBeenCalled();
    expect(event.defaultPrevented).toBe(false);
    m.unmount();
  });

  it("does nothing when disabled", () => {
    const { onPress, m, el } = setup({ disabled: true });
    const event = key(el, " ");
    expect(onPress).not.toHaveBeenCalled();
    expect(event.defaultPrevented).toBe(false);
    m.unmount();
  });

  it("leaves Space on role=button to react-native-web (no second activation on keydown)", () => {
    const { onPress, m, el } = setup({ role: "button" });
    key(el, " ");
    expect(onPress).not.toHaveBeenCalled();
    m.unmount();
  });
});

describe("OptionCard (radio) on web", () => {
  it("is a radio whose aria-checked follows selection and that Space activates", () => {
    const onPress = jest.fn();
    const m = mount(<OptionCard icon="x" title="Student" selected={false} onPress={onPress} />);
    const radio = q(m.container, '[role="radio"]')!;
    expect(radio.getAttribute("aria-checked")).toBe("false");
    expect(key(radio, " ").defaultPrevented).toBe(true);
    expect(onPress).toHaveBeenCalledTimes(1);
    m.rerender(<OptionCard icon="x" title="Student" selected onPress={onPress} />);
    expect(q(m.container, '[role="radio"]')!.getAttribute("aria-checked")).toBe("true");
    m.unmount();
  });
});

describe("SearchField combobox attributes on web", () => {
  const field = (combobox?: { expanded: boolean; listId?: string; activeId?: string }) => (
    <SearchField label="School" value="" onChangeText={() => {}} combobox={combobox} />
  );

  it("sets aria-controls only while expanded and mirrors aria-activedescendant", () => {
    const m = mount(field({ expanded: false, listId: "list-1" }));
    let input = q(m.container, "input")!;
    expect(input.getAttribute("role")).toBe("combobox");
    expect(input.getAttribute("aria-expanded")).toBe("false");
    expect(input.hasAttribute("aria-controls")).toBe(false);
    expect(input.hasAttribute("aria-activedescendant")).toBe(false);
    m.rerender(field({ expanded: true, listId: "list-1", activeId: "list-1-option-2" }));
    input = q(m.container, "input")!;
    expect(input.getAttribute("aria-expanded")).toBe("true");
    expect(input.getAttribute("aria-controls")).toBe("list-1");
    expect(input.getAttribute("aria-activedescendant")).toBe("list-1-option-2");
    m.unmount();
  });

  it("is a plain named textbox without the combobox prop", () => {
    const m = mount(field());
    const input = q(m.container, "input")!;
    expect(input.hasAttribute("role")).toBe(false);
    expect(input.getAttribute("aria-label")).toBe("School");
    m.unmount();
  });
});

describe("web-only helpers on the web platform", () => {
  it("webNoTabStop removes the element from the Tab order", () => {
    expect(webNoTabStop()).toEqual({ tabIndex: -1 });
    const m = mount(<View nativeID="v" role="group" {...webNoTabStop()} />);
    expect(q(m.container, "#v")!.getAttribute("tabindex")).toBe("-1");
    m.unmount();
  });

  it("listboxRole is the real listbox role and the hidden status style keeps web opacity 0", () => {
    expect(listboxRole()).toBe("listbox");
    expect(StyleSheet.flatten(visuallyHiddenStyle())).toMatchObject({ opacity: 0, width: 1, height: 1 });
  });
});
