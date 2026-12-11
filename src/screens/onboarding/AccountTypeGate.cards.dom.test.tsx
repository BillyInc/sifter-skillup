/**
 * @jest-environment jsdom
 *
 * The first onboarding screen shows the real stages as visible, selectable
 * radio cards (no dropdown), and explains a disabled Continue.
 */
import React from "react";

jest.mock("react-native", () => jest.requireActual("react-native-web"));
jest.mock("expo-router", () => ({ useLocalSearchParams: () => ({}) }));
jest.mock("@/hooks/useResponsive", () => ({ useResponsive: () => ({ isDesktop: false }) }));
jest.mock("@/hooks/useAuth", () => ({ useAuth: () => ({ user: { id: "u1" } }) }));
jest.mock("@/components/onboarding/OnboardingBackGuard", () => ({ OnboardingBackGuard: () => null }));
jest.mock("@/screens/OnboardingFlow", () => ({ __esModule: true, default: () => <div id="flow" />, onboardingDraftChoiceKey: () => null }));
jest.mock("@/screens/admin/EducatorOnboarding", () => ({ __esModule: true, default: () => <div id="educator" /> }));
jest.mock("@/components/careerIntelligence/ComingSoon", () => ({ LockedPill: () => null }));
jest.mock("@/lib/onboardingDraft", () => ({
  clearOnboardingDraft: jest.fn(async () => undefined),
  getOnboardingDraft: jest.fn(async () => null),
  saveOnboardingDraft: jest.fn(async () => undefined),
}));

import AccountTypeGate from "./AccountTypeGate";
import { click, flush, mount, qa, q } from "@/components/onboarding/domTestHarness";

const radios = (c: HTMLElement) => qa(c, '[role="radio"]');

it("shows five student stages and a separate educator option as visible radios in one group", async () => {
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
  expect(helper.getAttribute("aria-live")).toBe("polite");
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
  click(radios(m.container)[5]);
  await flush();
  click(q(m.container, '[role="button"][aria-label="Continue"]')!);
  await flush();
  expect(q(m.container, "#educator")).not.toBeNull();
  m.unmount();
});
