/**
 * Phone usability floor for the student surfaces (rendered audit M4, M5, M6):
 * text is at least 12px, controls are at least 44px on phones, and the mobile
 * web navigation never hides a destination. Real layout was measured in a
 * browser; these pin the styles that produced it.
 */
import fs from "fs";
import path from "path";
import React from "react";
import { Platform, StyleSheet, Text } from "react-native";
import { render, screen, waitFor } from "@testing-library/react-native";
import { ThemeProvider } from "../src/theme";
import { TOUCH_TARGET_MIN, controlMinHeight } from "../src/theme/touchTarget";
import { FilterChip, SearchBar, SectionLabel } from "../src/components/careerIntelligence/RedesignPrimitives";
import { DataStateView } from "../src/components/careerIntelligence/DataStateView";
import { ExploreGuide } from "../src/components/careerIntelligence/ExploreGuide";
import { BeforeYouChoosePanel } from "../src/components/careerIntelligence/BeforeYouChoosePanel";
import { BeforeYouChooseHomeCard } from "../src/components/careerIntelligence/BeforeYouChooseHomeCard";
import { OptionCard } from "../src/components/onboarding/primitives";
import { StageHome } from "../src/components/home/StageHome";
import { SifterButton } from "../src/components/ui";
import ProfileScreen from "../src/screens/ProfileScreen";
import OpportunitiesScreen from "../src/screens/OpportunitiesScreen";
import MyWorldScreen from "../src/screens/MyWorldScreen";

let mockWidth = 390;
jest.mock("react-native/Libraries/Utilities/useWindowDimensions", () => ({
  __esModule: true,
  default: () => ({ width: mockWidth, height: 844, scale: 2, fontScale: 1 }),
}));

let mockUser: any = { id: "u1", auth_provider: "email", account_type: "student" };
jest.mock("../src/hooks/useAuth", () => ({
  useAuth: () => ({ user: mockUser, signOut: jest.fn(), deleteAccount: jest.fn(), clearDeleteAttempt: mockClear }),
}));
const mockClear = jest.fn();
jest.mock("expo-router", () => ({
  useRouter: () => ({ push: jest.fn(), replace: jest.fn(), back: jest.fn() }),
  useFocusEffect: () => undefined,
  useLocalSearchParams: () => ({}),
}));
jest.mock("../src/lib/startingPoint", () => ({
  ...jest.requireActual("../src/lib/startingPoint"),
  getStartingPoint: jest.fn(() => new Promise(() => undefined)),
}));
jest.mock("../src/lib/careerData", () => ({
  careerData: { getOpportunities: jest.fn(() => new Promise(() => undefined)) },
}));

const MIN_TEXT = 12;
const root = path.join(__dirname, "..");
const read = (rel: string) => fs.readFileSync(path.join(root, rel), "utf8");
const show = (node: React.ReactElement) => render(<ThemeProvider>{node}</ThemeProvider>);
const at = (width: number) => { mockWidth = width; };

/** Host node whose rendered text is `label`, climbed to the pressable around it. */
function pressable(label: string): Record<string, any> {
  let node: any = screen.getByText(label);
  while (node && !(typeof node.type !== "string" && typeof node.props?.onPress === "function")) node = node.parent;
  if (!node) throw new Error(`no pressable around "${label}"`);
  return StyleSheet.flatten(node.props.style);
}

function smallTexts(): string[] {
  return screen.UNSAFE_getAllByType(Text).flatMap((t: any) => {
    const size = (StyleSheet.flatten(t.props.style) as any)?.fontSize;
    return typeof size === "number" && size < MIN_TEXT ? [`${size}: ${String(t.props.children)}`] : [];
  });
}

const actions = { openRoles: jest.fn(), openDomains: jest.fn(), openSkillsMatcher: jest.fn(), openProgrammeRequirements: jest.fn(), openProgramme: jest.fn() };

describe("text size on student surfaces (M4)", () => {
  it.each(["js1", "js2", "js3"] as const)("Before You Choose shows no text under 12px for %s", async (stage) => {
    show(
      <>
        <BeforeYouChoosePanel stage={stage} userId="u1" actions={actions} />
        <BeforeYouChooseHomeCard stage={stage} userId="u1" onOpen={jest.fn()} />
      </>,
    );
    await waitFor(() => expect(screen.getAllByText(/BEFORE YOU CHOOSE/).length).toBe(2));
    expect(smallTexts()).toEqual([]);
  });

  it("the starting-point card and its Selected badge are at least 12px", () => {
    show(<OptionCard icon="map" title="JS1 Student" subtitle="Explore fields" selected onPress={jest.fn()} />);
    expect(screen.getByText("Selected", { includeHiddenElements: true })).toBeTruthy();
    expect(smallTexts()).toEqual([]);
  });

  it("small shared buttons keep a readable label", () => {
    show(<SifterButton label="Select" size="sm" onPress={jest.fn()} />);
    expect(smallTexts()).toEqual([]);
  });

  // FontSize.xs is 9px and FontSize.sm is 11px, so neither belongs on these screens.
  it.each([
    "src/components/careerIntelligence/BeforeYouChoosePanel.tsx",
    "src/components/careerIntelligence/BeforeYouChooseHomeCard.tsx",
    "src/components/careerIntelligence/JsDeviceOnlyNote.tsx",
    "src/components/careerIntelligence/TypeSurfacePrompt.tsx",
    "src/components/careerIntelligence/CareerDisclaimer.tsx",
    "src/components/careerIntelligence/ExploreGuide.tsx",
    "src/components/careerIntelligence/RedesignPrimitives.tsx",
    "src/components/careerIntelligence/DataStateView.tsx",
    "src/components/home/StageHome.tsx",
    "src/components/home/GraduateHome.tsx",
    "src/components/home/ProfessionalHome.tsx",
    "src/components/onboarding/primitives.tsx",
    "src/components/onboarding/JuniorSecondarySetupForm.tsx",
    "src/components/onboarding/LiveAdmissionSearchField.tsx",
    "src/components/LocalLegalNotice.tsx",
    "src/screens/onboarding/AccountTypeGate.tsx",
    "src/screens/OnboardingFlow.tsx",
    "src/screens/CareerHomeScreen.tsx",
    "src/screens/ExploreScreen.tsx",
    "src/screens/OpportunitiesScreen.tsx",
    "src/screens/ProfileScreen.tsx",
    "src/screens/MyWorldScreen.tsx",
    "src/screens/careerIntelligence/DomainExplorerScreen.tsx",
    "src/screens/careerIntelligence/EntrepreneurshipPathwayScreen.tsx",
  ])("%s declares no text size under 12px", (file) => {
    const src = read(file);
    expect(src.match(/FontSize\.(xs|sm)\b/g) ?? []).toEqual([]);
    const literals = [...src.matchAll(/fontSize: *(\d+(?:\.\d+)?)/g)].map((m) => Number(m[1]));
    expect(literals.filter((n) => n < MIN_TEXT)).toEqual([]);
  });
});

describe("touch targets (M6)", () => {
  const os = Platform.OS;
  afterEach(() => { mockWidth = 390; mockUser = { id: "u1", auth_provider: "email", account_type: "student" }; Platform.OS = os; });

  it("only lets a control go compact on a desktop web layout", () => {
    expect(controlMinHeight(32, { isWeb: true, isDesktop: true })).toBe(32);
    expect(controlMinHeight(32, { isWeb: true, isDesktop: false })).toBe(TOUCH_TARGET_MIN);
    expect(controlMinHeight(32, { isWeb: false, isDesktop: true })).toBe(TOUCH_TARGET_MIN);
  });

  it.each([[360, 44], [390, 44], [768, 44], [1280, 32]])("filter chips at %ipx web are at least %ipx", (width, min) => {
    Platform.OS = "web";
    at(width);
    show(<FilterChip label="All" onPress={jest.fn()} />);
    const style = pressable("All");
    expect(style.minHeight).toBe(min);
    expect(style.minWidth).toBe(min);
  });

  it.each([false, true])("the retry button is a full target (compact: %s)", (compact) => {
    show(
      <DataStateView state={{ status: "error", data: null } as any} onRetry={jest.fn()} compact={compact}>
        {() => null}
      </DataStateView>,
    );
    const style = pressable("Try again");
    expect(style.minHeight).toBeGreaterThanOrEqual(44);
    expect(style.minWidth).toBeGreaterThanOrEqual(44);
  });

  it("the help trigger, section actions and search input are full targets", () => {
    show(
      <>
        <ExploreGuide isGuest={false} />
        <SectionLabel action="See all" onAction={jest.fn()}>Fields</SectionLabel>
        <SearchBar value="" onChangeText={jest.fn()} placeholder="Find" />
      </>,
    );
    expect(pressable("How Sifter works").minHeight).toBeGreaterThanOrEqual(44);
    expect(pressable("See all").minHeight).toBeGreaterThanOrEqual(44);
    const input = StyleSheet.flatten(screen.getByPlaceholderText("Find").props.style) as any;
    expect(input.minHeight).toBeGreaterThanOrEqual(44);
  });

  it("the search clear button is a full target", () => {
    show(<SearchBar value="law" onChangeText={jest.fn()} />);
    const clear = screen.root.findAll((n: any) => typeof n.type !== "string" && typeof n.props?.onPress === "function" && n.props.hitSlop === 8)[0];
    expect(StyleSheet.flatten(clear.props.style)).toMatchObject({ minWidth: 44, minHeight: 44 });
  });

  it("Profile rows and links are full targets", () => {
    show(<ProfileScreen />);
    for (const label of ["Settings", "Explore guidance", "Delete account", "Sign out", "Choose guidance context"]) {
      expect([label, pressable(label).minHeight]).toEqual([label, 44]);
    }
  });

  it("Opportunities quick links are full targets", () => {
    show(<OpportunitiesScreen />);
    for (const label of ["Scholarships", "Application windows"]) {
      expect([label, pressable(label).minHeight]).toEqual([label, 44]);
    }
  });

  it("the guest My World button is a full target", () => {
    mockUser = { id: "g1", auth_provider: "guest" };
    show(<MyWorldScreen />);
    expect(pressable("Create account").minHeight).toBe(44);
  });

  it("secondary-school home routes can shrink and wrap instead of running off a phone", () => {
    show(
      <StageHome
        stage={{ key: "early_secondary", label: "SS2" } as any}
        routes={[{ key: "subjects", mode: "subjects", title: "Start with my subjects", body: "View subjects" } as any]}
        subjectReason={null}
        onOpenRoute={jest.fn()}
        onOpenProgramme={jest.fn()}
        onEditStage={jest.fn()}
      />,
    );
    const style = pressable("Start with my subjects");
    expect(style).toMatchObject({ flex: 1, minWidth: 0 });
    expect(pressable("Edit").minWidth).toBeGreaterThanOrEqual(44);
  });
});

describe("mobile web navigation (M5)", () => {
  const css = read("web/src/styles.css");
  /** Declarations for `selector`, limited to rules inside `query`. */
  const rules = (query: string, selector: string) => {
    let out = "";
    for (let i = css.indexOf(query); i >= 0; i = css.indexOf(query, i + 1)) {
      let depth = 0;
      let end = css.indexOf("{", i);
      const start = end + 1;
      do { if (css[end] === "{") depth++; if (css[end] === "}") depth--; end++; } while (depth);
      for (const m of css.slice(start, end - 1).matchAll(/([^{}]+)\{([^{}]*)\}/g)) if (m[1].trim() === selector) out += m[2];
    }
    return out;
  };

  /** Advance width of `text` in the bundled bold Inter, read from the font's cmap and hmtx tables. */
  const font = fs.readFileSync(path.join(root, "node_modules/@expo-google-fonts/inter/700Bold/Inter_700Bold.ttf"));
  const table = (tag: string) => {
    for (let i = 0; i < font.readUInt16BE(4); i++) {
      const at = 12 + i * 16;
      if (font.toString("latin1", at, at + 4) === tag) return font.readUInt32BE(at + 8);
    }
    throw new Error(`no ${tag} table`);
  };
  const glyph = (code: number) => {
    const cmap = table("cmap");
    for (let i = 0; i < font.readUInt16BE(cmap + 2); i++) {
      const sub = cmap + font.readUInt32BE(cmap + 8 + i * 8);
      if (font.readUInt16BE(sub) !== 4) continue;
      const seg2 = font.readUInt16BE(sub + 6);
      for (let k = 0; k < seg2; k += 2) {
        if (font.readUInt16BE(sub + 14 + k) < code) continue;
        const start = font.readUInt16BE(sub + 16 + seg2 + k);
        const delta = font.readUInt16BE(sub + 16 + seg2 * 2 + k);
        const rangeAt = sub + 16 + seg2 * 3 + k;
        const range = font.readUInt16BE(rangeAt);
        if (start > code) break;
        if (!range) return (code + delta) & 0xffff;
        return (font.readUInt16BE(rangeAt + range + (code - start) * 2) + delta) & 0xffff;
      }
    }
    throw new Error(`no glyph for ${code}`);
  };
  const textWidth = (text: string, size: number) => {
    const count = font.readUInt16BE(table("hhea") + 34);
    const units = font.readUInt16BE(table("head") + 18);
    const advances = [...text].map((c) => font.readUInt16BE(table("hmtx") + Math.min(glyph(c.charCodeAt(0)), count - 1) * 4));
    return (advances.reduce((a, b) => a + b, 0) / units) * size;
  };
  const px = (source: string, pattern: RegExp) => {
    const m = source.match(pattern);
    if (!m) throw new Error(`${pattern} not found`);
    return Number(m[1]);
  };
  /** Items per row, following the browser's flex-wrap line breaking. */
  const rows = (viewport: number) => {
    const nav = rules("@media (max-width: 760px)", ".platform-nav");
    const item = rules("@media (max-width: 760px)", ".platform-nav a");
    const side = px(rules("@media (max-width: 760px)", ".platform-sidebar"), /padding: \d+px (\d+)px/);
    const gap = px(nav, /gap: (\d+)px/);
    const pad = px(item, /padding: (?:\d+px )?(\d+)px/);
    const basis = px(item, /flex: 1 0 (\d+)%/) / 100;
    const size = px(css, /\.platform-nav a \{[^}]*font-size: (\d+)px/);
    const labels = [...read("web/src/WebApp.tsx").match(/const PLATFORM_NAV[\s\S]*?\n\];/)![0].matchAll(/label: "([^"]+)"/g)].map((m) => m[1]);
    expect(labels).toHaveLength(6);
    const available = viewport - side * 2;
    const out: number[] = [];
    let used = Infinity;
    for (const label of labels) {
      const width = Math.max(available * basis, textWidth(label, size) + pad * 2);
      if (used + gap + width > available) { out.push(1); used = width; }
      else { out[out.length - 1]++; used += gap + width; }
    }
    return out;
  };

  it("wraps instead of scrolling sideways out of view", () => {
    const nav = rules("@media (max-width: 760px)", ".platform-nav");
    expect(nav).toMatch(/flex-wrap: wrap/);
    expect(nav).not.toMatch(/overflow/);
    // Larger text wraps to fewer items per row rather than overlapping its neighbour.
    expect(rules("@media (max-width: 760px)", ".platform-nav a")).toMatch(/min-width: max-content/);
  });

  it.each([320, 344, 360, 375, 390, 412, 430])("fits three labels per row at %ipx in the bundled Inter", (width) => {
    expect(rows(width)).toEqual([3, 3]);
  });

  it("lets a short landscape window scroll the fixed sidebar to Profile and Sign out", () => {
    expect(rules("@media (min-width: 761px)", ".platform-sidebar")).toMatch(/overflow: hidden auto/);
    expect(rules("@media (max-width: 1024px)", ".platform-sidebar-account .text-button, .platform-shell .global-search button")).toMatch(/min-height: 44px/);
  });

  it("anchors the mobile search suggestions to the toolbar, not a fixed page offset", () => {
    const drop = rules("@media (max-width: 760px)", ".global-search-dropdown");
    expect(rules("@media (max-width: 760px)", ".global-search-shell")).toMatch(/position: static/);
    expect(drop).toMatch(/top: calc\(100% - 4px\)/);
    expect(drop).not.toMatch(/position: fixed/);
  });

  it("gives every item a 44px box below the desktop layout", () => {
    expect(rules("@media (max-width: 1024px)", ".platform-nav a")).toMatch(/min-height: 44px/);
  });

  it("keeps a visible keyboard focus ring on links", () => {
    expect(css).toMatch(/a:focus-visible[^{]*\{ outline: 3px solid/);
    expect(css).not.toMatch(/\.platform-nav a[^{]*\{[^}]*outline: (none|0)/);
  });
});
