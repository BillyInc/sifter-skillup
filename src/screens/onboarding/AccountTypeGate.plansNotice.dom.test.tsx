/**
 * @jest-environment jsdom
 */
/** The chooser says that saved plans stay in the account, before a type that cannot use them is chosen. */
import React from "react";

jest.mock("react-native", () => jest.requireActual("react-native-web"));
jest.mock("@expo/vector-icons", () => ({ Feather: () => null }));
jest.mock("expo-router", () => ({ useLocalSearchParams: () => ({}) }));
jest.mock("@/hooks/useResponsive", () => ({ useResponsive: () => ({ isDesktop: false }) }));
jest.mock("@/hooks/useAuth", () => ({ useAuth: () => ({ user: { id: "u1" } }) }));
jest.mock("@/components/onboarding/OnboardingBackGuard", () => ({ OnboardingBackGuard: () => null }));
jest.mock("@/screens/OnboardingFlow", () => ({ __esModule: true, default: () => null, onboardingDraftChoiceKey: () => null }));
jest.mock("@/screens/admin/EducatorOnboarding", () => ({ __esModule: true, default: () => null }));
jest.mock("@/lib/onboardingDraft", () => ({ clearOnboardingDraft: jest.fn(), getOnboardingDraft: jest.fn(async () => null), saveOnboardingDraft: jest.fn() }));
jest.mock("@/lib/professionalAccount", () => ({ checkProfessionalAccount: jest.fn(async () => undefined) }));
const mockNotice = jest.fn();
jest.mock("@/lib/plansNotice", () => ({ savedPlansNotice: (...a: unknown[]) => mockNotice(...a) }));

jest.mock("@/lib/featureFlags", () => ({ featureFlags: { jsUserTypes: true, savedPlans: true } }));

import AccountTypeGate from "./AccountTypeGate";
import { click, flush, mount, q, qa } from "@/components/onboarding/domTestHarness";

const shown = (c: HTMLElement) => q(c, '[data-testid="plans-stay-notice"]')?.textContent ?? null;
const pick = async (c: HTMLElement, name: string) => {
  click(qa(c, '[role="radio"]').find((r) => r.getAttribute("aria-label") === name)!);
  await flush();
};

it("shows the notice for every other type, and not for graduate or professional", async () => {
  mockNotice.mockResolvedValue({ text: "plans stay", forJsOnly: false });
  const m = mount(<AccountTypeGate />);
  await flush();
  expect(mockNotice).toHaveBeenCalledWith("u1");
  expect(shown(m.container)).toBeNull();
  for (const [name, text] of [["Undergraduate Student", "plans stay"], ["Graduate", null], ["Professional", null], ["JAMB Candidate", "plans stay"], ["JS1 Student", "plans stay"]] as const) {
    await pick(m.container, name);
    expect(shown(m.container)).toBe(text);
  }
  m.unmount();
});

it("tells someone who was a graduate or professional only before a move to JS", async () => {
  mockNotice.mockResolvedValue({ text: "plans stay", forJsOnly: true });
  const m = mount(<AccountTypeGate />);
  await flush();
  for (const [name, text] of [["Undergraduate Student", null], ["JAMB Candidate", null], ["Graduate", null], ["JS1 Student", "plans stay"], ["JS3 Student", "plans stay"]] as const) {
    await pick(m.container, name);
    expect(shown(m.container)).toBe(text);
  }
  m.unmount();
});

it("shows nothing when there is no notice", async () => {
  mockNotice.mockResolvedValue(null);
  const m = mount(<AccountTypeGate />);
  await flush();
  await pick(m.container, "Undergraduate Student");
  expect(shown(m.container)).toBeNull();
  m.unmount();
});
