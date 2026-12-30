/**
 * JsDeviceOnlyNote — an honest status line for a JS1-JS3 student whose choice
 * could not be saved to their account yet (the server rejected the user type).
 * Renders nothing unless that device-only marker exists for this user.
 */
import React, { useEffect, useState } from "react";
import { StyleSheet, Text } from "react-native";
import { FontSize, useTheme } from "@/theme";
import { readPendingJsChoice, subscribePendingJsChange } from "@/lib/juniorSecondary";

export const JS_DEVICE_ONLY_NOTE = "Saved on this device only for now.";

/** True while this user's JS choice is only saved on this device. */
export function usePendingJsChoice(userId: string | null | undefined): boolean {
  const [pending, setPending] = useState(false);
  useEffect(() => {
    let live = true;
    const read = () => void readPendingJsChoice(userId).then((p) => { if (live) setPending(Boolean(p)); });
    setPending(false);
    read();
    // A save or a held-choice retry changes the marker while this is mounted.
    const off = subscribePendingJsChange((changed) => { if (!userId || changed === userId) read(); });
    return () => { live = false; off(); };
  }, [userId]);
  return pending;
}

export function JsDeviceOnlyNote({ userId }: { userId: string | null | undefined }) {
  const { colors } = useTheme();
  const pending = usePendingJsChoice(userId);
  if (!pending) return null;
  return <Text style={[styles.note, { color: colors.textRole.muted }]}>{JS_DEVICE_ONLY_NOTE}</Text>;
}

const styles = StyleSheet.create({
  note: { fontSize: FontSize.md, lineHeight: FontSize.md * 1.5 },
});
