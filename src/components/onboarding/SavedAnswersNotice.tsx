/**
 * Says at the top of a setup form where its answers came from: the account, this
 * device, or nowhere because they could not be read. The chooser provides the
 * text; a form opened without one shows nothing.
 */
import React, { createContext, useContext } from "react";
import { StyleSheet, Text, View } from "react-native";
import { FontSize, Spacing, useTheme } from "../../theme";

const SavedAnswersContext = createContext<string[]>([]);
export const SavedAnswersProvider = SavedAnswersContext.Provider;

export function SavedAnswersNotice() {
  const { colors } = useTheme();
  const notes = useContext(SavedAnswersContext);
  if (!notes.length) return null;
  return (
    <View
      role="status"
      accessibilityLiveRegion="polite"
      testID="saved-answers-notice"
      style={[
        styles.box,
        {
          backgroundColor: colors.surface.subtle,
          borderColor: colors.borderRole.subtle,
        },
      ]}
    >
      {notes.map((note) => (
        <Text
          key={note}
          style={[styles.text, { color: colors.textRole.secondary }]}
        >
          {note}
        </Text>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  box: {
    gap: Spacing.xs,
    padding: Spacing.md,
    borderWidth: 1,
    borderRadius: 8,
  },
  text: { fontSize: FontSize.md, lineHeight: FontSize.md * 1.5 },
});
