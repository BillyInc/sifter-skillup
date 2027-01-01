/**
 * Web admin navigation DOM: landmark, labelled group lists, one current row,
 * unique ids across the sidebar and the drawer, native-button keyboard
 * behaviour, and the 44px / forced-colours / focus CSS.
 * @jest-environment jsdom
 */
import fs from "fs";
import path from "path";
import React, { act } from "react";
import { createRoot } from "react-dom/client";

import { getAdminNavGroups } from "../src/lib/adminNav";
import { AdminWebNav } from "../src/screens/admin/AdminWebNav";

jest.mock("../src/components/icons/GlyphIcon", () => ({ GlyphIcon: () => null }));

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const read = (rel: string) => fs.readFileSync(path.join(__dirname, "..", rel), "utf8");
const groups = getAdminNavGroups({ organizationType: "secondary_school", role: "owner" });

const mounted: { unmount: () => void; el: HTMLElement }[] = [];
function mount(node: React.ReactNode) {
  const el = document.createElement("div");
  document.body.appendChild(el);
  const root = createRoot(el);
  act(() => root.render(node));
  mounted.push({ unmount: () => act(() => root.unmount()), el });
  return el;
}
afterEach(() => {
  while (mounted.length) {
    const m = mounted.pop()!;
    m.unmount();
    m.el.remove();
  }
});

const nameOf = (el: Element) => {
  const ids = el.getAttribute("aria-labelledby");
  return ids ? ids.split(" ").map((id) => document.getElementById(id)?.textContent ?? "").join(" ") : el.getAttribute("aria-label");
};

function Moving() {
  const [key, setKey] = React.useState("students");
  return <><button id="go" onClick={() => setKey("learning-interest")} /><AdminWebNav groups={groups} activeKey={key} idPrefix="sidebar" onNavigate={() => {}} /></>;
}

/** Opens Manage and Intelligence, which start closed. */
const openAll = (el: Element) => el.querySelectorAll<HTMLButtonElement>('button[aria-expanded="false"]').forEach((b) => act(() => b.click()));

describe("AdminWebNav DOM", () => {
  it("shows four entries and the account at first, and opens a group in place", () => {
    const el = mount(<AdminWebNav groups={groups} activeKey="guidance" idPrefix="sidebar" onNavigate={() => {}} />);
    const buttons = () => Array.from(el.querySelectorAll("button")).map((b) => (b.querySelector("span[id]") ?? b).textContent);
    expect(buttons()).toEqual(["Home", "Explore", "Manage", "Intelligence", "Feedback", "Account settings"]);
    const manage = el.querySelector<HTMLElement>("#sidebar-nav-group-manage")!;
    act(() => manage.click());
    expect(buttons()).toContain("Students");
    act(() => manage.click());
    expect(buttons()).not.toContain("Students");
  });

  it("starts with the group of the current page open, and opens the next page's group", () => {
    const el = mount(<Moving />);
    const shown = (name: string) => Array.from(el.querySelectorAll("li")).some((li) => li.textContent === name);
    expect([shown("Students"), shown("Learner interest")]).toEqual([true, false]);
    act(() => el.querySelector<HTMLButtonElement>("#go")!.click());
    expect(shown("Learner interest")).toBe(true);
  });

  it("is one named nav landmark with a labelled list per group, in order", () => {
    const el = mount(<AdminWebNav groups={groups} activeKey="guidance" idPrefix="sidebar" onNavigate={() => {}} />);
    const navs = el.querySelectorAll("nav");
    expect(navs).toHaveLength(1);
    expect(navs[0].getAttribute("aria-label")).toBe("Administrator navigation");
    openAll(el);
    const lists = Array.from(el.querySelectorAll("ul"));
    expect(lists.map(nameOf)).toEqual(["Home", "Explore", "Manage", "Intelligence", "Account"]);
    expect(lists.every((ul) => ul.getAttribute("role") === "list")).toBe(true);
    // Every row is a real button inside a list item; none is a link-less div.
    const rows = Array.from(el.querySelectorAll("li > button"));
    expect(rows.map((b) => b.textContent)).toEqual(groups.flatMap((g) => g.items.map((i) => i.label)));
    expect(el.querySelectorAll("li").length).toBe(rows.length);
  });

  it("marks exactly one row as the current page", () => {
    const el = mount(<AdminWebNav groups={groups} activeKey="students" idPrefix="sidebar" onNavigate={() => {}} />);
    const current = el.querySelectorAll('[aria-current="page"]');
    expect(current).toHaveLength(1);
    expect(current[0].textContent).toBe("Students");
    expect(current[0].className).toBe("active");
  });

  it("names the landmark from the label prop so two instances can differ", () => {
    const wrap = mount(
      <>
        <AdminWebNav groups={groups} activeKey="guidance" idPrefix="sidebar" onNavigate={() => {}} />
        <AdminWebNav groups={groups} activeKey="guidance" idPrefix="drawer" onNavigate={() => {}} label="Administrator navigation menu" />
      </>,
    );
    const names = Array.from(wrap.querySelectorAll("nav")).map((n) => n.getAttribute("aria-label"));
    expect(names).toEqual(["Administrator navigation", "Administrator navigation menu"]);
    expect(new Set(names).size).toBe(2);
  });

  it("marks no row current when the page is not a nav destination", () => {
    const el = mount(<AdminWebNav groups={groups} activeKey={null} idPrefix="sidebar" onNavigate={() => {}} />);
    expect(el.querySelectorAll("[aria-current]")).toHaveLength(0);
    expect(el.querySelectorAll(".active")).toHaveLength(0);
  });

  it("keeps ids and group names unique when the sidebar and drawer render together", () => {
    const wrap = mount(
      <>
        <AdminWebNav groups={groups} activeKey="guidance" idPrefix="sidebar" onNavigate={() => {}} />
        <AdminWebNav groups={groups} activeKey="guidance" idPrefix="drawer" onNavigate={() => {}} />
      </>,
    );
    const ids = Array.from(wrap.querySelectorAll("[id]")).map((n) => n.id);
    expect(new Set(ids).size).toBe(ids.length);
    openAll(wrap);
    const lists = Array.from(wrap.querySelectorAll("ul"));
    expect(lists.map(nameOf)).toEqual([...["Home", "Explore", "Manage", "Intelligence", "Account"], ...["Home", "Explore", "Manage", "Intelligence", "Account"]]);
  });

  it("activates a row with a click and passes the item through; rows are native focusable buttons", () => {
    const onNavigate = jest.fn();
    const el = mount(<AdminWebNav groups={groups} activeKey="guidance" idPrefix="sidebar" onNavigate={onNavigate} />);
    openAll(el);
    const students = Array.from(el.querySelectorAll("button")).find((b) => b.textContent === "Students")!;
    expect(students.tagName).toBe("BUTTON");
    expect(students.getAttribute("tabindex")).toBeNull();
    expect(students.hasAttribute("disabled")).toBe(false);
    act(() => students.click());
    expect(onNavigate).toHaveBeenCalledTimes(1);
    expect(onNavigate.mock.calls[0][0].key).toBe("students");
    // Tab order is document order: Home first, Account last.
    const order = Array.from(el.querySelectorAll("button")).map((b) => b.textContent);
    expect(order[0]).toBe("Home");
    expect(order.slice(-2)).toEqual(["Feedback", "Account settings"]);
  });

  it("renders no counts or badges in the nav", () => {
    const el = mount(<AdminWebNav groups={groups} activeKey="guidance" idPrefix="sidebar" onNavigate={() => {}} />);
    expect(el.textContent).not.toMatch(/\d/);
    expect(el.querySelectorAll("small")).toHaveLength(0);
  });
});

describe("nav styling and shell wiring", () => {
  const css = read("src/styles/shared-web.css");
  const shell = read("src/screens/admin/AdminShell.tsx");

  it("sizes every nav row and the sign-out button to a 44px target at all widths", () => {
    expect(css).toMatch(/\.web-admin-nav-group button, \.web-admin-account button \{[^}]*min-height: 44px/);
    expect(css).toMatch(/\.web-admin-account button \{ min-height: 44px; \}/);
  });

  it("resets the group lists so the rows look like the former stacked buttons", () => {
    expect(css).toMatch(/\.web-admin-nav-group > ul \{ display: grid; gap: 4px; margin: 0; padding: 0; list-style: none; \}/);
  });

  it("shows scroll-edge shadows on the nav region while keeping 44px rows", () => {
    expect(css).toMatch(/\.web-admin-nav \{ background: [^}]*background-attachment: local, local, scroll, scroll; \}/);
    expect(css).toMatch(/overscroll-behavior: contain/);
  });

  it("keeps the forced-colours current-row ring and the shared focus ring", () => {
    expect(css).toMatch(/\.web-admin-nav-group button\[aria-current="page"\] \{[^}]*border: 3px solid Highlight/);
    expect(css).toMatch(/\.web-admin-shell :focus-visible \{ outline: 3px solid var\(--focus-ring\)/);
  });

  it("adds no animation to the nav, so reduced-motion needs no extra rule", () => {
    const navRules = css.split("\n").filter((l) => /web-admin-nav/.test(l)).join("\n");
    expect(navRules).not.toMatch(/transition|animation|(^|[\s;{])transform\s*:/);
  });

  it("renders the one nav tree in both the sidebar and the drawer, with distinct id prefixes", () => {
    expect(shell).toContain('{renderNav("sidebar")}');
    expect(shell).toContain('{renderNav("drawer")}');
    expect(shell).toContain("<AdminWebNav groups={groups} activeKey={activeKey} idPrefix={idPrefix} onNavigate={onNavigate} label=");
  });

  it("mounts the drawer only while the sidebar is hidden (narrow, or focused guidance), and closes it on widening", () => {
    // The media query mirrors the stylesheet's sidebar breakpoint exactly.
    expect(shell).toContain('const NARROW_QUERY = "(max-width: 900px)";');
    expect(css).toMatch(/@media \(max-width: 900px\) \{ \.web-admin-sidebar \{ display: none; \}/);
    expect(shell).toContain("const usesDrawer = narrow || focusedGuidance;");
    expect(shell).toContain("const drawerActive = drawerOpen && usesDrawer;");
    expect(shell).toContain("{drawerActive ? <div className=\"web-admin-drawer-layer\">");
    expect(shell).toContain("if (drawerOpen && !usesDrawer) onDrawerClose();");
    // CSS belt and braces if a drawer ever outlives the effect.
    expect(css).toMatch(/@media \(min-width: 901px\) \{ \.web-admin-shell:not\(\.is-focused\) \.web-admin-drawer-layer \{ display: none; \} \}/);
    expect(css).not.toMatch(/@media \(min-width: 901px\) \{ \.web-admin-drawer-layer/);
    // Focused guidance has no sidebar at any width, so its menu button always shows on screen.
    expect(css).toMatch(/@media screen \{ \.web-admin-shell\.is-focused \.web-admin-menu \{ display: inline-flex;/);
  });

  it("gives the sidebar and the drawer different landmark names, and the close button only to the drawer", () => {
    expect(shell).toContain('label={idPrefix === "drawer" ? "Administrator navigation menu" : "Administrator navigation"}');
    expect(shell).toContain('aria-label="Administrator sidebar"');
    expect(shell).toContain('aria-label="Administrator navigation drawer"');
    expect(shell).toContain('{idPrefix === "drawer" ? <button className="web-admin-close"');
  });

  it("renders the heading from the same value that feeds the document title", () => {
    expect(shell).toContain("<h1>{heading}</h1>");
  });

  it("keeps Sign out in the sidebar and drawer, and Delete account out of the shell", () => {
    expect(shell).toContain("<button onClick={onSignOut}>Sign out</button>");
    expect(shell).not.toMatch(/Delete account/);
  });

  it("takes the current row from activeAdminNavKey, not a per-audience fallback row", () => {
    expect(shell).toContain("activeAdminNavKey(navGroups, pathname, { mode: readParam(searchParams?.mode) })");
    expect(shell).not.toMatch(/homeKey/);
  });

  it("no longer puts the member's role into a nav group title", () => {
    expect(read("src/lib/adminNav.ts")).not.toMatch(/ workspace`|Read-only workspace|Provider workspace/);
  });
});
