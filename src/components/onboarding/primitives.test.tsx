import React from "react";
import { Platform, StyleSheet } from "react-native";
import { fireEvent, render, within } from "@testing-library/react-native";
import { OptionCard, SearchField, SelectField } from "./primitives";

const streams = [
  { label: "Science", value: "science" },
  { label: "Commercial", value: "commercial" },
];

describe("SelectField accessibility", () => {
  afterEach(() => jest.restoreAllMocks());

  it("is a named button whose name carries the label and current value, with expanded state", () => {
    const ui = render(<SelectField label="Your subject stream" placeholder="Choose your stream" options={streams} onSelect={jest.fn()} />);
    const trigger = ui.getByRole("button", { name: "Your subject stream: Choose your stream", expanded: false });
    fireEvent.press(trigger);
    expect(ui.getByRole("button", { name: "Your subject stream: Choose your stream", expanded: true })).toBeTruthy();
  });

  it("uses the selected value in the name and hides the chevron icon from assistive tech", () => {
    const ui = render(<SelectField label="Your subject stream" value="science" options={streams} onSelect={jest.fn()} />);
    const trigger = ui.getByRole("button", { name: "Your subject stream: Science" });
    expect(within(trigger).queryByText("v", { includeHiddenElements: true })).toBeNull();
    const hidden = trigger.findAll((n: { props: Record<string, unknown> }) => n.props["aria-hidden"] === true && n.props.importantForAccessibility === "no-hide-descendants");
    expect(hidden.length).toBeGreaterThan(0);
  });

  it("is not expandable and says why when the options are not available yet", () => {
    const onSelect = jest.fn();
    const ui = render(<SelectField label="Faculty" comingSoon options={streams} onSelect={onSelect} />);
    const trigger = ui.getByRole("button", { name: "Faculty: available once your institution data is added", disabled: true });
    fireEvent.press(trigger);
    expect(ui.queryAllByRole("option")).toHaveLength(0);
  });

  it("lists options as a labelled listbox with selected state and selects one", () => {
    jest.replaceProperty(Platform, "OS", "web");
    const onSelect = jest.fn();
    const ui = render(<SelectField label="Your subject stream" value="science" options={streams} onSelect={onSelect} />);
    fireEvent.press(ui.getByRole("button", { name: /Your subject stream/ }));
    expect(ui.getAllByLabelText("Your subject stream", { includeHiddenElements: true }).some((n) => n.props.role === "listbox")).toBe(true);
    expect(ui.getByRole("option", { name: "Science", selected: true })).toBeTruthy();
    expect(ui.getByRole("option", { name: "Commercial", selected: false })).toBeTruthy();
    fireEvent.press(ui.getByRole("option", { name: "Commercial" }));
    expect(onSelect).toHaveBeenCalledWith("commercial");
  });

  it("selects an option with Space on web and closes the list", () => {
    jest.replaceProperty(Platform, "OS", "web");
    const onSelect = jest.fn();
    const ui = render(<SelectField label="Your subject stream" options={streams} onSelect={onSelect} />);
    fireEvent.press(ui.getByRole("button", { name: /Your subject stream/ }));
    const preventDefault = jest.fn();
    fireEvent(ui.getByRole("option", { name: "Commercial" }), "keyDown", { key: " ", preventDefault });
    expect(preventDefault).toHaveBeenCalled();
    expect(onSelect).toHaveBeenCalledWith("commercial");
    expect(ui.queryAllByRole("option")).toHaveLength(0);
  });

  it("names the option search and announces how many options match", () => {
    const many = Array.from({ length: 10 }, (_, i) => ({ label: `Option ${i}`, value: `v${i}` }));
    const ui = render(<SelectField label="Programme" options={many} onSelect={jest.fn()} />);
    fireEvent.press(ui.getByRole("button", { name: /Programme/ }));
    fireEvent.changeText(ui.getByLabelText("Search Programme"), "Option 1");
    expect(ui.getByText("1 option matches").props["aria-live"]).toBe("polite");
    fireEvent.changeText(ui.getByLabelText("Search Programme"), "nothing");
    expect(ui.getAllByText("No matching options").length).toBeGreaterThan(0);
  });
});

describe("SearchField accessibility", () => {
  afterEach(() => jest.restoreAllMocks());

  it("names the input from the visible label, then the placeholder", () => {
    const ui = render(<SearchField label="Your secondary school" value="" onChangeText={jest.fn()} placeholder="Search or type your school name" />);
    expect(ui.getByLabelText("Your secondary school")).toBeTruthy();
    ui.rerender(<SearchField value="" onChangeText={jest.fn()} placeholder="Search or type your school name" />);
    expect(ui.getByLabelText("Search or type your school name")).toBeTruthy();
    ui.rerender(<SearchField label="Visible" accessibilityLabel="Override" value="" onChangeText={jest.fn()} />);
    expect(ui.getByLabelText("Override")).toBeTruthy();
  });

  it("shows a hidden search icon, not the literal word 'Search'", () => {
    const ui = render(<SearchField label="School" value="" onChangeText={jest.fn()} />);
    expect(ui.queryByText("Search", { includeHiddenElements: true })).toBeNull();
    const hidden = ui.root.findAll((n: { props: Record<string, unknown> }) => n.props["aria-hidden"] === true && n.props.importantForAccessibility === "no-hide-descendants");
    expect(hidden.length).toBeGreaterThan(0);
  });

  it("exposes combobox attributes on web only and forwards key presses", () => {
    const onKeyPress = jest.fn();
    const combobox = { expanded: true, listId: "list-1", activeId: "list-1-option-0" };
    const native = render(<SearchField label="School" value="" onChangeText={jest.fn()} combobox={combobox} />);
    expect(native.getByLabelText("School").props.role).toBeUndefined();
    native.unmount();

    jest.replaceProperty(Platform, "OS", "web");
    const ui = render(<SearchField label="School" value="" onChangeText={jest.fn()} onKeyPress={onKeyPress} combobox={combobox} />);
    const input = ui.getByLabelText("School");
    expect(input.props.role).toBe("combobox");
    expect(input.props["aria-expanded"]).toBe(true);
    expect(input.props["aria-controls"]).toBe("list-1");
    expect(input.props["aria-activedescendant"]).toBe("list-1-option-0");
    expect(input.props["aria-autocomplete"]).toBe("list");
    fireEvent(input, "keyPress", { nativeEvent: { key: "ArrowDown" } });
    expect(onKeyPress).toHaveBeenCalled();
  });
});

describe("OptionCard", () => {
  it("reports its radio checked state", () => {
    const ui = render(<OptionCard title="Pick me" selected onPress={jest.fn()} />);
    expect(ui.getByRole("radio", { name: "Pick me", checked: true })).toBeTruthy();
  });

  it("native: never sends tabIndex or aria-describedby (a tabIndex of -1 would make it unfocusable)", () => {
    const ui = render(<OptionCard title="Pick me" subtitle="Why" tabStop={false} onPress={jest.fn()} />);
    const radio = ui.getByRole("radio", { name: "Pick me" });
    expect(radio.props.tabIndex).toBeUndefined();
    expect(radio.props["aria-describedby"]).toBeUndefined();
    expect(radio.props.focusable).not.toBe(false);
  });

  it("keeps the same border-plus-padding box whether or not it is selected", () => {
    const flat = (node: any) => StyleSheet.flatten(node.props.style);
    const ui = render(<OptionCard title="Pick me" onPress={jest.fn()} />);
    const idle = flat(ui.getByRole("radio", { name: "Pick me" }));
    ui.rerender(<OptionCard title="Pick me" selected onPress={jest.fn()} />);
    const chosen = flat(ui.getByRole("radio", { name: "Pick me", checked: true }));
    expect(chosen.borderWidth).toBeGreaterThan(idle.borderWidth);
    expect(chosen.borderWidth + chosen.padding).toBe(idle.borderWidth + idle.padding);
  });

  it("renders no placeholder glyph when no icon is given, and a real icon when one is", () => {
    const ui = render(<OptionCard title="Pick me" onPress={jest.fn()} />);
    expect(ui.queryByText("A")).toBeNull();
    expect(ui.queryByText("P")).toBeNull();
    ui.rerender(<OptionCard icon="user" title="Pick me" onPress={jest.fn()} />);
    expect(ui.getByRole("radio", { name: "Pick me" })).toBeTruthy();
  });
});
