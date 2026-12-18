/**
 * @jest-environment jsdom
 *
 * With featureFlags.jsUserTypes on, the JS1-JS3 cards are real radios in the
 * same group, in order before SS1, with one Tab stop and arrow-key movement.
 */
import React from "react";

jest.mock("react-native", () => jest.requireActual("react-native-web"));
jest.mock("expo-router", () => ({ useLocalSearchParams: () => ({}) }));
jest.mock("@/lib/featureFlags", () => ({ featureFlags: { jsUserTypes: true, learningGameEnabled: false, myWorldLive: false } }));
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

it("lists JS1-JS3 first, then the existing cards, in one radiogroup", async () => {
  const m = mount(<AccountTypeGate />);
  await flush();
  expect(qa(m.container, '[role="radiogroup"]')).toHaveLength(1);
  expect(radios(m.container).map((r) => r.getAttribute("aria-label"))).toEqual([
    "JS1 Student",
    "JS2 Student",
    "JS3 Student",
    "SS1 Student",
    "SS2 Student",
    "SS3 Student",
    "JAMB Candidate",
    "Undergraduate Student",
    "Graduate",
    "Professional",
    "Educator / Institution",
  ]);
  m.unmount();
});

it("JS cards say what each stage does and make no promise", async () => {
  const m = mount(<AccountTypeGate />);
  await flush();
  const text = m.container.textContent ?? "";
  expect(text).toContain("Explore fields and careers without pressure");
  expect(text).toContain("Compare fields, programmes and possible subject routes");
  expect(text).toContain("Check school-confirmed streams and verified programme requirements");
  expect(text).not.toMatch(/guarantee|will get|will be admitted/i);
  m.unmount();
});

it("is one Tab stop (the first card), choosing a JS card selects exactly one and Arrow moves to the next", async () => {
  const m = mount(<AccountTypeGate />);
  await flush();
  const all = radios(m.container);
  expect(all.filter((r) => r.getAttribute("tabindex") !== "-1")).toHaveLength(1);
  expect(all[0].getAttribute("tabindex")).not.toBe("-1");
  click(all[1]);
  await flush();
  expect(radios(m.container).filter((r) => r.getAttribute("aria-checked") === "true")).toHaveLength(1);
  expect(radios(m.container)[1].getAttribute("aria-checked")).toBe("true");
  key(radios(m.container)[1], "ArrowDown");
  await flush();
  expect(radios(m.container)[2].getAttribute("aria-checked")).toBe("true");
  expect(q(m.container, '[role="button"][aria-label="Continue"]')!.getAttribute("aria-disabled")).not.toBe("true");
  m.unmount();
});
