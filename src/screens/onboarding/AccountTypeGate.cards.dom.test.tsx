/**
 * @jest-environment jsdom
 *
 * "Who are you?": four choices and a link, one question per screen, one press
 * for each answer.
 */
import React, { act } from "react";

jest.mock("react-native", () => jest.requireActual("react-native-web"));
const mockStore = new Map<string, string>();
jest.mock("@react-native-async-storage/async-storage", () => ({
  __esModule: true,
  default: {
    getItem: async (k: string) => (mockStore.has(k) ? mockStore.get(k)! : null),
    setItem: async (k: string, v: string) => void mockStore.set(k, v),
    removeItem: async (k: string) => void mockStore.delete(k),
  },
}));
jest.mock("expo-router", () => ({ useLocalSearchParams: () => ({}) }));
jest.mock("@/hooks/useResponsive", () => ({ useResponsive: () => ({ isDesktop: false }) }));
jest.mock("@/hooks/useAuth", () => ({ useAuth: () => ({ user: { id: "u1" } }) }));
jest.mock("@/components/onboarding/OnboardingBackGuard", () => ({ OnboardingBackGuard: () => null }));
const flowProps: any[] = [];
jest.mock("@/screens/OnboardingFlow", () => ({
  __esModule: true,
  default: (props: any) => {
    flowProps.push(props);
    const { SavedAnswersNotice } = jest.requireActual("@/components/onboarding/SavedAnswersNotice");
    return <div id="flow"><SavedAnswersNotice /></div>;
  },
  onboardingDraftChoiceKey: () => null,
}));
jest.mock("@/screens/admin/EducatorOnboarding", () => ({ __esModule: true, default: () => <div id="educator" /> }));
jest.mock("@/components/careerIntelligence/ComingSoon", () => ({ LockedPill: () => null }));
jest.mock("@/lib/onboardingDraft", () => ({
  clearOnboardingDraft: jest.fn(async () => undefined),
  getOnboardingDraft: jest.fn(async () => null),
  saveOnboardingDraft: jest.fn(async () => undefined),
}));

import AccountTypeGate from "./AccountTypeGate";
import { click, flush, mount, qa, q } from "@/components/onboarding/domTestHarness";

const buttons = (c: HTMLElement) => qa(c, '[role="button"]').map((b) => b.getAttribute("aria-label"));
const button = (c: HTMLElement, name: string) => qa(c, '[role="button"]').find((b) => b.getAttribute("aria-label") === name)!;
const press = async (c: HTMLElement, name: string) => { click(button(c, name)); await flush(); };
const heading = (c: HTMLElement) => q(c, '[role="heading"]')?.textContent;

it("asks who you are with four choices, and a link for people who work at a school", async () => {
  const m = mount(<AccountTypeGate />);
  await flush();
  expect(heading(m.container)).toBe("Who are you?");
  expect(buttons(m.container)).toEqual(["Secondary school", "Preparing for JAMB", "University or graduate", "Working", "I work at a school or institution"]);
  expect(m.container.textContent).toContain("You can change this later.");
  expect(m.container.textContent).not.toMatch(/lock/i);
  m.unmount();
});

it.each([
  ["Secondary school", "Which class are you in?", ["Back", "SS1", "SS2", "SS3"]],
  ["University or graduate", "Are you still studying?", ["Back", "I am at university now", "I have graduated"]],
])("%s asks one thing more, and Back returns", async (name, question, answers) => {
  const m = mount(<AccountTypeGate />);
  await flush();
  await press(m.container, name);
  expect([heading(m.container), buttons(m.container)]).toEqual([question, answers]);
  expect(q(m.container, "#flow")).toBeNull();
  await press(m.container, "Back");
  expect(heading(m.container)).toBe("Who are you?");
  m.unmount();
});

it.each([
  ["Secondary school", "SS2", { initialPersona: "senior_secondary", initialProfile: { userType: "senior_secondary", ssClass: "ss2" } }],
  [null, "Preparing for JAMB", { initialPersona: "jamb", initialProfile: { userType: "jamb" } }],
  ["University or graduate", "I am at university now", { initialPersona: "student", initialProfile: { userType: "student", institutionType: "university" } }],
  ["University or graduate", "I have graduated", { initialPersona: "graduate", initialProfile: { userType: "graduate" } }],
  [null, "Working", { initialPersona: "professional", initialProfile: { userType: "professional" } }],
])("%s, %s: one press opens its own setup, and Back from there returns to the last question", async (group, name, props) => {
  const m = mount(<AccountTypeGate />);
  await flush();
  if (group) await press(m.container, group);
  const card = button(m.container, name);
  expect(card.textContent).not.toMatch(/salary|promotion|guarantee|job offer/i);
  await press(m.container, name);
  expect(q(m.container, "#flow")).not.toBeNull();
  expect(flowProps.at(-1)).toMatchObject(props);
  if (name !== "I am at university now") expect(flowProps.at(-1).initialProfile).not.toHaveProperty("institutionType");
  act(() => flowProps.at(-1).onBackToChoices());
  await flush();
  expect(button(m.container, name)).toBeTruthy();
  m.unmount();
});

it("the link opens the organisation setup", async () => {
  const m = mount(<AccountTypeGate />);
  await flush();
  await press(m.container, "I work at a school or institution");
  expect(q(m.container, "#educator")).not.toBeNull();
  m.unmount();
});

it("every choice can be reached with Tab", async () => {
  const m = mount(<AccountTypeGate />);
  await flush();
  expect(qa(m.container, '[role="button"]').every((b) => b.tabIndex === 0)).toBe(true);
  m.unmount();
});

describe("saved professional stack notice", () => {
  const notice = (c: HTMLElement) => q(c, '[data-testid="saved-answers-notice"]');
  const { writeProfessional } = jest.requireActual("@/lib/professionalStack");
  beforeEach(() => {
    mockStore.clear();
  });

  it("tells the user a different type removes the saved stack; not for Professional or without a stack", async () => {
    await writeProfessional("u1", { professionalStack: { role: "Nurse", items: [] }, professionalGoal: "grow_current_role" });
    const m = mount(<AccountTypeGate />);
    await flush();
    expect(notice(m.container)).toBeNull();
    await press(m.container, "University or graduate");
    await press(m.container, "I have graduated");
    expect(notice(m.container)!.textContent).toMatch(/Choosing a different starting point removes it/);
    act(() => flowProps.at(-1).onBackToChoices());
    await press(m.container, "Back");
    await press(m.container, "Working");
    expect(notice(m.container)).toBeNull();
    m.unmount();
  });

  it("says the account copy is removed too when the stack is saved there", async () => {
    await writeProfessional("u1", { professionalStack: { role: "Nurse", items: [] }, professionalGoal: "grow_current_role" }, "account");
    const m = mount(<AccountTypeGate />);
    await flush();
    await press(m.container, "University or graduate");
    await press(m.container, "I have graduated");
    expect(notice(m.container)!.textContent).toBe(
      "A professional stack is saved to your account. Choosing a different starting point removes it from your account and this device.",
    );
    m.unmount();
  });

  it("shows nothing when no stack is saved", async () => {
    const m = mount(<AccountTypeGate />);
    await flush();
    await press(m.container, "University or graduate");
    await press(m.container, "I have graduated");
    expect(notice(m.container)).toBeNull();
    m.unmount();
  });
});
