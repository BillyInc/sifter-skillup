/**
 * Signup route.
 *
 * Wraps the existing SignUpScreen with a one-time legal gate (Phase 13):
 *  - a REQUIRED Terms & Conditions + Privacy Policy checkbox the user must tick
 *    before the account-creation form is reachable, and
 *  - an OPTIONAL analytics/privacy consent toggle (defaults off) whose choice is
 *    persisted so analytics can be gated on explicit consent.
 *
 * The pre-account acceptance is stored locally until signup records it against
 * the new account; later legal-version changes are enforced account-side.
 */
import React, { useCallback, useState } from "react";
import {
  View,
  Text,
  StyleSheet,
  ActivityIndicator,
  Modal,
  TouchableOpacity,
} from "react-native";
import { a11yState, SpacePressable } from "@/components/onboarding/a11y";
import SignUpScreen from "../../src/screens/SignUpScreen";
import {
  useTheme,
  Brand,
  CompassFonts,
} from "../../src/theme";
import { SifterButton } from "../../src/components/ui";
import { AuthHeading, AuthScaffold } from "../../src/screens/auth/authShared";
import TermsScreen from "../../src/screens/TermsScreen";
import PrivacyScreen from "../../src/screens/PrivacyScreen";
import {
  clearLegalAcceptance,
  saveLegalAcceptance,
  TERMS_VERSION,
  PRIVACY_VERSION,
} from "../../src/lib/legal";
import { useFocusEffect } from "@react-navigation/native";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useAuth } from "@/hooks/useAuth";
import { guestNote } from "@/lib/authMessages";
import { guestSaveName } from "@/lib/guestSave";
import { CLAIM_LEGAL_NOTE, normaliseClaimCode, withClaimCode } from "@/lib/claimLink";

// Storage keys — analytics stays opt-IN and is read by the analytics layer.
// Acceptance is stored as versioned JSON and on the authenticated account.
export const TERMS_ACCEPTED_KEY = "@sifter_legal_acceptance_v2";

function CheckRow({
  checked,
  onToggle,
  disabled = false,
  children,
}: {
  checked: boolean;
  onToggle: () => void;
  disabled?: boolean;
  children: React.ReactNode;
}) {
  const { colors } = useTheme();
  return (
    <SpacePressable
      onPress={onToggle}
      disabled={disabled}
      style={styles.checkRow}
      accessibilityRole="checkbox"
      {...a11yState({ checked, disabled })}
    >
      <View
        style={[
          styles.box,
          {
            borderColor: checked ? colors.accentRole.action : colors.borderRole.control,
            backgroundColor: checked ? colors.accentRole.action : "transparent",
          },
        ]}
      >
        {checked ? <Text style={styles.tick}>✓</Text> : null}
      </View>
      <Text style={[styles.checkLabel, { color: colors.textSoft, opacity: disabled ? 0.55 : 1 }]}>
        {children}
      </Text>
    </SpacePressable>
  );
}

export default function SignUpPage() {
  const router = useRouter();
  const { colors } = useTheme();
  const claimCode = normaliseClaimCode(useLocalSearchParams<{ claim?: string | string[] }>().claim);
  const isGuest = useAuth().user?.auth_provider === "guest";
  const [loading, setLoading] = useState(true);
  const [accepted, setAccepted] = useState(false);
  const [terms, setTerms] = useState(false);
  const [analytics, setAnalytics] = useState(false);
  const [termsRead, setTermsRead] = useState(false);
  const [privacyRead, setPrivacyRead] = useState(false);
  const [legalPage, setLegalPage] = useState<"terms" | "privacy" | null>(null);

  useFocusEffect(
    useCallback(() => {
      // A pre-account acceptance belongs only to the current signup attempt.
      // Never let a prior user, browser session, refresh or abandoned attempt
      // bypass this gate for a new account.
      setAccepted(false);
      setTerms(false);
      setAnalytics(false);
      setTermsRead(false);
      setPrivacyRead(false);
      setLegalPage(null);
      setLoading(true);
      let active = true;
      void clearLegalAcceptance().finally(() => {
        if (active) setLoading(false);
      });

      return () => {
        active = false;
        // Consent not yet attached to an account must not survive leaving
        // signup and become implicit acceptance for another person.
        void clearLegalAcceptance();
      };
    }, []),
  );

  const onContinue = async () => {
    if (!terms || !termsRead || !privacyRead) return;
    await saveLegalAcceptance(analytics).catch(() => {});
    setAccepted(true);
  };

  const openOrAcceptAgreement = () => {
    if (!termsRead) {
      setLegalPage("terms");
      return;
    }
    if (!privacyRead) {
      setLegalPage("privacy");
      return;
    }
    setTerms((value) => !value);
  };

  if (loading) {
    return (
      <View style={[styles.center, { backgroundColor: colors.bg }]}>
        <ActivityIndicator color={colors.accentRole.action} />
      </View>

    );
  }

  // Already accepted (or just accepted) → the real signup form.
  if (accepted) return <SignUpScreen />;

  const openRow = (kind: "terms" | "privacy", title: string, read: boolean) => (
    <TouchableOpacity
      accessibilityRole="button"
      accessibilityLabel={read ? `${title}, read. Open again` : `Read ${title}`}
      onPress={() => setLegalPage(kind)}
      style={styles.docRow}
    >
      <Text style={[styles.docTitle, { color: colors.textRole.primary }, CompassFonts.bodyMedium]}>{title}</Text>
      <Text style={[styles.docState, { color: read ? colors.accentRole.success : colors.accentRole.action }, CompassFonts.bodyBold]}>
        {read ? "✓ Read" : "Read"}
      </Text>
    </TouchableOpacity>
  );

  return (
    <AuthScaffold>
      <AuthHeading
        title="Before you begin"
        body="Read these two documents first. Then you can create your account."
        onBack={() => router.replace(withClaimCode("/", claimCode) as any)}
        backLabel={isGuest ? "Back to Explore" : "Back"}
      />
      {isGuest ? <Text style={[styles.lede, { color: colors.textMuted }]}>{guestNote("sign-up", guestSaveName())}</Text> : null}
      {claimCode ? (
        <>
          <Text style={[styles.lede, { color: colors.textMuted }]}>{CLAIM_LEGAL_NOTE}</Text>
          <TouchableOpacity
            accessibilityRole="link"
            onPress={() => router.replace(withClaimCode("/(auth)/sign-in", claimCode) as any)}
            style={styles.signIn}
          >
            <Text style={[styles.backText, { color: colors.accentRole.action }]}>Already have an account? Sign in</Text>
          </TouchableOpacity>
        </>
      ) : null}

      <View style={[styles.docs, { borderColor: colors.borderRole.subtle }]}>
        {openRow("terms", "Terms & Conditions", termsRead)}
        <View style={[styles.divider, { backgroundColor: colors.borderRole.subtle }]} />
        {openRow("privacy", "Privacy Policy", privacyRead)}
      </View>

      <View style={styles.checks}>
        <CheckRow checked={terms} onToggle={openOrAcceptAgreement}>
          I agree to the Terms & Conditions and Privacy Policy.
        </CheckRow>
        {terms ? (
          <CheckRow checked={analytics} onToggle={() => setAnalytics((v) => !v)}>
            Optional: share anonymous usage analytics, so we can see which screens help and where people get stuck. You can change this any time in Settings.
          </CheckRow>
        ) : null}
      </View>

      <SifterButton
        label="Continue"
        onPress={onContinue}
        variant="track"
        color={Brand.primary}
        size="lg"
        fullWidth
        disabled={!terms || !termsRead || !privacyRead}
      />

      <Text style={[styles.fine, { color: colors.textRole.muted }, CompassFonts.body]}>
        Terms {TERMS_VERSION} · Privacy {PRIVACY_VERSION}
      </Text>
      <Modal visible={legalPage !== null} animationType="slide" onRequestClose={() => setLegalPage(null)}>
        {legalPage === "terms" ? (
          <TermsScreen
            requireExplicitConfirmation
            confirmLabel="I have read the Terms & Conditions"
            onClose={() => setLegalPage(null)}
            onReadToEnd={() => {
              setTermsRead(true);
              setLegalPage("privacy");
            }}
          />
        ) : (
          <PrivacyScreen
            requireExplicitConfirmation
            confirmLabel="I have read the Privacy Policy"
            onClose={() => setLegalPage(null)}
            onReadToEnd={() => {
              setPrivacyRead(true);
              setLegalPage(null);
            }}
          />
        )}
      </Modal>
    </AuthScaffold>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, alignItems: "center", justifyContent: "center" },
  signIn: { alignSelf: "flex-start", minHeight: 44, justifyContent: "center" },
  backText: { fontSize: 15, fontWeight: "700" },
  lede: { fontSize: 15, lineHeight: 22 },
  docs: { borderTopWidth: 1, borderBottomWidth: 1 },
  docRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", minHeight: 56, gap: 12 },
  docTitle: { flex: 1, fontSize: 16, lineHeight: 22 },
  docState: { fontSize: 15 },
  divider: { height: 1, width: "100%" },
  checks: { gap: 4 },
  checkRow: { flexDirection: "row", alignItems: "flex-start", gap: 12, minHeight: 44, paddingVertical: 10 },
  box: { width: 22, height: 22, borderRadius: 6, borderWidth: 2, alignItems: "center", justifyContent: "center" },
  tick: { color: "#FFFFFF", fontSize: 13, lineHeight: 16, fontWeight: "900" },
  checkLabel: { flex: 1, fontSize: 15, lineHeight: 22 },
  fine: { fontSize: 13, lineHeight: 18, textAlign: "center" },
});
