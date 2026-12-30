/**
 * @jest-environment jsdom
 */
import React, { act, useState } from "react";

jest.mock("react-native", () => jest.requireActual("react-native-web"));
jest.mock("@expo/vector-icons", () => ({ Feather: () => null }));
let mockAccount: any = null;
const mockRead = jest.fn(async (_u?: string | null): Promise<unknown> => null);
jest.mock("../../lib/professionalStack", () => ({
  ...jest.requireActual("../../lib/professionalStack"),
  readProfessional: (u?: string | null) => mockRead(u),
  accountVersion: () => mockAccount,
  chooseAccountVersion: async () => mockAccount && { ...mockAccount, sync: "account" },
}));

const mockCheck = jest.fn(async (_u?: string | null): Promise<boolean> => false);
jest.mock("../../lib/professionalAccount", () => ({ checkProfessionalAccount: (u?: string | null) => mockCheck(u) }));

import { ProfessionalSetupForm } from "./ProfessionalSetupForm";
import { click, flush, mount, q, qa, type } from "./domTestHarness";
import type { StartingPointProfile } from "../../types/onboarding";

let latest: Partial<StartingPointProfile> = {};
let setFromOutside: (p: Partial<StartingPointProfile>) => void = () => undefined;
const onContinue = jest.fn();

function Harness({ initial = {} as Partial<StartingPointProfile>, userId = "u1" as string | null }) {
  const [value, setValue] = useState<Partial<StartingPointProfile>>({ userType: "professional", ...initial });
  latest = value;
  setFromOutside = (p) => setValue((v) => ({ ...v, ...p }));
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
  mockAccount = null;
  mockCheck.mockReset();
  mockCheck.mockResolvedValue(false);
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
  expect(t).toMatch(/will stay on this device only\. If a version is already saved to your account, it is not changed/);
  expect(t).toMatch(/Searching sends only the title you search for/);
  expect(t).toMatch(/not a record of proven skill/);
  expect(t).not.toMatch(/guarantee|salary|promotion|admission|hired/i);
  m.unmount();
});

it("hydrate-once is not used up without a user id: it runs when the id arrives", async () => {
  mockRead.mockResolvedValue({ stack: { role: "Nurse", items: [] }, goal: "grow_current_role" });
  const m = mount(<Harness userId={null} />);
  await flush();
  expect(mockRead).not.toHaveBeenCalled();
  expect(input(m.container, "Your current role").value).toBe("");
  m.rerender(<Harness userId="u1" />);
  await flush();
  expect(mockRead).toHaveBeenCalledTimes(1);
  expect(input(m.container, "Your current role").value).toBe("Nurse");
  m.unmount();
});

it("hydrates under StrictMode's double effect, once, and does not overwrite typed values", async () => {
  mockRead.mockResolvedValue({ stack: { role: "Nurse", items: [] }, goal: "grow_current_role" });
  const m = mount(<React.StrictMode><Harness /></React.StrictMode>);
  await flush();
  expect(input(m.container, "Your current role").value).toBe("Nurse");
  m.unmount();
  mockRead.mockResolvedValue({ stack: { role: "Other", items: [] } });
  const typed = mount(<Harness initial={{ professionalGoal: "explore_transition" }} />);
  await flush();
  expect(latest.professionalStack).toBeUndefined();
  expect(input(typed.container, "Your current role").value).toBe("");
  typed.unmount();
});

it("a full stack with text left in the box: Continue shows an announced message beside the button and keeps the text", async () => {
  const items = Array.from({ length: 12 }, (_, i) => `Item ${i + 1}`);
  const m = mount(<Harness initial={{ professionalGoal: "grow_current_role", professionalStack: { items } }} />);
  await flush();
  const box = input(m.container, "Skills, tools and methods you use");
  type(box, "One too many");
  click(continueBtn(m.container));
  await flush();
  const alert = q(m.container, '[role="alert"]')!;
  expect(alert.textContent).toMatch(/You can add up to 12 items\. Remove one to add another\./);
  expect(alert.textContent).toMatch(/^Could not continue/);
  expect(box.value).toBe("One too many");
  expect(onContinue).not.toHaveBeenCalled();
  expect(latest.professionalStack?.items).toEqual(items);
  // Editing the box clears the stale message.
  type(box, "");
  await flush();
  expect(q(m.container, '[role="alert"]')).toBeNull();
  m.unmount();
});

it("clearing the box lets Continue go ahead, with no leftover message", async () => {
  const items = Array.from({ length: 12 }, (_, i) => `Item ${i + 1}`);
  const m = mount(<Harness initial={{ professionalGoal: "grow_current_role", professionalStack: { items } }} />);
  await flush();
  const box = input(m.container, "Skills, tools and methods you use");
  type(box, "One too many");
  click(continueBtn(m.container));
  await flush();
  type(box, "");
  click(continueBtn(m.container));
  await flush();
  expect(onContinue).toHaveBeenCalledTimes(1);
  expect(q(m.container, '[role="alert"]')).toBeNull();
  m.unmount();
});

describe("saving to the account", () => {
  const notice = (c: HTMLElement) => q(c, '[data-testid="professional-save-notice"]')!.textContent ?? "";
  const FULL = { professionalGoal: "grow_current_role", professionalStack: { items: ["SQL"] } } as Partial<StartingPointProfile>;
  const saved = (role: string, sync?: string) => ({ stack: { role, items: [] }, goal: "grow_current_role", ...(sync ? { sync } : {}) });

  it("shows the account notice before Continue and marks the save with it", async () => {
    mockCheck.mockResolvedValue(true);
    const m = mount(<Harness initial={FULL} />);
    await flush();
    expect(notice(m.container)).toMatch(/^When you continue, your stack and goal are saved to your account/);
    expect(notice(m.container)).toMatch(/not shown to schools or other users/);
    expect(notice(m.container)).not.toMatch(/this device only|guarantee|salary|promotion|hired/i);
    expect(latest.professionalSaveToAccount).toBeUndefined();
    click(continueBtn(m.container));
    await flush();
    expect(latest.professionalSaveToAccount).toBe(true);
    m.unmount();
  });

  it("with an older backend or offline the device-only notice stays and the save is marked device-only, even over a stale draft flag", async () => {
    const m = mount(<Harness initial={{ ...FULL, professionalSaveToAccount: true }} />);
    await flush();
    expect(notice(m.container)).toMatch(/will stay on this device only\. If a version is already saved to your account, it is not changed/);
    click(continueBtn(m.container));
    await flush();
    expect(latest.professionalSaveToAccount).toBe(false);
    m.unmount();
  });

  it("continuing while the check is still running keeps it on the device, as the notice says", async () => {
    mockCheck.mockReturnValue(new Promise(() => undefined));
    const m = mount(<Harness initial={FULL} />);
    await flush();
    expect(notice(m.container)).toMatch(/If you continue before this finishes, this change will stay on this device only/);
    click(continueBtn(m.container));
    await flush();
    expect(latest.professionalSaveToAccount).toBe(false);
    m.unmount();
  });

  it("fills in the account's copy when it arrives, replacing only this device's untouched copy", async () => {
    let answer!: (ok: boolean) => void;
    mockCheck.mockReturnValue(new Promise((r) => { answer = r; }));
    mockRead.mockResolvedValueOnce(saved("Nurse", "account")).mockResolvedValueOnce(saved("Site engineer", "account"));
    const m = mount(<Harness />);
    await flush();
    expect(input(m.container, "Your current role").value).toBe("Nurse");
    mockAccount = saved("Site engineer");
    answer(true);
    await flush();
    expect(input(m.container, "Your current role").value).toBe("Site engineer");
    expect(choice(m.container)).toBeNull();
    m.unmount();
  });

  /** New device: the person types before the check finds another version in the account. */
  const typedFirst = async () => {
    let answer!: (ok: boolean) => void;
    mockCheck.mockReturnValue(new Promise((r) => { answer = r; }));
    mockRead.mockResolvedValueOnce(null).mockResolvedValue(saved("Site engineer", "account"));
    mockAccount = saved("Site engineer");
    const m = mount(<Harness />);
    await flush();
    type(input(m.container, "Your current role"), "Welder");
    click(radios(m.container)[1]);
    answer(true);
    await flush();
    return m;
  };
  const choice = (c: HTMLElement) => q(c, '[data-testid="professional-version-choice"]');

  it("typed text is kept, and Continue cannot replace a different account version before a choice", async () => {
    const m = await typedFirst();
    expect(input(m.container, "Your current role").value).toBe("Welder");
    expect(choice(m.container)!.textContent).toContain("Current role: Site engineer.");
    expect(q(m.container, "#continue-helper")!.textContent).toBe("Choose which version to keep before you continue.");
    click(continueBtn(m.container));
    await flush();
    expect(onContinue).not.toHaveBeenCalled();
    expect(q(m.container, '[data-testid="professional-continue-error"]')!.textContent).toBe("Choose which version to keep before you continue.");
    click(button(m.container, "Keep what I have here"));
    await flush();
    expect(choice(m.container)).toBeNull();
    click(continueBtn(m.container));
    await flush();
    expect(onContinue).toHaveBeenCalledTimes(1);
    expect(latest).toMatchObject({ professionalStack: { role: "Welder" }, professionalSaveToAccount: true });
    m.unmount();
  });

  it("the account version can be picked instead", async () => {
    const m = await typedFirst();
    click(button(m.container, "Use my account version"));
    await flush();
    expect(choice(m.container)).toBeNull();
    expect(input(m.container, "Your current role").value).toBe("Site engineer");
    expect(latest).toMatchObject({ professionalStack: { role: "Site engineer", items: [] }, professionalGoal: "grow_current_role" });
    m.unmount();
  });

  it.each([
    ["a resumed draft", FULL, null],
    ["a device copy the account does not have", {}, saved("Nurse")],
  ])("%s that differs from the account also needs a choice; no account version needs none", async (_name, initial, device) => {
    mockCheck.mockResolvedValue(true);
    mockRead.mockResolvedValue(device);
    mockAccount = saved("Site engineer");
    const m = mount(<Harness initial={initial} />);
    await flush();
    expect(choice(m.container)).not.toBeNull();
    m.unmount();
    mockAccount = null;
    const none = mount(<Harness initial={initial} />);
    await flush();
    expect(choice(none.container)).toBeNull();
    none.unmount();
  });

  it("no choice is asked when what was typed is the same as the account version", async () => {
    let answer!: (ok: boolean) => void;
    mockCheck.mockReturnValue(new Promise((r) => { answer = r; }));
    mockAccount = saved("Site engineer");
    const m = mount(<Harness />);
    await flush();
    type(input(m.container, "Your current role"), "Site engineer");
    click(radios(m.container)[0]);
    answer(true);
    await flush();
    expect(choice(m.container)).toBeNull();
    m.unmount();
  });

  it("the role is kept as it is typed, without leaving the box, and contact details never are", async () => {
    const m = mount(<Harness />);
    await flush();
    type(input(m.container, "Your current role"), "Welder");
    expect(latest.professionalStack?.role).toBe("Welder");
    type(input(m.container, "Your current role"), "me@x.com");
    expect(latest.professionalStack?.role).toBeUndefined();
    m.unmount();
  });

  it("editing the account version that was filled in needs no choice", async () => {
    mockCheck.mockResolvedValue(true);
    mockRead.mockResolvedValue(saved("Site engineer", "account"));
    mockAccount = saved("Site engineer");
    const m = mount(<Harness />);
    await flush();
    type(input(m.container, "Your current role"), "Welder");
    await flush();
    expect(choice(m.container)).toBeNull();
    m.unmount();
  });

  it("a draft that loads late replaces the role and items together and asks which version to keep", async () => {
    mockCheck.mockResolvedValue(true);
    mockRead.mockResolvedValue(saved("Site engineer", "account"));
    mockAccount = saved("Site engineer");
    const m = mount(<Harness />);
    await flush();
    expect(input(m.container, "Your current role").value).toBe("Site engineer");
    act(() => setFromOutside({ professionalStack: { items: ["Triage"] }, professionalGoal: "explore_transition" }));
    await flush();
    expect(input(m.container, "Your current role").value).toBe("");
    expect(choice(m.container)).not.toBeNull();
    click(button(m.container, "Keep what I have here"));
    click(continueBtn(m.container));
    await flush();
    expect(latest.professionalStack).toEqual({ items: ["Triage"] });
    m.unmount();
  });

  it("pressing Continue during the check keeps the device-only notice when a late answer arrives", async () => {
    let answer!: (ok: boolean) => void;
    mockCheck.mockReturnValue(new Promise((r) => { answer = r; }));
    const m = mount(<Harness initial={FULL} />);
    await flush();
    click(continueBtn(m.container));
    await flush();
    mockAccount = saved("Site engineer");
    answer(true);
    await flush();
    expect(notice(m.container)).toMatch(/^This change will stay on this device only/);
    expect(choice(m.container)).toBeNull();
    m.unmount();
  });

  it("the notice is at least 13px", async () => {
    const m = mount(<Harness />);
    await flush();
    const size = getComputedStyle(q(m.container, '[data-testid="professional-save-notice"]')!).fontSize;
    expect(parseFloat(size)).toBeGreaterThanOrEqual(13);
    m.unmount();
  });
});
