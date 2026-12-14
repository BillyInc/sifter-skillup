/**
 * Native-platform behaviour of the shared onboarding a11y helpers, run with the
 * React Native test renderer (not react-native-web). The platform checks inside
 * the helpers are resolved at render, so they follow `Platform.OS` per test.
 */
import React from "react";
import { Platform, StyleSheet } from "react-native";
import { render } from "@testing-library/react-native";

import { listboxRole, LiveStatus, visuallyHiddenStyle, webNoTabStop } from "./a11y";

afterEach(() => jest.restoreAllMocks());

describe.each(["android", "ios"] as const)("on %s", (os) => {
  beforeEach(() => jest.replaceProperty(Platform, "OS", os));

  it("never sends tabIndex (it would map to focusable={false} and remove the click action)", () => {
    expect(webNoTabStop()).toBeNull();
    expect({ ...webNoTabStop() }).toEqual({});
  });

  it("maps the listbox role to the closest native role", () => {
    expect(listboxRole()).toBe("list");
  });

  it("hides the live region without web opacity 0 (TalkBack can treat an alpha-0 view as not visible)", () => {
    const flat = StyleSheet.flatten(visuallyHiddenStyle()) as Record<string, unknown>;
    expect(flat.opacity).toBeUndefined();
    expect(flat).toMatchObject({ position: "absolute", width: 1, height: 1, overflow: "hidden", color: "transparent" });
    const ui = render(<LiveStatus message="4 of 6 subjects selected" />);
    const node = ui.getByText("4 of 6 subjects selected");
    expect(node.props.accessibilityLiveRegion).toBe("polite");
    expect((StyleSheet.flatten(node.props.style) as any).opacity).toBeUndefined();
  });
});

describe("on web", () => {
  beforeEach(() => jest.replaceProperty(Platform, "OS", "web"));

  it("removes web option rows from the Tab order and uses the real listbox role", () => {
    expect(webNoTabStop()).toEqual({ tabIndex: -1 });
    expect(listboxRole()).toBe("listbox");
  });

  it("keeps opacity 0 for the hidden live region", () => {
    expect(StyleSheet.flatten(visuallyHiddenStyle())).toMatchObject({ opacity: 0, width: 1, height: 1 });
  });
});
