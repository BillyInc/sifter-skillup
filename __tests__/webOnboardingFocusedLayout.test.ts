import fs from "fs";
import path from "path";

const read = (rel: string) => fs.readFileSync(path.join(__dirname, "..", rel), "utf8");

/**
 * Account setup on the web is a focused layout: the app navigation, the
 * catalogue search and the shell Back are replaced by the brand, the signed-in
 * name and Sign out. The rendered result (sizes, tab order, browser Back) is
 * checked in a real browser; these pin the wiring so it cannot be dropped by a
 * later merge.
 */
describe("web onboarding focused layout", () => {
  const web = read("web/src/WebApp.tsx");
  const css = read("web/src/styles.css");

  it("derives the focused mode from the /onboarding route only, never for admin routes", () => {
    expect(web).toMatch(/const isOnboardingWorkspace = !isAdminRoute && route === "\/onboarding";/);
    expect(web).toContain("is-onboarding-workspace");
  });

  it("swaps the sidebar for a slim bar and drops the toolbar (search and Back) on that route", () => {
    expect(web).toMatch(/\{isOnboardingWorkspace \? <header className="onboarding-bar" data-focus-scope="onboarding">/);
    expect(web).toMatch(/\{isOnboardingWorkspace \? null : <header className="platform-toolbar">/);
    expect(web).toMatch(/const showPlatformBack = !isAdminRoute && !isOnboardingWorkspace &&/);
  });

  it("keeps Sign out reachable and makes it a full sign-out that clears the setup draft", () => {
    const bar = web.slice(web.indexOf('<header className="onboarding-bar"'), web.indexOf("</header>", web.indexOf('<header className="onboarding-bar"')));
    expect(bar).toContain("Sign out");
    // Same call as the sidebar's Sign out: no preserveLocalUserState, so the
    // draft (school, grades, access code) is cleared on a shared device.
    expect(bar).toContain("void signOut().then(() => go(\"/\", true))");
    expect(bar).not.toContain("preserveLocalUserState");
    // No app navigation inside the bar.
    expect(bar).not.toContain("PLATFORM_NAV");
    expect(bar).not.toContain("global-search");
  });

  it("still renders the regular navigation and search for every other route", () => {
    expect(web).toContain("{PLATFORM_NAV.map((item) =>");
    expect(web).toContain('<form className="global-search"');
    expect(web).toMatch(/<\/header> : !focusedGuidance \? <aside className="platform-sidebar">/);
  });

  it("styles the bar with 44px targets and no sidebar offset", () => {
    expect(css).toMatch(/\.platform-shell\.is-onboarding-workspace \.platform-main \{ margin-left: 0; \}/);
    expect(css).toMatch(/\.onboarding-bar-account \.text-button \{[^}]*min-height: 44px;/);
    expect(css).toMatch(/\.onboarding-bar \{[^}]*min-height: 64px;/);
  });

  it("does not run the leave guard on web through BackHandler", () => {
    const guard = read("src/components/onboarding/OnboardingBackGuard.tsx");
    expect(guard).toMatch(/Platform\.OS !== "android"\) return;\s+const handler = BackHandler\.addEventListener/);
    expect(guard).toContain("if (!event.isTrusted) return;");
  });
});
