/** The Review step's status line is an assertive alert only for the session-changed message. */
import React from "react";
import { StyleSheet } from "react-native";
import { render, screen } from "@testing-library/react-native";
import { LightColors, ThemeProvider } from "@/theme";
import { FINISH_ERROR_SESSION_CHANGED } from "@/lib/onboardingDraft";

jest.mock("expo-router", () => ({ useLocalSearchParams: () => ({}), useRouter: () => ({}), usePathname: () => "/" }));
jest.mock("@/hooks/useAuth", () => ({ useAuth: () => ({ user: null }) }));
jest.mock("@/lib/exploreNav", () => ({ useExploreNav: () => ({}) }));
jest.mock("@expo/vector-icons", () => ({ Feather: () => null }));
jest.mock("expo-clipboard", () => ({ setStringAsync: jest.fn() }));

import { ReviewStep } from "./GuidedFieldSelectionScreen";

const show = (notice: string | null, saving = false) => render(
  <ThemeProvider>
    <ReviewStep colors={LightColors as never} domains={[]} primaryId="" programmeName="" universityName="" subgroups={[]} roles={[]}
      saving={saving} notice={notice} reviewComplete={false} canComplete={false} onComplete={() => undefined} onBack={() => undefined} />
  </ThemeProvider>,
);

describe("Review step status line", () => {
  it("is an assertive alert for the session-changed message", () => {
    show(FINISH_ERROR_SESSION_CHANGED);
    const alert = screen.getByRole("alert");
    expect(alert.props.children).toBe(FINISH_ERROR_SESSION_CHANGED);
    expect(alert.props.accessibilityLiveRegion).toBe("assertive");
    const style = StyleSheet.flatten(alert.props.style);
    expect(style.color).toBe(LightColors.accentRole.danger);
    expect(style.borderColor).toBe(LightColors.accentRole.danger);
  });
  it("is plain text for any other notice", () => {
    show("Saved to My World.");
    expect(screen.getByText("Saved to My World.")).toBeTruthy();
    expect(screen.queryByRole("alert")).toBeNull();
  });
  it("shows no alert while saving", () => {
    show(FINISH_ERROR_SESSION_CHANGED, true);
    expect(screen.queryByRole("alert")).toBeNull();
    expect(screen.getByText("Saving your draft…")).toBeTruthy();
  });
});
