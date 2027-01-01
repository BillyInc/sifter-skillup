/**
 * @jest-environment jsdom
 */
/** The form of a type that cannot use saved plans says, before it is sent, that they stay in the account. */
import React from "react";

jest.mock("react-native", () => jest.requireActual("react-native-web"));
jest.mock("@expo/vector-icons", () => ({ Feather: () => null }));
jest.mock("expo-router", () => ({ useLocalSearchParams: () => ({}) }));
jest.mock("@/hooks/useResponsive", () => ({ useResponsive: () => ({ isDesktop: false }) }));
jest.mock("@/hooks/useAuth", () => ({ useAuth: () => ({ user: { id: "u1" } }) }));
jest.mock("@/components/onboarding/OnboardingBackGuard", () => ({ OnboardingBackGuard: () => null }));
jest.mock("@/screens/OnboardingFlow", () => ({ __esModule: true, default: ({ onBackToChoices }: { onBackToChoices: () => void }) => {
  const { SavedAnswersNotice } = jest.requireActual("@/components/onboarding/SavedAnswersNotice");
  const { Pressable, Text, View } = jest.requireActual("react-native-web");
  return <View><View nativeID="notes"><SavedAnswersNotice /></View><Pressable role="button" aria-label="form back" onPress={onBackToChoices}><Text>form back</Text></Pressable></View>;
}, onboardingDraftChoiceKey: () => null }));
jest.mock("@/screens/admin/EducatorOnboarding", () => ({ __esModule: true, default: () => null }));
jest.mock("@/lib/onboardingDraft", () => ({ clearOnboardingDraft: jest.fn(async () => undefined), getOnboardingDraft: jest.fn(async () => null), saveOnboardingDraft: jest.fn(async () => undefined) }));
jest.mock("@/lib/professionalAccount", () => ({ checkProfessionalAccount: jest.fn(async () => undefined) }));
const mockNotice = jest.fn();
jest.mock("@/lib/plansNotice", () => ({ savedPlansNotice: (...a: unknown[]) => mockNotice(...a) }));

jest.mock("@/lib/featureFlags", () => ({ featureFlags: { jsUserTypes: true, savedPlans: true } }));

import AccountTypeGate from "./AccountTypeGate";
import { GROUP_OF } from "@/lib/testing/whoAreYou";
import { click, flush, mount, q, qa } from "@/components/onboarding/domTestHarness";

const NOTE = "plans stay";
/** Opens the form for this answer, reads its notes, and goes back to the first question. */
const noteFor = async (c: HTMLElement, name: string) => {
  const press = (text: string) => click(qa(c, '[role="button"]').find((r) => r.getAttribute("aria-label") === text || r.textContent === text)!);
  if (GROUP_OF[name]) press(GROUP_OF[name]);
  press(name);
  await flush();
  const said = q(c, "#notes")!.textContent!.includes(NOTE) ? NOTE : null;
  press("form back");
  if (GROUP_OF[name]) press("Back");
  await flush();
  return said;
};

it("shows the notice for every other type, and not for graduate or professional", async () => {
  mockNotice.mockResolvedValue({ text: "plans stay", forJsOnly: false });
  const m = mount(<AccountTypeGate />);
  await flush();
  expect(mockNotice).toHaveBeenCalledWith("u1");
  for (const [name, text] of [["I am at university now", "plans stay"], ["I have graduated", null], ["Working", null], ["Preparing for JAMB", "plans stay"], ["JS1", "plans stay"]] as const) {
    expect([name, await noteFor(m.container, name)]).toEqual([name, text]);
  }
  m.unmount();
});

it("tells someone who was a graduate or professional only before a move to JS", async () => {
  mockNotice.mockResolvedValue({ text: "plans stay", forJsOnly: true });
  const m = mount(<AccountTypeGate />);
  await flush();
  for (const [name, text] of [["I am at university now", null], ["Preparing for JAMB", null], ["I have graduated", null], ["JS1", "plans stay"], ["JS3", "plans stay"]] as const) {
    expect([name, await noteFor(m.container, name)]).toEqual([name, text]);
  }
  m.unmount();
});

it("shows nothing when there is no notice", async () => {
  mockNotice.mockResolvedValue(null);
  const m = mount(<AccountTypeGate />);
  await flush();
  expect(await noteFor(m.container, "I am at university now")).toBeNull();
  m.unmount();
});
