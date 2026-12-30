/**
 * @jest-environment jsdom
 *
 * The first onboarding screen shows the real stages as visible, selectable
 * radio cards (no dropdown), and explains a disabled Continue.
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
    return <div id="flow" />;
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
import { click, flush, key, mount, qa, q } from "@/components/onboarding/domTestHarness";

const radios = (c: HTMLElement) => qa(c, '[role="radio"]');

it("shows six student starting points (graduate included), a professional card and a separate educator option as visible radios in one group", async () => {
  const m = mount(<AccountTypeGate />);
  await flush();
  const group = q(m.container, '[role="radiogroup"]')!;
  expect(group.getAttribute("aria-label")).toBe("I am joining as");
  const labels = radios(m.container).map((r) => r.getAttribute("aria-label"));
  expect(labels).toEqual([
    "SS1 Student",
    "SS2 Student",
    "SS3 Student",
    "JAMB Candidate",
    "Undergraduate Student",
    "Graduate",
    "Professional",
    "Educator / Institution",
  ]);
  expect(radios(m.container).every((r) => r.getAttribute("aria-checked") === "false")).toBe(true);
  expect(m.container.textContent).toContain("Not a student?");
  m.unmount();
});

it("explains the disabled Continue, then enables it once a stage is chosen", async () => {
  const m = mount(<AccountTypeGate />);
  await flush();
  const helper = q(m.container, "#continue-helper")!;
  const button = q(m.container, '[role="button"][aria-label="Continue"]')!;
  expect(helper.textContent).toBe("To continue, add your starting point.");
  expect(helper.getAttribute("aria-live")).toBeNull(); // the announcement is a separate hidden region
  expect(button.getAttribute("aria-describedby")).toBe("continue-helper");
  expect(button.getAttribute("aria-disabled")).toBe("true");

  click(radios(m.container)[2]);
  await flush();
  expect(radios(m.container)[2].getAttribute("aria-checked")).toBe("true");
  expect(radios(m.container).filter((r) => r.getAttribute("aria-checked") === "true")).toHaveLength(1);
  expect(q(m.container, "#continue-helper")).toBe(helper);
  expect(helper.textContent).toBe("Your starting point is chosen.");
  expect(button.getAttribute("aria-disabled")).not.toBe("true");

  click(button);
  await flush();
  expect(q(m.container, "#flow")).not.toBeNull();
  m.unmount();
});

it("choosing educator still opens the educator flow after Continue", async () => {
  const m = mount(<AccountTypeGate />);
  await flush();
  click(radios(m.container)[7]);
  await flush();
  click(q(m.container, '[role="button"][aria-label="Continue"]')!);
  await flush();
  expect(q(m.container, "#educator")).not.toBeNull();
  m.unmount();
});

describe("radio group keyboard model (web)", () => {
  const focused = () => document.activeElement as HTMLElement | null;
  const names = (c: HTMLElement) => radios(c).map((r) => r.getAttribute("aria-label"));
  const checked = (c: HTMLElement) => radios(c).filter((r) => r.getAttribute("aria-checked") === "true").map((r) => r.getAttribute("aria-label"));
  const tabStops = (c: HTMLElement) => radios(c).filter((r) => r.tabIndex >= 0).map((r) => r.getAttribute("aria-label"));

  it("is one Tab stop: the first card while nothing is chosen, then the chosen card", async () => {
    const m = mount(<AccountTypeGate />);
    await flush();
    expect(tabStops(m.container)).toEqual(["SS1 Student"]);
    click(radios(m.container)[3]);
    await flush();
    expect(tabStops(m.container)).toEqual(["JAMB Candidate"]);
    click(radios(m.container)[7]); // the educator card is part of the same group
    await flush();
    expect(tabStops(m.container)).toEqual(["Educator / Institution"]);
    m.unmount();
  });

  it("moves focus and the choice with the arrow keys, wrapping at both ends", async () => {
    const m = mount(<AccountTypeGate />);
    await flush();
    const first = radios(m.container)[0];
    act(() => first.focus());
    const down = key(first, "ArrowDown");
    expect(down.defaultPrevented).toBe(true);
    await flush();
    expect(focused()).toBe(radios(m.container)[1]);
    expect(checked(m.container)).toEqual(["SS2 Student"]);
    expect(tabStops(m.container)).toEqual(["SS2 Student"]);

    key(focused()!, "ArrowRight");
    await flush();
    expect(checked(m.container)).toEqual(["SS3 Student"]);
    key(focused()!, "ArrowUp");
    await flush();
    expect(checked(m.container)).toEqual(["SS2 Student"]);
    key(focused()!, "ArrowLeft");
    await flush();
    expect(checked(m.container)).toEqual(["SS1 Student"]);
    key(focused()!, "ArrowUp"); // wraps to the last card
    await flush();
    expect(checked(m.container)).toEqual(["Educator / Institution"]);
    expect(focused()).toBe(radios(m.container)[7]);
    key(focused()!, "ArrowDown"); // and back to the first
    await flush();
    expect(checked(m.container)).toEqual([names(m.container)[0]]);
    m.unmount();
  });

  it("Home and End jump to the first and last card", async () => {
    const m = mount(<AccountTypeGate />);
    await flush();
    act(() => radios(m.container)[2].focus());
    key(focused()!, "End");
    await flush();
    expect(checked(m.container)).toEqual(["Educator / Institution"]);
    key(focused()!, "Home");
    await flush();
    expect(checked(m.container)).toEqual(["SS1 Student"]);
    m.unmount();
  });

  it("leaves other keys and modified arrows to the browser, and keeps Space choosing", async () => {
    const m = mount(<AccountTypeGate />);
    await flush();
    const second = radios(m.container)[1];
    act(() => second.focus());
    expect(key(second, "a").defaultPrevented).toBe(false);
    expect(key(second, "ArrowDown", { altKey: true }).defaultPrevented).toBe(false);
    expect(key(second, "ArrowDown", { shiftKey: true }).defaultPrevented).toBe(false);
    expect(checked(m.container)).toEqual([]);
    expect(key(second, " ").defaultPrevented).toBe(true);
    await flush();
    expect(checked(m.container)).toEqual(["SS2 Student"]);
    m.unmount();
  });

  it("arrow keys pressed elsewhere in the page (Continue) do nothing to the group", async () => {
    const m = mount(<AccountTypeGate />);
    await flush();
    const button = q(m.container, '[role="button"][aria-label="Continue"]')!;
    key(button, "ArrowDown");
    await flush();
    expect(checked(m.container)).toEqual([]);
    m.unmount();
  });

  it("each card is named by its title and described by its subtitle, without repeating it in the name", async () => {
    const m = mount(<AccountTypeGate />);
    await flush();
    const ss1 = radios(m.container)[0];
    expect(ss1.getAttribute("aria-label")).toBe("SS1 Student");
    const id = ss1.getAttribute("aria-describedby")!;
    expect(id).toBeTruthy();
    const description = m.container.querySelector(`[id="${id}"]`)!;
    expect(description.textContent).toBe("Start broad: school, stream and early subject guidance");
    expect(ss1.contains(description)).toBe(true);
    // Every card has its own, distinct description.
    const ids = radios(m.container).map((r) => r.getAttribute("aria-describedby"));
    expect(new Set(ids).size).toBe(8);
    expect(ids.every(Boolean)).toBe(true);
    m.unmount();
  });

  it("choosing a card does not change its outer box (border + padding stay constant)", async () => {
    const m = mount(<AccountTypeGate />);
    await flush();
    const box = (el: HTMLElement) => {
      const st = getComputedStyle(el);
      return {
        h: parseFloat(st.borderTopWidth) + parseFloat(st.paddingTop) + parseFloat(st.paddingBottom) + parseFloat(st.borderBottomWidth),
        w: parseFloat(st.borderLeftWidth) + parseFloat(st.paddingLeft) + parseFloat(st.paddingRight) + parseFloat(st.borderRightWidth),
      };
    };
    const before = box(radios(m.container)[0]);
    const idle = getComputedStyle(radios(m.container)[0]);
    expect(parseFloat(idle.borderTopWidth)).toBe(1);
    click(radios(m.container)[0]);
    await flush();
    const chosen = radios(m.container)[0];
    expect(parseFloat(getComputedStyle(chosen).borderTopWidth)).toBe(2); // still visibly thicker
    expect(box(chosen)).toEqual(before);
    m.unmount();
  });
  it("always lays out the 'Selected' label (hidden from assistive tech until chosen) so the subtitle never re-wraps", async () => {
    const m = mount(<AccountTypeGate />);
    await flush();
    const label = (r: HTMLElement) => qa(r, '[aria-hidden="true"]').find((n) => n.textContent === "Selected")!;
    const first = radios(m.container)[0];
    expect(label(first)).toBeTruthy(); // present while idle, so it already takes its width
    expect(getComputedStyle(label(first)).opacity).toBe("0");
    click(first);
    await flush();
    expect(getComputedStyle(label(radios(m.container)[0])).opacity).toBe("1");
    // The radio is still named by its title only; the label never reaches the name.
    expect(radios(m.container)[0].getAttribute("aria-label")).toBe("SS1 Student");
    m.unmount();
  });
});

it("offers Graduate as its own card and opens its own setup, not the undergraduate one", async () => {
  const m = mount(<AccountTypeGate />);
  await flush();
  const grad = radios(m.container).find((r) => r.getAttribute("aria-label") === "Graduate")!;
  expect(grad).toBeTruthy();
  expect(grad.textContent).toMatch(/programme you completed or the skills you have gained/);
  click(grad);
  await flush();
  click(q(m.container, '[role="button"][aria-label="Continue"]')!);
  await flush();
  expect(q(m.container, "#flow")).not.toBeNull();
  expect(flowProps.at(-1)).toMatchObject({ initialPersona: "graduate", initialProfile: { userType: "graduate" } });
  expect(flowProps.at(-1)?.initialProfile).not.toHaveProperty("institutionType");
  m.unmount();
});

it("offers Professional as its own card, not nested under Graduate or Undergraduate, and opens its own setup", async () => {
  const m = mount(<AccountTypeGate />);
  await flush();
  const pro = radios(m.container).find((r) => r.getAttribute("aria-label") === "Professional")!;
  expect(pro).toBeTruthy();
  expect(pro.textContent).toMatch(/current role and the skills and tools you use at work/);
  expect(pro.textContent).not.toMatch(/admission|salary|promotion|guarantee|job offer/i);
  click(pro);
  await flush();
  click(q(m.container, '[role="button"][aria-label="Continue"]')!);
  await flush();
  expect(flowProps.at(-1)).toMatchObject({ initialPersona: "professional", initialProfile: { userType: "professional" } });
  expect(flowProps.at(-1)?.initialProfile).not.toHaveProperty("institutionType");
  m.unmount();
});

describe("saved professional stack notice", () => {
  const notice = (c: HTMLElement) => q(c, '[data-testid="stack-replace-notice"]');
  const { writeProfessional } = jest.requireActual("@/lib/professionalStack");
  beforeEach(() => {
    mockStore.clear();
  });

  it("tells the user a different type removes the saved stack; not for Professional or without a stack", async () => {
    await writeProfessional("u1", { professionalStack: { role: "Nurse", items: [] }, professionalGoal: "grow_current_role" });
    const m = mount(<AccountTypeGate />);
    await flush();
    expect(notice(m.container)).toBeNull();
    click(radios(m.container).find((r) => r.getAttribute("aria-label") === "Graduate")!);
    await flush();
    expect(notice(m.container)!.textContent).toMatch(/Choosing a different starting point removes it/);
    click(radios(m.container).find((r) => r.getAttribute("aria-label") === "Professional")!);
    await flush();
    expect(notice(m.container)).toBeNull();
    m.unmount();
  });

  it("says the account copy is removed too when the stack is saved there", async () => {
    await writeProfessional("u1", { professionalStack: { role: "Nurse", items: [] }, professionalGoal: "grow_current_role" }, "account");
    const m = mount(<AccountTypeGate />);
    await flush();
    click(radios(m.container).find((r) => r.getAttribute("aria-label") === "Graduate")!);
    await flush();
    expect(notice(m.container)!.textContent).toBe(
      "A professional stack is saved to your account. Choosing a different starting point removes it from your account and this device.",
    );
    m.unmount();
  });

  it("shows nothing when no stack is saved", async () => {
    const m = mount(<AccountTypeGate />);
    await flush();
    click(radios(m.container).find((r) => r.getAttribute("aria-label") === "Graduate")!);
    await flush();
    expect(notice(m.container)).toBeNull();
    m.unmount();
  });
});
