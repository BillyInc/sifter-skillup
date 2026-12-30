import React from "react";
import { StyleSheet } from "react-native";
import { render, screen } from "@testing-library/react-native";
import { LightColors, ThemeProvider } from "@/theme";
import { FINISH_ERROR_SESSION_CHANGED } from "@/lib/onboardingDraft";
import { SessionChangedAlert } from "./SessionChangedAlert";

const show = (message: string | null | undefined) => render(<ThemeProvider><SessionChangedAlert message={message} /></ThemeProvider>);

describe("SessionChangedAlert", () => {
  it("is an assertive, error-styled alert for the session-changed message", () => {
    show(FINISH_ERROR_SESSION_CHANGED);
    const alert = screen.getByRole("alert");
    expect(alert.props.children).toBe(FINISH_ERROR_SESSION_CHANGED);
    expect(alert.props.accessibilityLiveRegion).toBe("assertive");
    const style = StyleSheet.flatten(alert.props.style);
    expect(style.color).toBe(LightColors.accentRole.danger);
    expect(style.borderColor).toBe(LightColors.accentRole.danger);
    expect(style.borderWidth).toBe(1);
    expect(style.backgroundColor).toBe(LightColors.surface.raised);
    expect(style.fontWeight ?? style.fontFamily).toBeTruthy(); // semibold
  });
  it.each([["Saved to My World."], [null], [undefined], [""]])("renders nothing for %p", (message) => {
    show(message as string | null | undefined);
    expect(screen.queryByRole("alert")).toBeNull();
    expect(screen.toJSON()).toBeNull();
  });
});
