import React, { useEffect, useState } from "react";
import { Modal, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { a11yState, SpacePressable } from "@/components/onboarding/a11y";
import { useTheme, Brand, CompassFonts, FontSize, Radius, Spacing } from "../theme";
import { useAuth } from "@/hooks/useAuth";
import { useSignOutWarning } from "@/hooks/useSignOutWarning";
import { API } from "../lib/api";
import { isCurrentLegalAcceptance, PRIVACY_VERSION, TERMS_VERSION } from "../lib/legal";
import { SifterButton } from "./ui";
import TermsScreen from "../screens/TermsScreen";
import PrivacyScreen from "../screens/PrivacyScreen";

/** Blocks authenticated non-guest accounts until a changed legal version is reviewed. */
export default function LegalAcceptanceGate() {
  const { colors } = useTheme();
  const { user, refreshUser, signOut } = useAuth();
  const [visible, setVisible] = useState(false);
  const [checked, setChecked] = useState(false);
  const [analytics, setAnalytics] = useState(false);
  const [termsRead, setTermsRead] = useState(false);
  const [privacyRead, setPrivacyRead] = useState(false);
  const [busy, setBusy] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [asked, setAsked] = useState(false);
  const { warning, mayLeave } = useSignOutWarning(visible && asked);
  const [page, setPage] = useState<"terms" | "privacy" | null>(null);

  useEffect(() => {
    setAsked(false);
    const shouldCheck = Boolean(user?.id && user.auth_provider !== "guest");
    if (!shouldCheck) {
      setVisible(false);
      setTermsRead(false);
      setPrivacyRead(false);
      return;
    }
    setTermsRead(false);
    setPrivacyRead(false);
    setAnalytics(isCurrentLegalAcceptance(user?.settings?.legalAcceptance)
      && user?.settings?.legalAcceptance?.analyticsConsent === true);
    setVisible(!isCurrentLegalAcceptance(user?.settings?.legalAcceptance));
  }, [user?.auth_provider, user?.id, user?.settings]);

  const accept = async () => {
    if (!checked || busy) return;
    setBusy(true);
    setError(null);
    try {
      await API.recordLegalAcceptance({
        termsVersion: TERMS_VERSION,
        privacyVersion: PRIVACY_VERSION,
        analyticsConsent: analytics,
      });
      // Close the blocking layer as soon as the server confirms the write.
      // Refreshing the profile is still useful, but must not leave the user
      // staring at a modal while a secondary profile request is in flight.
      setVisible(false);
      await refreshUser();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not save your legal acceptance. Please try again.");
    } finally {
      setBusy(false);
    }
  };

  // Escape or the device's Back button closes the layer without asking to sign
  // out, so that keeps unsent work; the button below says "Sign out".
  const leave = async (options?: { preserveLocalUserState: boolean }) => {
    if (leaving) return;
    setLeaving(true);
    setError(null);
    try {
      if (!options?.preserveLocalUserState) {
        setAsked(true);
        if (!(await mayLeave())) return;
      }
      // This is the only safe dismissal: the account remains protected, but
      // the user can always return to sign-in instead of being trapped behind
      // a non-dismissible modal.
      await signOut(options);
      setVisible(false);
    } finally {
      setLeaving(false);
    }
  };

  if (!visible) return null;

  const documentsRead = termsRead && privacyRead;
  const openOrAcceptAgreement = () => {
    if (!termsRead) {
      setPage("terms");
      return;
    }
    if (!privacyRead) {
      setPage("privacy");
      return;
    }
    setChecked((value) => !value);
  };

  return (
    <>
      <Modal visible transparent animationType="fade" onRequestClose={() => void leave({ preserveLocalUserState: true })}>
        <View style={styles.backdrop}>
          <View style={[styles.card, { backgroundColor: colors.surface.raised, borderColor: colors.borderRole.subtle }]}>
            <ScrollView contentContainerStyle={styles.body}>
            <Text style={[styles.eyebrow, { color: colors.accentRole.action }, CompassFonts.bodyBold]}>UPDATED LEGAL TERMS</Text>
            <Text style={[styles.title, { color: colors.textRole.primary }, CompassFonts.displayBold]}>Review before continuing</Text>
            <Text style={[styles.copy, { color: colors.textRole.secondary }, CompassFonts.body]}>
              Our Terms and Privacy Policy have changed. Review the current versions before using account features. Optional analytics remains off unless you choose it.
            </Text>
            <View style={styles.links}>
              <Pressable onPress={() => setPage("terms")}><Text style={[styles.link, { color: colors.accentRole.action }]}>{termsRead ? "✓ Terms read" : "Read Terms"}</Text></Pressable>
              <Pressable onPress={() => setPage("privacy")}><Text style={[styles.link, { color: colors.accentRole.action }]}>{privacyRead ? "✓ Privacy Policy read" : "Read Privacy Policy"}</Text></Pressable>
            </View>
            <Text style={[styles.readHint, { color: colors.textRole.muted }, CompassFonts.body]}>
              {checked
                ? "Required terms accepted. Analytics is optional."
                : documentsRead
                  ? "Both documents read. Tap the agreement line to accept."
                  : "Tap the agreement line to read the Terms and Privacy Policy."}
            </Text>
            <SpacePressable onPress={openOrAcceptAgreement} style={[styles.checkRow, { opacity: documentsRead ? 1 : 0.75 }]} accessibilityRole="checkbox" {...a11yState({ checked })}>
              <View style={[styles.checkbox, { borderColor: checked ? colors.accentRole.action : colors.borderRole.subtle, backgroundColor: checked ? colors.accentRole.action : "transparent" }]}>
                {checked ? <Text style={styles.tick}>✓</Text> : null}
              </View>
              <Text style={[styles.copy, { color: colors.textRole.secondary }, CompassFonts.body]}>I have read and agree to the current Terms and Privacy Policy.</Text>
            </SpacePressable>
            {checked ? (
              <View style={{ gap: Spacing.xs }}>
              <SpacePressable onPress={() => setAnalytics((value) => !value)} style={styles.checkRow} accessibilityRole="checkbox" {...a11yState({ checked: analytics })}>
              <View style={[styles.checkbox, { borderColor: analytics ? colors.accentRole.action : colors.borderRole.subtle, backgroundColor: analytics ? colors.accentRole.action : "transparent" }]}>
                {analytics ? <Text style={styles.tick}>✓</Text> : null}
                </View>
                <Text style={[styles.copy, { color: colors.textRole.secondary }, CompassFonts.body]}>Allow optional aggregate learning-interest analytics.</Text>
              </SpacePressable>
              <Text style={[styles.analyticsHint, { color: colors.textRole.muted }, CompassFonts.body]}>We count the programmes, domains, areas, roles, methods, tools and other choices you explicitly add or remove, and keep a private current-choice snapshot while your consent is valid. An account link helps count unique learners and honour withdrawal or deletion; authorised dashboards show aggregate counts, not names or individual histories. Small-group counts may still make a choice inferable. Your saved plan works even if you decline.</Text>
              </View>
            ) : null}
            {error ? <Text style={[styles.copy, { color: colors.accentRole.danger }, CompassFonts.body]}>{error}</Text> : null}
            <SifterButton label={busy ? "Saving..." : "Accept and continue"} onPress={accept} disabled={!checked || !documentsRead || busy || leaving} loading={busy} variant="track" color={Brand.primary} size="lg" fullWidth />
            {warning ? <Text testID="sign-out-warning" accessibilityRole="alert" style={[styles.copy, { color: colors.accentRole.danger }, CompassFonts.body]}>{warning}</Text> : null}
            <Pressable
              onPress={() => void leave()}
              // Signing out must remain available even if the acceptance
              // request is stalled or the backend is unavailable.
              disabled={leaving}
              accessibilityRole="button"
              style={[styles.exitButton, { borderColor: colors.borderRole.subtle, opacity: leaving ? 0.55 : 1 }]}
            >
              <Text style={[styles.exitText, { color: colors.textRole.secondary }, CompassFonts.bodyBold]}>
                {leaving ? "Returning to sign in..." : "Sign out and return to sign in"}
              </Text>
            </Pressable>
            </ScrollView>
          </View>
        </View>
      </Modal>
      <Modal visible={page !== null} animationType="slide" onRequestClose={() => {}}>
        {page === "terms" ? (
          <TermsScreen
            requireExplicitConfirmation
            confirmLabel="I have read the Terms & Conditions"
            onClose={() => setPage(null)}
            onReadToEnd={() => {
              setTermsRead(true);
              setPage("privacy");
            }}
          />
        ) : (
          <PrivacyScreen
            requireExplicitConfirmation
            confirmLabel="I have read the Privacy Policy"
            onClose={() => setPage(null)}
            onReadToEnd={() => {
              setPrivacyRead(true);
              setPage(null);
            }}
          />
        )}
      </Modal>
    </>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: "rgba(0,0,0,0.55)", alignItems: "center", justifyContent: "center", padding: Spacing.lg },
  card: { width: "100%", maxWidth: 520, maxHeight: "88%", borderWidth: 1, borderRadius: Radius.xl, overflow: "hidden" },
  body: { padding: Spacing.xl, gap: Spacing.md },
  eyebrow: { fontSize: FontSize.xs, letterSpacing: 1 },
  title: { fontSize: FontSize.xl },
  copy: { fontSize: FontSize.sm, lineHeight: 20, flex: 1 },
  links: { flexDirection: "row", gap: Spacing.lg, flexWrap: "wrap" },
  link: { fontSize: FontSize.sm, fontWeight: "800", textDecorationLine: "underline" },
  readHint: { fontSize: FontSize.xs, lineHeight: 19 },
  analyticsHint: { fontSize: FontSize.xs, lineHeight: 19, marginLeft: 34 },
  checkRow: { flexDirection: "row", alignItems: "flex-start", gap: Spacing.sm },
  checkbox: { width: 22, height: 22, borderRadius: Radius.sm, borderWidth: 2, alignItems: "center", justifyContent: "center" },
  tick: { color: "#fff", fontWeight: "900" },
  exitButton: { minHeight: 48, borderWidth: 1, borderRadius: Radius.md, alignItems: "center", justifyContent: "center", paddingHorizontal: Spacing.md },
  exitText: { fontSize: FontSize.sm },
});
