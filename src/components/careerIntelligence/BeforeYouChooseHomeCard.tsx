/**
 * BeforeYouChooseHomeCard — the Home entry for JS1 / JS2 / JS3.
 *
 * A launchpad only: a real "Open Explore" button opens Explore, where Before You
 * Choose lives, and the card shows the on-device resume marker when there is one.
 * For JS3, whose main task it is, "Compare streams" comes first.
 * No tab is added.
 */
import React, { useEffect, useState } from "react";
import { StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { CompassFonts, FontSize, Radius, Spacing, useTheme } from "@/theme";
import { JsDeviceOnlyNote } from "./JsDeviceOnlyNote";
import { readInterests } from "@/lib/juniorSecondary";
import { STAGE_COPY, readResume, routeTitle, type JsStage, type ResumeRecord } from "@/lib/beforeYouChoose";

export function BeforeYouChooseHomeCard({ stage, userId, onOpen, onCompareStreams }: {
  stage: JsStage;
  userId: string | null | undefined;
  onOpen: () => void;
  /** Opens the stream comparison in Explore. Offered to JS3 only. */
  onCompareStreams?: () => void;
}) {
  const { colors } = useTheme();
  const [resume, setResume] = useState<ResumeRecord | null>(null);
  useEffect(() => {
    let live = true;
    setResume(null);
    void readResume(userId).then((r) => { if (live && r && r.stage === stage) setResume(r); });
    return () => { live = false; };
  }, [stage, userId]);
  const [interests, setInterests] = useState<string[]>([]);
  useEffect(() => {
    let live = true;
    setInterests([]);
    void readInterests(userId).then((i) => { if (live) setInterests(i); });
    return () => { live = false; };
  }, [userId]);
  const opened = resume ? new Date(resume.openedAt).toISOString().slice(0, 10) : "";
  const actionLabel = resume ? "Continue in Explore" : "Open Explore";
  const compare = stage === "js3" ? onCompareStreams : undefined;
  return (
    <View
      testID="before-you-choose-home-card"
      style={[styles.card, { backgroundColor: colors.surface.raised, borderColor: colors.borderRole.subtle }]}
    >
      <View style={styles.copy}>
        <Text style={[styles.eyebrow, CompassFonts.bodyBold, { color: colors.accentRole.action }]}>BEFORE YOU CHOOSE · {STAGE_COPY[stage].label}</Text>
        <Text accessibilityRole="header" style={[styles.title, CompassFonts.bodyBold, { color: colors.textRole.primary }]}>{STAGE_COPY[stage].headline}</Text>
        {resume ? (
          <Text style={[styles.body, { color: colors.textRole.secondary }]}>Continue: {routeTitle(stage, resume.route)} · Last opened {opened}</Text>
        ) : (
          <Text style={[styles.body, { color: colors.textRole.secondary }]}>{STAGE_COPY[stage].outlook}.</Text>
        )}
        {interests.length ? (
          <Text style={[styles.body, { color: colors.textRole.secondary }]}>Your interests: {interests.join(", ")}</Text>
        ) : null}
        <JsDeviceOnlyNote userId={userId} />
      </View>
      {/* Real buttons to the existing Explore route; each name is its visible label. */}
      <View style={styles.actions}>
        {compare ? (
          <TouchableOpacity
            accessibilityRole="button"
            accessibilityLabel="Compare streams"
            onPress={compare}
            activeOpacity={0.85}
            style={[styles.cta, { backgroundColor: colors.accentRole.action, borderColor: colors.accentRole.action }]}
          >
            <Text style={[styles.ctaText, CompassFonts.bodyBold]}>Compare streams</Text>
          </TouchableOpacity>
        ) : null}
        <TouchableOpacity
          accessibilityRole="button"
          accessibilityLabel={actionLabel}
          onPress={onOpen}
          activeOpacity={0.85}
          style={[styles.cta, { backgroundColor: compare ? "transparent" : colors.accentRole.action, borderColor: colors.accentRole.action }]}
        >
          <Text style={[styles.ctaText, CompassFonts.bodyBold, compare ? { color: colors.accentRole.action } : null]}>{actionLabel}</Text>
        </TouchableOpacity>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { borderWidth: 1, borderRadius: Radius.lg, padding: Spacing.lg, minHeight: 44, marginBottom: Spacing.md },
  copy: { gap: Spacing.xs },
  actions: { flexDirection: "row", flexWrap: "wrap", gap: Spacing.sm, marginTop: Spacing.md },
  cta: { minHeight: 44, borderWidth: 1, borderRadius: Radius.md, paddingHorizontal: Spacing.lg, justifyContent: "center" },
  ctaText: { color: "#fff", fontSize: FontSize.md },
  eyebrow: { fontSize: FontSize.md, letterSpacing: 0.8 },
  title: { fontSize: FontSize.lg },
  body: { fontSize: FontSize.md, lineHeight: FontSize.md * 1.5 },
});
