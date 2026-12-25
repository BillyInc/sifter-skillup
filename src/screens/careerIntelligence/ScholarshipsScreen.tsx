/**
 * ScholarshipsScreen — the Opportunities list of scholarships / funding routes.
 *
 * Scholarships are a SECONDARY, supporting feature (they never compete with the
 * primary employment opportunities). This is a LIST screen, so it ships its own
 * inline back+header chrome (mirroring DetailScaffold visually) and renders the
 * body through DataStateView. Semantic tokens + CompassFonts (BRIEF chrome).
 */
import React, { useCallback, useEffect, useState } from "react";
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
} from "react-native";
import { useRouter } from "expo-router";
import { useTheme, Spacing, FontSize, CompassFonts, webContainer } from "../../theme";
import { careerData } from "../../lib/careerData";
import { opportunitiesNav } from "../../lib/opportunitiesNav";
import {
  pending,
  type DataState,
  type Scholarship,
} from "../../types/career";
import {
  DataStateView,
  ScholarshipCard,
} from "../../components/careerIntelligence";

export function ScholarshipsScreen() {
  const { colors } = useTheme();
  const router = useRouter();
  const [state, setState] =
    useState<DataState<Scholarship[]>>(pending<Scholarship[]>("Loading scholarships..."));

  const loadScholarships = useCallback(() => {
    setState(pending<Scholarship[]>("Loading scholarships..."));
    let alive = true;
    void careerData.getScholarships().then((res) => {
      if (alive) setState(res);
    });
    return () => {
      alive = false;
    };
  }, []);

  useEffect(() => loadScholarships(), [loadScholarships]);

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: colors.surface.base }}
      contentContainerStyle={[styles.scroll, webContainer as object]}
      showsVerticalScrollIndicator={false}
    >
      <View style={styles.topRow}>
        <TouchableOpacity
          onPress={() => {
            if (router.canGoBack()) router.back();
            // Scholarships lives under Opportunities, not Explore > Pathways.
            else opportunitiesNav.hub(router);
          }}
          hitSlop={10}
          style={styles.back}
        >
          <Text style={[styles.backText, { color: colors.accentRole.action }, CompassFonts.bodyBold]}>
            ← Back
          </Text>
        </TouchableOpacity>
      </View>

      <Text style={[styles.eyebrow, { color: colors.textRole.muted }, CompassFonts.bodyBold]}>
        OPPORTUNITIES
      </Text>
      <Text accessibilityRole="header" style={[styles.title, { color: colors.textRole.primary }, CompassFonts.displayBold]}>
        Scholarships
      </Text>
      <Text style={[styles.subtitle, { color: colors.textRole.secondary }, CompassFonts.body]}>
        Funding routes alongside the main opportunities.
      </Text>

      <View style={{ marginTop: Spacing.md }}>
        <DataStateView
          state={state}
          spinnerOnPending
          onRetry={loadScholarships}
          empty={(d) => d.length === 0}
          emptyTitle="No scholarships yet"
        >
          {(scholarships) => (
            <View style={{ gap: Spacing.md }}>
              {scholarships.map((s) => (
                <ScholarshipCard
                  key={s.id}
                  name={s.name}
                  funded={s.funded}
                  level={s.level}
                  destination={s.destination}
                  opensLabel={s.opensLabel}
                  onRemind={() => {}}
                />
              ))}
            </View>
          )}
        </DataStateView>
      </View>
    </ScrollView>
  );
}

export default ScholarshipsScreen;

const styles = StyleSheet.create({
  scroll: {
    paddingVertical: Spacing.lg,
    paddingHorizontal: Spacing.lg,
    gap: Spacing.sm,
    flexGrow: 1,
  },
  topRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  back: { paddingVertical: 4, minHeight: 44, justifyContent: "center" },
  backText: { fontSize: FontSize.md },
  eyebrow: {
    fontSize: FontSize.xs,
    letterSpacing: 1,
    marginTop: Spacing.sm,
  },
  title: {
    fontSize: FontSize.display,
    lineHeight: FontSize.display * 1.15,
  },
  subtitle: {
    fontSize: FontSize.sm,
    lineHeight: FontSize.sm * 1.5,
    marginTop: Spacing.xs,
  },
});
