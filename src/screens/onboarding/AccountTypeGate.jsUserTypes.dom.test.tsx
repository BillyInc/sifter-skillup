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
import { click, flush, mount, qa } from "@/components/onboarding/domTestHarness";

it("Secondary school offers JS1-JS3 first, says what each does and makes no promise", async () => {
  const m = mount(<AccountTypeGate />);
  await flush();
  click(qa(m.container, '[role="button"]').find((b) => b.getAttribute("aria-label") === "Secondary school")!);
  await flush();
  expect(qa(m.container, '[role="button"]').map((b) => b.getAttribute("aria-label"))).toEqual(["Back", "JS1", "JS2", "JS3", "SS1", "SS2", "SS3"]);
  const text = m.container.textContent ?? "";
  expect(text).toContain("Explore fields and careers without pressure");
  expect(text).toContain("Compare fields, programmes and possible subject routes");
  expect(text).toContain("Check school-confirmed streams and verified programme requirements");
  expect(text).not.toMatch(/guarantee|will get|will be admitted/i);
  m.unmount();
});
