import React from "react";
import { Platform } from "react-native";
import { fireEvent, render, screen } from "@testing-library/react-native";
import { ThemeProvider } from "@/theme";
import { StudentsTabBar, nextTabForKey } from "./StudentsTabBar";

const setup = (tab: "add" | "roster") => {
  const onSelect = jest.fn();
  render(<ThemeProvider><StudentsTabBar tab={tab} onSelect={onSelect} /></ThemeProvider>);
  return onSelect;
};

describe("StudentsTabBar", () => {
  it("is a tablist of two tabs with the selected state", () => {
    setup("roster");
    expect(screen.UNSAFE_getByProps({ accessibilityRole: "tablist" })).toBeTruthy();
    const students = screen.getByRole("tab", { name: "Students" });
    const add = screen.getByRole("tab", { name: "Add students" });
    expect(students.props.accessibilityState).toEqual({ selected: true });
    expect(add.props.accessibilityState).toEqual({ selected: false });
  });
  it("reports the pressed tab and has a 44px minimum target", () => {
    const onSelect = setup("add");
    const students = screen.getByRole("tab", { name: "Students" });
    fireEvent.press(students);
    expect(onSelect).toHaveBeenCalledWith("roster");
    const style = Object.assign({}, ...[students.props.style].flat(5).filter(Boolean));
    expect(style.minHeight).toBeGreaterThanOrEqual(44);
  });
});

describe("StudentsTabBar keyboard (WAI-ARIA tabs, web)", () => {
  const originalOS = Platform.OS;
  beforeEach(() => {
    (Platform as { OS: string }).OS = "web";
  });
  afterEach(() => {
    (Platform as { OS: string }).OS = originalOS;
  });
  const press = (name: string, key: string, extra: Record<string, unknown> = {}) => {
    const preventDefault = jest.fn();
    fireEvent(screen.getByRole("tab", { name }), "keyDown", { key, preventDefault, ...extra });
    return preventDefault;
  };

  it("maps keys to tabs: Right/Left wrap, Home/End jump, anything else is ignored", () => {
    expect(nextTabForKey("add", "ArrowRight")).toBe("roster");
    expect(nextTabForKey("roster", "ArrowRight")).toBe("add");
    expect(nextTabForKey("add", "ArrowLeft")).toBe("roster");
    expect(nextTabForKey("roster", "ArrowLeft")).toBe("add");
    expect(nextTabForKey("roster", "Home")).toBe("add");
    expect(nextTabForKey("add", "End")).toBe("roster");
    expect(nextTabForKey("add", "ArrowDown")).toBeNull();
    expect(nextTabForKey("add", "a")).toBeNull();
    expect(nextTabForKey("add", undefined)).toBeNull();
  });

  it("roves tabindex: only the selected tab is in the Tab order", () => {
    setup("roster");
    expect(screen.getByRole("tab", { name: "Students" }).props.tabIndex).toBe(0);
    expect(screen.getByRole("tab", { name: "Add students" }).props.tabIndex).toBe(-1);
  });

  it("follows the selection when it changes", () => {
    const { rerender } = render(<ThemeProvider><StudentsTabBar tab="add" onSelect={jest.fn()} /></ThemeProvider>);
    expect(screen.getByRole("tab", { name: "Add students" }).props.tabIndex).toBe(0);
    rerender(<ThemeProvider><StudentsTabBar tab="roster" onSelect={jest.fn()} /></ThemeProvider>);
    expect(screen.getByRole("tab", { name: "Add students" }).props.tabIndex).toBe(-1);
    expect(screen.getByRole("tab", { name: "Students" }).props.tabIndex).toBe(0);
  });

  it("ArrowRight/ArrowLeft select and prevent default scrolling", () => {
    const onSelect = setup("add");
    expect(press("Add students", "ArrowRight")).toHaveBeenCalled();
    expect(onSelect).toHaveBeenLastCalledWith("roster");
    press("Add students", "ArrowLeft");
    expect(onSelect).toHaveBeenLastCalledWith("roster");
  });

  it("Home and End select the first and last tab", () => {
    const onSelect = setup("roster");
    press("Students", "Home");
    expect(onSelect).toHaveBeenLastCalledWith("add");
    onSelect.mockClear();
    press("Students", "End");
    // Already on the last tab: focus stays, no redundant selection.
    expect(onSelect).not.toHaveBeenCalled();
  });

  it("activates on Space, and ignores other keys and modified arrows", () => {
    const onSelect = setup("roster");
    expect(press("Add students", " ")).toHaveBeenCalled();
    expect(onSelect).toHaveBeenLastCalledWith("add");
    onSelect.mockClear();
    expect(press("Students", "ArrowDown")).not.toHaveBeenCalled();
    press("Students", "ArrowLeft", { altKey: true });
    press("Students", "ArrowLeft", { metaKey: true });
    press("Students", "ArrowLeft", { ctrlKey: true });
    expect(onSelect).not.toHaveBeenCalled();
  });

  it("native keeps plain press behaviour: no tabindex and no key handler", () => {
    (Platform as { OS: string }).OS = "ios";
    const onSelect = setup("roster");
    const tab = screen.getByRole("tab", { name: "Add students" });
    expect(tab.props.tabIndex).toBeUndefined();
    expect(tab.props.onKeyDown).toBeUndefined();
    fireEvent.press(tab);
    expect(onSelect).toHaveBeenCalledWith("add");
  });
});
