/** How two saved fields, or two saved jobs, differ: what each is, what they share, then the same facts side by side. */
import React, { useEffect, useMemo, useState } from "react";
import { ScrollView, StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { useRouter } from "expo-router";
import { CompassFonts, Radius, Spacing, useTheme } from "@/theme";
import { DataStateView } from "@/components/careerIntelligence/DataStateView";
import CareerDisclaimer from "@/components/careerIntelligence/CareerDisclaimer";
import { LinkRow, shortList } from "@/components/careerIntelligence/DetailLines";
import { useAuth } from "@/hooks/useAuth";
import { useSavedItemNames } from "@/lib/savedItemNames";
import { careerData } from "@/lib/careerData";
import { comparedField, comparedJob, inBoth, whatSetsApart, type ComparedKind, type ComparedSide } from "@/lib/compareTwo";
import { useExploreNav } from "@/lib/exploreNav";
import { askSavedItems, useSavedItems } from "@/lib/savedItems";
import { pending, type DataState, type SavedItem } from "@/types/career";

const WORDS = { domain: { one: "field", title: "How these fields differ" }, role: { one: "job", title: "How these jobs differ" } } as const;
const NOT_RECORDED = "Not recorded";

async function readSide(kind: ComparedKind, id: string): Promise<DataState<ComparedSide>> {
  if (kind === "domain") {
    const read = await careerData.getDomainV2ForStudent(id);
    return { ...read, data: read.data ? comparedField(read.data) : null };
  }
  const read = await careerData.getRoleV2ForStudent(id);
  return { ...read, data: read.data ? comparedJob(read.data) : null };
}

export default function CompareTwoScreen({ kind, ids }: { kind: ComparedKind; ids: string[] }) {
  const { colors } = useTheme();
  const router = useRouter();
  const nav = useExploreNav();
  const { user } = useAuth();
  const words = WORDS[kind];
  const key = ids.join("\n");
  const [pair, setPair] = useState(ids);
  useEffect(() => { setPair(key.split("\n").filter(Boolean)); }, [key]);
  const [sides, setSides] = useState<Record<string, DataState<ComparedSide>>>({});
  const [attempt, setAttempt] = useState(0);
  const signedIn = Boolean(user && user.auth_provider !== "guest");
  const saved = useSavedItems(signedIn);
  useEffect(() => { if (signedIn) void askSavedItems(); }, [signedIn]);
  const others = useMemo(() => (saved?.status === "real" ? saved.data ?? [] : [])
    .filter((item) => item.entityType === kind && !pair.includes(item.entityId)), [kind, pair, saved]);
  const nameOf = useSavedItemNames(others);

  useEffect(() => {
    let active = true;
    for (const id of pair) void readSide(kind, id).then((side) => { if (active) setSides((now) => ({ ...now, [id]: side })); });
    return () => { active = false; };
  }, [kind, pair, attempt]);

  const states = pair.map((id) => sides[id] ?? pending<ComparedSide>(`Loading this ${words.one}…`));
  const waiting = states.find((state) => state.status !== "real" || !state.data);
  const [a, b] = states.map((state) => state.data);
  const open = (id: string) => kind === "domain" ? nav.domain(router, encodeURIComponent(id)) : nav.role(router, encodeURIComponent(id));
  const heading = [styles.heading, CompassFonts.displaySemi, { color: colors.textRole.primary }];
  const name = [styles.name, CompassFonts.bodySemibold, { color: colors.textRole.primary }];
  const body = [styles.body, { color: colors.textRole.secondary }];
  const column = [styles.column, { borderColor: colors.borderRole.subtle, backgroundColor: colors.surface.raised }];
  const shared = a && b ? inBoth(a, b) : [];

  return (
    <ScrollView style={{ flex: 1, backgroundColor: colors.surface.base }} contentContainerStyle={styles.page} showsVerticalScrollIndicator={false}>
      <Text accessibilityRole="header" aria-level={1} style={[styles.title, CompassFonts.displaySemi, { color: colors.textRole.primary }]}>{words.title}</Text>
      {pair.length < 2 ? <Text style={body}>{`Save two ${words.one}s, then compare them here.`}</Text>
        : waiting || !a || !b ? <DataStateView state={waiting ?? states[0]} onRetry={() => { setSides({}); setAttempt((value) => value + 1); }}>{() => null}</DataStateView>
          : <>
            <View style={styles.section}>
              <Text accessibilityRole="header" aria-level={2} style={heading}>The main difference</Text>
              <View style={styles.columns}>{[a, b].map((side, index) => <View key={pair[index]} style={column}>
                <Text style={name}>{side.name}</Text>
                <Text style={body}>{whatSetsApart(side, index ? a : b) ?? NOT_RECORDED}</Text>
              </View>)}</View>
            </View>
            <View style={styles.section}>
              <Text accessibilityRole="header" aria-level={2} style={heading}>What they share</Text>
              {shared.length ? shared.map((part) => <Text key={part.label} style={body}>{`${part.label}: ${shortList(part.names, 5)}`}</Text>)
                : <Text style={body}>Nothing in common is recorded.</Text>}
            </View>
            <View style={styles.section}>
              <Text accessibilityRole="header" aria-level={2} style={heading}>Side by side</Text>
              {a.facts.map((fact, row) => !fact.value && !b.facts[row].value ? null : <View key={fact.label} style={styles.fact}>
                <Text accessibilityRole="header" aria-level={3} style={name}>{fact.label}</Text>
                <View style={styles.columns}>{[a, b].map((side, index) => <View key={pair[index]} style={column}>
                  <Text style={[styles.small, { color: colors.textRole.muted }]}>{side.name}</Text>
                  <Text style={body}>{side.facts[row].value ?? NOT_RECORDED}</Text>
                </View>)}</View>
              </View>)}
            </View>
            <View>{[a, b].map((side, index) => <LinkRow key={pair[index]} label={`Open ${side.name}`} onPress={() => open(pair[index])} />)}</View>
          </>}
      {others.length && pair.length === 2 ? <View style={styles.section}>
        <Text accessibilityRole="header" aria-level={2} style={heading}>{`Compare ${a?.name ?? `the first ${words.one}`} with`}</Text>
        <View style={styles.choices}>{others.slice(0, 5).map((item: SavedItem) => <TouchableOpacity
          key={item.id}
          accessibilityRole="button"
          onPress={() => setPair([pair[0], item.entityId])}
          style={[styles.choice, { borderColor: colors.borderRole.control, backgroundColor: colors.surface.raised }]}
        ><Text style={[styles.small, { color: colors.textRole.primary }]}>{nameOf(item)}</Text></TouchableOpacity>)}</View>
      </View> : null}
      <CareerDisclaimer variant="footer" />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  page: { padding: Spacing.lg, gap: Spacing.lg, flexGrow: 1, width: "100%", maxWidth: 960, alignSelf: "center" },
  title: { fontSize: 26, lineHeight: 33 },
  section: { gap: Spacing.sm },
  heading: { fontSize: 20, lineHeight: 27 },
  columns: { flexDirection: "row", gap: Spacing.sm },
  column: { flex: 1, minWidth: 0, borderWidth: 1, borderRadius: Radius.md, padding: Spacing.sm, gap: Spacing.xs },
  name: { fontSize: 16, lineHeight: 22 },
  body: { fontSize: 15, lineHeight: 22 },
  small: { fontSize: 14, lineHeight: 20 },
  fact: { gap: Spacing.xs },
  choices: { flexDirection: "row", flexWrap: "wrap", gap: Spacing.sm },
  choice: { minHeight: 44, justifyContent: "center", borderWidth: 1, borderRadius: Radius.full, paddingHorizontal: Spacing.md },
});
