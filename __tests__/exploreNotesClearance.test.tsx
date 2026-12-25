/**
 * Explore's layout says whether its notes button is on the page, so the last
 * line of a page can leave room for it. In focused guidance there is no button
 * and no room is left.
 */
import React from "react";
import { StyleSheet, Text } from "react-native";
import { render, screen } from "@testing-library/react-native";

let mockParams: Record<string, string | string[]> = {};
let mockLayout = { isWeb: true, isDesktop: false };
jest.mock("expo-router", () => {
  const { CareerDisclaimer } = require("../src/components/careerIntelligence/CareerDisclaimer");
  return {
    Stack: () => <CareerDisclaimer />,
    useRouter: () => ({ replace: jest.fn(), push: jest.fn() }),
    useGlobalSearchParams: () => mockParams,
  };
});
jest.mock("../src/hooks/useResponsive", () => ({ useResponsive: () => mockLayout }));
jest.mock("../src/components/careerIntelligence", () => {
  const { Text: T } = require("react-native");
  return { NotesFab: () => <T>notes button</T> };
});

import ExploreStack from "../app/(tabs)/explore/_layout";
import { NOTES_FAB_SPACE, ShellDockContext } from "../src/components/careerIntelligence/floatingClearance";
import { CareerDisclaimer } from "../src/components/careerIntelligence/CareerDisclaimer";
import { ThemeProvider } from "../src/theme";

const space = () => {
  let node: any = screen.getByText(/^Career guidance is indicative/);
  while (node && (StyleSheet.flatten(node.props.style) as any)?.borderTopWidth !== 1) node = node.parent;
  return (StyleSheet.flatten(node.props.style) as any).marginBottom;
};
const show = (ui = <ExploreStack />) => render(<ThemeProvider>{ui}</ThemeProvider>);

beforeEach(() => { mockParams = {}; mockLayout = { isWeb: true, isDesktop: false }; });

it("leaves room for the notes button on a phone", () => {
  show();
  expect(screen.getByText("notes button")).toBeTruthy();
  expect(space()).toBe(NOTES_FAB_SPACE);
});

it.each<Record<string, string | string[]>>([{ guided: "1" }, { focus: "guidance" }, { journey: ["guided_subject_discovery"] }])("leaves none in focused guidance %j", (params) => {
  mockParams = params;
  show();
  expect(screen.queryByText("notes button")).toBeNull();
  expect(space()).toBe(0);
});

it("leaves none on desktop, where the button sits beside the text", () => {
  mockLayout = { isWeb: true, isDesktop: true };
  show();
  expect(screen.getByText("notes button")).toBeTruthy();
  expect(space()).toBe(0);
});
