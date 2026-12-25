/**
 * Inline error for a failed account action inside a confirmation dialog.
 * It is an alert (announced on appearance) and takes focus on the web so
 * keyboard and screen-reader users land on what happened; the dialog's
 * confirm button stays available as the retry.
 */
import React, { useEffect, useRef } from "react";
import { Platform, StyleSheet, Text } from "react-native";
import { CompassFonts, FontSize, useTheme } from "@/theme";

export function AccountActionError({ message, testID }: { message: string; testID?: string }) {
  const { colors } = useTheme();
  const ref = useRef<any>(null);

  useEffect(() => {
    if (Platform.OS !== "web") return;
    try {
      ref.current?.focus?.();
    } catch {
      // A renderer without focus support still announces the alert role.
    }
  }, [message]);

  return (
    <Text
      ref={ref}
      testID={testID ?? "account-action-error"}
      accessibilityRole="alert"
      accessibilityLiveRegion="assertive"
      {...({ focusable: true } as object)}
      style={[styles.text, CompassFonts.bodySemibold, { color: colors.accentRole.danger }]}
    >
      {message}
    </Text>
  );
}

const styles = StyleSheet.create({
  text: { fontSize: FontSize.sm, lineHeight: FontSize.sm * 1.5 },
});
