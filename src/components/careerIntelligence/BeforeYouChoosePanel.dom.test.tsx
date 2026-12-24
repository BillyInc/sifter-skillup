/**
 * @jest-environment jsdom
 */
/** A link that names a step brings it on screen; choosing one by hand does not move the page. */
import React from "react";

jest.mock("react-native", () => jest.requireActual("react-native-web"));
jest.mock("@expo/vector-icons", () => ({ Feather: () => null }));
let mockParams: { before?: string } = {};
jest.mock("expo-router", () => ({ useRouter: () => ({ setParams: jest.fn() }), useLocalSearchParams: () => mockParams }));
jest.mock("@/hooks/useAuth", () => ({ useAuth: () => ({ user: null }) }));
jest.mock("./ClassComparison", () => ({ ClassComparison: () => null }));

import { BeforeYouChoosePanel } from "./BeforeYouChoosePanel";
import { click, mount, qa } from "../onboarding/domTestHarness";

const actions = { openRoles: jest.fn(), openDomains: jest.fn(), openSkillsMatcher: jest.fn(), openProgrammeRequirements: jest.fn(), openProgramme: jest.fn() };
const scroll = jest.fn();
beforeEach(() => {
  scroll.mockClear();
  Element.prototype.scrollIntoView = scroll;
});

it("scrolls for the link only", () => {
  mockParams = { before: "compare_streams" };
  const m = mount(<BeforeYouChoosePanel stage="js3" userId="u1" actions={actions} />);
  expect(document.activeElement?.textContent).toMatch(/Streams and programme requirements/);
  expect(scroll).toHaveBeenCalledTimes(1);
  click(qa(m.container, '[role="button"]').find((el) => /A field I like/.test(el.textContent ?? ""))!);
  expect(document.activeElement?.textContent).toMatch(/field/i);
  expect(scroll).toHaveBeenCalledTimes(1);
  m.unmount();
});
