/**
 * The session-changed message is announced once. The page owns the alert; the
 * tray's own status line (also an assertive alert for this message) must be fed
 * through trayStatusMessage so both are not on screen together. The real tray is
 * rendered open, beside a page alert, exactly as the Programme and Guided field
 * screens do.
 */
import React from "react";
import { Text } from "react-native";
import { render, screen } from "@testing-library/react-native";
import { ThemeProvider } from "@/theme";
import { GuidedLearningTray } from "./GuidedLearningTray";
import { buildLearningPlanStackSet } from "@/lib/guidedLearningPlan";
import { FINISH_ERROR_SESSION_CHANGED } from "@/lib/onboardingDraft";
import { trayStatusMessage } from "@/lib/sessionChangedNotice";

jest.mock("@expo/vector-icons", () => ({ Feather: () => null }));

const route = {
  routeLabel: "Programme route", programmeLabel: "Sociology", programmeSelected: true, programmeId: "p1",
  onRemoveProgramme: () => undefined, choices: [], foundations: [], selectedItems: [], active: true,
  onRemoveChoice: () => undefined, onRemoveItem: () => undefined,
};
const page = (statusForTray: string | null | undefined) => render(
  <ThemeProvider>
    <Text accessibilityRole="alert" accessibilityLiveRegion="assertive">{FINISH_ERROR_SESSION_CHANGED}</Text>
    <GuidedLearningTray stackSet={buildLearningPlanStackSet({ routes: [] })} d078Route={route as never} initialMode="compact" statusMessage={statusForTray} />
  </ThemeProvider>,
);

describe("session-changed alert across page and tray", () => {
  it("control: an unfiltered status message does reach the open tray as an alert", () => {
    page(FINISH_ERROR_SESSION_CHANGED);
    expect(screen.getAllByText(FINISH_ERROR_SESSION_CHANGED)).toHaveLength(2);
  });
  it("filtered through trayStatusMessage, exactly one alert is on screen", () => {
    page(trayStatusMessage(FINISH_ERROR_SESSION_CHANGED));
    const alerts = screen.getAllByRole("alert");
    expect(alerts).toHaveLength(1);
    expect(alerts[0].props.accessibilityLiveRegion).toBe("assertive");
  });
  it("other messages still show in the tray", () => {
    page(trayStatusMessage("Saved to My World."));
    expect(screen.getByText("Saved to My World.")).toBeTruthy();
  });
});
