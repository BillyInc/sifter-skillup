import React, { useEffect, useRef, useState } from "react";
import { StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { Feather } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import { API } from "@/lib/api";
import { CompassFonts, FontSize, Radius, Spacing, useTheme } from "@/theme";
import type { LearningInterestAnalytics, LearningInterestSelection } from "@/types/learningAnalytics";

const KIND: Record<string, string> = { domain: "Field", area: "Specialisation", knowledge: "Knowledge", skill: "Skill", competency: "Skill", tool: "Tool", method: "Method" };
const EXPLORE = ["domain", "area"];
const LEARN = ["knowledge", "skill", "competency", "tool", "method"];
const SHOWN = 5;
/** The page shows what is chosen now, so the window only has to be valid. */
const DAYS = 30;

/** What people have chosen now, most people first. Choices nobody holds now are left out. */
export function chosenNow(answers: Pick<LearningInterestAnalytics, "top_selections">[]): LearningInterestSelection[] {
  return answers.flatMap((answer) => answer.top_selections)
    .filter((row) => row.currently_selected_learners > 0)
    .sort((a, b) => b.currently_selected_learners - a.currently_selected_learners || a.entity_label.localeCompare(b.entity_label));
}

const people = (count: number) => `${count.toLocaleString("en")} ${count === 1 ? "student" : "students"}`;

type State = { explore: LearningInterestSelection[]; learn: LearningInterestSelection[]; agreed: number | null };

/** The two questions this page answers. Counts people, never taps. */
export function InterestQuestions({ schoolId, organizationName }: { /** Left out for LevelUp staff, who see every school. */ schoolId?: string; organizationName?: string }) {
  const { colors } = useTheme();
  const [state, setState] = useState<State | null>(null);
  const [error, setError] = useState("");
  const [attempt, setAttempt] = useState(0);
  const asked = useRef(0);

  useEffect(() => {
    const mine = ++asked.current;
    setState(null);
    setError("");
    const read = (entity_type: string) => API.getLearningInterestAnalytics({ scope: schoolId ? "school" : "platform", days: DAYS, entity_type, ...(schoolId ? { school_id: schoolId } : {}) });
    Promise.all([Promise.all(EXPLORE.map(read)), Promise.all(LEARN.map(read))]).then(
      ([explore, learn]) => {
        if (mine === asked.current) setState({ explore: chosenNow(explore), learn: chosenNow(learn), agreed: explore[0]?.opted_in_learners ?? null });
      },
      (cause) => {
        if (mine === asked.current) setError(cause instanceof Error ? cause.message : "We could not load what students have chosen. Please try again.");
      },
    );
    return () => { asked.current += 1; };
  }, [schoolId, attempt]);

  if (error) return (
    <View accessibilityRole="alert" style={styles.section}>
      <Text style={[styles.note, { color: colors.text }]}>{error}</Text>
      <TouchableOpacity accessibilityRole="button" onPress={() => setAttempt((value) => value + 1)} style={styles.link}><Text style={[styles.linkText, CompassFonts.bodySemibold, { color: colors.accent }]}>Try again</Text></TouchableOpacity>
    </View>
  );
  if (!state) return <Text accessibilityLiveRegion="polite" style={[styles.note, { color: colors.textMuted }]}>Loading what students have chosen.</Text>;
  const where = organizationName ? ` at ${organizationName}` : "";
  return (
    <View style={styles.wrap}>
      <Text style={[styles.note, { color: colors.textMuted }]}>
        {state.agreed == null
          ? `Only students${where} who agreed to share their choices are counted, each once per line. This is what they have chosen as of today.`
          : state.agreed === 0
            ? `No student${where} has agreed to share their choices yet, so there is nothing to count.`
            : `${people(state.agreed)}${where} agreed to share their choices. Only they are counted, each once per line. This is what they have chosen as of today.`}
      </Text>
      {state.agreed === 0 ? null : <View style={styles.pair}>
        <Question title="What do students want to explore?" rows={state.explore} use="Use this to choose visits and speakers. It does not mean that anything is arranged." none="No field or specialisation is chosen right now." />
        <Question title="What do students want to learn?" rows={state.learn} use="Use this to plan lessons or a tutor. It does not mean that students will enrol or pay." none="No knowledge, skill, tool or method is chosen right now." />
      </View>}
    </View>
  );
}

function Question({ title, rows, use, none }: { title: string; rows: LearningInterestSelection[]; use: string; none: string }) {
  const { colors } = useTheme();
  const router = useRouter();
  const [all, setAll] = useState(false);
  return (
    <View style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}>
      <Text accessibilityRole="header" style={[styles.title, CompassFonts.displayBold, { color: colors.text }]}>{title}</Text>
      {rows.length ? <Text style={[styles.note, { color: colors.textMuted }]}>{use}</Text> : <Text style={[styles.note, { color: colors.textMuted }]}>{none}</Text>}
      <View>
        {(all ? rows : rows.slice(0, SHOWN)).map((row) => {
          const field = row.entity_type === "domain";
          const inner = <>
            <View style={styles.rowText}>
              <Text style={[styles.name, CompassFonts.bodySemibold, { color: colors.text }]}>{row.entity_label}</Text>
              {KIND[row.entity_type] ? <Text style={[styles.note, { color: colors.textMuted }]}>{KIND[row.entity_type]}</Text> : null}
            </View>
            <Text style={[styles.count, CompassFonts.bodySemibold, { color: colors.text }]}>{people(row.currently_selected_learners)}</Text>
            {field ? <Feather name="chevron-right" size={18} color={colors.textMuted} /> : null}
          </>;
          const style = [styles.row, { borderTopColor: colors.border }];
          return field
            ? <TouchableOpacity key={`${row.entity_type}:${row.entity_id}`} accessibilityRole="button" accessibilityLabel={`${row.entity_label}, ${people(row.currently_selected_learners)}. Open the field`} onPress={() => router.push(`/(admin)/workspace-explore/domain/${encodeURIComponent(row.entity_id)}` as never)} style={style}>{inner}</TouchableOpacity>
            : <View key={`${row.entity_type}:${row.entity_id}`} style={style}>{inner}</View>;
        })}
      </View>
      {rows.length > SHOWN ? <TouchableOpacity accessibilityRole="button" accessibilityLabel={`${all ? "Show fewer" : `Show all ${rows.length}`}: ${title}`} onPress={() => setAll((value) => !value)} style={styles.link}><Text style={[styles.linkText, CompassFonts.bodySemibold, { color: colors.accent }]}>{all ? "Show fewer" : `Show all ${rows.length}`}</Text></TouchableOpacity> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: Spacing.lg },
  section: { gap: Spacing.sm },
  pair: { flexDirection: "row", flexWrap: "wrap", alignItems: "flex-start", gap: Spacing.lg },
  card: { flexGrow: 1, flexShrink: 1, flexBasis: 300, minWidth: 0, borderWidth: 1, borderRadius: Radius.lg, padding: Spacing.lg, gap: Spacing.sm },
  title: { fontSize: FontSize.lg },
  row: { minHeight: 48, flexDirection: "row", alignItems: "center", gap: Spacing.md, borderTopWidth: StyleSheet.hairlineWidth, paddingVertical: Spacing.sm },
  rowText: { flex: 1, minWidth: 0, gap: 2 },
  name: { fontSize: FontSize.md },
  count: { fontSize: FontSize.sm },
  note: { fontSize: FontSize.sm, lineHeight: FontSize.sm * 1.5 },
  link: { alignSelf: "flex-start", minHeight: 44, justifyContent: "center" },
  linkText: { fontSize: FontSize.sm },
});
