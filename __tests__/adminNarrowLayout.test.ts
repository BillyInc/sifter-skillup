/**
 * Admin rows that were cut off or squeezed at 320px. jsdom has no layout, so
 * these check the style that lets each one shrink or wrap.
 */
import { readFileSync } from "fs";
import { join } from "path";

const screen = (name: string) => readFileSync(join(__dirname, "../src/screens/admin", name), "utf8");
const styleOf = (source: string, name: string) => source.match(new RegExp(`\\b${name}: \\{([^}]*)\\}`))?.[1] ?? "";

describe("admin layout at phone widths", () => {
  it("Profile + team wraps the counts below the name instead of squeezing the name", () => {
    const source = screen("InstitutionProfileScreen.tsx");
    expect(styleOf(source, "hero")).toContain('flexWrap: "wrap"');
    expect(styleOf(source, "heroCopy")).toMatch(/flexGrow: 1, flexShrink: 1, flexBasis: 220/);
    expect(styleOf(source, "panel").replace(/\s+/g, " ")).toContain("flexShrink: 1, flexBasis: 300, minWidth: 0");
    expect(source).toMatch(/<View style=\{styles\.heroCopy\}>\s*<Text[^>]*styles\.kicker/);
  });

  it("Learner interest headings and school names fit a page narrower than 280px", () => {
    const source = screen("LearningInterestScreen.tsx");
    expect(styleOf(source, "headingCopy")).toMatch(/flexShrink: 1, flexBasis: 280, minWidth: 0/);
    expect(styleOf(source, "panelCopy")).toContain("flexShrink: 1");
    expect(styleOf(source, "chip")).toContain('maxWidth: "100%"');
    expect(source).toContain("<View style={styles.panelHeading}><View style={styles.panelCopy}>");
  });

  it.each(["FindStudent", "OwnProgrammes"])("the Home search field in %s can shrink", (name) => {
    expect(styleOf(readFileSync(join(__dirname, `../src/components/admin/${name}.tsx`), "utf8"), "input")).toContain("minWidth: 0");
  });

  it("the drawer header keeps its height, so the close button is not covered", () => {
    const css = readFileSync(join(__dirname, "../src/styles/shared-web.css"), "utf8");
    expect(css).toMatch(/^\.web-admin-brand \{[^}]*flex-shrink: 0;/m);
  });
});
