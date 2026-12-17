/**
 * BeforeYouChooseHomeCard — the Home entry for JS1 / JS2 / JS3.
 *
 * A launchpad only: it opens Explore, where Before You Choose lives, and shows
 * the on-device resume marker when there is one. No tab is added.
 */
import React, { useEffect, useState } from "react";
import { StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { CompassFonts, FontSize, Radius, Spacing, useTheme } from "@/theme";
import { JS_DEVICE_ONLY_NOTE, JsDeviceOnlyNote, usePendingJsChoice } from "./JsDeviceOnlyNote";
import { readInterests } from "@/lib/juniorSecondary";
import { STAGE_COPY, readResume, routeTitle, type JsStage, type ResumeRecord } from "@/lib/beforeYouChoose";

export function BeforeYouChooseHomeCard({ stage, userId, onOpen }: { stage: JsStage; userId: string | null | undefined; onOpen: () => void }) {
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
  const pending = usePendingJsChoice(userId);
  const opened = resume ? new Date(resume.openedAt).toISOString().slice(0, 10) : "";
  return (
    <TouchableOpacity
      accessibilityRole="button"
      accessibilityLabel={`Before You Choose. ${STAGE_COPY[stage].outlook}.${resume ? ` Continue: ${routeTitle(stage, resume.route)}, last opened ${opened}.` : ""}${interests.length ? ` Your interests: ${interests.join(", ")}.` : ""}${pending ? ` ${JS_DEVICE_ONLY_NOTE}` : ""} Opens Explore.`}
      onPress={onOpen}
      style={[styles.card, { backgroundColor: colors.surface.raised, borderColor: colors.borderRole.subtle }]}
    >
      <View style={styles.copy}>
        <Text style={[styles.eyebrow, CompassFonts.bodyBold, { color: colors.accentRole.action }]}>BEFORE YOU CHOOSE · {STAGE_COPY[stage].label}</Text>
        <Text style={[styles.title, CompassFonts.bodyBold, { color: colors.textRole.primary }]}>{STAGE_COPY[stage].headline}</Text>
        {resume ? (
          <Text style={[styles.body, { color: colors.textRole.secondary }]}>Continue: {routeTitle(stage, resume.route)} · Last opened {opened}</Text>
        ) : (
          <Text style={[styles.body, { color: colors.textRole.secondary }]}>{STAGE_COPY[stage].outlook}. Open Explore to begin.</Text>
        )}
        {interests.length ? (
          <Text style={[styles.body, { color: colors.textRole.secondary }]}>Your interests: {interests.join(", ")}</Text>
        ) : null}
        <JsDeviceOnlyNote userId={userId} />
      </View>
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  card: { borderWidth: 1, borderRadius: Radius.lg, padding: Spacing.lg, minHeight: 44, marginBottom: Spacing.md },
  copy: { gap: Spacing.xs },
  eyebrow: { fontSize: FontSize.xs, letterSpacing: 0.8 },
  title: { fontSize: FontSize.md },
  body: { fontSize: FontSize.sm, lineHeight: FontSize.sm * 1.5 },
});
