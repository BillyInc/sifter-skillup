/**
 * Hit size (>= 44 px) and label contrast of the onboarding controls that were
 * measured too small or too dim: the school/programme field's Change, Clear and
 * "Add this school", the Stepper's Back and the select modal's option rows.
 * Real theme, real tokens; only the network layer is faked.
 */
import React from "react";
import { StyleSheet } from "react-native";
import { fireEvent, render, waitFor } from "@testing-library/react-native";

const mockSearchAdmissionSchools = jest.fn();
jest.mock("@/lib/careerData", () => ({
  careerData: {
    searchAdmissionSchools: (...args: unknown[]) => mockSearchAdmissionSchools(...args),
    searchJambProgrammes: jest.fn(),
    getSchoolProgrammes: jest.fn(),
    registerAdmissionSchool: jest.fn(),
  },
}));

import { LiveAdmissionSearchField } from "./LiveAdmissionSearchField";
import { SearchField, SelectField, Stepper } from "./primitives";
import { TOUCH_TARGET_MIN } from "@/theme/touchTarget";
import { AA_NORMAL_TEXT, contrastRatio } from "@/theme/contrast";

// A Pressable's style may be a function of its pressed state.
const flat = (node: { props: { style?: unknown } }) => {
  const style = node.props.style;
  return StyleSheet.flatten((typeof style === "function" ? style({ pressed: false }) : style) as never) as Record<string, any>;
};
const expectTarget = (node: { props: { style?: unknown } }, axes: ("h" | "w")[] = ["h"]) => {
  const style = flat(node);
  if (axes.includes("h")) expect(style.minHeight).toBeGreaterThanOrEqual(TOUCH_TARGET_MIN);
  if (axes.includes("w")) expect(style.minWidth).toBeGreaterThanOrEqual(TOUCH_TARGET_MIN);
};

describe("LiveAdmissionSearchField controls", () => {
  it("Change is at least 44 x 44", () => {
    const ui = render(
      <LiveAdmissionSearchField label="Your secondary school" value="Probe School" selectedId="s1" kind="school" placeholder="Search" onSelect={() => {}} />,
    );
    expectTarget(ui.getByRole("button", { name: "Change your secondary school" }), ["h", "w"]);
  });

  it("Add this school is at least 44 high and its label is AA on its fill", async () => {
    mockSearchAdmissionSchools.mockResolvedValue({ status: "real", data: [], meta: {} });
    function Host() {
      const [value, setValue] = React.useState("");
      return (
        <LiveAdmissionSearchField
          label="Your school"
          value={value}
          kind="school"
          institutionType="secondary_school"
          allowRegister
          placeholder="Search"
          onSelect={(item) => setValue(item.name)}
        />
      );
    }
    const ui = render(<Host />);
    fireEvent.changeText(ui.getByLabelText("Your school"), "Nowhere Academy");
    const add = await waitFor(() => ui.getByRole("button", { name: "Add this school" }), { timeout: 3000 });
    expectTarget(add);
    const fill = flat(add).backgroundColor as string;
    const label = flat(ui.getByText("Add this school")).color as string;
    expect(contrastRatio(label, fill)).toBeGreaterThanOrEqual(AA_NORMAL_TEXT);
  });
});

describe("SearchField Clear", () => {
  it("is at least 44 x 44", () => {
    const ui = render(<SearchField label="Programme" value="abc" onChangeText={() => {}} />);
    expectTarget(ui.getByRole("button", { name: "Clear programme" }), ["h", "w"]);
  });

  it("the text input itself fills the 44 px row, not just its text line", () => {
    const ui = render(<SearchField label="Programme" value="" onChangeText={() => {}} />);
    expect(flat(ui.getByLabelText("Programme")).minHeight).toBeGreaterThanOrEqual(TOUCH_TARGET_MIN);
  });
});

describe("Stepper Back", () => {
  it("is at least 44 high", () => {
    const ui = render(<Stepper step={1} total={2} onBack={() => {}} />);
    expectTarget(ui.getByText("Back").parent!.parent as never);
  });
});

describe("SelectField option rows", () => {
  it("are at least 44 high", () => {
    const ui = render(<SelectField label="Stream" options={[{ label: "Science", value: "science" }]} onSelect={() => {}} />);
    fireEvent.press(ui.getByRole("button", { name: /Stream/ }));
    expect(flat(ui.getByRole("option", { name: "Science" })).minHeight).toBeGreaterThanOrEqual(TOUCH_TARGET_MIN);
  });
});
