/**
 * AffiliationScreen: the school code and how many students are linked.
 *
 * The code comes from /me/affiliation. The student total comes from
 * /me/student-intelligence, the same payload Home reads, so the two pages can
 * never disagree. It is a count only; no student is named here.
 */
import React, { useEffect, useState } from "react";
import { View, Text, StyleSheet, ScrollView, TouchableOpacity, Share } from "react-native";
import * as Clipboard from "expo-clipboard";
import * as ExpoLinking from "expo-linking";
import {
  useTheme,
  Spacing,
  Radius,
  FontSize,
  CompassFonts,
  Shadow,
  webContainer,
} from "@/theme";
import { adminData } from "@/lib/adminData";
import type { DataState } from "../../types/career";
import type { AffiliationStats, Organization, StudentIntelligenceSummary } from "../../types/institution";
import { AdminShell } from "./AdminShell";
import { ADMIN_NAV_LABELS } from "@/lib/adminNav";

const PRIVACY_POINTS = [
  {
    icon: "📊",
    title: "Aggregate attribution only",
    body: "The code links students to your institution so they can be counted. It does not show you who they are.",
  },
  {
    icon: "🛡️",
    title: "Exact totals",
    body: "The number of students is exact, even when it is small. It is the same number shown on Home.",
  },
  {
    icon: "🙅",
    title: "No PII",
    body: "Self-reported affiliation carries no names or contact details into your dashboard.",
  },
];

export function AffiliationScreen() {
  const { colors } = useTheme();
  const [stats, setStats] = useState<DataState<AffiliationStats>>({
    status: "pending",
    data: null,
  });
  const [org, setOrg] = useState<DataState<Organization>>({
    status: "pending",
    data: null,
  });

  const [students, setStudents] = useState<DataState<StudentIntelligenceSummary>>({
    status: "pending",
    data: null,
  });

  useEffect(() => {
    let active = true;
    Promise.all([
      adminData.getAffiliationStats(),
      adminData.getMyOrganization(),
      adminData.getStudentIntelligenceSummary(),
    ]).then(([s, o, linked]) => {
      if (!active) return;
      setStats(s);
      setOrg(o);
      setStudents(linked);
    });
    return () => {
      active = false;
    };
  }, []);

  // Only show a real code if the org read is actually populated; otherwise the
  // styled placeholder makes clear the code is not yet available.
  const code = stats.status === "real" ? stats.data?.schoolCode || org.data?.schoolCode || null : null;
  const linked = students.status === "real" ? students.data : null;
  const [notice, setNotice] = useState<string | null>(null);

  const copyCode = async () => {
    if (!code) return;
    await Clipboard.setStringAsync(code);
    setNotice("School code copied.");
  };

  const shareCode = async () => {
    if (!code) return;
    try {
      const referralLink = `${ExpoLinking.createURL("/signup")}?school_code=${encodeURIComponent(code)}`;
      await Share.share({
        title: `${org.data?.name ?? "School"} referral code`,
        message: `Join ${org.data?.name ?? "our school"} on Sifter LevelUp with school code: ${code}\n\nOpen the signup link: ${referralLink}`,
      });
    } catch {
      setNotice("The share sheet could not be opened. Copy the code instead.");
    }
  };

  return (
    <AdminShell title={ADMIN_NAV_LABELS.referrals} eyebrow="School code and referrals">
      <ScrollView
        style={{ flex: 1, backgroundColor: colors.bg }}
        contentContainerStyle={[styles.scroll, webContainer as object]}
        showsVerticalScrollIndicator={false}
      >
        {/* Explainer */}
        <View style={styles.section}>
          <Text style={[styles.sectionTitle, CompassFonts.displayBold, { color: colors.text }]}>
            Your institution&apos;s school code
          </Text>
          <Text style={[styles.lede, { color: colors.textMuted }]}>
            Share this code with your students. When they enter it, they
            are counted in your totals. It never grants access to any individual
            student&apos;s data.
          </Text>
        </View>

        {/* Code card */}
        <View
          style={[
            styles.codeCard,
            { backgroundColor: colors.card, borderColor: colors.border },
            Shadow.xs,
          ]}
        >
          <Text style={[styles.codeLabel, CompassFonts.bodyBold, { color: colors.textMuted }]}>
            SCHOOL CODE
          </Text>
          {code ? (
            <Text style={[styles.codeValue, CompassFonts.displayBold, { color: colors.text }]}>
              {code}
            </Text>
          ) : (
            <Text
              style={[
                styles.codePlaceholder,
                CompassFonts.displayBold,
                {
                  color: colors.textMuted,
                  backgroundColor: colors.bgSecondary,
                  borderColor: colors.border,
                },
              ]}
            >
              • • • • • •
            </Text>
          )}
          <View
            style={[
              styles.actions,
              { backgroundColor: colors.bgSecondary, borderColor: colors.border },
            ]}
          >
            <TouchableOpacity disabled={!code} onPress={() => void copyCode()} style={[styles.actionBtn, { borderColor: colors.border, opacity: code ? 1 : 0.55 }]}>
              <Text style={[styles.copyBtnText, CompassFonts.bodyBold, { color: colors.text }]}>Copy code</Text>
            </TouchableOpacity>
            <TouchableOpacity disabled={!code} onPress={() => void shareCode()} style={[styles.actionBtn, { borderColor: colors.border, opacity: code ? 1 : 0.55 }]}>
              <Text style={[styles.copyBtnText, CompassFonts.bodyBold, { color: colors.text }]}>Share code</Text>
            </TouchableOpacity>
          </View>
          {notice ? <Text style={[styles.codeNote, { color: colors.accentRole.success }]}>{notice}</Text> : null}
          <Text style={[styles.codeNote, { color: colors.textMuted }]}>
            The readable school prefix is paired with a record suffix so schools
            with the same name or initials do not share a code.
          </Text>
        </View>

        {/* Aggregate count */}
        <View style={styles.section}>
          <Text style={[styles.sectionTitle, CompassFonts.displayBold, { color: colors.text }]}>
            Students linked to you
          </Text>
          <Text style={[styles.lede, { color: colors.textMuted }]}>
            {students.status === "pending"
              ? "Counting your students."
              : linked
                ? linked.totalAffiliated === 0
                  ? "No students are linked yet."
                  : `${linked.totalAffiliated} ${linked.totalAffiliated === 1 ? "student" : "students"}: ${linked.selfSignedUp} signed up themselves, ${linked.provisionedByYou} added by your organisation.`
                : "We could not load the count right now. Open this page again to retry."}
          </Text>
        </View>

        {/* No earnings contract exists yet (see report): honest empty state only. */}
        <View style={styles.section} accessibilityRole="summary">
          <Text style={[styles.sectionTitle, CompassFonts.displayBold, { color: colors.text }]}>
            Money earned from referrals
          </Text>
          <Text style={[styles.lede, { color: colors.textMuted }]}>
            Earnings are not available yet. Referral earnings are not recorded
            for institutions today, so no amount is shown rather than an estimate.
          </Text>
        </View>

        {/* Privacy framing */}
        <View style={styles.section}>
          <Text style={[styles.sectionTitle, CompassFonts.displayBold, { color: colors.text }]}>
            How affiliation respects privacy
          </Text>
          <View style={styles.cards}>
            {PRIVACY_POINTS.map((p) => (
              <View
                key={p.title}
                style={[
                  styles.card,
                  { backgroundColor: colors.card, borderColor: colors.border },
                ]}
              >
                <Text style={styles.cardIcon}>{p.icon}</Text>
                <Text style={[styles.cardTitle, CompassFonts.bodyBold, { color: colors.text }]}>
                  {p.title}
                </Text>
                <Text style={[styles.cardBody, { color: colors.textMuted }]}>
                  {p.body}
                </Text>
              </View>
            ))}
          </View>
        </View>
      </ScrollView>
    </AdminShell>
  );
}

export default AffiliationScreen;

const styles = StyleSheet.create({
  scroll: {
    paddingVertical: Spacing.lg,
    paddingHorizontal: Spacing.lg,
    gap: Spacing.xl,
    flexGrow: 1,
  },
  section: { gap: Spacing.md },
  sectionTitle: { fontSize: FontSize.lg },
  lede: {
    fontSize: FontSize.sm,
    lineHeight: FontSize.sm * 1.5,
    marginTop: -Spacing.xs,
  },
  codeCard: {
    borderWidth: 1,
    borderRadius: Radius.xl,
    padding: Spacing.xxl,
    alignItems: "center",
    gap: Spacing.md,
  },
  codeLabel: {
    fontSize: FontSize.xs,
    letterSpacing: 1.2,
  },
  codeValue: {
    fontSize: FontSize.hero,
    letterSpacing: 4,
  },
  codePlaceholder: {
    fontSize: FontSize.display,
    letterSpacing: 8,
    borderWidth: 1,
    borderRadius: Radius.lg,
    paddingHorizontal: Spacing.xxl,
    paddingVertical: Spacing.md,
    overflow: "hidden",
  },
  copyBtnDisabled: {
    borderWidth: 1,
    borderRadius: Radius.full,
    paddingHorizontal: Spacing.xl,
    paddingVertical: Spacing.sm,
    opacity: 0.7,
  },
  actions: { flexDirection: "row", flexWrap: "wrap", justifyContent: "center", gap: Spacing.sm },
  actionBtn: {
    borderWidth: 1,
    borderRadius: Radius.full,
    paddingHorizontal: Spacing.lg,
    paddingVertical: Spacing.sm,
  },
  copyBtnText: { fontSize: FontSize.sm },
  codeNote: {
    fontSize: FontSize.xs,
    lineHeight: FontSize.xs * 1.6,
    textAlign: "center",
    maxWidth: 420,
  },
  cards: { flexDirection: "row", flexWrap: "wrap", gap: Spacing.sm },
  card: {
    flex: 1,
    minWidth: 220,
    borderWidth: 1,
    borderRadius: Radius.lg,
    padding: Spacing.lg,
    gap: Spacing.xs,
  },
  cardIcon: { fontSize: 22 },
  cardTitle: { fontSize: FontSize.md },
  cardBody: { fontSize: FontSize.sm, lineHeight: FontSize.sm * 1.5 },
});
