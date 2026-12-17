/**
 * The JS setup asks only for an optional school and optional interests, and
 * never for a stream, subjects, a programme, grades or any UTME / O-level detail.
 */
import React from "react";
import { fireEvent, render, screen } from "@testing-library/react-native";

import { JuniorSecondarySetupForm } from "./JuniorSecondarySetupForm";
import { STAGE_COPY } from "@/lib/beforeYouChoose";

jest.mock("@/components/ui", () => ({}));
jest.mock("../ui", () => ({
  SifterButton: ({ label, onPress, disabled }: any) => {
    const { Text, TouchableOpacity } = jest.requireActual("react-native");
    const R = jest.requireActual("react");
    return R.createElement(
      TouchableOpacity,
      { onPress: disabled ? undefined : onPress, accessibilityRole: "button", accessibilityState: { disabled } },
      R.createElement(Text, null, label),
    );
  },
}));
const mockSearchProps: any[] = [];
jest.mock("./LiveAdmissionSearchField", () => ({
  LiveAdmissionSearchField: (props: any) => {
    mockSearchProps.push(props);
    const { Text, TouchableOpacity } = jest.requireActual("react-native");
    const R = jest.requireActual("react");
    return R.createElement(
      TouchableOpacity,
      { testID: "pick-school", onPress: () => props.onSelect({ id: "s1", name: "Probe JSS" }) },
      R.createElement(Text, null, props.label),
    );
  },
}));

function setup(stage: "js1" | "js2" | "js3" = "js2", initial: any = {}) {
  let value: any = { userType: stage, ...initial };
  const onContinue = jest.fn();
  const onChange = jest.fn((patch: any) => {
    value = { ...value, ...patch };
    view.rerender(<JuniorSecondarySetupForm value={value} onChange={onChange} onContinue={onContinue} userId="u1" />);
  });
  const view = render(<JuniorSecondarySetupForm value={value} onChange={onChange} onContinue={onContinue} userId="u1" />);
  return { onChange, onContinue, get value() { return value; } };
}

beforeEach(() => { mockSearchProps.length = 0; });

it.each([["js1", "JS1"], ["js2", "JS2"], ["js3", "JS3"]] as const)("%s: names the stage and asks nothing else", (stage, label) => {
  setup(stage);
  expect(screen.getByRole("header").props.children).toEqual(["Set up your ", label, " exploration"]);
  // The stage's own outlook sentence may mention what the stage looks at; what
  // the form ASKS for must not.
  const text = JSON.stringify(screen.toJSON()).replace(JSON.stringify(STAGE_COPY[stage].body).slice(1, -1), "");
  for (const banned of [/stream/i, /O-level/i, /UTME/i, /JAMB/i, /grade/i, /programme/i, /subjects?\b/i]) {
    expect(text).not.toMatch(banned);
  }
});

it("offers an optional secondary-school search (register allowed, user-scoped) and stores the pick", () => {
  const s = setup("js1");
  expect(mockSearchProps[0]).toMatchObject({ kind: "school", institutionType: "secondary_school", allowRegister: true, userId: "u1" });
  expect(mockSearchProps[0].label).toMatch(/optional/i);
  fireEvent.press(screen.getByTestId("pick-school"));
  expect(s.value).toMatchObject({ secondarySchoolId: "s1", secondarySchoolName: "Probe JSS" });
});

it("Continue is enabled with nothing filled in (everything is optional) and calls onContinue once", () => {
  const s = setup("js3");
  fireEvent.press(screen.getByText("Continue"));
  expect(s.onContinue).toHaveBeenCalledTimes(1);
});

it("adds interests with the Add button and Enter, rejects duplicates and removes one", () => {
  const s = setup("js2");
  const input = screen.getByLabelText("Add something you enjoy");
  fireEvent.changeText(input, "  Drawing ");
  fireEvent.press(screen.getByLabelText("Add interest"));
  expect(s.value.interestAreas).toEqual(["Drawing"]);
  fireEvent.changeText(screen.getByLabelText("Add something you enjoy"), "Music");
  fireEvent(screen.getByLabelText("Add something you enjoy"), "submitEditing");
  expect(s.value.interestAreas).toEqual(["Drawing", "Music"]);
  fireEvent.changeText(screen.getByLabelText("Add something you enjoy"), "drawing");
  fireEvent.press(screen.getByLabelText("Add interest"));
  expect(s.value.interestAreas).toEqual(["Drawing", "Music"]);
  expect(screen.getAllByText("That interest is already added.").length).toBeGreaterThan(0);
  fireEvent.press(screen.getByLabelText("Remove Drawing"));
  expect(s.value.interestAreas).toEqual(["Music"]);
});

it("stops at five interests and says so", () => {
  const s = setup("js1", { interestAreas: ["a", "b", "c", "d", "e"] });
  fireEvent.changeText(screen.getByLabelText("Add something you enjoy"), "f");
  fireEvent.press(screen.getByLabelText("Add interest"));
  expect(s.value.interestAreas).toHaveLength(5);
  expect(screen.getAllByText(/up to 5 interests/).length).toBeGreaterThan(0);
});
