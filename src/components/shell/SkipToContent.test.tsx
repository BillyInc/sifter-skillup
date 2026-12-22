import React from "react";
import { Platform } from "react-native";
import { fireEvent, render, screen } from "@testing-library/react-native";
import { ThemeProvider } from "@/theme";
import { SkipToContent, focusMainContent } from "./SkipToContent";

describe("SkipToContent", () => {
  const original = Platform.OS;
  afterEach(() => {
    (Platform as { OS: string }).OS = original;
    delete (globalThis as unknown as { document?: unknown }).document;
  });

  it("renders nothing on native", () => {
    (Platform as { OS: string }).OS = "ios";
    render(<ThemeProvider><SkipToContent /></ThemeProvider>);
    expect(screen.queryByLabelText("Skip to content")).toBeNull();
  });

  it("is a link on web and moves focus to the main region when pressed", () => {
    (Platform as { OS: string }).OS = "web";
    const region = (showing: boolean) => ({ focus: jest.fn(), scrollIntoView: jest.fn(), getClientRects: () => (showing ? [{}] : []), closest: () => null });
    const left = region(false);
    const target = region(true);
    (globalThis as unknown as { document: unknown }).document = { querySelectorAll: jest.fn((selector: string) => (selector === "#main-content" ? [left, target] : [])) };
    render(<ThemeProvider><SkipToContent /></ThemeProvider>);
    const link = screen.getByLabelText("Skip to content");
    expect(link.props.accessibilityRole).toBe("link");
    // Without an href the browser does not press it on Enter; with one, the hash must not be followed.
    expect(link.props.href).toBe("#main-content");
    const preventDefault = jest.fn();
    fireEvent.press(link, { preventDefault });
    expect(preventDefault).toHaveBeenCalledTimes(1);
    // The first region belongs to a page left mounted behind this one.
    expect(left.focus).not.toHaveBeenCalled();
    expect(target.focus).toHaveBeenCalledTimes(1);
    expect(target.scrollIntoView).toHaveBeenCalledTimes(1);
  });

  it("does nothing when the main region is missing or there is no DOM", () => {
    expect(() => focusMainContent()).not.toThrow();
    (globalThis as unknown as { document: unknown }).document = { querySelectorAll: () => [] };
    expect(() => focusMainContent()).not.toThrow();
  });
});
