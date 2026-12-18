/**
 * @jest-environment jsdom
 */
import React, { useState } from "react";

jest.mock("react-native", () => jest.requireActual("react-native-web"));
jest.mock("@expo/vector-icons", () => ({ Feather: () => null }));
const mockRead = jest.fn(async (_u?: string | null): Promise<unknown> => null);
jest.mock("../../lib/professionalStack", () => ({
  ...jest.requireActual("../../lib/professionalStack"),
  readProfessional: (u?: string | null) => mockRead(u),
}));

import { ProfessionalSetupForm } from "./ProfessionalSetupForm";
import { click, flush, mount, q, qa, type } from "./domTestHarness";
import type { StartingPointProfile } from "../../types/onboarding";

let latest: Partial<StartingPointProfile> = {};
const onContinue = jest.fn();

function Harness({ initial = {} as Partial<StartingPointProfile>, userId = "u1" }) {
  const [value, setValue] = useState<Partial<StartingPointProfile>>({ userType: "professional", ...initial });
  latest = value;
  return (
    <ProfessionalSetupForm value={value} onChange={(p) => setValue((v) => ({ ...v, ...p }))} onContinue={onContinue} userId={userId} />
  );
}

const input = (c: HTMLElement, label: string) => q(c, `input[aria-label="${label}"]`) as HTMLInputElement;
const button = (c: HTMLElement, label: string) => q(c, `[role="button"][aria-label="${label}"]`)!;
const continueBtn = (c: HTMLElement) => button(c, "Continue");
const disabled = (el: HTMLElement) => el.getAttribute("aria-disabled") === "true";
const radios = (c: HTMLElement) => qa(c, '[role="radio"]');

beforeEach(() => {
  onContinue.mockClear();
  mockRead.mockReset();
  mockRead.mockResolvedValue(null);
});

it("starts blocked and says what is missing, with the button described by the helper", async () => {
  const m = mount(<Harness />);
  await flush();
  expect(disabled(continueBtn(m.container))).toBe(true);
  expect(continueBtn(m.container).getAttribute("aria-describedby")).toBe("continue-helper");
  expect(q(m.container, "#continue-helper")!.textContent).toBe("To continue, add your current role or at least one skill, tool or method and your goal.");
  m.unmount();
});

it("has labelled inputs, a header, a radiogroup of exactly two goals and one tab stop", async () => {
  const m = mount(<Harness />);
  await flush();
  expect(q(m.container, '[role="heading"]')!.textContent).toBe("Describe your work");
  expect(input(m.container, "Your current role")).toBeTruthy();
  expect(input(m.container, "Skills, tools and methods you use")).toBeTruthy();
  expect(q(m.container, '[role="radiogroup"]')!.getAttribute("aria-label")).toBe("Your goal");
  expect(radios(m.container).map((r) => r.getAttribute("aria-label"))).toEqual(["Grow in my current role", "Explore a transition"]);
  expect(radios(m.container).filter((r) => r.tabIndex >= 0)).toHaveLength(1);
  m.unmount();
});

it("a role and a goal enable Continue; a goal alone does not; chosen goal is the only checked radio", async () => {
  const m = mount(<Harness />);
  await flush();
  click(radios(m.container)[1]);
  await flush();
  expect(radios(m.container).map((r) => r.getAttribute("aria-checked"))).toEqual(["false", "true"]);
  expect(disabled(continueBtn(m.container))).toBe(true);
  type(input(m.container, "Your current role"), "Site engineer");
  await flush();
  expect(disabled(continueBtn(m.container))).toBe(false);
  click(continueBtn(m.container));
  await flush();
  expect(onContinue).toHaveBeenCalledTimes(1);
  expect(latest.professionalStack).toEqual({ role: "Site engineer", items: [] });
  expect(latest.professionalGoal).toBe("explore_transition");
  m.unmount();
});

it("adds, de-duplicates, removes and announces stack items; text pending at Continue is added", async () => {
  const m = mount(<Harness initial={{ professionalGoal: "grow_current_role" }} />);
  await flush();
  const box = input(m.container, "Skills, tools and methods you use");
  type(box, "SQL");
  click(button(m.container, "Add to my stack"));
  await flush();
  expect(latest.professionalStack?.items).toEqual(["SQL"]);
  expect(q(m.container, '[role="status"]')!.textContent).toBe("Added SQL.");
  type(box, "sql");
  click(button(m.container, "Add to my stack"));
  await flush();
  expect(latest.professionalStack?.items).toEqual(["SQL"]);
  expect(q(m.container, '[role="status"]')!.textContent).toBe("That is already in your stack.");
  type(box, "Pivot tables");
  click(continueBtn(m.container));
  await flush();
  expect(latest.professionalStack?.items).toEqual(["SQL", "Pivot tables"]);
  expect(onContinue).toHaveBeenCalledTimes(1);
  click(button(m.container, "Remove SQL"));
  await flush();
  expect(latest.professionalStack?.items).toEqual(["Pivot tables"]);
  m.unmount();
});

it("refuses contact details in an item (text stays in the box) and in the role (alert, Continue does not proceed)", async () => {
  const m = mount(<Harness initial={{ professionalGoal: "grow_current_role", professionalStack: { items: ["SQL"] } }} />);
  await flush();
  const box = input(m.container, "Skills, tools and methods you use");
  type(box, "me@example.com");
  click(button(m.container, "Add to my stack"));
  await flush();
  expect(latest.professionalStack?.items).toEqual(["SQL"]);
  expect(q(m.container, '[role="status"]')!.textContent).toMatch(/do not add names, phone numbers, email addresses or links/i);
  expect(box.value).toBe("me@example.com");
  type(box, "");
  type(input(m.container, "Your current role"), "call 0803 123 4567");
  click(continueBtn(m.container));
  await flush();
  expect(q(m.container, '[role="alert"]')!.textContent).toMatch(/role title only/);
  expect(onContinue).not.toHaveBeenCalled();
  expect(latest.professionalStack?.role).toBeUndefined();
  m.unmount();
});

it("editing: an empty form is pre-filled once from this device's saved stack", async () => {
  mockRead.mockResolvedValue({ stack: { role: "Nurse", items: ["Triage"] }, goal: "explore_transition" });
  const m = mount(<Harness />);
  await flush();
  expect(input(m.container, "Your current role").value).toBe("Nurse");
  expect(latest.professionalStack).toEqual({ role: "Nurse", items: ["Triage"] });
  expect(radios(m.container)[1].getAttribute("aria-checked")).toBe("true");
  expect(disabled(continueBtn(m.container))).toBe(false);
  m.unmount();
});

it("shows the device-only notice and makes no outcome promise", async () => {
  const m = mount(<Harness />);
  await flush();
  const t = m.container.textContent ?? "";
  expect(t).toMatch(/stay on this device only/);
  expect(t).toMatch(/not a record of proven skill/);
  expect(t).not.toMatch(/guarantee|salary|promotion|admission|hired/i);
  m.unmount();
});
