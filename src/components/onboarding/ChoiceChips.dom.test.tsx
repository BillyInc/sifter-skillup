/**
 * @jest-environment jsdom
 */
/** A chosen chip (for example a grade) says so to a screen reader on the web. */
import React from "react";

jest.mock("react-native", () => jest.requireActual("react-native-web"));

import { ChoiceChips } from "./primitives";
import { mount, qa } from "./domTestHarness";

it("exposes the picked grade as pressed and the others as not pressed", () => {
  const options = ["A1", "B2", "B3"].map((g) => ({ label: g, value: g }));
  const m = mount(
    <ChoiceChips
      label="Biology grade"
      options={options}
      value="B2"
      onChange={() => {}}
    />,
  );
  expect(
    qa(m.container, '[role="button"]').map((b) => [
      b.getAttribute("aria-label"),
      b.getAttribute("aria-pressed"),
    ]),
  ).toEqual([
    ["Biology grade: A1", "false"],
    ["Biology grade: B2", "true"],
    ["Biology grade: B3", "false"],
  ]);
  m.unmount();
});
