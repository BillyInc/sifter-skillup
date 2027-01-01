import React from "react";
import {
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { useLocalSearchParams, useRouter } from "expo-router";
import { SkillDiscoveryPanel } from "@/components/careerIntelligence/SkillDiscoveryPanel";
import { PageHero, useHeroInk } from "@/components/shell/PageHero";
import { useTheme, CompassFonts, FontSize, Spacing } from "@/theme";

type SkillsMatcherAdminType =
  | "secondary_school"
  | "tutorial_centre"
  | "jamb_cafe"
  | "university"
  | null;

function readParam(value: string | string[] | undefined): string | null {
  return Array.isArray(value) ? value[0] ?? null : value ?? null;
}

/**
 * The skills matcher has a narrower audience contract than the general
 * admission guidance surface. Secondary schools can choose SS1–SS3 and
 * tutorial/JAMB-café staff can choose JAMB. University admin uses the
 * general matcher view here, with no learner-stage selector.
 */
function resolveMatcherAdminType(value: string | null): SkillsMatcherAdminType {
  switch (value) {
    case "secondary_school":
    case "tutorial_centre":
    case "jamb_cafe":
      return value;
    case "university":
      return null;
    default:
      return null;
  }
}

export default function SkillsMatcherScreen({ studentView = false }: { studentView?: boolean } = {}) {
  const { colors } = useTheme();
  const ink = useHeroInk();
  const router = useRouter();
  const params = useLocalSearchParams<{ admin_type?: string | string[] }>();
  const requestedAdminType = studentView ? null : readParam(params.admin_type);
  const adminType = resolveMatcherAdminType(requestedAdminType);
  const universityAdminView = requestedAdminType === "university";

  return (
    <ScrollView
      style={[styles.screen, { backgroundColor: colors.surface.base }]}
      contentContainerStyle={styles.content}
      keyboardShouldPersistTaps="handled"
      showsVerticalScrollIndicator={false}
    >
      <PageHero>
        {studentView ? (
          <TouchableOpacity
            accessibilityRole="button"
            accessibilityLabel="Back to Explore"
            onPress={() => (router.canGoBack() ? router.back() : router.replace("/(tabs)/explore" as never))}
            style={styles.back}
          >
            <Text style={[styles.backText, { color: ink.link }]}>← Back to Explore</Text>
          </TouchableOpacity>
        ) : null}
        <Text accessibilityRole="header" style={[CompassFonts.displayBold, styles.title, { color: ink.title }]}>What can I do with my skills?</Text>
        <Text style={[styles.description, { color: ink.body }]}>Name something you can do and see the fields and jobs that use it. This shows connections, not a promise of a job or income.</Text>
        {universityAdminView ? (
          <View style={[styles.scopeNote, { backgroundColor: colors.surface.subtle, borderColor: colors.borderRole.subtle }]}>
            <Text style={[styles.scopeTitle, { color: colors.textRole.primary }]}>University admin view</Text>
            <Text style={[styles.scopeBody, { color: colors.textRole.secondary }]}>The skills matcher is for secondary-school and JAMB guidance. University admins do not have a learner-guidance matcher here.</Text>
          </View>
        ) : null}
      </PageHero>

      {!universityAdminView ? <SkillDiscoveryPanel adminType={adminType} /> : null}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
  },
  content: {
    width: "100%",
    maxWidth: 1088,
    alignSelf: "center",
    paddingHorizontal: Spacing.lg,
    paddingTop: Spacing.lg,
    paddingBottom: Spacing.huge,
    gap: Spacing.lg,
  },
  back: {
    alignSelf: "flex-start",
    minHeight: 44,
    justifyContent: "center",
  },
  backText: {
    fontSize: 16,
    fontWeight: "600",
  },
  title: {
    fontSize: FontSize.display,
    lineHeight: FontSize.display * 1.2,
  },
  description: {
    maxWidth: 760,
    fontSize: FontSize.md,
    lineHeight: 22,
  },
  scopeNote: {
    alignSelf: "flex-start",
    maxWidth: 620,
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.sm,
    gap: 2,
  },
  scopeTitle: {
    fontSize: FontSize.sm,
    fontWeight: "800",
  },
  scopeBody: {
    fontSize: FontSize.sm,
    lineHeight: 20,
  },
});
