import React from "react";
import { Platform, View } from "react-native";
import { fireEvent, render, waitFor } from "@testing-library/react-native";

const mockSearchJambProgrammes = jest.fn();
const mockSearchAdmissionSchools = jest.fn();

jest.mock("@/lib/careerData", () => ({ careerData: {
  searchJambProgrammes: (...args: unknown[]) => mockSearchJambProgrammes(...args),
  searchAdmissionSchools: (...args: unknown[]) => mockSearchAdmissionSchools(...args),
} }));
jest.mock("@/theme", () => ({
  Brand: { primary: "#f80" },
  FontSize: { xs: 10, sm: 12 },
  Radius: { sm: 6, md: 8 },
  Spacing: { xs: 3, sm: 6, md: 10 },
  useTheme: () => ({ colors: {
    text: "#111", textMuted: "#666", border: "#ddd", card: "#fff", danger: "#a00",
    surface: { subtle: "#f7f7f7" },
    borderRole: { subtle: "#ddd" },
    accentRole: { action: "#126" },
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
      placeholder: props.placeholder,
      onKeyPress: props.onKeyPress,
      ...(props.combobox ? { role: "combobox", "aria-expanded": props.combobox.expanded, "aria-controls": props.combobox.listId, "aria-activedescendant": props.combobox.activeId } : {}),
    });
  },
}));

import { LiveAdmissionSearchField } from "./LiveAdmissionSearchField";

describe("LiveAdmissionSearchField programme matching", () => {
  beforeEach(() => {
    mockSearchJambProgrammes.mockReset();
    mockSearchJambProgrammes.mockResolvedValue({
      status: "real",
      data: [
        { id: "nursing-general", jambName: "Nursing / Nursing Science", distinction: "General nursing programme" },
        { id: "nursing-community", jambName: "Community Health Nursing" },
      ],
      meta: {},
    });
  });

  it("strips an intent phrase and presents each stored programme identity as a separate choice", async () => {
    const onSelect = jest.fn();
    const ui = render(<LiveAdmissionSearchField label="Programme" value="" onSelect={onSelect} placeholder="Search" kind="programme" />);

    fireEvent.changeText(ui.getByLabelText("Programme"), "I want to study nursing");
    await waitFor(() => expect(ui.getByText(/JAMB lists more than one programme under/)).toBeTruthy());
    expect(mockSearchJambProgrammes).toHaveBeenCalledWith("nursing");

    expect(ui.getByText("Nursing / Nursing Science")).toBeTruthy();
    expect(ui.getByText("Community Health Nursing")).toBeTruthy();
    expect(ui.getByText("General nursing programme")).toBeTruthy();
    expect(ui.getByText("This is a separate JAMB programme. Its O-level subjects, UTME subjects, and universities are its own.")).toBeTruthy();
    expect(onSelect).not.toHaveBeenCalledWith(expect.objectContaining({ id: "nursing-community" }));

    fireEvent.press(ui.getAllByText("Choose this programme")[1]);
    expect(onSelect).toHaveBeenCalledWith(expect.objectContaining({ id: "nursing-community", name: "Community Health Nursing" }));
  });

  it("selects a single returned identity and restores the typed words when changed", async () => {
    mockSearchJambProgrammes.mockResolvedValueOnce({ status: "real", data: [{ id: "nursing-one", jambName: "Nursing/Nursing Science" }], meta: {} });
    const onSelect = jest.fn();
    function ControlledProgrammeSearch() {
      const [value, setValue] = React.useState("");
      const [selectedId, setSelectedId] = React.useState<string | undefined>();
      return <LiveAdmissionSearchField
        label="Programme"
        value={value}
        selectedId={selectedId}
        onSelect={(item) => {
          onSelect(item);
          setValue(item.name);
          setSelectedId(item.id || undefined);
        }}
        placeholder="Search"
        kind="programme"
      />;
    }
    const ui = render(<ControlledProgrammeSearch />);
    fireEvent.changeText(ui.getByLabelText("Programme"), "I want to study nursing");

    await waitFor(() => expect(ui.getByLabelText("Change programme")).toBeTruthy());
    expect(onSelect).toHaveBeenCalledWith(expect.objectContaining({ id: "nursing-one", name: "Nursing/Nursing Science" }));
    expect(ui.getByText("Nursing/Nursing Science")).toBeTruthy();
    fireEvent.press(ui.getByLabelText("Change programme"));
    expect(onSelect).toHaveBeenLastCalledWith({ id: "", name: "I want to study nursing" });
    await waitFor(() => expect((ui.getByLabelText("Programme") as any).props.value).toBe("I want to study nursing"));
    await waitFor(() => expect(ui.getByText(/JAMB lists more than one programme under/)).toBeTruthy());
  });
});

describe("LiveAdmissionSearchField accessibility", () => {
  const schools = [
    { id: "s1", name: "Alpha University", institutionType: "university", city: "Lagos", state: "Lagos", country: "Nigeria" },
    { id: "s2", name: "Beta University", institutionType: "university" },
  ];
  const renderSchool = (props: Record<string, unknown> = {}) => {
    const onSelect = jest.fn();
    const ui = render(<LiveAdmissionSearchField label="Your university" value="" onSelect={onSelect} placeholder="Search your university" kind="school" institutionType="university" {...props} />);
    return { ui, onSelect };
  };
  const key = (node: any, name: string) => {
    const preventDefault = jest.fn();
    fireEvent(node, "keyPress", { nativeEvent: { key: name }, preventDefault });
    return preventDefault;
  };
  const search = async (ui: any, text = "alp") => {
    fireEvent.changeText(ui.getByLabelText("Your university"), text);
    await waitFor(() => expect(ui.getAllByRole("option").length).toBeGreaterThan(0));
  };

  beforeEach(() => {
    mockSearchAdmissionSchools.mockReset();
    mockSearchAdmissionSchools.mockResolvedValue({ status: "real", data: schools, meta: {} });
    mockSearchJambProgrammes.mockReset();
    jest.replaceProperty(Platform, "OS", "web");
  });
  afterEach(() => jest.restoreAllMocks());

  it("exposes school suggestions as a labelled listbox of named options and announces the count", async () => {
    const { ui } = renderSchool();
    await search(ui);
    const listbox = ui.getByLabelText("Your university suggestions");
    expect(listbox.props.role).toBe("listbox");
    expect(ui.getByRole("option", { name: "Alpha University, Lagos, Lagos, Nigeria" })).toBeTruthy();
    // No address data: the visible fallback text is part of the name.
    expect(ui.getByRole("option", { name: "Beta University, Address not listed" })).toBeTruthy();
    const status = ui.getByText("2 results available");
    expect(status.props.accessibilityLiveRegion).toBe("polite");
    expect(status.props["aria-live"]).toBe("polite");
    const input = ui.getByLabelText("Your university");
    expect(input.props.role).toBe("combobox");
    expect(input.props["aria-expanded"]).toBe(true);
    expect(input.props["aria-controls"]).toBe(listbox.props.nativeID);
  });

  it("moves aria-activedescendant with the arrow keys and selects the active option with Enter", async () => {
    const { ui, onSelect } = renderSchool();
    await search(ui);
    const input = ui.getByLabelText("Your university");
    expect(input.props["aria-activedescendant"]).toBeUndefined();

    expect(key(input, "ArrowDown")).toHaveBeenCalled();
    const first = ui.getByRole("option", { name: /Alpha University/ });
    expect(input.props["aria-activedescendant"]).toBe(first.props.nativeID);
    expect(ui.getByRole("option", { name: /Alpha University/, selected: true })).toBeTruthy();

    key(input, "ArrowDown");
    const second = ui.getByRole("option", { name: /Beta University/ });
    expect(ui.getByLabelText("Your university").props["aria-activedescendant"]).toBe(second.props.nativeID);
    key(input, "ArrowDown"); // wraps
    expect(ui.getByLabelText("Your university").props["aria-activedescendant"]).toBe(first.props.nativeID);
    key(input, "ArrowUp"); // wraps back
    expect(ui.getByLabelText("Your university").props["aria-activedescendant"]).toBe(second.props.nativeID);

    expect(key(input, "Enter")).toHaveBeenCalled();
    expect(onSelect).toHaveBeenLastCalledWith(expect.objectContaining({ id: "s2", name: "Beta University" }));
    await waitFor(() => expect(ui.queryAllByRole("option")).toHaveLength(0));
  });

  it("leaves Enter alone until an option is active and closes the list on Escape", async () => {
    const { ui, onSelect } = renderSchool();
    await search(ui);
    const input = ui.getByLabelText("Your university");
    onSelect.mockClear();
    expect(key(input, "Enter")).not.toHaveBeenCalled();
    expect(onSelect).not.toHaveBeenCalled();
    key(input, "Escape");
    await waitFor(() => expect(ui.queryAllByRole("option")).toHaveLength(0));
    expect(ui.getByLabelText("Your university").props["aria-expanded"]).toBe(false);
  });

  it("selects an option on press and with Space", async () => {
    const { ui, onSelect } = renderSchool();
    await search(ui);
    const preventDefault = jest.fn();
    fireEvent(ui.getByRole("option", { name: /Alpha University/ }), "keyDown", { key: " ", preventDefault });
    expect(preventDefault).toHaveBeenCalled();
    expect(onSelect).toHaveBeenLastCalledWith(expect.objectContaining({ id: "s1" }));
  });

  it("announces no results and search errors in the polite region", async () => {
    mockSearchAdmissionSchools.mockResolvedValueOnce({ status: "real", data: [], meta: {} });
    const { ui } = renderSchool();
    fireEvent.changeText(ui.getByLabelText("Your university"), "zzz");
    await waitFor(() => expect(ui.getByText(/^No results\. We could not find this institution/)).toBeTruthy());

    mockSearchAdmissionSchools.mockResolvedValueOnce({ status: "unavailable", data: null, meta: { notice: "Search is down." } });
    fireEvent.changeText(ui.getByLabelText("Your university"), "yyy");
    await waitFor(() => expect(ui.getAllByText("Search is down.").length).toBeGreaterThan(0));
    expect(ui.getAllByText("Search is down.").some((n) => n.props["aria-live"] === "polite")).toBe(true);
  });

  it("gives each programme choice button its own name and announces the count", async () => {
    mockSearchJambProgrammes.mockResolvedValue({
      status: "real",
      data: [{ id: "a", jambName: "Nursing Science" }, { id: "b", jambName: "Community Nursing" }],
      meta: {},
    });
    const onSelect = jest.fn();
    const ui = render(<LiveAdmissionSearchField label="Programme" value="" onSelect={onSelect} placeholder="Search" kind="programme" />);
    fireEvent.changeText(ui.getByLabelText("Programme"), "nursing");
    await waitFor(() => expect(ui.getByRole("button", { name: "Choose Community Nursing" })).toBeTruthy());
    expect(ui.getByRole("button", { name: "Choose Nursing Science" })).toBeTruthy();
    expect(ui.getByText("2 results available").props["aria-live"]).toBe("polite");
    // Buttons inside rows: no listbox/option roles and no combobox on this input.
    expect(ui.queryAllByRole("option")).toHaveLength(0);
    expect(ui.getByLabelText("Programme").props.role).toBeUndefined();
    fireEvent.press(ui.getByRole("button", { name: "Choose Community Nursing" }));
    expect(onSelect).toHaveBeenLastCalledWith(expect.objectContaining({ id: "b" }));
  });
});

describe("LiveAdmissionSearchField on native", () => {
  const schools = [
    { id: "s1", name: "Alpha University", institutionType: "university" },
    { id: "s2", name: "Beta University", institutionType: "university" },
  ];
  beforeEach(() => {
    mockSearchAdmissionSchools.mockReset();
    mockSearchAdmissionSchools.mockResolvedValue({ status: "real", data: schools, meta: {} });
  });
  afterEach(() => jest.restoreAllMocks());

  // React Native maps `tabIndex` onto `focusable` (View.js), so `tabIndex: -1`
  // would make an option `focusable={false}` and Android would drop its click
  // accessibility action (TalkBack, Switch Access, hardware keyboards).
  it.each(["android", "ios"] as const)("does not send tabIndex to the option rows on %s and keeps them focusable", async (os) => {
    jest.replaceProperty(Platform, "OS", os);
    const ui = render(<LiveAdmissionSearchField label="Your university" value="" onSelect={jest.fn()} placeholder="Search your university" kind="school" institutionType="university" />);
    fireEvent.changeText(ui.getByLabelText("Your university"), "alp");
    await waitFor(() => expect(ui.getAllByRole("option")).toHaveLength(2));
    for (const option of ui.getAllByRole("option")) {
      expect("tabIndex" in option.props).toBe(false);
      expect(option.props.tabIndex).toBeUndefined();
      expect(option.props.focusable).not.toBe(false);
    }
  });

  it("still sends tabIndex -1 to the option rows on web (arrow-key model, not Tab)", async () => {
    jest.replaceProperty(Platform, "OS", "web");
    const ui = render(<LiveAdmissionSearchField label="Your university" value="" onSelect={jest.fn()} placeholder="Search your university" kind="school" institutionType="university" />);
    fireEvent.changeText(ui.getByLabelText("Your university"), "alp");
    await waitFor(() => expect(ui.getAllByRole("option")).toHaveLength(2));
    expect(ui.getAllByRole("option").every((o) => o.props.tabIndex === -1)).toBe(true);
  });

  it.each(["android", "ios"] as const)("does not call focus() on the Change button after a selection on %s (programmatic focus is web only)", async (os) => {
    jest.replaceProperty(Platform, "OS", os);
    const focus = jest.spyOn((View as any).prototype, "focus");
    function Controlled() {
      const [value, setValue] = React.useState("");
      const [selectedId, setSelectedId] = React.useState<string | undefined>();
      return (
        <LiveAdmissionSearchField
          label="Your university" placeholder="Search your university" kind="school" institutionType="university"
          value={value} selectedId={selectedId}
          onSelect={(item) => { setValue(item.name); setSelectedId(item.id || undefined); }}
        />
      );
    }
    const ui = render(<Controlled />);
    fireEvent.changeText(ui.getByLabelText("Your university"), "alp");
    await waitFor(() => expect(ui.getAllByRole("option")).toHaveLength(2));
    fireEvent.press(ui.getAllByRole("option")[0]);
    await waitFor(() => expect(ui.getByLabelText("Change your university")).toBeTruthy());
    expect(focus).not.toHaveBeenCalled();
  });
});

