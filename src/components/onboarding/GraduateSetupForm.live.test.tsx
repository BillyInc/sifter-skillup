/**
 * GraduateSetupForm with the REAL LiveAdmissionSearchField: typing drives the
 * (faked) career data, a chosen university unlocks the programme search, and
 * changing the university drops every programme identity saved for the old one.
 */
import React from "react";
import { fireEvent, render, waitFor } from "@testing-library/react-native";

const mockSearchSchools = jest.fn();
const mockSchoolProgrammes = jest.fn();
jest.mock("@/lib/careerData", () => ({
  careerData: {
    searchAdmissionSchools: (...a: unknown[]) => mockSearchSchools(...a),
    getSchoolProgrammes: (...a: unknown[]) => mockSchoolProgrammes(...a),
    searchJambProgrammes: jest.fn(),
  },
}));
jest.mock("@/theme", () => ({
  Brand: { primary: "#f80" },
  FontSize: { xs: 10, sm: 12, md: 14, xxl: 20 },
  Radius: { sm: 6, md: 8 },
  Spacing: { xs: 3, sm: 6, md: 10, lg: 14, xl: 18 },
  useTheme: () => ({
    colors: {
      text: "#111", textSoft: "#333", textMuted: "#666", border: "#ddd", card: "#fff", danger: "#a00",
      surface: { subtle: "#f7f7f7" },
      borderRole: { subtle: "#ddd" },
      accentRole: { action: "#126" },
    },
  }),
}));
jest.mock("../ui", () => ({
  SifterButton: ({ label, onPress }: any) => {
    const R = jest.requireActual("react");
    const { Text, TouchableOpacity } = jest.requireActual("react-native");
    return R.createElement(TouchableOpacity, { accessibilityRole: "button", accessibilityLabel: label, onPress }, R.createElement(Text, null, label));
  },
}));
jest.mock("../LocalLegalNotice", () => ({ __esModule: true, default: () => null }));
jest.mock("./primitives", () => ({
  SearchField: (props: any) => {
    const R = jest.requireActual("react");
    const { TextInput } = jest.requireActual("react-native");
    return R.createElement(TextInput, {
      accessibilityLabel: props.label,
      value: props.value,
      onChangeText: props.onChangeText,
      placeholder: props.placeholder,
      onKeyPress: props.onKeyPress,
    });
  },
}));

import { GraduateSetupForm } from "./GraduateSetupForm";

function Harness({ initial, spy }: { initial?: Record<string, unknown>; spy: (v: any) => void }) {
  const [value, setValue] = React.useState<any>({ userType: "graduate", ...initial });
  spy(value);
  return (
    <GraduateSetupForm
      value={value}
      onChange={(patch: any) => setValue((v: any) => ({ ...v, ...patch }))}
      onContinue={() => undefined}
    />
  );
}

beforeEach(() => {
  mockSearchSchools.mockReset();
  mockSchoolProgrammes.mockReset();
  mockSearchSchools.mockResolvedValue({
    status: "real",
    data: [{ id: "u1", name: "University of Lagos", institutionType: "university" }, { id: "u2", name: "University of Ibadan", institutionType: "university" }],
    meta: {},
  });
  mockSchoolProgrammes.mockResolvedValue({
    status: "real",
    data: [{ id: "j1", jambName: "Sociology" }],
    meta: {},
  });
});

it("typing a university searches universities only, and choosing it opens the programme search for that school", async () => {
  let latest: any;
  const ui = render(<Harness spy={(v) => { latest = v; }} />);
  expect(ui.queryByLabelText("Programme you completed")).toBeNull();

  fireEvent.changeText(ui.getByLabelText("University (optional)"), "lagos");
  await waitFor(() => expect(ui.getByLabelText("University of Lagos, Address not listed")).toBeTruthy());
  expect(mockSearchSchools).toHaveBeenCalledWith("lagos", "university");
  fireEvent.press(ui.getByLabelText("University of Lagos, Address not listed"));

  await waitFor(() => expect(ui.getByLabelText("Programme you completed")).toBeTruthy());
  expect(latest).toMatchObject({ schoolName: "University of Lagos", preferredSchoolId: "u1", institutionType: "university" });

  fireEvent.changeText(ui.getByLabelText("Programme you completed"), "soc");
  await waitFor(() => expect(mockSchoolProgrammes).toHaveBeenCalledWith("u1", "soc"));
  await waitFor(() => expect(ui.getByLabelText("Choose this programme: Sociology")).toBeTruthy());
  fireEvent.press(ui.getByLabelText("Choose this programme: Sociology"));
  await waitFor(() => expect(latest.intendedJambProgrammeId).toBe("j1"));
  expect(latest).toMatchObject({ programmeName: "Sociology", intendedProgramme: "Sociology" });
});

it("changing the university clears every programme identity, including intendedProgrammeId", async () => {
  let latest: any;
  const ui = render(
    <Harness
      spy={(v) => { latest = v; }}
      initial={{
        schoolName: "University of Lagos", preferredSchoolId: "u1",
        programmeName: "Sociology", intendedProgramme: "Sociology",
        intendedProgrammeId: "oldCcmas", intendedJambProgrammeId: "j1",
      }}
    />,
  );
  fireEvent.press(await ui.findByLabelText("Change university (optional)"));
  fireEvent.changeText(ui.getByLabelText("University (optional)"), "ibadan");
  await waitFor(() => expect(ui.getByLabelText("University of Ibadan, Address not listed")).toBeTruthy());
  fireEvent.press(ui.getByLabelText("University of Ibadan, Address not listed"));
  await waitFor(() => expect(latest.preferredSchoolId).toBe("u2"));
  expect(latest.programmeName).toBeUndefined();
  expect(latest.intendedProgramme).toBeUndefined();
  expect(latest.intendedProgrammeId).toBeUndefined();
  expect(latest.intendedJambProgrammeId).toBeUndefined();
});
