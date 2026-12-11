/**
 * Reduced-guidance notice for a student whose saved subjects are not enough to
 * match (none, or below the matcher's minimum). Shared by Home and the matcher.
 *
 * Presentation only: the caller derives the state with `subjectReadiness` and
 * supplies the action that opens the existing matcher in subject mode. It never
 * shows a match, a rank or a score, and renders nothing when subjects are
 * enough or the stage does not use them.
 */
import React from "react";
import { View, Text, StyleSheet } from "react-native";
import { useTheme, Spacing, Radius, FontSize, CompassFonts } from "../../theme";
import { TOUCH_TARGET_MIN } from "../../theme/touchTarget";
import { SpacePressable } from "../onboarding/a11y";
import { subjectNotice, type SubjectReadiness } from "../../lib/homeStage";

export function SubjectNotice({
  readiness,
  onAdd,
  testID = "subject-notice",
}: {
  readiness: SubjectReadiness;
  onAdd: () => void;
  testID?: string;
}) {
  const { colors } = useTheme();
  const notice = subjectNotice(readiness);
  if (!notice) return null;
  return (
    <View
      testID={testID}
      accessibilityRole="summary"
      style={[
        styles.box,
        { backgroundColor: colors.surface.raised, borderColor: colors.borderRole.subtle },
      ]}
    >
      <Text style={[styles.title, { color: colors.textRole.primary }, CompassFonts.bodyBold]}>
        {notice.title}
      </Text>
      <Text style={[styles.body, { color: colors.textRole.secondary }, CompassFonts.body]}>
        {notice.body}
      </Text>
      <SpacePressable
        role="button"
        accessibilityRole="button"
        accessibilityLabel={notice.action}
        onPress={onAdd}
        style={[styles.action, { borderColor: colors.accentRole.action }]}
        testID={`${testID}-action`}
      >
        <Text style={[styles.actionText, { color: colors.accentRole.action }, CompassFonts.bodyBold]}>
          {notice.action}
        </Text>
      </SpacePressable>
    </View>
  );
}

const styles = StyleSheet.create({
  box: {
    borderWidth: 1,
    borderRadius: Radius.lg,
    padding: Spacing.md,
    gap: Spacing.xs,
  },
  title: { fontSize: FontSize.md },
  body: { fontSize: FontSize.sm, lineHeight: FontSize.sm * 1.5 },
  action: {
    alignSelf: "flex-start",
    minHeight: TOUCH_TARGET_MIN,
    justifyContent: "center",
    borderWidth: 1,
    borderRadius: Radius.md,
    paddingHorizontal: Spacing.lg,
    marginTop: Spacing.xs,
  },
  actionText: { fontSize: FontSize.sm },
});

export default SubjectNotice;
