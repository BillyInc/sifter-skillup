/**
 * @jest-environment jsdom
 */
/** The answer to a choice comes on screen and takes the focus, by hand or from a link; a remembered one moves nothing. */
import React from "react";

jest.mock("react-native", () => jest.requireActual("react-native-web"));
jest.mock("@expo/vector-icons", () => ({ Feather: () => null }));
let mockParams: { before?: string } = {};
jest.mock("expo-router", () => ({ useRouter: () => ({ setParams: jest.fn() }), useLocalSearchParams: () => mockParams }));
jest.mock("@/hooks/useAuth", () => ({ useAuth: () => ({ user: null }) }));
jest.mock("./ClassComparison", () => ({ ClassComparison: () => null }));

import { BeforeYouChoosePanel } from "./BeforeYouChoosePanel";
import { writeResume } from "@/lib/beforeYouChoose";
import { click, flush, mount, qa } from "../onboarding/domTestHarness";

const actions = { openRoles: jest.fn(), openDomains: jest.fn(), openSkillsMatcher: jest.fn(), openProgrammeRequirements: jest.fn(), openProgramme: jest.fn() };
const scroll = jest.fn();
let lessMotion = false;
beforeEach(() => {
  mockParams = {};
  lessMotion = false;
  window.matchMedia = ((query: string) => ({ matches: lessMotion && query.includes("reduced-motion"), addEventListener: () => undefined, removeEventListener: () => undefined })) as never;
  scroll.mockClear();
  Element.prototype.scrollIntoView = scroll;
});

const pick = (c: HTMLElement, name: RegExp) => click(qa(c, '[role="button"]').find((el) => name.test(el.textContent ?? ""))!);

it("scrolls for the link", () => {
  mockParams = { before: "compare_streams" };
  const m = mount(<BeforeYouChoosePanel stage="js3" userId="u1" actions={actions} />);
  expect(document.activeElement?.textContent).toMatch(/Streams and programme requirements/);
  expect(scroll).toHaveBeenCalledTimes(1);
  m.unmount();
});

it.each([
  ["js1", /What are streams/], ["js2", /Subjects, streams and programmes/], ["js3", /Streams and programme requirements/],
] as const)("brings the answer of a choice into view for %s", (stage, streams) => {
  const m = mount(<BeforeYouChoosePanel stage={stage} userId="u1" actions={actions} />);
  expect(scroll).not.toHaveBeenCalled();
  for (const [turn, name] of [/A field I like/, streams].entries()) {
    pick(m.container, name);
    expect(document.activeElement?.textContent).toMatch(name);
    expect(scroll).toHaveBeenCalledTimes(turn + 1);
    expect(scroll.mock.contexts[turn]).toBe(document.activeElement);
    expect(scroll.mock.lastCall).toEqual([{ behavior: "smooth", block: "start" }]);
  }
  m.unmount();
});

it("jumps instead of gliding for someone who asked for less motion", () => {
  lessMotion = true;
  const m = mount(<BeforeYouChoosePanel stage="js1" userId="u1" actions={actions} />);
  pick(m.container, /A field I like/);
  expect(scroll.mock.lastCall).toEqual([{ behavior: "auto", block: "start" }]);
  m.unmount();
});

it("leaves the page alone for an answer that is already in the upper half", () => {
  const box = jest.spyOn(Element.prototype, "getBoundingClientRect");
  const rects = jest.spyOn(Element.prototype, "getClientRects").mockReturnValue([{}] as never);
  const m = mount(<BeforeYouChoosePanel stage="js1" userId="u1" actions={actions} />);
  for (const [top, calls] of [[100, 0], [-20, 1], [window.innerHeight - 10, 2]]) {
    box.mockReturnValue({ top } as DOMRect);
    pick(m.container, /A field I like/);
    expect(scroll).toHaveBeenCalledTimes(calls);
  }
  m.unmount();
  box.mockRestore();
  rects.mockRestore();
});

it("moves nothing for the choice remembered from last time", async () => {
  await writeResume("u9", "js1", "field_i_like");
  const m = mount(<BeforeYouChoosePanel stage="js1" userId="u9" actions={actions} />);
  await flush(50);
  expect(qa(m.container, '[role="heading"], h1, h2, h3').some((el) => /A field I like/.test(el.textContent ?? ""))).toBe(true);
  expect(scroll).not.toHaveBeenCalled();
  expect(document.activeElement).toBe(document.body);
  m.unmount();
});
