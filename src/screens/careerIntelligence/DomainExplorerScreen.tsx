/**
 * DomainExplorerScreen — every field, as a short list of groups. A group says
 * which fields are in it and opens in place. A field's page has its Save.
 *
 * Counts and group names come from GET /api/career/domains. Nothing on this
 * screen is a literal.
 */
import React, { useCallback, useEffect, useMemo, useState } from "react";
import { View, Text, StyleSheet, ScrollView, TouchableOpacity } from "react-native";
import { useLocalSearchParams, useRouter } from "expo-router";
import { Feather } from "@expo/vector-icons";
import { a11yState } from "@/components/onboarding/a11y";
import {
  DataStateView,
  DomainIcon,
  SearchBar,
} from "@/components/careerIntelligence";
import { careerData, type DomainClusterGroup } from "@/lib/careerData";
import { studentSummary } from "@/lib/careerLabels";
import { useExploreNav } from "@/lib/exploreNav";
import { pending, type DataState } from "@/types/career";
import {
  useTheme,
  Spacing,
  FontSize,
  CompassFonts,
} from "@/theme";
import CareerDisclaimer from "@/components/careerIntelligence/CareerDisclaimer";
import { StoredPlanTray } from "@/components/careerIntelligence/StoredPlanTray";

type FilterKey = "all" | "elite" | string;

const countDomains = (groups: DomainClusterGroup[] | null | undefined) =>
  (groups ?? []).reduce((n, g) => n + g.domains.length, 0);

export function DomainExplorerScreen() {
  const { colors } = useTheme();
  const router = useRouter();
  const exploreNav = useExploreNav();
  const [filter, setFilter] = useState("");
  // The address holds the chosen field, so a link opens the list on that field
  // and Back or a refresh keeps it.
  const { field } = useLocalSearchParams<{ field?: string | string[] }>();
  const askedField = ((Array.isArray(field) ? field[0] : field) ?? "").trim().toLowerCase();
  const showAll = () => router.setParams({ field: undefined });
  const [opened, setOpened] = useState<string[]>([]);
  const [state, setState] = useState<DataState<DomainClusterGroup[]>>(() =>
    pending<DomainClusterGroup[]>("Loading fields..."),
  );

  const loadDomains = useCallback(() => {
    setState(pending<DomainClusterGroup[]>("Loading fields..."));
    let active = true;
    void (async () => {
      const result = await careerData.getDomainClusters();
      if (active) setState(result);
    })();
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => loadDomains(), [loadDomains]);

  const clusterKeys = useMemo(() => {
    if (!state.data) return [];
    const seen = new Set<string>();
    for (const g of state.data) {
      if (g.cluster && !seen.has(g.cluster)) seen.add(g.cluster);
    }
    return Array.from(seen);
  }, [state]);

  /** Counted from the payload, never asserted. */
  const counts = useMemo(() => {
    if (!state.data) return "";
    const domains = countDomains(state.data);
    if (!domains) return "";
    return `${domains} field${domains === 1 ? "" : "s"} across ${
      state.data.length
    } group${state.data.length === 1 ? "" : "s"}`;
  }, [state]);

  /** An "elite" link filters only when a field really carries the flag. */
  const hasElite = useMemo(
    () => (state.data ?? []).some((g) => g.domains.some((d) => d.eliteFlag)),
    [state],
  );
  // A name the catalogue does not have shows the full list.
  const activeFilter: FilterKey =
    clusterKeys.find((key) => key.toLowerCase() === askedField) ??
    (askedField === "elite" && hasElite ? "elite" : "all");
  const filtered = useMemo(() => {
    if (!state.data) return state;
    let data = state.data;

    if (activeFilter === "elite") {
      data = data
        .map((g) => ({
          ...g,
          domains: g.domains.filter((d) => d.eliteFlag),
        }))
        .filter((g) => g.domains.length > 0);
    } else if (activeFilter !== "all") {
      data = data.filter((g) => g.cluster === activeFilter);
    }

    const q = filter.trim().toLowerCase();
    if (q) {
      data = data
        .map((g) => ({
          ...g,
          domains: g.domains.filter(
            (d) =>
              d.name.toLowerCase().includes(q) ||
              g.cluster.toLowerCase().includes(q),
          ),
        }))
        .filter((g) => g.domains.length > 0);
    }

    return { ...state, data };
  }, [state, filter, activeFilter]);

  const narrowed = activeFilter !== "all" || filter.trim() !== "";
  const countLine = narrowed && counts
    ? `Showing ${countDomains(filtered.data)} of ${countDomains(state.data)} fields.`
    : counts;

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: colors.surface.base }}
      contentContainerStyle={styles.scroll}
      showsVerticalScrollIndicator={false}
      keyboardShouldPersistTaps="handled"
    >
      <Text
        style={[
          styles.eyebrow,
          CompassFonts.bodySemibold,
          { color: colors.textRole.muted },
        ]}
      >
        EXPLORE
      </Text>
      <Text
        accessibilityRole="header"
        style={[
          styles.title,
          CompassFonts.bodySemibold,
          { color: colors.textRole.primary },
        ]}
      >
        Choose a field to explore
      </Text>
      <Text
        style={[
          styles.subtitle,
          CompassFonts.bodyMedium,
          { color: colors.textRole.secondary },
        ]}
      >
        Open a group to see its fields. {countLine}
      </Text>

      <SearchBar
        value={filter}
        onChangeText={setFilter}
        scope="Fields"
        placeholder="Filter fields"
      />

      {activeFilter !== "all" ? (
        <View style={styles.fieldNote}>
          <Text style={[styles.fieldNoteText, { color: colors.textRole.secondary }]}>
            Showing {activeFilter === "elite" ? "Elite" : activeFilter} only.
          </Text>
          <TouchableOpacity accessibilityRole="button" onPress={showAll} style={styles.showAll}>
            <Text style={[styles.showAllText, { color: colors.accentRole.action }]}>Show all fields</Text>
          </TouchableOpacity>
        </View>
      ) : askedField && clusterKeys.length ? (
        <Text style={[styles.fieldNoteText, { color: colors.textRole.secondary }]}>
          That field is not in the list right now, so all fields are shown.
        </Text>
      ) : null}

      <DataStateView state={filtered} empty={(g) => g.length === 0} spinnerOnPending={!filtered.data} onRetry={loadDomains}>
        {(groups) => (
          <View>
            {groups.map((group) => {
              const open = narrowed || opened.includes(group.cluster);
              return (
                <View key={group.cluster} style={[styles.group, { borderBottomColor: colors.borderRole.subtle }]}>
                  <TouchableOpacity
                    accessibilityRole="button"
                    accessibilityLabel={`${group.cluster}, ${group.domains.length} field${group.domains.length === 1 ? "" : "s"}`}
                    {...a11yState({ expanded: open, disabled: narrowed })}
                    disabled={narrowed}
                    onPress={() => setOpened((now) => now.includes(group.cluster) ? now.filter((key) => key !== group.cluster) : [...now, group.cluster])}
                    style={styles.groupRow}
                  >
                    <DomainIcon cluster={group.cluster} size={16} rounded />
                    <View style={styles.words}>
                      <Text style={[styles.groupName, CompassFonts.bodySemibold, { color: colors.textRole.primary }]}>{group.cluster}</Text>
                      {open ? null : (
                        <Text numberOfLines={2} style={[styles.small, { color: colors.textRole.secondary }]}>
                          {group.domains.map((d) => d.name).join(" · ")}
                        </Text>
                      )}
                    </View>
                    {narrowed ? null : <Feather name={open ? "chevron-up" : "chevron-down"} size={18} color={colors.textRole.muted} />}
                  </TouchableOpacity>
                  {open ? group.domains.map((d) => {
                    // Most fields have no approved summary yet: the row then shows the name alone.
                    const summary = studentSummary({
                      shortIntro: d.studentOrientation?.shortIntro,
                      short_intro: d.studentOrientation?.short_intro,
                      whatPeopleDo: d.studentOrientation?.whatPeopleDo,
                      what_people_do: d.studentOrientation?.what_people_do,
                      whatItStudies: d.studentOrientation?.whatItStudies,
                      what_it_studies: d.studentOrientation?.what_it_studies,
                      description: d.description,
                      fallback: "",
                    });
                    return (
                      <TouchableOpacity key={d.id} accessibilityRole="button" onPress={() => exploreNav.domain(router, d.id)} style={styles.fieldRow}>
                        <View style={styles.words}>
                          <Text style={[styles.fieldName, { color: colors.textRole.primary }]}>{d.name}</Text>
                          {summary ? <Text numberOfLines={2} style={[styles.small, { color: colors.textRole.secondary }]}>{summary}</Text> : null}
                        </View>
                        <Feather name="chevron-right" size={18} color={colors.textRole.muted} />
                      </TouchableOpacity>
                    );
                  }) : null}
                </View>
              );
            })}
          </View>
        )}
      </DataStateView>
      <CareerDisclaimer variant="footer" />
      <StoredPlanTray />
    </ScrollView>
  );
}

export default DomainExplorerScreen;

const styles = StyleSheet.create({
  showAll: { minHeight: 44, justifyContent: "center", alignSelf: "flex-start", paddingVertical: Spacing.xs },
  showAllText: { fontSize: FontSize.md, ...CompassFonts.bodySemibold },
  fieldNote: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", columnGap: Spacing.md },
  fieldNoteText: { fontSize: FontSize.md, lineHeight: FontSize.md * 1.5 },
  scroll: {
    paddingVertical: Spacing.lg,
    paddingHorizontal: Spacing.md,
    gap: Spacing.sm,
    flexGrow: 1,
  },
  eyebrow: {
    fontSize: FontSize.md,
    letterSpacing: 0.9,
    marginTop: Spacing.sm,
  },
  title: {
    fontSize: FontSize.display,
    lineHeight: FontSize.display * 1.15,
  },
  subtitle: {
    fontSize: FontSize.md,
    lineHeight: FontSize.md * 1.4,
  },
  group: { borderBottomWidth: StyleSheet.hairlineWidth, paddingVertical: Spacing.xs },
  groupRow: { minHeight: 56, flexDirection: "row", alignItems: "center", gap: Spacing.sm, paddingVertical: Spacing.xs },
  groupName: { fontSize: 16, lineHeight: 22 },
  words: { flex: 1, gap: 2 },
  small: { fontSize: FontSize.md, lineHeight: 20 },
  fieldRow: { minHeight: 48, flexDirection: "row", alignItems: "center", gap: Spacing.sm, paddingVertical: Spacing.xs, paddingLeft: Spacing.xl + Spacing.md },
  fieldName: { fontSize: 16, lineHeight: 22 },
});
