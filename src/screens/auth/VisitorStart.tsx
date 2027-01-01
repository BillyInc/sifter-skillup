/**
 * What a visitor meets first: one search box, two ways in for somebody with no
 * name to type, and one real field open to read. Nothing here asks for an account.
 */
import React, { useState } from "react";
import { Linking, Platform, StyleSheet, Text, TextInput, TouchableOpacity, View } from "react-native";
import { Feather } from "@expo/vector-icons";
import { CompassFonts, Radius, Spacing, useTheme } from "@/theme";
import { ExploreStarts } from "@/components/explore/ExploreLanding";
import { LinkRow } from "@/components/careerIntelligence/DetailLines";
import type { ExploreStart } from "@/lib/exploreEntry";

const SEARCH_LABEL = "Search a programme, job or university";
export const CONTACT_EMAIL = "learn@sifter.app";

/**
 * The example, in the words of the approved record. The record itself is 26 MB,
 * so it is not loaded here; VisitorStart.test.tsx compares the two.
 */
export const EXAMPLE_FIELD = {
  id: "D078",
  name: "Social Sciences",
  what: "The social sciences are fields that study how people live together and how relationships, shared rules and organizations shape everyday life.",
  question: "How do shared practices, organizations and societies change over time?",
  jobs: ["Sociologist", "Economist", "Political scientist"],
};

export function VisitorStart({ onSearch, onStart, onExample }: {
  onSearch: (text: string) => void;
  onStart: (start: ExploreStart["key"]) => void;
  onExample: () => void;
}) {
  const { colors } = useTheme();
  const [text, setText] = useState("");
  const search = () => onSearch(text.trim());
  const label = [styles.label, CompassFonts.bodySemibold, { color: colors.textRole.primary }];
  const body = [styles.body, CompassFonts.body, { color: colors.textRole.secondary }];
  return (
    <View style={styles.root}>
      <View>
        <View style={[styles.search, { backgroundColor: colors.surface.raised, borderColor: colors.borderRole.strong }]}>
          <TextInput
            accessibilityLabel={SEARCH_LABEL}
            placeholder={SEARCH_LABEL}
            placeholderTextColor={colors.textRole.muted}
            value={text}
            onChangeText={setText}
            onSubmitEditing={search}
            returnKeyType="search"
            autoCorrect={false}
            maxLength={120}
            style={[styles.input, CompassFonts.body, { color: colors.textRole.primary }]}
          />
          <TouchableOpacity accessibilityRole="button" accessibilityLabel="Search" onPress={search} style={[styles.go, { backgroundColor: colors.accentRole.action }]}>
            <Feather name="search" size={20} color={colors.textRole.inverse} />
          </TouchableOpacity>
        </View>
        <ExploreStarts startingPoint={null} onStart={onStart} />
      </View>
      <View style={[styles.example, { borderColor: colors.borderRole.subtle, backgroundColor: colors.surface.subtle }]}>
        <Text accessibilityRole="header" aria-level={2} style={[styles.name, CompassFonts.displayBold, { color: colors.textRole.primary }]}>{`An example: ${EXAMPLE_FIELD.name}`}</Text>
        <Text style={body}>{EXAMPLE_FIELD.what}</Text>
        <Text style={label}>A question people work on</Text>
        <Text style={body}>{EXAMPLE_FIELD.question}</Text>
        <Text style={label}>Jobs in this field</Text>
        <Text style={body}>{EXAMPLE_FIELD.jobs.join(" · ")}</Text>
        <LinkRow label={`See more about ${EXAMPLE_FIELD.name}`} onPress={onExample} />
      </View>
    </View>
  );
}

const MAIL = `mailto:${CONTACT_EMAIL}`;
/** On the web a real link, so Enter opens it too. */
const mailLink = Platform.OS === "web" ? { href: MAIL } as object : { onPress: () => void Linking.openURL(MAIL).catch(() => {}) };

/** What LevelUp does not promise, and who to write to. */
export function VisitorLimits() {
  const { colors } = useTheme();
  const text = [styles.small, CompassFonts.body, { color: colors.textRole.secondary }];
  return <Text style={text}>
    LevelUp does not promise admission or a job. Schools and employers decide. Questions? Write to{" "}
    <Text accessibilityRole="link" {...mailLink} style={{ color: colors.accentRole.action }}>{CONTACT_EMAIL}</Text>.
  </Text>;
}

const styles = StyleSheet.create({
  root: { gap: Spacing.lg },
  search: { minHeight: 56, flexDirection: "row", alignItems: "center", borderWidth: 1, borderRadius: Radius.lg, paddingLeft: Spacing.md, paddingRight: 4 },
  input: { flex: 1, minWidth: 0, minHeight: 52, fontSize: 16 },
  go: { width: 46, height: 46, borderRadius: Radius.md, alignItems: "center", justifyContent: "center" },
  example: { borderWidth: 1, borderRadius: Radius.lg, padding: Spacing.md, gap: Spacing.xs },
  name: { fontSize: 20, lineHeight: 27 },
  label: { fontSize: 15, lineHeight: 21, marginTop: Spacing.xs },
  body: { fontSize: 16, lineHeight: 24 },
  small: { fontSize: 14, lineHeight: 21 },
});
