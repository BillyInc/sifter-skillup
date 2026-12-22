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

let mockWidth = 390;
jest.mock("react-native/Libraries/Utilities/useWindowDimensions", () => ({
  __esModule: true,
  default: () => ({ width: mockWidth, height: 844, scale: 2, fontScale: 1 }),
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

const actions = { openRoles: jest.fn(), openDomains: jest.fn(), openSkillsMatcher: jest.fn(), openProgrammeRequirements: jest.fn() };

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
  ])("%s declares no text size under 12px", (file) => {
    const src = read(file);
    expect(src.match(/FontSize\.(xs|sm)\b/g) ?? []).toEqual([]);
    const literals = [...src.matchAll(/fontSize: *(\d+(?:\.\d+)?)/g)].map((m) => Number(m[1]));
    expect(literals.filter((n) => n < MIN_TEXT)).toEqual([]);
  });
});

describe("touch targets (M6)", () => {
  const os = Platform.OS;
  afterEach(() => { mockWidth = 390; Platform.OS = os; });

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

  it("wraps so all destinations stay visible, with no sideways scroll strip", () => {
    const nav = rules("@media (max-width: 760px)", ".platform-nav");
    expect(nav).toMatch(/flex-wrap: wrap/);
    expect(nav).not.toMatch(/overflow/);
    const item = rules("@media (max-width: 760px)", ".platform-nav a");
    // Three per row; max-content lets a larger text size wrap to fewer per row.
    expect(item).toMatch(/flex: 1 0 calc\(\(100% - 12px\) \/ 3\)/);
    expect(item).toMatch(/min-width: max-content/);
  });

  it("gives every item a 44px box below the desktop layout", () => {
    expect(rules("@media (max-width: 1024px)", ".platform-nav a")).toMatch(/min-height: 44px/);
  });

  it("keeps a visible keyboard focus ring on links", () => {
    expect(css).toMatch(/a:focus-visible[^{]*\{ outline: 3px solid/);
    expect(css).not.toMatch(/\.platform-nav a[^{]*\{[^}]*outline: (none|0)/);
  });
});
