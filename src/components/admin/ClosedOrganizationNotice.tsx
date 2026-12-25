/**
 * Says why a rejected or suspended organisation cannot add students, and where
 * to go. For seats that could add them otherwise. The server applies the rule
 * (backend/services/organisation_status.py); this only explains it.
 */
import React from "react";
import { StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { useRouter } from "expo-router";
import { CompassFonts, FontSize, Radius, Spacing, useTheme } from "@/theme";
import { ADMIN_NAV_LABELS, adminNav, type Nav } from "@/lib/adminNav";
import type { OrgRole, VerificationStatus } from "../../types/institution";

export type ClosedStatus = Extract<
  VerificationStatus,
  "rejected" | "suspended"
>;

export const isClosedOrganization = (
  status?: VerificationStatus | null,
): status is ClosedStatus => status === "rejected" || status === "suspended";

/** The seats whose proof document the server accepts. */
export const PROOF_ROLES: readonly OrgRole[] = ["owner", "institution_admin", "admin"];

export function ClosedOrganizationNotice({
  status,
  role,
}: {
  status: ClosedStatus;
  role?: OrgRole | null;
}) {
  const { colors } = useTheme();
  const router = useRouter();
  const sendsProof =
    status === "rejected" && Boolean(role && PROOF_ROLES.includes(role));
  const next =
    status === "suspended"
      ? "Message the Sifter team to ask why and what to do next. Sending another document does not lift the suspension."
      : `${sendsProof ? "Send" : "Ask an owner or administrator to send"} another document in ${ADMIN_NAV_LABELS.verification}. That starts a new review, and students can be added while it runs. You can also message the Sifter team.`;
  const actions = [
    ...(sendsProof
      ? [
          {
            label: `Open ${ADMIN_NAV_LABELS.verification}`,
            onPress: () => adminNav.verify(router as Nav),
          },
        ]
      : []),
    {
      label: "Message the Sifter team",
      onPress: () => adminNav.feedback(router as Nav),
    },
  ];
  return (
    <View
      testID="closed-organization"
      style={[
        styles.box,
        { backgroundColor: colors.warningSoft, borderColor: colors.warning },
      ]}
    >
      <View accessibilityRole="alert" style={styles.copy}>
        <Text
          style={[styles.title, CompassFonts.bodyBold, { color: colors.text }]}
        >
          {status === "suspended"
            ? "Your organisation is suspended"
            : "Your organisation’s verification was not accepted"}
        </Text>
        <Text style={[styles.body, { color: colors.text }]}>
          You cannot add students or make new claim codes. {next}
        </Text>
        <Text style={[styles.body, { color: colors.text }]}>
          Students you have already added keep their accounts, and their unused
          claim cards still work until they expire.
        </Text>
      </View>
      <View style={styles.actions}>
        {actions.map((action) => (
          <TouchableOpacity
            key={action.label}
            accessibilityRole="button"
            onPress={action.onPress}
            style={[
              styles.button,
              { backgroundColor: colors.card, borderColor: colors.border },
            ]}
          >
            <Text
              style={[
                styles.buttonText,
                CompassFonts.bodyBold,
                { color: colors.text },
              ]}
            >
              {action.label}
            </Text>
          </TouchableOpacity>
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  box: {
    borderWidth: 1,
    borderRadius: Radius.lg,
    padding: Spacing.lg,
    gap: Spacing.md,
  },
  copy: { gap: Spacing.xs, maxWidth: 720 },
  title: { fontSize: FontSize.md },
  body: { fontSize: FontSize.sm, lineHeight: FontSize.sm * 1.5 },
  actions: { flexDirection: "row", flexWrap: "wrap", gap: Spacing.sm },
  button: {
    minHeight: 44,
    borderWidth: 1,
    borderRadius: Radius.md,
    paddingHorizontal: Spacing.lg,
    alignItems: "center",
    justifyContent: "center",
  },
  buttonText: { fontSize: FontSize.sm },
});
