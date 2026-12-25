/**
 * Why this account cannot set up another organisation yet, and what to do.
 * The server applies the rule and writes the reason
 * (backend/services/organisation_status.py); this only shows it.
 */
import React, { useCallback, useEffect, useRef, useState } from "react";
import { Linking, StyleSheet, Text, View } from "react-native";
import { useRouter } from "expo-router";
import { FontSize, Radius, Spacing, useTheme } from "@/theme";
import { SifterButton } from "@/components/ui";
import { adminData, type RegistrationAnswer } from "@/lib/adminData";
import { checkedWriteHeaders } from "@/lib/onboardingDraft";
import { ADMIN_NAV_LABELS, adminNav, type Nav } from "@/lib/adminNav";

export type RegistrationHold = { reason: string; canSendDocument: boolean };

/** The hold on this account, or null. An unread answer keeps the last one; the server decides either way. */
export function useRegistrationHold(userId?: string): {
  hold: RegistrationHold | null;
  readAgain: () => Promise<void>;
} {
  const [read, setRead] = useState<{ userId: string; answer: RegistrationAnswer } | null>(null);
  const latest = useRef(0);
  const readAgain = useCallback(async () => {
    const asked = ++latest.current;
    if (!userId) return;
    // Asked with this form's own session, so another account's answer never shows here.
    const answer = await checkedWriteHeaders(userId).then(adminData.getMyRegistration).catch(() => null);
    if (answer && asked === latest.current) setRead({ userId, answer });
  }, [userId]);
  useEffect(() => {
    void readAgain();
    return () => {
      latest.current += 1;
    };
  }, [readAgain]);
  const answer = read && read.userId === userId ? read.answer : null;
  return {
    hold: answer?.reason ? { reason: answer.reason, canSendDocument: answer.canSendDocument } : null,
    readAgain,
  };
}

export function RegistrationHoldNotice({ hold, opensAdminPages, email, onCheckAgain, titleRef }: {
  hold: RegistrationHold;
  /** Verification and Feedback open only for an account that finished setting up an organisation. */
  opensAdminPages: boolean;
  /** The Sifter team's address, for an account those pages do not open for. */
  email: string;
  onCheckAgain: () => Promise<void>;
  /** Lets the form move focus here when it answers a press. */
  titleRef?: React.Ref<Text>;
}) {
  const { colors } = useTheme();
  const router = useRouter();
  // The sign-in pages send a signed-in admin who leaves them to Home while they
  // stay open underneath, so the admin page takes this one's place. The form is
  // kept as a draft and opens again where it was.
  const inPlace: Nav = { push: router.replace, replace: router.replace, back: router.back };
  const [checking, setChecking] = useState(false);
  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);
  const checkAgain = async () => {
    if (checking) return;
    setChecking(true);
    try {
      await onCheckAgain();
    } finally {
      if (mounted.current) setChecking(false);
    }
  };
  return (
    <View testID="registration-hold" style={[styles.box, { backgroundColor: colors.warningSoft, borderColor: colors.warning }]}>
      <View accessibilityRole="alert" style={styles.copy}>
        <Text ref={titleRef} {...({ focusable: true, tabIndex: -1 } as object)} style={[styles.title, { color: colors.text }]}>You cannot set up another organisation yet</Text>
        <Text style={[styles.body, { color: colors.text }]}>{hold.reason}</Text>
      </View>
      {hold.canSendDocument && opensAdminPages ? (
        <SifterButton label={`Open ${ADMIN_NAV_LABELS.verification}`} onPress={() => adminNav.verify(inPlace)} variant="secondary" fullWidth />
      ) : null}
      <SifterButton
        label={opensAdminPages ? "Message the Sifter team" : `Email ${email}`}
        onPress={() => (opensAdminPages ? adminNav.feedback(inPlace) : void Linking.openURL(`mailto:${email}`).catch(() => {}))}
        variant="secondary"
        fullWidth
      />
      <SifterButton label="Check again" onPress={() => void checkAgain()} loading={checking} variant="secondary" fullWidth />
    </View>
  );
}

const styles = StyleSheet.create({
  box: { borderWidth: 1, borderRadius: Radius.lg, padding: Spacing.lg, gap: Spacing.md },
  copy: { gap: Spacing.xs, maxWidth: 720 },
  title: { fontSize: FontSize.md, fontWeight: "700" },
  body: { fontSize: FontSize.sm, lineHeight: FontSize.sm * 1.5 },
});
