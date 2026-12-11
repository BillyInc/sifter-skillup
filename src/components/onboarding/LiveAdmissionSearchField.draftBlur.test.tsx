/** Leaving the school/programme field sends the debounced draft write. */
import React from "react";
import { fireEvent, render } from "@testing-library/react-native";

import { LiveAdmissionSearchField } from "./LiveAdmissionSearchField";

const mockFlush = jest.fn(async () => undefined);
jest.mock("@/lib/onboardingDraft", () => ({ flushOnboardingDraft: (...a: unknown[]) => mockFlush(...(a as [])) }));
jest.mock("@/lib/careerData", () => ({ careerData: {
  searchJambProgrammes: jest.fn(async () => ({ status: "real", data: [], meta: {} })),
  searchAdmissionSchools: jest.fn(async () => ({ status: "real", data: [], meta: {} })),
  getSchoolProgrammes: jest.fn(async () => ({ status: "real", data: [], meta: {} })),
} }));
jest.mock("@/theme", () => ({
  Brand: { primary: "#f80" },
  FontSize: { xs: 10, sm: 12 },
  Radius: { sm: 6, md: 8 },
  Spacing: { xs: 3, sm: 6, md: 10 },
  useTheme: () => ({ colors: {
    text: "#111", textMuted: "#666", border: "#ddd", card: "#fff", danger: "#a00",
    surface: { subtle: "#f7f7f7" }, borderRole: { subtle: "#ddd" }, accentRole: { action: "#126" },
  } }),
}));
jest.mock("./primitives", () => ({
  SearchField: (props: any) => {
    const ReactActual = jest.requireActual("react");
    const { TextInput } = jest.requireActual("react-native");
    return ReactActual.createElement(TextInput, {
      accessibilityLabel: props.label,
      value: props.value,
      onChangeText: props.onChangeText,
      onBlur: props.onBlur,
    });
  },
}));


it("typing does not flush; blurring the field does", () => {
  const onSelect = jest.fn();
  const ui = render(<LiveAdmissionSearchField label="School" value="" onSelect={onSelect} placeholder="Search" kind="school" allowRegister />);
  const input = ui.getByLabelText("School");
  fireEvent.changeText(input, "Ibadan Gram");
  fireEvent.changeText(input, "Ibadan Grammar");
  expect(onSelect).toHaveBeenLastCalledWith({ id: "", name: "Ibadan Grammar" }); // local state stays immediate
  expect(mockFlush).not.toHaveBeenCalled();
  fireEvent(input, "blur");
  expect(mockFlush).toHaveBeenCalledTimes(1);
});
