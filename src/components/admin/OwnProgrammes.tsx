import React, { useEffect, useMemo, useState } from "react";
import { StyleSheet, Text, TextInput, TouchableOpacity, View } from "react-native";
import { Feather } from "@expo/vector-icons";
import { CompassFonts, FontSize, Radius, Spacing, useTheme } from "@/theme";
import { careerData, type SchoolProgrammeOffering } from "@/lib/careerData";
import { withoutCapitals } from "@/lib/programmeName";
import type { DataState } from "@/types/career";

const SHOWN = 6;

/** A university's own programmes, one tap from Home. */
export function OwnProgrammes({ organizationId, onOpen }: { organizationId?: string | null; onOpen: (jambProgrammeId: string) => void }) {
  const { colors } = useTheme();
  const [answer, setAnswer] = useState<DataState<SchoolProgrammeOffering[]>>({ status: "pending", data: null });
  const [attempt, setAttempt] = useState(0);
  const [query, setQuery] = useState("");
  const [all, setAll] = useState(false);

  useEffect(() => {
    if (!organizationId) return;
    let active = true;
    setAnswer({ status: "pending", data: null });
    careerData.getSchoolProgrammes(organizationId).then(
      (next) => { if (active) setAnswer(next); },
      () => { if (active) setAnswer({ status: "error", data: null }); },
    );
    return () => { active = false; };
  }, [organizationId, attempt]);

  const programmes = useMemo(() => {
    const once = new Map<string, string>();
    for (const row of answer.data ?? []) if (row.jambProgrammeId && !once.has(row.jambProgrammeId)) once.set(row.jambProgrammeId, withoutCapitals(row.jambName));
    return [...once].map(([id, name]) => ({ id, name })).sort((a, b) => a.name.localeCompare(b.name));
  }, [answer]);
  const wanted = query.trim().toLocaleLowerCase();
  const matches = wanted ? programmes.filter((row) => row.name.toLocaleLowerCase().includes(wanted)) : programmes;
  const rows = all ? matches : matches.slice(0, SHOWN);
  const failed = answer.status !== "pending" && answer.status !== "real";

  return (
    <View style={styles.wrap}>
      <Text accessibilityRole="header" style={[styles.title, CompassFonts.displayBold, { color: colors.text }]}>Which programme do you want to look at?</Text>
      {failed ? <>
        <Text accessibilityRole="alert" style={[styles.note, { color: colors.textMuted }]}>We could not load your programmes. Check your connection and try again.</Text>
        <TouchableOpacity accessibilityRole="button" onPress={() => setAttempt((value) => value + 1)} style={styles.link}><Text style={[styles.linkText, CompassFonts.bodySemibold, { color: colors.accent }]}>Try again</Text></TouchableOpacity>
      </> : answer.status === "pending" ? <Text style={[styles.note, { color: colors.textMuted }]}>Loading your programmes.</Text>
      : !programmes.length ? <Text style={[styles.note, { color: colors.textMuted }]}>No programmes are recorded for your university yet.</Text>
      : <>
        <View style={[styles.field, { backgroundColor: colors.card, borderColor: colors.border }]}>
          <Feather name="search" size={18} color={colors.textMuted} />
          <TextInput value={query} onChangeText={setQuery} placeholder={`Search your ${programmes.length} programmes`} placeholderTextColor={colors.textMuted} accessibilityLabel="Search your programmes" autoCorrect={false} style={[styles.input, { color: colors.text }]} />
        </View>
        <View>
          {rows.map((row) => (
            <TouchableOpacity key={row.id} accessibilityRole="button" onPress={() => onOpen(row.id)} style={[styles.row, { borderTopColor: colors.border }]}>
              <Text style={[styles.name, CompassFonts.bodySemibold, { color: colors.text }]}>{row.name}</Text>
              <Feather name="chevron-right" size={18} color={colors.textMuted} />
            </TouchableOpacity>
          ))}
        </View>
        {wanted && !matches.length ? <Text accessibilityLiveRegion="polite" style={[styles.note, { color: colors.textMuted }]}>None of your programmes has that name.</Text> : null}
        {matches.length > SHOWN ? <TouchableOpacity accessibilityRole="button" onPress={() => setAll((value) => !value)} style={styles.link}><Text style={[styles.linkText, CompassFonts.bodySemibold, { color: colors.accent }]}>{all ? "Show fewer" : `Show all ${matches.length}`}</Text></TouchableOpacity> : null}
      </>}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: Spacing.sm },
  title: { fontSize: FontSize.xxl, lineHeight: FontSize.xxl * 1.2 },
  field: { flexDirection: "row", alignItems: "center", gap: Spacing.sm, borderWidth: 1, borderRadius: Radius.md, paddingHorizontal: Spacing.md, minHeight: 52 },
  input: { flex: 1, minWidth: 0, minHeight: 48, fontSize: FontSize.md },
  row: { minHeight: 48, flexDirection: "row", alignItems: "center", gap: Spacing.md, borderTopWidth: StyleSheet.hairlineWidth, paddingVertical: Spacing.sm },
  name: { flex: 1, minWidth: 0, fontSize: FontSize.md },
  note: { fontSize: FontSize.sm, lineHeight: FontSize.sm * 1.5 },
  link: { alignSelf: "flex-start", minHeight: 44, justifyContent: "center" },
  linkText: { fontSize: FontSize.sm },
});
