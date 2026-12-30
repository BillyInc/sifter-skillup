import React from "react";
import { StyleSheet, Text } from "react-native";
import { CompassFonts, FontSize, Radius, Spacing, useTheme } from "@/theme";
import { FINISH_ERROR_SESSION_CHANGED } from "@/lib/onboardingDraft";
import { isSessionChangedMessage } from "@/lib/sessionChangedNotice";

/**
 * The session-changed message as an assertive, error-styled page alert. Screens
 * render it once (the plan tray's status line is suppressed with
 * trayStatusMessage) so the message is announced a single time.
 */
export function SessionChangedAlert({ message }: { message: string | null | undefined }) {
  const { colors } = useTheme();
  if (!isSessionChangedMessage(message)) return null;
  return (
    <Text
      accessibilityRole="alert"
      accessibilityLiveRegion="assertive"
      style={[styles.alert, CompassFonts.bodySemibold, { color: colors.accentRole.danger, borderColor: colors.accentRole.danger, backgroundColor: colors.surface.raised }]}
    >{FINISH_ERROR_SESSION_CHANGED}</Text>
  );
}

const styles = StyleSheet.create({
  alert: { fontSize: FontSize.md, lineHeight: FontSize.md * 1.5, padding: Spacing.md, borderWidth: 1, borderRadius: Radius.md, marginBottom: Spacing.sm },
});
