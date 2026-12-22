/**
 * @jest-environment jsdom
 *
 * One focus ring for the onboarding controls on web. The ring itself lives in
 * web/src/styles.css; these tests pin (1) the stylesheet's rules and their
 * colour to the theme token, and (2) that the components carry the data
 * attributes those rules select, including inside a modal (which is portalled
 * out of the screen root) and around a text input (so the box rings, not the
 * input inside it).
 */
import fs from "fs";
import path from "path";
import React from "react";

jest.mock("react-native", () => jest.requireActual("react-native-web"));
jest.mock("../careerIntelligence/ComingSoon", () => ({ LockedPill: () => null }));

import { Platform, View } from "react-native";
import { SearchField, SelectField } from "./primitives";
import { focusFieldBox, onboardingFocusScope } from "./a11y";
import { click, mount, q, qa } from "./domTestHarness";
import { LightColors } from "../../theme";
import { contrastRatio } from "../../theme/contrast";

const css = fs.readFileSync(path.join(__dirname, "../../../web/src/styles.css"), "utf8");
const tokens = fs.readFileSync(path.join(__dirname, "../../styles/shared-web.css"), "utf8");
const block = css.slice(css.indexOf("/* === onboarding focus ring ==="), css.indexOf("/* === end onboarding focus ring ==="));
const rules = block.replace(/\/\*[\s\S]*?\*\//g, "").trim();

describe("onboarding focus ring stylesheet", () => {
  it("defines the block", () => {
    expect(block.length).toBeGreaterThan(0);
  });

  it("uses the borderRole.focus token as the ring colour, at 3:1 or more on the surfaces", () => {
    const color = /--focus-ring:\s*(#[0-9a-fA-F]{6})\s*;/.exec(tokens)?.[1];
    expect(color?.toLowerCase()).toBe(LightColors.borderRole.focus.toLowerCase());
    for (const surface of [LightColors.surface.base, LightColors.surface.raised, LightColors.surface.subtle]) {
      expect(contrastRatio(color!, surface)).toBeGreaterThanOrEqual(3);
    }
  });

  it("draws a single solid 3px outline on :focus-visible for everything in the scope", () => {
    expect(rules).toMatch(/\[data-focus-scope="onboarding"\] :focus-visible \{ outline: 3px solid var\(--focus-ring\); outline-offset: 2px; \}/);
  });

  it("rings the bordered box, not the input inside it", () => {
    expect(rules).toMatch(/\[data-focus-field\] input:focus-visible \{ outline: none; \}/);
    expect(rules).toMatch(/\[data-focus-field\]:has\(input:focus-visible\) \{ outline: 3px solid var\(--focus-ring\); outline-offset: 2px; \}/);
  });

  it("uses outline only, so the ring survives forced-colors (no box-shadow or background)", () => {
    expect(rules).not.toMatch(/box-shadow|background|filter/);
    expect(rules).not.toMatch(/:focus\s*[{,]/); // :focus would ring on mouse click too
  });
});

describe("focus-ring attributes on web", () => {
  it("onboardingFocusScope and focusFieldBox mark an element", () => {
    const m = mount(
      <View nativeID="root" {...onboardingFocusScope()}>
        <View nativeID="box" {...focusFieldBox()} />
      </View>,
    );
    expect(q(m.container, "#root")!.getAttribute("data-focus-scope")).toBe("onboarding");
    expect(q(m.container, "#box")!.hasAttribute("data-focus-field")).toBe(true);
    m.unmount();
  });

  it("SearchField wraps its input in a ring box", () => {
    const m = mount(<SearchField label="Programme" value="" onChangeText={() => {}} />);
    const box = q(m.container, "[data-focus-field]")!;
    expect(box).toBeTruthy();
    expect(box.querySelector("input")).toBeTruthy();
    m.unmount();
  });

  it("the SelectField modal content carries the scope even though it is portalled to the body", () => {
    const m = mount(<SelectField label="Stream" options={[{ label: "Science", value: "science" }]} onSelect={() => {}} />);
    expect(qa(document.body, '[data-focus-scope="onboarding"]')).toHaveLength(0);
    click(q(m.container, '[role="button"]') ?? m.container.querySelector("button")!);
    const scoped = qa(document.body, '[data-focus-scope="onboarding"]');
    expect(scoped).toHaveLength(1);
    expect(scoped[0].querySelector('[role="option"]')).toBeTruthy();
    expect(m.container.contains(scoped[0])).toBe(false);
    m.unmount();
  });
});

describe("focus-ring attributes off web", () => {
  afterEach(() => jest.restoreAllMocks());
  it.each(["android", "ios"] as const)("sends nothing on %s", (os) => {
    jest.replaceProperty(Platform, "OS", os);
    expect(onboardingFocusScope()).toBeNull();
    expect(focusFieldBox()).toBeNull();
  });
});
