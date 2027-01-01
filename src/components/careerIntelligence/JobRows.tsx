/** A list of jobs: the first five, then all of them with a search box on top. */
import React, { useState } from "react";
import { StyleSheet, Text, TextInput, TouchableOpacity, View } from "react-native";
import { Feather } from "@expo/vector-icons";
import { CompassFonts, Radius, Spacing, useTheme } from "@/theme";
import { formatCareerLabel } from "@/lib/careerLabels";
import { jobSummary } from "@/lib/fieldJobs";
import type { DomainRoleSummary } from "@/types/career";

export const ROWS_FIRST = 5;
/** A list this short can be read without searching it. */
const SEARCH_FROM = 12;

export interface JobRowsProps {
  jobs: DomainRoleSummary[];
  onOpen: (job: DomainRoleSummary) => void;
  /** All of them, not only the first. Kept by the page, whose main button opens it. */
  all: boolean;
  onAll: (all: boolean) => void;
  /** The group a job is in. With more than one, the full list has a heading for each. */
  groupOf?: (job: DomainRoleSummary) => string | undefined;
  /** What a job must meet to fit here, shown with it. */
  noteOf?: (job: DomainRoleSummary) => string | undefined;
}

export function JobRows({ jobs, onOpen, all, onAll, groupOf, noteOf }: JobRowsProps) {
  const { colors } = useTheme();
  const [query, setQuery] = useState("");
  const word = query.trim().toLocaleLowerCase();
  const found = !all ? jobs.slice(0, ROWS_FIRST)
    : word ? jobs.filter((job) => `${formatCareerLabel(job.name)} ${job.description ?? ""}`.toLocaleLowerCase().includes(word)) : jobs;
  const groups = new Map<string, DomainRoleSummary[]>();
  for (const job of found) {
    const name = (all && groupOf?.(job)) || "";
    groups.set(name, [...(groups.get(name) ?? []), job]);
  }
  const headed = groups.size > 1;
  return (
    <View style={styles.list}>
      {all && jobs.length >= SEARCH_FROM ? <TextInput
        accessibilityLabel="Search these jobs"
        placeholder="Search these jobs"
        placeholderTextColor={colors.textRole.muted}
        value={query}
        onChangeText={setQuery}
        autoCorrect={false}
        style={[styles.search, { color: colors.textRole.primary, borderColor: colors.borderRole.control, backgroundColor: colors.surface.raised }]}
      /> : null}
      {[...groups].map(([group, entries]) => <View key={group}>
        {headed ? <Text accessibilityRole="header" aria-level={3} style={[styles.group, CompassFonts.bodySemibold, { color: colors.textRole.muted }]}>{group ? formatCareerLabel(group) : "Other jobs"}</Text> : null}
        {entries.map((job) => {
          const summary = jobSummary(job);
          const note = noteOf?.(job);
          return <TouchableOpacity key={job.key} accessibilityRole="button" onPress={() => onOpen(job)} style={[styles.row, { borderBottomColor: colors.borderRole.subtle }]}>
            <View style={styles.copy}>
              <Text style={[styles.name, CompassFonts.bodySemibold, { color: colors.textRole.primary }]}>{formatCareerLabel(job.name)}</Text>
              {summary ? <Text numberOfLines={all ? undefined : 2} style={[styles.summary, { color: colors.textRole.secondary }]}>{summary}</Text> : null}
              {note ? <Text style={[styles.summary, { color: colors.textRole.primary }]}>{note}</Text> : null}
            </View>
            <Feather name="chevron-right" size={18} color={colors.textRole.muted} />
          </TouchableOpacity>;
        })}
      </View>)}
      {word && !found.length ? <Text accessibilityLiveRegion="polite" style={[styles.summary, { color: colors.textRole.secondary }]}>No job here matches “{query.trim()}”. Try another word.</Text> : null}
      {jobs.length > ROWS_FIRST ? <TouchableOpacity accessibilityRole="button" onPress={() => { setQuery(""); onAll(!all); }} style={styles.all}>
        <Text style={[styles.allText, CompassFonts.bodySemibold, { color: colors.accentRole.action }]}>{all ? "Show fewer jobs" : `See all ${jobs.length} jobs`}</Text>
      </TouchableOpacity> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  list: { gap: Spacing.xs },
  search: { minHeight: 48, borderWidth: 1, borderRadius: Radius.md, paddingHorizontal: Spacing.md, fontSize: 16 },
  group: { fontSize: 15, lineHeight: 22, paddingTop: Spacing.md },
  row: { minHeight: 52, flexDirection: "row", alignItems: "center", gap: Spacing.sm, paddingVertical: Spacing.sm, borderBottomWidth: StyleSheet.hairlineWidth },
  copy: { flex: 1, minWidth: 0, gap: 2 },
  name: { fontSize: 16, lineHeight: 22 },
  summary: { fontSize: 15, lineHeight: 22 },
  all: { alignSelf: "flex-start", minHeight: 44, justifyContent: "center" },
  allText: { fontSize: 16, lineHeight: 22 },
});
