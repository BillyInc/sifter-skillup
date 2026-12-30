/**
 * O-level grades in the SS3 / UTME form when subjects change. The real grade
 * picker and grade rules run; the subject list is a set of buttons.
 */
import React, { useState } from "react";
import { fireEvent, render, screen } from "@testing-library/react-native";
import type { StartingPointProfile } from "../../types/onboarding";
import { gradesToSave } from "../../lib/olevelGrades";

const mockScience = ["English Language", "Biology", "Chemistry"];
const mockArt = ["English Language", "Government"];
jest.mock("./LiveSubjectMultiSelect", () => ({
  MAX_OLEVEL_SUBJECTS: 9,
  LiveSubjectMultiSelect: ({ examType, onChange }: any) => {
    const R = jest.requireActual("react");
    const { Text } = jest.requireActual("react-native");
    if (examType !== "olevel") return null;
    return [["science", mockScience], ["art", mockArt], ["none", []]].map(([name, subjects]) =>
      R.createElement(Text, { key: name, testID: `subjects-${name}`, onPress: () => onChange(subjects) }, name));
  },
}));
jest.mock("./primitives", () => ({
  SelectField: () => null,
  OptionCard: () => null,
  ChoiceChips: ({ label, options, value, onChange }: any) => {
    const R = jest.requireActual("react");
    const { Text } = jest.requireActual("react-native");
    return options.map((o: any) =>
      R.createElement(Text, { key: o.value, testID: `${label}: ${o.label}`, accessibilityState: { selected: o.value === value }, onPress: () => onChange(o.value) }, o.label));
  },
}));
jest.mock("./LiveAdmissionSearchField", () => ({ LiveAdmissionSearchField: () => null }));
jest.mock("../LocalLegalNotice", () => () => null);
jest.mock("../ui", () => ({ SifterButton: () => null }));

import { JambSetupForm } from "./JambSetupForm";

let current: Partial<StartingPointProfile>;
function Form() {
  const [value, setValue] = useState<Partial<StartingPointProfile>>({
    userType: "ss3_secondary",
    secondarySchoolId: "s1",
    ssDoor: "unsure",
    stream: "science",
    olevelSubjects: mockScience,
    olevelGrades: { "English Language": "B2", Biology: "B3", Chemistry: "C4" },
    gradesShown: true,
  });
  current = value;
  return <JambSetupForm value={value} onChange={(p) => setValue((v) => ({ ...v, ...p }))} onContinue={jest.fn()} />;
}
const tap = (id: string) => fireEvent.press(screen.getByTestId(id));
const clear = (subject: string) => tap(`${subject}: I don't know yet`);
const picked = (id: string) => screen.getByTestId(id).props.accessibilityState.selected;
const notice = () => screen.queryByText(/will be removed/)?.props.children ?? null;
const saves = () => gradesToSave(current.olevelGrades, current.olevelSubjects ?? [], current.gradesShown === true);

beforeEach(() => { render(<Form />); });

it("names the grades that go with their subjects before the learner continues", () => {
  expect(notice()).toBeNull();
  tap("subjects-art");
  expect(notice()).toContain("Biology (B3) and Chemistry (C4)");
  expect(saves()).toEqual({ "English Language": "B2" });
});

it("brings the grades back when the subjects are chosen again, also after another edit", () => {
  tap("subjects-art");
  tap("Government: C5");
  tap("subjects-science");
  expect(picked("Biology: B3")).toBe(true);
  expect(picked("Chemistry: C4")).toBe(true);
  expect(saves()).toEqual({ "English Language": "B2", Biology: "B3", Chemistry: "C4" });
});

it("removing every subject saves no grades, so the account keeps them", () => {
  tap("subjects-none");
  expect(saves()).toBeNull();
  expect(notice()).toBeNull();
});

it("clearing every grade by hand saves an empty set, with nothing more to say", () => {
  mockScience.forEach(clear);
  expect(saves()).toEqual({});
  expect(notice()).toBeNull();
});
