/**
 * AffiliationScreen — the school-code page.
 *
 * Students self-report their institution by entering its school code. That code
 * powers AGGREGATE attribution only — k-anonymised, with no PII and no
 * individual visibility. No real code or count ships this phase:
 * getAffiliationStats() and getMyOrganization() both return `coming_soon`, so we
 * render a styled code placeholder ("available after verification") with a
 * disabled copy affordance and explicit aggregate-only framing — never a fake
 * code or number.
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
import type { AffiliationStats, Organization } from "../../types/institution";
import { AdminShell } from "./AdminShell";
import { ADMIN_NAV_LABELS } from "@/lib/adminNav";

const PRIVACY_POINTS = [
  {
    icon: "📊",
    title: "Aggregate attribution only",
    body: "The code links students to your institution for counting purposes — never for individual visibility.",
  },
  {
    icon: "🛡️",
    title: "K-anonymised",
    body: "Counts are suppressed below a minimum threshold, so no individual can be re-identified from an aggregate.",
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

  useEffect(() => {
    let active = true;
    Promise.all([
      adminData.getAffiliationStats(),
      adminData.getMyOrganization(),
    ]).then(([s, o]) => {
      if (!active) return;
      setStats(s);
      setOrg(o);
    });
    return () => {
      active = false;
    };
  }, []);

  // Only show a real code if the org read is actually populated; otherwise the
  // styled placeholder makes clear the code is not yet available.
  const code = stats.status === "real" ? stats.data?.schoolCode || org.data?.schoolCode || null : null;
  const count = stats.status === "real" ? stats.data?.affiliatedStudents : null;
  const belowThreshold = stats.status === "real" && Boolean(stats.data?.belowThreshold);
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
            self-report their affiliation — which powers aggregate, k-anonymised
            attribution for your dashboard. It never grants access to any
            individual student&apos;s data.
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
            Affiliated students (aggregate)
          </Text>
          <Text style={[styles.lede, { color: colors.textMuted }]}>
            {stats.status === "real"
              ? belowThreshold
                ? "The count is hidden until at least five affiliations are recorded, to protect student privacy."
                : `${count ?? 0} students have affiliated with this school.`
              : stats.meta?.notice ?? "Affiliation data is unavailable right now."}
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
