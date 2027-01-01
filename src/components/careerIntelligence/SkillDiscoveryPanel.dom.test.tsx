/**
 * @jest-environment jsdom
 *
 * The choices in the skills panel on the web: what a screen reader is told, and
 * the keys that choose.
 */
import React from "react";

jest.mock("react-native", () => jest.requireActual("react-native-web"));
jest.mock("@expo/vector-icons", () => ({ Feather: () => null }));
jest.mock("expo-router", () => ({ useRouter: () => ({ push: jest.fn() }) }));
jest.mock("react-native-safe-area-context", () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));
jest.mock("@react-native-community/netinfo", () => ({}));
jest.mock("./Toast", () => ({ useToast: () => ({ showToast: jest.fn() }) }));
jest.mock("@/hooks/useAuth", () => ({ useAuth: () => ({ user: { id: "u1", auth_provider: "email" } }) }));
jest.mock("@/hooks/useResponsive", () => ({ useResponsive: () => ({ isMobile: true }) }));
jest.mock("@/lib/exploreNav", () => ({ useExploreNav: () => ({}) }));
jest.mock("@/lib/startingPoint", () => ({ getStartingPoint: jest.fn(() => new Promise(() => undefined)) }));
jest.mock("./index", () => ({ SectionLabel: () => null }));
jest.mock("./ExternalLinkGuard", () => ({ ExternalLinkGuard: () => null }));
jest.mock("./MappingFeedbackButton", () => ({ MappingFeedbackButton: () => null }));
jest.mock("@/lib/careerData", () => ({ careerData: { discoverBySkills: jest.fn(() => new Promise(() => undefined)), getSavedItems: jest.fn(() => new Promise(() => undefined)) } }));

import { SkillDiscoveryPanel } from "./SkillDiscoveryPanel";
import { careerData } from "@/lib/careerData";
import { flush, key, mount, qa, type, type Mounted } from "../onboarding/domTestHarness";

let m: Mounted;
afterEach(() => m.unmount());

it.each([
  ["a student's one choice", null, "radio", ["false", "true"]],
  ["a secondary school's several classes", "secondary_school", "checkbox", ["true", "true"]],
])("%s says what is chosen and is made with Space", (_name, adminType, role, after) => {
  m = mount(<SkillDiscoveryPanel adminType={adminType} />);
  const states = () => qa(m.container, `[role="${role}"]`).slice(0, 2).map((el) => el.getAttribute("aria-checked"));
  expect(states()).toEqual(["true", "false"]);
  key(qa(m.container, `[role="${role}"]`)[1], " ");
  expect(states()).toEqual(after);
});

it.each(["tutorial_centre", "jamb_cafe"])("opens on the stage the server answers for: %s", async (adminType) => {
  const ask = careerData.discoverBySkills as jest.Mock;
  ask.mockClear();
  m = mount(<SkillDiscoveryPanel adminType={adminType} />);
  const stages = qa(m.container, '[role="radio"]').filter((el) => /O-level|UTME/.test(el.textContent ?? ""));
  expect(stages.map((el) => [el.textContent, el.getAttribute("aria-checked")])).toEqual([["UTME (JAMB)", "true"]]);
  expect(m.container.textContent).not.toMatch(/different learner stages/);
  // Nothing is asked before something is added.
  expect(ask).not.toHaveBeenCalled();
  type(qa(m.container, "input")[0] as HTMLInputElement, "Python");
  key(qa(m.container, "input")[0], "Enter");
  await flush(300);
  expect(ask).toHaveBeenCalledWith(expect.objectContaining({ userType: "jamb", adminType }));
});
