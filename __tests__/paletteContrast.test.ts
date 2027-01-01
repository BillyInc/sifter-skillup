/**
 * Guards the action colour after the switch from blue to orange.
 *
 * The primary action was #1F5EFF (blue). The design brief calls for an orange
 * primary, so it is now #C2410C in both themes. Two things had to hold,
 * and both are easy to lose in a later tweak:
 *
 *   1. Contrast must not regress against the blue it replaced. The obvious
 *      orange (#D9480F) only reaches 4.30:1 for white text -- below AA and
 *      worse than the blue's 5.12:1. #C2410C reaches 5.18:1.
 *
 *   2. The action must stay distinguishable from the warning. An orange
 *      primary lands between red (danger) and amber (warning), so the palette
 *      is crowded by construction: the previous warning #B45309 sat 8 degrees
 *      of hue from the new action and read as the same colour. It moved to
 *      #A16207 for 18 degrees of separation.
 *
 * The action token also drives borderFocus, so a regression here degrades every
 * keyboard focus ring, not just buttons.
 */

import { LightColors, DarkColors, Brand } from "../src/theme";

// ── WCAG 2.1 relative luminance / contrast ───────────────────────────────
function channel(v: number): number {
  const c = v / 255;
  return c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
}

function luminance(hex: string): number {
  const h = hex.replace("#", "");
  const [r, g, b] = [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16));
  return 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b);
}

function contrast(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

function hue(hex: string): number {
  const h = hex.replace("#", "");
  const [r, g, b] = [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16) / 255);
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  if (max === min) return 0;
  const d = max - min;
  let deg: number;
  if (max === r) deg = ((g - b) / d) % 6;
  else if (max === g) deg = (b - r) / d + 2;
  else deg = (r - g) / d + 4;
  deg *= 60;
  return deg < 0 ? deg + 360 : deg;
}

function hueGap(a: string, b: string): number {
  const d = Math.abs(hue(a) - hue(b));
  return Math.min(d, 360 - d);
}

/** Contrast of the blue this replaced, on white. Nothing may fall below it. */
const PREVIOUS_BLUE_ON_WHITE = contrast("#1F5EFF", "#FFFFFF");

describe("action colour contrast", () => {
  it("carries white button text at AA in light mode", () => {
    expect(contrast(LightColors.accentRole.action, "#FFFFFF")).toBeGreaterThanOrEqual(4.5);
  });

  it("does not regress against the blue it replaced", () => {
    // #D9480F would fail this at 4.30 vs the blue's 5.12.
    expect(contrast(LightColors.accentRole.action, "#FFFFFF")).toBeGreaterThanOrEqual(
      PREVIOUS_BLUE_ON_WHITE,
    );
  });

  it("stays legible on the dark card", () => {
    expect(contrast(DarkColors.accentRole.action, DarkColors.card)).toBeGreaterThanOrEqual(4.5);
  });

  it("keeps the focus ring on the action colour in both themes", () => {
    // borderFocus shares the action token; a mismatch means focus rings and
    // buttons disagree, and the dark ring silently stays the old blue.
    expect(LightColors.borderFocus).toBe(LightColors.accentRole.action);
    expect(DarkColors.borderFocus).toBe(DarkColors.accentRole.action);
    expect(LightColors.borderRole.focus).toBe(LightColors.accentRole.action);
    expect(DarkColors.borderRole.focus).toBe(DarkColors.accentRole.action);
  });
});

describe("semantic colours stay distinguishable from the action", () => {
  it("separates action from warning by hue in light mode", () => {
    // The old #B45309 warning sat 8 degrees away and read identically.
    expect(
      hueGap(LightColors.accentRole.action, LightColors.accentRole.warning),
    ).toBeGreaterThanOrEqual(15);
  });

  it("separates action from warning by hue in dark mode", () => {
    expect(
      hueGap(DarkColors.accentRole.action, DarkColors.accentRole.warning),
    ).toBeGreaterThanOrEqual(15);
  });

  it("keeps status informational and blue, not the action colour", () => {
    // With an orange primary, blue is demoted to information only. If status
    // tracked the action again, the two roles would be indistinguishable.
    expect(DarkColors.accentRole.status).not.toBe(DarkColors.accentRole.action);
    expect(LightColors.accentRole.status).not.toBe(LightColors.accentRole.action);
    expect(hue(LightColors.accentRole.status)).toBeGreaterThan(180);
    expect(hue(DarkColors.accentRole.status)).toBeGreaterThan(180);
  });

  it("keeps action and danger distinct, which hue alone now has to do", () => {
    // Action and danger have almost the same lightness, so hue is what separates
    // them: the action is blue and danger is red. The button to press is orange,
    // closer to red, and is told apart by form (a filled button with a label).
    expect(LightColors.accentRole.danger).not.toBe(LightColors.accentRole.action);
    expect(
      hueGap(LightColors.accentRole.action, LightColors.accentRole.danger),
    ).toBeGreaterThanOrEqual(90);
    expect(
      hueGap(DarkColors.accentRole.action, DarkColors.accentRole.danger),
    ).toBeGreaterThanOrEqual(90);
  });

  it("carries a readable label on the button to press in both themes", () => {
    for (const P of [LightColors, DarkColors]) {
      expect(contrast(P.accentRole.onFill, P.accentRole.fill)).toBeGreaterThanOrEqual(4.5);
    }
    // Many buttons write their label in white, so white must be readable in both.
    expect(contrast("#FFFFFF", DarkColors.accentRole.fill)).toBeGreaterThanOrEqual(4.5);
  });

  it("keeps links and the chosen state a different colour from the button to press", () => {
    for (const P of [LightColors, DarkColors]) {
      expect(hueGap(P.accentRole.action, P.accentRole.fill)).toBeGreaterThanOrEqual(90);
      // action must survive as body text on every surface it lands on.
      for (const surface of [P.surface.base, P.surface.raised, P.surface.subtle]) {
        expect(contrast(P.accentRole.action, surface)).toBeGreaterThanOrEqual(4.5);
      }
    }
  });

  it("keeps the focus ring visible and apart from the button it goes around", () => {
    // Non-text contrast (WCAG 1.4.11) needs 3:1.
    expect(contrast(LightColors.borderRole.focus, LightColors.surface.raised)).toBeGreaterThanOrEqual(3);
    expect(LightColors.borderRole.focus).not.toBe(LightColors.accentRole.fill);
  });

  it("keeps every text role at AA, and in a readable order", () => {
    // These three failed before: muted 3.78:1, placeholder 2.61:1 and success
    // 3.60:1 on white. muted is the resting colour of the mobile tab bar's
    // inactive labels, so the app's primary navigation sat below AA.
    //
    // Fixing them is not just "darken until it passes" — the roles have to stay
    // distinguishable from each other, and there is very little room between
    // 4.5:1 and secondary's 7.56:1 to fit two of them. Hence muted moved too,
    // even though 4.5 alone would not have required it.
    const order = ["primary", "secondary", "muted", "placeholder"] as const;
    const ratios = order.map(k => contrast(LightColors.textRole[k], LightColors.surface.raised));

    for (let i = 0; i < ratios.length; i++) {
      expect(ratios[i]).toBeGreaterThanOrEqual(4.5);
    }
    // Strictly decreasing: primary is the strongest, placeholder the weakest.
    // If a later tweak flattens two roles together the hierarchy is gone even
    // though every individual ratio still passes.
    for (let i = 0; i < ratios.length - 1; i++) {
      expect(ratios[i]).toBeGreaterThan(ratios[i + 1]);
    }
  });

  it("holds text roles at AA on the subtle surface too, where they also land", () => {
    // Passing on white is not enough: muted and secondary are routinely drawn
    // on surface/subtle (chips, wells, inactive rows).
    for (const k of ["primary", "secondary", "muted", "placeholder"] as const) {
      expect(contrast(LightColors.textRole[k], LightColors.surface.subtle)).toBeGreaterThanOrEqual(4.5);
    }
  });

  it("brings success up to AA without colliding with danger", () => {
    expect(contrast(LightColors.accentRole.success, LightColors.surface.raised)).toBeGreaterThanOrEqual(4.5);
    expect(contrast(DarkColors.accentRole.success, DarkColors.surface.raised)).toBeGreaterThanOrEqual(4.5);
    // Darkening a green moves it toward the reds in luminance, so check the
    // thing that actually separates them: hue.
    expect(hueGap(LightColors.accentRole.success, LightColors.accentRole.danger)).toBeGreaterThanOrEqual(60);
  });

  it("keeps the dark placeholder at AA", () => {
    // Was 4.12:1 — the only dark-theme role that failed.
    expect(contrast(DarkColors.textRole.placeholder, DarkColors.surface.raised)).toBeGreaterThanOrEqual(4.5);
    expect(contrast(DarkColors.textRole.muted, DarkColors.surface.raised))
      .toBeGreaterThan(contrast(DarkColors.textRole.placeholder, DarkColors.surface.raised));
  });

  it("uses one primary: Brand.primary is the button to press and carries white text at AA", () => {
    expect(Brand.primary.toLowerCase()).toBe(LightColors.accentRole.fill.toLowerCase());
    expect(contrast(Brand.onPrimary, Brand.primary)).toBeGreaterThanOrEqual(4.5);
    // The amber mark is decorative only and must not be used as a text-bearing fill.
    expect(contrast(Brand.onPrimary, Brand.mark)).toBeLessThan(4.5);
  });
});

// ── Review findings 2, 3, 8, 9: soft-tint badges and control borders ──────
describe("soft-tint badge pairs meet AA text contrast in both themes", () => {
  const pairs = (P: typeof LightColors): Array<[string, string, string]> => [
    ["pending on pendingSoft", P.state.pending, P.state.pendingSoft],
    ["locked on lockedSoft", P.state.locked, P.state.lockedSoft],
    ["danger on dangerSoft", P.danger, P.dangerSoft],
    ["red on redSoft", P.red, P.redSoft],
    ["gold on goldSoft", P.gold, P.goldSoft],
    ["elite on eliteSoft", P.elite, P.eliteSoft],
    ["orange on orangeSoft", P.orange, P.orangeSoft],
    ["warning on warningSoft", P.warning, P.warningSoft],
    ["demand on demandSoft", P.demand, P.demandSoft],
    ["accent warning on subtle surface", P.accentRole.warning, P.surface.subtle],
    ["accent danger on dangerSoft", P.accentRole.danger, P.dangerSoft],
  ];
  for (const [name, P] of [["light", LightColors], ["dark", DarkColors]] as const) {
    for (const [label, fg, bg] of pairs(P)) {
      it(`${name}: ${label} >= 4.5:1`, () => {
        expect(contrast(fg, bg)).toBeGreaterThanOrEqual(4.5);
      });
    }
  }

  it("keeps the darkened tints distinguishable from the action colour by hue", () => {
    expect(hueGap(LightColors.accentRole.action, LightColors.accentRole.warning)).toBeGreaterThanOrEqual(15);
    expect(hueGap(LightColors.accentRole.action, LightColors.accentRole.danger)).toBeGreaterThanOrEqual(90);
  });
});

describe("control borders meet 3:1 non-text contrast (WCAG 1.4.11)", () => {
  for (const [name, P] of [["light", LightColors], ["dark", DarkColors]] as const) {
    const surfaces = {
      raised: P.surface.raised,
      base: P.surface.base,
      subtle: P.surface.subtle,
    };
    for (const [sname, bg] of Object.entries(surfaces)) {
      it(`${name}: borderRole.control on ${sname}`, () => {
        expect(contrast(P.borderRole.control, bg)).toBeGreaterThanOrEqual(3);
      });
    }
    it(`${name}: inputBorder on inputBg`, () => {
      expect(contrast(P.inputBorder, P.inputBg)).toBeGreaterThanOrEqual(3);
    });
    it(`${name}: strong border is the control border`, () => {
      expect(P.borderRole.strong).toBe(P.borderRole.control);
    });
    it(`${name}: subtle stays a decorative edge, lighter than the control border`, () => {
      expect(contrast(P.borderRole.subtle, P.surface.raised)).toBeLessThan(
        contrast(P.borderRole.control, P.surface.raised),
      );
    });
  }
});
