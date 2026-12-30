import fs from "fs";
import path from "path";

const read = (rel: string) => fs.readFileSync(path.join(__dirname, "..", rel), "utf8");

describe("admin selected-state accessibility wiring", () => {
  it("marks the active web admin nav item with aria-current=page and no other", () => {
    // The nav tree lives in AdminWebNav, shared by the sidebar and the drawer.
    const nav = read("src/screens/admin/AdminWebNav.tsx");
    expect(nav).toMatch(/className=\{item\.key === activeKey \? "active" : ""\} aria-current=\{item\.key === activeKey \? "page" : undefined\}/);
    expect(nav.match(/aria-current/g)).toHaveLength(1);
    expect(read("src/screens/admin/AdminShell.tsx")).not.toMatch(/aria-current/);
  });

  it("marks the active native admin nav row as selected", () => {
    const shell = read("src/screens/admin/AdminShell.tsx");
    expect(shell).toMatch(/accessibilityState=\{\{ selected: active \}\}/);
  });

  it("keeps the selected nav item and chip visible in forced-colors, not only by fill", () => {
    const css = read("src/styles/shared-web.css");
    expect(css).toMatch(/@media \(forced-colors: active\) \{[^@]*\.web-admin-nav-group button\[aria-current="page"\] \{[^}]*border: 3px solid Highlight/);
    // The chip sets borderColor inline, which beats a stylesheet rule; only !important makes the Highlight colour apply.
    expect(css).toMatch(/\.web-admin-shell \[role="button"\]\[aria-pressed="true"\] \{ border-color: Highlight !important; \}/);
  });

  it("uses the single onboarding focus ring across the admin shell", () => {
    const css = read("src/styles/shared-web.css");
    expect(css).toMatch(/\.web-admin-shell :focus-visible \{ outline: 3px solid var\(--focus-ring\); outline-offset: 2px; \}/);
  });

  it("gates the web-only aria-pressed like the other web-only props", () => {
    const a11y = read("src/components/onboarding/a11y.tsx");
    expect(a11y).toMatch(/Platform\.OS === "web" \? \{ "aria-pressed": selected \} : null/);
  });
});
