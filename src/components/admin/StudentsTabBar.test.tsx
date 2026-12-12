import React from "react";
import { fireEvent, render, screen } from "@testing-library/react-native";
import { ThemeProvider } from "@/theme";
import { StudentsTabBar } from "./StudentsTabBar";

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
