/**
 * @jest-environment jsdom
 */
import React from "react";

jest.mock("react-native", () => jest.requireActual("react-native-web"));
jest.mock("@expo/vector-icons", () => ({ Feather: () => null }));

import { ProfessionalHome, type ProfessionalHomeProps } from "./ProfessionalHome";
import { click, mount, q, qa } from "../onboarding/domTestHarness";

function props(over: Partial<ProfessionalHomeProps> = {}): ProfessionalHomeProps {
  return {
    status: "ready",
    stack: { role: "Data analyst", items: ["SQL", "Excel"] },
    goal: "grow_current_role",
    onEditStack: jest.fn(),
    onSearchRoles: jest.fn(),
    onBrowseFields: jest.fn(),
    onOpenSkillsMatcher: jest.fn(),
    onOpenSaved: jest.fn(),
    ...over,
  };
}
const text = (el: HTMLElement) => el.textContent ?? "";
const tid = (c: HTMLElement, id: string) => q(c, `[data-testid="${id}"]`);

it("ready: shows the typed stack and goal, a device-only note, and no admission framing", () => {
  const m = mount(<ProfessionalHome {...props()} />);
  expect(text(tid(m.container, "professional-label")!)).toBe("Professional");
  expect(text(tid(m.container, "professional-role")!)).toBe("Current role: Data analyst");
  expect(text(tid(m.container, "professional-items")!)).toContain("SQL, Excel");
  expect(text(tid(m.container, "professional-goal")!)).toContain("Grow in my current role");
  expect(text(tid(m.container, "professional-device-note")!)).toMatch(/only/);
  expect(text(m.container)).not.toMatch(/admission|undergraduate|programme you completed|JAMB|UTME/i);
  m.unmount();
});

it("never promises an outcome: copy outside the disclaimer has no outcome words", () => {
  for (const goal of ["grow_current_role", "explore_transition"] as const) {
    const m = mount(<ProfessionalHome {...props({ goal })} />);
    const all = text(m.container).replace(/not a promise of a job, promotion or pay\./, "");
    expect(all).not.toMatch(/guarantee|will (get|land|earn|be hired)|salary|raise|hired|promoted|best match|you qualify/i);
    expect(text(m.container)).toMatch(/not a promise of a job, promotion or pay/);
    m.unmount();
  }
});

it("grow: next action searches roles with only the typed role", () => {
  const p = props();
  const m = mount(<ProfessionalHome {...p} />);
  click(tid(m.container, "professional-next-action")!);
  expect(p.onSearchRoles).toHaveBeenCalledWith("Data analyst");
  expect(p.onBrowseFields).not.toHaveBeenCalled();
  m.unmount();
});

it("transition: next action browses fields and roles", () => {
  const p = props({ goal: "explore_transition" });
  const m = mount(<ProfessionalHome {...p} />);
  expect(text(tid(m.container, "professional-goal")!)).toContain("Explore a transition");
  click(tid(m.container, "professional-next-action")!);
  expect(p.onBrowseFields).toHaveBeenCalled();
  expect(p.onSearchRoles).not.toHaveBeenCalled();
  m.unmount();
});

it("grow with no role typed: searches roles with no query", () => {
  const p = props({ stack: { items: ["SQL"] } });
  const m = mount(<ProfessionalHome {...p} />);
  expect(tid(m.container, "professional-role")).toBeNull();
  click(tid(m.container, "professional-next-action")!);
  expect(p.onSearchRoles).toHaveBeenCalledWith(undefined);
  m.unmount();
});

it("loading: labelled progress and no stack text", () => {
  const m = mount(<ProfessionalHome {...props({ status: "loading", stack: null, goal: undefined })} />);
  expect(q(m.container, '[role="progressbar"]')?.getAttribute("aria-label")).toBe("Loading your stack");
  expect(tid(m.container, "professional-role")).toBeNull();
  m.unmount();
});

it("empty: says nothing is saved on this device, invents nothing, still offers Edit", () => {
  const p = props({ status: "empty", stack: null, goal: undefined });
  const m = mount(<ProfessionalHome {...p} />);
  expect(text(tid(m.container, "professional-empty")!)).toMatch(/No stack is saved on this device/);
  expect(tid(m.container, "professional-items")).toBeNull();
  click(tid(m.container, "professional-edit")!);
  expect(p.onEditStack).toHaveBeenCalled();
  m.unmount();
});

it("says plainly that no stack-versus-role comparison is shown, and has labelled buttons", () => {
  const m = mount(<ProfessionalHome {...props()} />);
  expect(text(tid(m.container, "professional-compare-note")!)).toMatch(/not available yet/);
  for (const b of qa(m.container, '[role="button"]')) expect(b.getAttribute("aria-label") || b.textContent).toBeTruthy();
  expect(qa(m.container, '[role="heading"]').length).toBeGreaterThan(0);
  m.unmount();
});

it("saved options and skills matcher open their existing destinations", () => {
  const p = props();
  const m = mount(<ProfessionalHome {...p} />);
  click(tid(m.container, "professional-open-saved")!);
  click(tid(m.container, "professional-skills-matcher")!);
  expect(p.onOpenSaved).toHaveBeenCalled();
  expect(p.onOpenSkillsMatcher).toHaveBeenCalled();
  m.unmount();
});

it("discloses that searching sends the title, only next to the search button, and relabels Update", () => {
  const m = mount(<ProfessionalHome {...props()} />);
  expect(text(tid(m.container, "professional-search-disclosure")!)).toBe("Searching sends this title to our search service.");
  expect(text(tid(m.container, "professional-device-note")!)).toMatch(/Searching sends only the title you search for/);
  expect(text(tid(m.container, "professional-edit")!)).toBe("Update my stack");
  expect(text(tid(m.container, "professional-update-hint")!)).toBe("You'll choose Professional again; your saved stack will be filled in.");
  expect(text(m.container)).not.toMatch(/Edit my stack/);
  m.unmount();
  // Transition and no-role searches send no title, so no disclosure is shown.
  const t = mount(<ProfessionalHome {...props({ goal: "explore_transition" })} />);
  expect(tid(t.container, "professional-search-disclosure")).toBeNull();
  t.unmount();
  const n = mount(<ProfessionalHome {...props({ stack: { items: ["SQL"] } })} />);
  expect(tid(n.container, "professional-search-disclosure")).toBeNull();
  n.unmount();
});

it("says where the stack is kept, and offers the account version only when it differs", () => {
  const p = props({ storageNote: "Kept in the account.", onUseAccountVersion: jest.fn() });
  const m = mount(<ProfessionalHome {...p} />);
  expect(text(tid(m.container, "professional-device-note")!)).toBe("Kept in the account.");
  click(tid(m.container, "professional-use-account")!);
  expect(p.onUseAccountVersion).toHaveBeenCalledTimes(1);
  m.unmount();
  const none = mount(<ProfessionalHome {...props({ status: "empty", stack: null, goal: undefined, storageNote: null, emptyNote: "Nothing saved." })} />);
  expect(tid(none.container, "professional-device-note")).toBeNull();
  expect(tid(none.container, "professional-use-account")).toBeNull();
  expect(text(tid(none.container, "professional-empty")!)).toBe("Nothing saved.");
  none.unmount();
});

it("a hidden Save as a plan button leaves Home exactly as it was", () => {
  const Hidden = () => null;
  const without = mount(<ProfessionalHome {...props()} />);
  const before = without.container.innerHTML;
  without.unmount();
  const m = mount(<ProfessionalHome {...props({ savePlan: <Hidden /> })} />);
  expect(m.container.innerHTML).toBe(before);
  m.unmount();
});
