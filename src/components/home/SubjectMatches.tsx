/**
 * Home's first answer for SS1 to SS3 and JAMB candidates: the programmes that
 * accept the subjects they already saved, worked out without a question.
 */
import React, { useEffect, useMemo, useState } from "react";
import { ActivityIndicator, View, Text, StyleSheet, TouchableOpacity } from "react-native";
import { Feather } from "@expo/vector-icons";
import { useTheme, Spacing, Radius, FontSize, CompassFonts } from "../../theme";
import { WRAP_LONG_WORDS } from "../../theme/wrapText";
import { careerData, type SubjectProgrammeMatch } from "../../lib/careerData";
import { formatCareerLabel } from "../../lib/careerLabels";
import { NOT_AN_ADMISSION, matchLines, orderMatches, programmeDisplayName, type SavedMatchInput } from "../../lib/subjectMatches";
import { ROUTES } from "../brand/RouteGraphic";
import { MatchLines } from "./MatchLines";

/** The rest are one press away, in the full list. */
const FIRST = 5;

type Answer =
  | { status: "loading" }
  | { status: "failed" }
  | { status: "unavailable" }
  | { status: "ready"; items: SubjectProgrammeMatch[] };

export function SubjectMatches({ input, onOpen, onSeeAll, onChange, onSearch }: {
  input: SavedMatchInput;
  onOpen: (item: SubjectProgrammeMatch) => void;
  onSeeAll: () => void;
  onChange: () => void;
  onSearch: () => void;
}) {
  const { colors, isDark } = useTheme();
  const [answer, setAnswer] = useState<Answer>({ status: "loading" });
  const [attempt, setAttempt] = useState(0);
  const key = JSON.stringify(input);
  useEffect(() => {
    let live = true;
    const ask = JSON.parse(key) as SavedMatchInput;
    setAnswer({ status: "loading" });
    careerData.getProgrammesBySubjects(ask.subjects, undefined, { examType: ask.examType, olevelSubjects: ask.olevelSubjects })
      .then((state) => {
        if (!live) return;
        if (state.status === "real" || state.status === "fallback") setAnswer({ status: "ready", items: state.data ?? [] });
        // The server answers a failed read with a notice, not with an error.
        else setAnswer({ status: state.status === "error" || /temporarily unavailable/i.test(state.meta?.notice ?? "") ? "failed" : "unavailable" });
      })
      .catch(() => { if (live) setAnswer({ status: "failed" }); });
    return () => { live = false; };
  }, [attempt, key]);

  const items = useMemo(() => (answer.status === "ready" ? orderMatches(answer.items) : []), [answer]);
  const shown = items.slice(0, FIRST);
  const title = [styles.title, { color: colors.textRole.primary }, CompassFonts.displayBold];
  const body = [styles.body, { color: colors.textRole.secondary }, CompassFonts.body];
  const link = [styles.link, { color: colors.accentRole.action }, CompassFonts.bodyBold];
  const names = input.examType === "olevel" ? input.olevelSubjects : input.subjects;

  return (
    <View testID="subject-matches" style={styles.card}>
      <Text accessibilityRole="header" style={title}>Programmes that fit your subjects</Text>
      <View style={styles.subjects}>
        <Text testID="subject-matches-subjects" style={[...body, styles.names]}>{names.join(", ")}</Text>
        <TouchableOpacity accessibilityRole="button" accessibilityLabel="Change my subjects" onPress={onChange} style={styles.press} testID="home-edit-subjects">
          <Text style={link}>Change</Text>
        </TouchableOpacity>
      </View>

      <View accessibilityLiveRegion="polite" style={styles.answer}>
        {answer.status === "loading" ? (
          <View style={styles.loading}>
            <ActivityIndicator color={colors.accentRole.action} />
            <Text style={body}>Checking your subjects…</Text>
          </View>
        ) : answer.status === "failed" ? (
          <>
            <Text style={body}>We could not check your subjects. They are still saved.</Text>
            <TouchableOpacity accessibilityRole="button" accessibilityLabel="Try checking my subjects again" onPress={() => setAttempt((n) => n + 1)} style={styles.press}>
              <Text style={link}>Try again</Text>
            </TouchableOpacity>
          </>
        ) : !items.length ? (
          <>
            <Text style={body}>
              {answer.status === "unavailable"
                ? "We cannot match subjects to programmes right now. You can still search for a programme by name."
                : "No programme we have accepts exactly these subjects. Change a subject, or search for a programme by name."}
            </Text>
            <TouchableOpacity accessibilityRole="button" onPress={onSearch} style={styles.press}>
              <Text style={link}>Search for a programme</Text>
            </TouchableOpacity>
          </>
        ) : (
          <>
            {shown.map((item) => {
              const name = formatCareerLabel(programmeDisplayName(item));
              return (
                <TouchableOpacity
                  key={item.jambProgrammeId || item.id}
                  accessibilityRole="button"
                  accessibilityLabel={`${name}. ${matchLines(item, input.examType).map((line) => line.text).join(". ")}`}
                  activeOpacity={0.8}
                  onPress={() => onOpen(item)}
                  style={[styles.row, { borderColor: colors.borderRole.subtle }]}
                >
                  <View style={[styles.dot, { backgroundColor: ROUTES[0][isDark ? "dark" : "light"] }]} />
                  <View style={styles.rowText}>
                    <Text style={[styles.name, { color: colors.textRole.primary }, CompassFonts.bodyBold]}>{name}</Text>
                    <MatchLines lines={matchLines(item, input.examType)} />
                  </View>
                  <Feather name="chevron-right" size={18} color={colors.textRole.muted} />
                </TouchableOpacity>
              );
            })}
            {items.length > shown.length || input.examType === "combined" ? (
              <TouchableOpacity accessibilityRole="button" activeOpacity={0.85} onPress={onSeeAll} style={[styles.cta, { backgroundColor: colors.accentRole.fill }]} testID="subject-matches-all">
                <Text style={[styles.ctaText, CompassFonts.bodyBold]}>
                  {items.length > shown.length ? `See all ${items.length} programmes` : "See these programmes"}
                </Text>
              </TouchableOpacity>
            ) : null}
            <Text style={[styles.body, { color: colors.textRole.muted }, CompassFonts.body]}>{NOT_AN_ADMISSION}</Text>
          </>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { gap: Spacing.xs, marginTop: Spacing.sm },
  title: { fontSize: FontSize.xl },
  body: { fontSize: FontSize.md, lineHeight: FontSize.md * 1.5 },
  subjects: { flexDirection: "row", alignItems: "center", gap: Spacing.sm },
  names: { flex: 1, ...WRAP_LONG_WORDS },
  answer: { gap: Spacing.sm },
  loading: { flexDirection: "row", alignItems: "center", gap: Spacing.sm, minHeight: 44 },
  press: { minHeight: 44, minWidth: 44, justifyContent: "center", alignSelf: "flex-start" },
  link: { fontSize: FontSize.md },
  row: { flexDirection: "row", alignItems: "center", gap: Spacing.lg, borderTopWidth: 1, paddingTop: Spacing.md, paddingBottom: Spacing.xs, minHeight: 64 },
  dot: { width: 13, height: 13, borderRadius: 7 },
  rowText: { flex: 1, minWidth: 0, gap: 2 },
  name: { fontSize: FontSize.lg, ...WRAP_LONG_WORDS },
  cta: { minHeight: 50, borderRadius: Radius.lg, paddingHorizontal: Spacing.lg, justifyContent: "center", alignItems: "center" },
  ctaText: { color: "#fff", fontSize: 16 },
});
