/**
 * What a learner meets on Explore before searching: one search box, two ways in
 * for somebody without a name to type, and a short list of fields, each with
 * jobs that show what it is about.
 */
import React from "react";
import { StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { Feather } from "@expo/vector-icons";
import { CompassFonts, FontSize, Radius, Spacing, useTheme } from "@/theme";
import { exploreStarts, type ExploreStart } from "@/lib/exploreEntry";
import { useHeroInk } from "@/components/shell/PageHero";
import type { StartingPointProfile } from "@/types/onboarding";

export interface ExploreField {
  id: string;
  name: string;
  /** Jobs the catalogue lists in this field, in plain words. */
  examples: string;
  color: string;
  icon: keyof typeof Feather.glyphMap;
  cluster: string;
}

export function ExploreSearchBox({ label, onPress }: { label: string; onPress: () => void }) {
  const { colors } = useTheme();
  return (
    <TouchableOpacity
      activeOpacity={0.85}
      accessibilityRole="button"
      accessibilityLabel={label}
      testID="explore-search"
      onPress={onPress}
      style={[styles.search, { backgroundColor: colors.surface.raised, borderColor: colors.borderRole.strong }]}
    >
      <Feather name="search" size={20} color={colors.accentRole.action} />
      <Text style={[styles.searchText, { color: colors.textRole.secondary }]}>{label}</Text>
    </TouchableOpacity>
  );
}

export function ExploreStarts({ startingPoint, inHero = false, onStart }: { startingPoint: StartingPointProfile | null; /** Inside the navy top of the page. */ inHero?: boolean; onStart: (start: ExploreStart["key"]) => void }) {
  const { colors } = useTheme();
  const ink = useHeroInk();
  const navy = ink.navy && inHero;
  const starts = exploreStarts(startingPoint);
  return (
    <View style={styles.starts}>
      {starts.map((start, index) => (
        <TouchableOpacity
          key={start.key}
          activeOpacity={0.85}
          accessibilityRole="button"
          testID={`explore-start-${start.key}`}
          onPress={() => onStart(start.key)}
          style={[
            styles.start,
            index === 0
              ? { backgroundColor: colors.accentRole.fill, borderColor: colors.accentRole.fill }
              : { backgroundColor: navy ? "transparent" : colors.surface.raised, borderColor: navy ? ink.body : colors.borderRole.strong },
          ]}
        >
          <Text style={[styles.startText, { color: index === 0 ? colors.accentRole.onFill : navy ? ink.title : colors.textRole.primary }]}>{start.label}</Text>
        </TouchableOpacity>
      ))}
    </View>
  );
}

export function ExploreFields({ fields, onOpen, onSeeAll }: { fields: ExploreField[]; onOpen: (cluster: string) => void; onSeeAll: () => void }) {
  const { colors } = useTheme();
  return (
    <View style={styles.fields}>
      <Text accessibilityRole="header" aria-level={2} style={[styles.heading, { color: colors.textRole.primary }]}>Fields</Text>
      <View style={styles.list}>
        {fields.map((field, index) => (
          <TouchableOpacity
            key={field.id}
            activeOpacity={0.8}
            accessibilityRole="button"
            onPress={() => onOpen(field.cluster)}
            style={[styles.row, index ? { borderTopWidth: 1, borderTopColor: colors.borderRole.subtle } : null]}
          >
            <View style={[styles.icon, { backgroundColor: colors.accentSoft }]}>
              <Feather name={field.icon} size={22} color={colors.accentRole.action} />
            </View>
            <View style={styles.copy}>
              <Text style={[styles.name, { color: colors.textRole.primary }]}>{field.name}</Text>
              <Text style={[styles.examples, { color: colors.textRole.secondary }]}>{field.examples}</Text>
            </View>
            <Feather name="chevron-right" size={20} color={colors.textRole.muted} />
          </TouchableOpacity>
        ))}
      </View>
      <TouchableOpacity activeOpacity={0.75} accessibilityRole="button" onPress={onSeeAll} style={styles.all}>
        <Text style={[styles.allText, { color: colors.accentRole.action }]}>See all fields</Text>
      </TouchableOpacity>
    </View>
  );
}

const styles = StyleSheet.create({
  search: { minHeight: 56, flexDirection: "row", alignItems: "center", gap: Spacing.sm, borderWidth: 1, borderRadius: Radius.lg, paddingHorizontal: Spacing.lg, paddingVertical: Spacing.sm, marginTop: Spacing.md },
  searchText: { ...CompassFonts.body, flex: 1, fontSize: 16 },
  starts: { maxWidth: 560, flexDirection: "row", flexWrap: "wrap", gap: Spacing.sm, marginTop: Spacing.md },
  start: { minHeight: 50, flexGrow: 1, flexBasis: 150, alignItems: "center", justifyContent: "center", borderWidth: 1, borderRadius: Radius.md, paddingHorizontal: Spacing.md, paddingVertical: Spacing.sm },
  startText: { ...CompassFonts.bodyBold, fontSize: 16, textAlign: "center" },
  fields: { gap: Spacing.sm, marginTop: Spacing.xl },
  heading: { ...CompassFonts.displayBold, fontSize: 20 },
  list: {},
  row: { minHeight: 76, flexDirection: "row", alignItems: "center", gap: Spacing.lg, paddingVertical: Spacing.lg },
  icon: { width: 46, height: 46, borderRadius: Radius.lg, alignItems: "center", justifyContent: "center" },
  copy: { flex: 1, minWidth: 0, gap: 2 },
  name: { ...CompassFonts.bodyBold, fontSize: FontSize.lg },
  examples: { ...CompassFonts.body, fontSize: FontSize.md, lineHeight: 22 },
  all: { minHeight: 44, justifyContent: "center", alignSelf: "flex-start" },
  allText: { ...CompassFonts.bodyBold, fontSize: 16 },
});
