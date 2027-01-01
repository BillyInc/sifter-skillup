/**
 * SessionModeScreen - provider-led guidance for tutorial centres and JAMB cafes.
 *
 * Providers can run the same admission guidance flow used by students without
 * creating a student account or storing personal data for a walk-in session.
 */
import React, { useEffect, useState } from "react";
import { ScrollView, StyleSheet, Text, View } from "react-native";

import {
  CompassFonts,
  FontSize,
  Radius,
  Shadow,
  Spacing,
  useTheme,
  webContainer,
} from "@/theme";
import { getEducatorProfile } from "@/lib/educatorProfile";
import { MoreBelow } from "@/components/admin/MoreBelow";
import { OTHER_SESSION_DOORS, SessionDoors, SessionQuestion } from "@/components/admin/SessionDoors";
import { useAuth } from "@/hooks/useAuth";
import type { EducatorProfile } from "../../types/institution";
import { AdminShell } from "./AdminShell";
import { ADMIN_NAV_LABELS } from "@/lib/adminNav";

export function SessionModeScreen() {
  const { colors } = useTheme();
  const { user } = useAuth();
  const [profile, setProfile] = useState<EducatorProfile | null>(null);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    let active = true;
    getEducatorProfile(user?.id).catch(() => null).then((p) => {
      if (!active) return;
      setProfile(p);
      setLoaded(true);
    });
    return () => {
      active = false;
    };
  }, [user?.id]);

  const isProvider =
    profile?.providerSessionOnly === true ||
    profile?.organizationType === "tutorial_centre" ||
    profile?.organizationType === "jamb_cafe";

  return (
    <AdminShell title={ADMIN_NAV_LABELS.sessions} eyebrow="Provider">
      <ScrollView
        style={{ flex: 1, backgroundColor: colors.bg }}
        contentContainerStyle={[styles.scroll, webContainer as object]}
        showsVerticalScrollIndicator={false}
      >
        {!loaded ? null : isProvider ? (
          <>
            <SessionQuestion />
            <SessionDoors organizationType={profile?.organizationType} entryPath="/(admin)/session" />
            {profile?.providerSessionOnly ? null : (
              <MoreBelow label="Other ways to start">
                <SessionDoors doors={OTHER_SESSION_DOORS} organizationType={profile?.organizationType} entryPath="/(admin)/session" />
              </MoreBelow>
            )}
          </>
        ) : (
          <View
            style={[
              styles.hero,
              { backgroundColor: colors.card, borderColor: colors.border },
              Shadow.xs,
            ]}
          >
            <Text style={[styles.heroIcon, { color: colors.textMuted }]}>INFO</Text>
            <Text style={[styles.heroTitle, CompassFonts.displayBold, { color: colors.text }]}>
              Session mode is for providers
            </Text>
            <Text style={[styles.heroBody, { color: colors.textSoft }]}>
              Tutorial centres and JAMB cafes use this page for walk-in
              students. Your organisation helps students from Home.
            </Text>
          </View>
        )}
      </ScrollView>
    </AdminShell>
  );
}

export default SessionModeScreen;

const styles = StyleSheet.create({
  scroll: {
    paddingVertical: Spacing.lg,
    paddingHorizontal: Spacing.lg,
    gap: Spacing.xl,
    flexGrow: 1,
  },
  hero: {
    borderWidth: 1,
    borderRadius: Radius.lg,
    padding: Spacing.xxxl,
    alignItems: "center",
    gap: Spacing.sm,
  },
  heroIcon: { fontSize: FontSize.xs, fontWeight: "900", letterSpacing: 1 },
  heroTitle: {
    fontSize: FontSize.xxl,
    textAlign: "center",
  },
  heroBody: {
    fontSize: FontSize.sm,
    lineHeight: FontSize.sm * 1.6,
    textAlign: "center",
    maxWidth: 520,
  },
});
