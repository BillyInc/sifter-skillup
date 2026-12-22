import fs from "fs";
import path from "path";
import { institutionTypeLabel, isAdminHomePath } from "../src/lib/adminAudience";

const read = (rel: string) => fs.readFileSync(path.join(__dirname, "..", rel), "utf8");

describe("isAdminHomePath", () => {
  it("treats Guidance as home for school and provider audiences, not Explore", () => {
    expect(isAdminHomePath("/guidance", "school")).toBe(true);
    expect(isAdminHomePath("/admin/guidance", "school")).toBe(true);
    expect(isAdminHomePath("/workspace-explore", "school")).toBe(false);
    expect(isAdminHomePath("/admin/workspace-explore", "school")).toBe(false);
    expect(isAdminHomePath("/admin/analytics", "school")).toBe(false);
  });

  it("treats the dashboard as home for universities only", () => {
    expect(isAdminHomePath("/admin/dashboard", "university")).toBe(true);
    expect(isAdminHomePath("/admin/guidance", "university")).toBe(false);
    expect(isAdminHomePath("/admin/dashboard", "school")).toBe(false);
  });

  it("keeps Back on a student's guidance page, which also ends in /guidance", () => {
    expect(isAdminHomePath("/students/u-1/guidance", "school")).toBe(false);
    expect(isAdminHomePath("/admin/students/u-1/guidance", "school")).toBe(false);
    expect(isAdminHomePath("/admin/guidance-start", "school")).toBe(false);
    expect(isAdminHomePath("", "school")).toBe(false);
    expect(isAdminHomePath(undefined, "university")).toBe(false);
  });
});

describe("institutionTypeLabel", () => {
  it("maps the record keys to the organisation names used in onboarding", () => {
    expect(institutionTypeLabel("secondary_school")).toBe("Secondary school");
    expect(institutionTypeLabel("university")).toBe("University");
    expect(institutionTypeLabel("tutorial_centre")).toBe("Tutorial centre");
    expect(institutionTypeLabel("jamb_cafe")).toBe("JAMB café");
  });

  it("never shows underscores for an unrecognised key, and is empty for none", () => {
    expect(institutionTypeLabel("polytechnic_campus")).toBe("Polytechnic campus");
    expect(institutionTypeLabel("")).toBe("");
    expect(institutionTypeLabel(null)).toBe("");
  });
});

describe("admin shell wiring", () => {
  const shell = read("src/screens/admin/AdminShell.tsx");

  it("uses isAdminHomePath to hide Back on home", () => {
    expect(shell).toMatch(/isAdminHomePath\(pathname, audience\)/);
  });

  it("keeps Back / Exit guidance on the home path during a focused-guidance session", () => {
    expect(shell).toMatch(/const isHome = !focusedGuidance && isAdminHomePath\(pathname, audience\)/);
  });

  it("sizes the web Back and the sign-out dialog buttons to 44px at every width", () => {
    const css = read("src/styles/shared-web.css");
    expect(css).toMatch(/\.web-admin-back, \.web-admin-menu, \.web-admin-close \{ min-height: 44px; padding: 0 11px;/);
    expect(css).toMatch(/\.web-admin-modal button \{ min-height: 44px;/);
  });

  it("no longer offers Delete account in the sidebar or the shell, only Sign out", () => {
    expect(shell).not.toMatch(/Delete account/);
    expect(shell).not.toMatch(/deleteAccount/);
    expect(shell).not.toContain("web-admin-account\">\n        <button onClick={onSignOut}>Sign out</button>\n        <button");
    expect(read("src/screens/admin/InstitutionProfileScreen.tsx")).toContain("<DeleteAccountSection />");
  });

  it("names the header search for what it searches, in both the web and native chrome", () => {
    expect(shell).not.toContain("admin catalogue");
    expect(shell.match(/Search the Explore catalogue/g)).toHaveLength(2);
    expect(shell.match(/Search programmes, universities, domains, roles or tools…/g)).toHaveLength(2);
    // The Explore page's own box no longer shares the shell search's accessible name.
    expect(read("src/screens/admin/AdminExplorePage.tsx")).not.toContain('accessibilityLabel="Search the admin catalogue"');
  });

  it("sizes the header search and Back to a 44px target", () => {
    const css = read("src/styles/shared-web.css");
    expect(css).toMatch(/\.web-admin-global-search input \{ width: 100%; min-height: 44px;/);
    expect(css).toMatch(/\.web-admin-global-search button \{ min-height: 44px;/);
    expect(shell).toMatch(/adminSearchInput: \{[^}]*minHeight: 44/);
    expect(shell).toMatch(/adminSearchButton: \{ minHeight: 44/);
    expect(shell).toMatch(/backBtn: \{\s*minHeight: 44/);
  });
});
