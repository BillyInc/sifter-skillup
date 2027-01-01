/**
 * Contrast is computed from the real tokens, not asserted from a remembered
 * number. If a token moves, these fail with the measured ratio.
 */
import { Brand, DarkColors, LightColors } from "./index";
import { AA_NORMAL_TEXT, contrastRatio, readableOn, relativeLuminance } from "./contrast";

describe("contrastRatio", () => {
  it("matches the WCAG reference values", () => {
    expect(contrastRatio("#000000", "#FFFFFF")).toBeCloseTo(21, 5);
    expect(contrastRatio("#FFFFFF", "#FFFFFF")).toBeCloseTo(1, 5);
    expect(contrastRatio("#fff", "#000")).toBeCloseTo(21, 5);
    expect(relativeLuminance("#808080")).toBeCloseTo(0.2159, 3);
  });

  it("is symmetric and rejects a colour it cannot measure", () => {
    expect(contrastRatio("#C2410C", "#FFFFFF")).toBeCloseTo(contrastRatio("#FFFFFF", "#C2410C"), 10);
    expect(() => contrastRatio("rgba(0,0,0,.5)", "#FFFFFF")).toThrow(/opaque/);
  });
});

describe("the onboarding primary button label", () => {
  it("the button label is readable on Brand.primary and on the light-theme accent", () => {
    expect(contrastRatio(LightColors.accentRole.onFill, LightColors.accent)).toBeGreaterThanOrEqual(AA_NORMAL_TEXT);
    expect(contrastRatio(LightColors.accentRole.onFill, Brand.primary)).toBeGreaterThanOrEqual(AA_NORMAL_TEXT);
  });

  it("white on Brand.primary meets AA for normal text", () => {
    expect(contrastRatio(Brand.onPrimary, Brand.primary)).toBeGreaterThanOrEqual(AA_NORMAL_TEXT);
  });

  it.each([
    ["light accent", LightColors.accent, LightColors],
    ["light accentRole.action", LightColors.accentRole.action, LightColors],
    ["Brand.primary", Brand.primary, LightColors],
    ["dark accent", DarkColors.accent, DarkColors],
    ["dark accentRole.action", DarkColors.accentRole.action, DarkColors],
  ])("readableOn picks an AA label for the %s fill", (_n, fill, palette) => {
    const label = readableOn(fill, palette.accentRole.onFill, Brand.onPrimary);
    expect(contrastRatio(label, fill)).toBeGreaterThanOrEqual(AA_NORMAL_TEXT);
  });

  it.each([
    ["light", LightColors],
    ["dark", DarkColors],
  ])("the brand fill (accentRole.fill) keeps its own label in the %s theme", (_n, palette) => {
    expect(contrastRatio(palette.accentRole.onFill, palette.accentRole.fill)).toBeGreaterThanOrEqual(AA_NORMAL_TEXT);
    expect(readableOn(palette.accentRole.fill, palette.accentRole.onFill, Brand.onPrimary)).toBe(palette.accentRole.onFill);
  });
});

describe("readableOn", () => {
  it("keeps the preferred label whenever it already passes", () => {
    expect(readableOn("#FF8A00", "#0F172A", "#FFFFFF")).toBe("#0F172A");
  });
  it("switches to the alternative only when it is better and the preferred fails", () => {
    expect(readableOn("#C2410C", "#0F172A", "#FFFFFF")).toBe("#FFFFFF");
  });
  it("keeps the preferred label when the alternative is no better", () => {
    expect(readableOn("#808080", "#FFFFFF", "#F5F5F5")).toBe("#FFFFFF");
  });
  it("returns the preferred label for a background it cannot measure", () => {
    expect(readableOn("rgba(194,65,12,.9)", "#0F172A", "#FFFFFF")).toBe("#0F172A");
    expect(readableOn(undefined as unknown as string, "#0F172A", "#FFFFFF")).toBe("#0F172A");
  });
});

describe("the focus ring colour token", () => {
  it.each([
    ["light", LightColors],
    ["dark", DarkColors],
  ])("is at least 3:1 against every %s surface (WCAG 1.4.11)", (_n, palette) => {
    for (const surface of [palette.surface.base, palette.surface.raised, palette.surface.subtle]) {
      expect(contrastRatio(palette.borderRole.focus, surface)).toBeGreaterThanOrEqual(3);
    }
  });
});
