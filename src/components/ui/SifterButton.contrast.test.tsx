/**
 * Rendered label colour and hit size of SifterButton. The colours are read off
 * the rendered styles and measured against the fill, so a change to the variant
 * logic or the tokens shows up as a failing ratio.
 */
import React from "react";
import { StyleSheet } from "react-native";
import { render } from "@testing-library/react-native";

import { SifterButton, TOUCH_TARGET_MIN } from "./index";
import { Brand, LightColors } from "@/theme";
import { AA_NORMAL_TEXT, contrastRatio } from "@/theme/contrast";

function measure(props: Partial<React.ComponentProps<typeof SifterButton>>) {
  const ui = render(<SifterButton label="Continue" onPress={() => {}} {...props} />);
  const button = ui.getByRole("button", { name: "Continue" });
  const fill = StyleSheet.flatten(button.props.style).backgroundColor as string;
  const label = StyleSheet.flatten(ui.getByText("Continue").props.style).color as string;
  return {
    fill,
    label,
    get ratio() { return contrastRatio(label, fill); },
    button: StyleSheet.flatten(button.props.style),
  };
}

describe("SifterButton label contrast", () => {
  it("track variant on the default (light-theme) accent is AA", () => {
    const { fill, ratio } = measure({ variant: "track" });
    expect(fill).toBe(LightColors.accent);
    expect(ratio).toBeGreaterThanOrEqual(AA_NORMAL_TEXT);
  });

  it("track variant on Brand.primary and accentRole.action (the onboarding Continue fills) is AA", () => {
    for (const color of [Brand.primary, LightColors.accentRole.action]) {
      const { fill, ratio } = measure({ variant: "track", color, size: "lg" });
      expect(fill).toBe(color);
      expect(ratio).toBeGreaterThanOrEqual(AA_NORMAL_TEXT);
    }
  });

  it("track variant keeps the dark label on a fill where it already passes", () => {
    const { label, ratio } = measure({ variant: "track", color: LightColors.accentRole.fill });
    expect(label).toBe(LightColors.accentRole.onFill);
    expect(ratio).toBeGreaterThanOrEqual(AA_NORMAL_TEXT);
  });

  it("primary variant is unchanged: the brand fill with its dark label", () => {
    const { fill, label, ratio } = measure({ variant: "primary" });
    expect(fill).toBe(LightColors.accentRole.fill);
    expect(label).toBe(LightColors.accentRole.onFill);
    expect(ratio).toBeGreaterThanOrEqual(AA_NORMAL_TEXT);
  });

  it("a track colour that cannot be measured keeps the preferred label instead of throwing", () => {
    const { label } = measure({ variant: "track", color: "rgba(194,65,12,0.9)" });
    expect(label).toBe(LightColors.accentRole.onFill);
  });
});

describe("SifterButton hit size", () => {
  it.each(["sm", "md", "lg"] as const)("size %s is at least the minimum touch target tall", (size) => {
    expect(measure({ variant: "track", size }).button.minHeight).toBeGreaterThanOrEqual(TOUCH_TARGET_MIN);
  });
});
