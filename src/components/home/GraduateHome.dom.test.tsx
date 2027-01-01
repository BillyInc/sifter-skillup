/**
 * @jest-environment jsdom
 */
import React from "react";

jest.mock("react-native", () => jest.requireActual("react-native-web"));
jest.mock("@expo/vector-icons", () => ({ Feather: () => null }));

import { GraduateHome, type GraduateHomeProps } from "./GraduateHome";
import { groupProgrammeConnections } from "../../lib/homeStage";
import { click, mount, q, qa } from "../onboarding/domTestHarness";

const groups = groupProgrammeConnections([
  { domainId: "d1", domainName: "Domain One", matchType: "direct" },
  { domainId: "d2", domainName: "Domain Two", matchType: "functional" },
  { domainId: "d3", domainName: "Domain Three", matchType: "adjacent" },
]);

function props(over: Partial<GraduateHomeProps> = {}): GraduateHomeProps {
  return {
    programme: { university: "Uni A", programme: "Sociology" },
    programmeHref: "/(tabs)/explore/programme/j1",
    connections: groups,
    connectionsStatus: "ready",
    onOpenProgramme: jest.fn(),
    onEdit: jest.fn(),
    onRetryConnections: jest.fn(),
    onOpenDomain: jest.fn(),
    onOpenSkillsMatcher: jest.fn(),
    ...over,
  };
}

const text = (el: HTMLElement) => el.textContent ?? "";

it("is a graduate page: programme route and skills route are separate, in the existing shell", () => {
  const m = mount(<GraduateHome {...props()} />);
  expect(text(q(m.container, '[data-testid="graduate-label"]')!)).toBe("Graduate");
  expect(text(q(m.container, '[data-testid="graduate-programme-name"]')!)).toBe("Uni A · Sociology");
  const prog = q(m.container, '[data-testid="graduate-programme"]')!;
  const skills = q(m.container, '[data-testid="graduate-skills"]')!;
  expect(prog.contains(skills)).toBe(false);
  expect(skills.contains(prog)).toBe(false);
  // Programme connections are not inside the skills block, and vice versa.
  expect(skills.querySelector('[data-testid="graduate-connections"]')).toBeNull();
  expect(text(m.container)).not.toMatch(/undergraduate|my learning stage/i);
  m.unmount();
});

it("shows Direct, Functional and Adjacent with their unchanged meanings and a no-ranking note", () => {
  const m = mount(<GraduateHome {...props()} />);
  const t = text(q(m.container, '[data-testid="graduate-connections"]')!);
  expect(t).toContain("Direct");
  expect(t).toContain("The programme's stated purpose is the domain's core function.");
  expect(t).toContain("The curriculum content maps into the domain even though the title points elsewhere.");
  expect(t).toContain("Foundational or transferable overlap only; bridging skills are needed first.");
  expect(text(q(m.container, '[data-testid="graduate-relationship-note"]')!)).toMatch(/not a ranking of pay, demand or suitability/);
  m.unmount();
});

it("opens a domain with its relationship, and wires every action", () => {
  const p = props();
  const m = mount(<GraduateHome {...p} />);
  click(q(m.container, '[data-testid="home-domain-d2"]')!);
  expect(p.onOpenDomain).toHaveBeenCalledWith("d2", "functional");
  click(q(m.container, '[data-testid="graduate-open-programme"]')!);
  expect(p.onOpenProgramme).toHaveBeenCalledTimes(1);
  click(q(m.container, '[data-testid="graduate-skills-matcher"]')!);
  expect(p.onOpenSkillsMatcher).toHaveBeenCalledTimes(1);
  click(q(m.container, '[data-testid="graduate-edit"]')!);
  expect(p.onEdit).toHaveBeenCalledTimes(1);
  // One control: a real Edit, not a restart.
  expect(text(q(m.container, '[data-testid="graduate-edit"]')!)).toBe("Edit");
  expect(q(m.container, '[data-testid="graduate-start-over"]')).toBeNull();
  expect(text(m.container)).not.toMatch(/start over/i);
  m.unmount();
});

it("keeps a wish to learn apart from a skill the graduate has", () => {
  const m = mount(<GraduateHome {...props()} />);
  expect(text(q(m.container, '[data-testid="graduate-skills"]')!)).toMatch(/not treated as having it/);
  m.unmount();
});

it.each([
  ["no_programme", /Add it to see the domains/],
  ["no_identity", /added by name only/],
  ["unavailable", /could not be loaded/],
  ["none", /No domain links are recorded/],
] as const)("%s shows an honest note and no connection list", (status, re) => {
  const m = mount(
    <GraduateHome
      {...props({
        connectionsStatus: status,
        connections: [],
        programme: status === "no_programme" ? { university: null, programme: null } : { university: null, programme: "Sociology" },
      })}
    />,
  );
  expect(text(q(m.container, '[data-testid="graduate-programme-note"]')!)).toMatch(re);
  expect(q(m.container, '[data-testid="graduate-connections"]')).toBeNull();
  // The skills route stays available in every state.
  expect(q(m.container, '[data-testid="graduate-skills-matcher"]')).not.toBeNull();
  m.unmount();
});

it("shows a labelled spinner while connections load, with no note and no list", () => {
  const m = mount(<GraduateHome {...props({ connectionsStatus: "loading", connections: [] })} />);
  expect(q(m.container, '[aria-label="Loading programme connections"]')).not.toBeNull();
  expect(q(m.container, '[data-testid="graduate-programme-note"]')).toBeNull();
  expect(q(m.container, '[data-testid="graduate-connections"]')).toBeNull();
  m.unmount();
});

it("offers no open-programme action without a programme route and invents nothing", () => {
  const m = mount(
    <GraduateHome
      {...props({ programmeHref: null, programme: { university: null, programme: null }, connectionsStatus: "no_programme", connections: [] })}
    />,
  );
  expect(q(m.container, '[data-testid="graduate-open-programme"]')).toBeNull();
  expect(q(m.container, '[data-testid="graduate-programme-name"]')).toBeNull();
  expect(q(m.container, '[data-testid="graduate-edit-programme"]')).toBeNull();
  m.unmount();
});

it("never shows Confidence or Evidence fields or an outcome promise", () => {
  const m = mount(<GraduateHome {...props()} />);
  expect(text(m.container)).not.toMatch(/confidence|evidence|you will (get|become)|salary|promotion|job offer/i);
  expect(qa(m.container, "h1,h2,h3,[role=header]").length).toBeGreaterThan(0);
  m.unmount();
});

it("a saved programme without a programme route has no open action", () => {
  const m = mount(<GraduateHome {...props({ programmeHref: null })} />);
  expect(text(q(m.container, '[data-testid="graduate-programme-name"]')!)).toBe("Uni A · Sociology");
  expect(q(m.container, '[data-testid="graduate-open-programme"]')).toBeNull();
  m.unmount();
});

it("shows a Try again control only when the links failed to load, and wires it", () => {
  const p = props({ connectionsStatus: "unavailable", connections: [] });
  const m = mount(<GraduateHome {...p} />);
  const retry = q(m.container, '[data-testid="graduate-retry-connections"]')!;
  expect(text(retry)).toBe("Try again");
  expect(text(q(m.container, '[data-testid="graduate-programme-note"]')!)).not.toMatch(/in a moment/i);
  click(retry);
  expect(p.onRetryConnections).toHaveBeenCalledTimes(1);
  m.unmount();
  const ok = mount(<GraduateHome {...props()} />);
  expect(q(ok.container, '[data-testid="graduate-retry-connections"]')).toBeNull();
  ok.unmount();
});

it("gives each Start-from block a heading and announces loading politely", () => {
  const m = mount(<GraduateHome {...props({ connectionsStatus: "loading", connections: [] })} />);
  const headings = qa(m.container, "h1,h2,h3,h4,h5,h6,[role=heading],[role=header]").map((h) => text(h));
  expect(headings).toEqual(expect.arrayContaining(["Start from my programme", "Start from my skills"]));
  const status = q(m.container, '[aria-label="Loading programme connections"]')!;
  expect(status.getAttribute("aria-live")).toBe("polite");
  m.unmount();
});

it("the Edit button is labelled, and opening the editor replaces the connection blocks, not the page", () => {
  const m = mount(<GraduateHome {...props({ editing: true, editor: <div data-testid="fake-editor">editor</div> })} />);
  const edit = q(m.container, '[data-testid="graduate-edit"]')!;
  expect(edit.getAttribute("aria-label")).toBe("Edit my education details");
  expect(edit.getAttribute("aria-expanded")).toBe("true");
  expect(q(m.container, '[data-testid="fake-editor"]')).not.toBeNull();
  expect(q(m.container, '[data-testid="graduate-label"]')).not.toBeNull();
  expect(q(m.container, '[data-testid="graduate-connections"]')).toBeNull();
  expect(q(m.container, '[data-testid="graduate-skills"]')).toBeNull();
  m.unmount();
});

it("returns focus to Edit when the editor closes", () => {
  const m = mount(<GraduateHome {...props({ editing: true, editor: <div>editor</div> })} />);
  m.rerender(<GraduateHome {...props({ editing: false })} />);
  expect(document.activeElement).toBe(q(m.container, '[data-testid="graduate-edit"]'));
  m.unmount();
});

it("does not invent a Direct applications / Extended pathways split on the skills route", () => {
  const m = mount(<GraduateHome {...props()} />);
  const skills = text(q(m.container, '[data-testid="graduate-skills"]')!);
  expect(skills).not.toMatch(/extended pathway|direct application/i);
  m.unmount();
});

it.each([["no_programme", null, "Find my programme"], ["no_identity", "Sociology", "Choose it from the list"]] as const)("%s asks what they studied, and the main button opens the programme form", (connectionsStatus, programme, label) => {
  const p = props({ programmeHref: null, programme: { university: null, programme }, connectionsStatus, connections: [] });
  const m = mount(<GraduateHome {...p} />);
  expect(text(m.container)).toContain("What did you study?");
  const add = q(m.container, '[data-testid="graduate-add-programme"]')!;
  expect(text(add)).toBe(label);
  click(add);
  expect(p.onEdit).toHaveBeenCalledTimes(1);
  m.unmount();
});
