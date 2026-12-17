import React from "react";
import { render, fireEvent } from "@testing-library/react-native";
import { GraduateSetupForm } from "./GraduateSetupForm";

jest.mock("@/theme", () => ({
  Brand: { primary: "#f80" },
  FontSize: { xs: 10, sm: 12, md: 14, xxl: 20 },
  Spacing: { xs: 3, sm: 6, md: 10, lg: 14, xl: 18 },
  useTheme: () => ({ colors: { text: "#111", textSoft: "#333", textMuted: "#666" } }),
}));
jest.mock("../ui", () => ({
  SifterButton: ({ label, onPress, disabled }: any) => {
    const R = jest.requireActual("react");
    const { Text, TouchableOpacity } = jest.requireActual("react-native");
    return R.createElement(
      TouchableOpacity,
      { accessibilityRole: "button", accessibilityLabel: label, onPress, disabled },
      R.createElement(Text, null, label),
    );
  },
}));
jest.mock("../LocalLegalNotice", () => ({ __esModule: true, default: () => null }));
jest.mock("./LiveAdmissionSearchField", () => ({
  LiveAdmissionSearchField: ({ label, kind, onSelect, schoolId, helperText }: any) => {
    const R = jest.requireActual("react");
    const { Text, TouchableOpacity } = jest.requireActual("react-native");
    return R.createElement(
      TouchableOpacity,
      {
        accessibilityLabel: `pick ${kind}${schoolId ? ` in ${schoolId}` : ""}`,
        onPress: () => onSelect(kind === "school" ? { id: "u1", name: "Uni A" } : { id: "p1", name: "Sociology" }),
      },
      R.createElement(Text, null, label),
      helperText ? R.createElement(Text, null, helperText) : null,
    );
  },
}));

const setup = (value: any = { userType: "graduate" }) => {
  const onChange = jest.fn();
  const onContinue = jest.fn();
  const view = render(<GraduateSetupForm value={value} onChange={onChange} onContinue={onContinue} />);
  return { ...view, onChange, onContinue };
};

describe("GraduateSetupForm", () => {
  it("is optional: Continue is enabled with nothing chosen so a graduate can start from skills", () => {
    const { getByLabelText, onContinue } = setup();
    fireEvent.press(getByLabelText("Continue"));
    expect(onContinue).toHaveBeenCalledTimes(1);
  });

  it("asks for the programme only after a university is chosen", () => {
    const first = setup();
    expect(first.queryByLabelText(/pick programme/)).toBeNull();
    first.unmount();
    const second = setup({ userType: "graduate", preferredSchoolId: "u1", schoolName: "Uni A" });
    expect(second.getByLabelText("pick programme in u1")).toBeTruthy();
  });

  it("choosing a university clears any earlier programme and never sets an undergraduate field", () => {
    const { getByLabelText, onChange } = setup();
    fireEvent.press(getByLabelText("pick school"));
    expect(onChange).toHaveBeenCalledWith({
      institutionType: "university",
      schoolName: "Uni A",
      preferredSchoolId: "u1",
      discipline: undefined,
      programmeName: undefined,
      intendedProgramme: undefined,
      intendedProgrammeId: undefined,
      intendedJambProgrammeId: undefined,
    });
    // Keys are present (set to undefined) so a stale programme cannot survive the merge.
    expect(Object.keys(onChange.mock.calls[0][0]).sort()).toEqual(
      ["discipline", "institutionType", "intendedJambProgrammeId", "intendedProgramme", "intendedProgrammeId", "preferredSchoolId", "programmeName", "schoolName"],
    );
    expect(onChange.mock.calls[0][0].intendedJambProgrammeId).toBeUndefined();
    expect(onChange.mock.calls[0][0]).not.toHaveProperty("userType");
  });

  it("choosing a programme saves the name and its national programme identity", () => {
    const { getByLabelText, onChange } = setup({ userType: "graduate", preferredSchoolId: "u1" });
    fireEvent.press(getByLabelText("pick programme in u1"));
    expect(onChange).toHaveBeenCalledWith({
      programmeName: "Sociology",
      intendedProgramme: "Sociology",
      intendedJambProgrammeId: "p1",
    });
    // The key is present so an older CCMAS/custom id cannot survive the merge.
    expect(Object.keys(onChange.mock.calls[0][0])).toContain("intendedProgrammeId");
    expect(onChange.mock.calls[0][0].intendedProgrammeId).toBeUndefined();
  });

  it("tells a graduate of another kind of institution to start from skills instead", () => {
    const { toJSON } = setup();
    expect(JSON.stringify(toJSON())).toMatch(/college, polytechnic or another kind of course/);
  });

  it("collects nothing the starting-point contract would drop and treats the degree as context, not proof", () => {
    const { toJSON } = setup();
    const text = JSON.stringify(toJSON());
    expect(text).not.toMatch(/classification|years of experience|prior professional/i);
    expect(text).toMatch(/not treated as proof of any/);
  });
});
