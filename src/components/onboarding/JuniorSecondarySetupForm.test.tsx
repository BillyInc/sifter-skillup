/**
 * The JS setup asks only for an optional school and optional interests, and
 * never for a stream, subjects, a programme, grades or any UTME / O-level detail.
 */
import React from "react";
import { fireEvent, render, screen } from "@testing-library/react-native";

import { INTEREST_MESSAGE, JuniorSecondarySetupForm } from "./JuniorSecondarySetupForm";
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
  const continued: any[] = [];
  const onContinue = jest.fn();
  // Like the real parent: each render gets an onContinue bound to THAT render's
  // profile (OnboardingFlow's finish reads the profile state it closed over).
  const ui = (v: any) => (
    <JuniorSecondarySetupForm
      value={v}
      onChange={onChange}
      onContinue={() => { onContinue(); continued.push(v); }}
      userId="u1"
    />
  );
  const onChange = jest.fn((patch: any) => {
    value = { ...value, ...patch };
    view.rerender(ui(value));
  });
  const view = render(ui(value));
  return { onChange, onContinue, continued, get value() { return value; } };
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
  const input = screen.getByLabelText("Things you enjoy (optional)");
  fireEvent.changeText(input, "  Drawing ");
  fireEvent.press(screen.getByLabelText("Add interest"));
  expect(s.value.interestAreas).toEqual(["Drawing"]);
  fireEvent.changeText(screen.getByLabelText("Things you enjoy (optional)"), "Music");
  fireEvent(screen.getByLabelText("Things you enjoy (optional)"), "submitEditing");
  expect(s.value.interestAreas).toEqual(["Drawing", "Music"]);
  fireEvent.changeText(screen.getByLabelText("Things you enjoy (optional)"), "drawing");
  fireEvent.press(screen.getByLabelText("Add interest"));
  expect(s.value.interestAreas).toEqual(["Drawing", "Music"]);
  expect(screen.getAllByText("That interest is already added.").length).toBeGreaterThan(0);
  fireEvent.press(screen.getByLabelText("Remove Drawing"));
  expect(s.value.interestAreas).toEqual(["Music"]);
});

it("stops at five interests and says so", () => {
  const s = setup("js1", { interestAreas: ["a", "b", "c", "d", "e"] });
  fireEvent.changeText(screen.getByLabelText("Things you enjoy (optional)"), "f");
  fireEvent.press(screen.getByLabelText("Add interest"));
  expect(s.value.interestAreas).toHaveLength(5);
  expect(screen.getAllByText(/up to 5 interests/).length).toBeGreaterThan(0);
});

const INPUT = "Things you enjoy (optional)";

it("the input's accessible name contains the visible label", () => {
  setup("js1");
  expect(screen.getByLabelText(INPUT)).toBeTruthy();
  expect(screen.getAllByText(INPUT).length).toBeGreaterThan(0);
});

it.each(["call me 08031234567", "0803 123 4567", "me@example.com", "@handle", "https://example.com", "www.example.com", "my site.com"])(
  "rejects %p as contact detail, keeps the text and shows a message",
  (text) => {
    const s = setup("js2");
    fireEvent.changeText(screen.getByLabelText(INPUT), text);
    fireEvent.press(screen.getByLabelText("Add interest"));
    expect(s.value.interestAreas).toBeUndefined();
    expect(screen.getByLabelText(INPUT).props.value).toBe(text.slice(0, 40));
    expect(screen.getAllByText(INTEREST_MESSAGE.contact).length).toBe(1);
  },
);

it.each(["Minecraft 1.20", "Maths 101", "Fortnite 2024"])("accepts %p (a short number is not contact detail)", (text) => {
  const s = setup("js2");
  fireEvent.changeText(screen.getByLabelText(INPUT), text);
  fireEvent.press(screen.getByLabelText("Add interest"));
  expect(s.value.interestAreas).toEqual([text]);
});

it("after removing a chip, focus returns to the input", () => {
  setup("js2", { interestAreas: ["Drawing"] });
  const focus = (require("react-native").TextInput.prototype.focus as jest.Mock);
  focus.mockClear();
  fireEvent.press(screen.getByLabelText("Remove Drawing"));
  expect(focus).toHaveBeenCalled();
});

it("accepts ordinary short interests, including a short number", () => {
  const s = setup("js2");
  fireEvent.changeText(screen.getByLabelText(INPUT), "Football");
  fireEvent.press(screen.getByLabelText("Add interest"));
  fireEvent.changeText(screen.getByLabelText(INPUT), "Grade 7 maths");
  fireEvent.press(screen.getByLabelText("Add interest"));
  expect(s.value.interestAreas).toEqual(["Football", "Grade 7 maths"]);
});

it("Continue adds text that was typed but not added, and continues with it in the saved profile", () => {
  const s = setup("js2");
  fireEvent.changeText(screen.getByLabelText(INPUT), "Drawing");
  fireEvent.press(screen.getByText("Continue"));
  expect(s.onContinue).toHaveBeenCalledTimes(1);
  expect(s.continued[0].interestAreas).toEqual(["Drawing"]);
});

it("Continue with rejected typed text does not continue and keeps the text", () => {
  const s = setup("js2");
  fireEvent.changeText(screen.getByLabelText(INPUT), "me@example.com");
  fireEvent.press(screen.getByText("Continue"));
  expect(s.onContinue).not.toHaveBeenCalled();
  expect(screen.getByLabelText(INPUT).props.value).toBe("me@example.com");
  expect(screen.getAllByText(INTEREST_MESSAGE.contact).length).toBe(1);
});

it("a status message exists once, as the live region (not announced twice)", () => {
  setup("js1");
  fireEvent.changeText(screen.getByLabelText(INPUT), "Drawing");
  fireEvent.press(screen.getByLabelText("Add interest"));
  expect(screen.getAllByText("Added Drawing.")).toHaveLength(1);
  const live = JSON.stringify(screen.toJSON()).match(/accessibilityLiveRegion/g) ?? [];
  // the only live regions are the status line and the Continue helper's hidden one
  expect(live.length).toBeLessThanOrEqual(2);
});
