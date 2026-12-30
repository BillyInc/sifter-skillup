/**
 * DeleteAccountSection - the one place an admin can delete their account.
 *
 * It sits on Profile + team, in its own "Your account" block, rather than next
 * to Sign out in the persistent sidebar where one mis-tap could start it. The
 * action is the same one the shell used to offer: useAuth().deleteAccount, then
 * clear the device-local resume entry and return to sign-in. A confirmation
 * dialog states the consequence (the 24-hour recovery cooldown) first.
 *
 * There is no re-authentication step: the API has no such contract, so none is
 * claimed here.
 */
import React, { useRef, useState } from "react";
import { Modal, StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { useRouter } from "expo-router";
import { CompassFonts, FontSize, Radius, Spacing, useTheme } from "@/theme";
import { useAuth } from "@/hooks/useAuth";
import { clearAdminResume } from "@/lib/adminResume";
import { AccountActionError } from "@/components/account/AccountActionError";
import { deleteAccountFailureMessage, isSessionExpiredError } from "@/lib/accountDeletion";

export function DeleteAccountSection() {
  const { colors } = useTheme();
  const router = useRouter();
  const { user, deleteAccount, clearDeleteAttempt } = useAuth();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // A ref, so a second tap before React re-renders the disabled button is ignored too.
  const inFlight = useRef(false);

  const close = () => {
    setOpen(false);
    setError(null);
    clearDeleteAttempt();
  };

  const confirmDelete = async () => {
    if (inFlight.current) return;
    inFlight.current = true;
    setBusy(true);
    setError(null);
    let signedOut = false;
    try {
      await deleteAccount();
      signedOut = true;
    } catch (failure) {
      // A 401 means the session is already gone (deleteAccount ended it): go
      // to sign-in. Any other failure left the account and the session as
      // they were, so stay signed in with the dialog open and offer a retry.
      if (isSessionExpiredError(failure)) signedOut = true;
      else setError(deleteAccountFailureMessage(failure));
    }
    try {
      if (signedOut) {
        await clearAdminResume(user?.id);
        router.replace("/(auth)/sign-in" as never);
        close();
      }
    } finally {
      setBusy(false);
      inFlight.current = false;
    }
  };

  return (
    <View
      testID="delete-account-section"
      style={[styles.panel, { backgroundColor: colors.surface.raised, borderColor: colors.borderRole.subtle }]}
    >
      <Text accessibilityRole="header" style={[styles.heading, CompassFonts.bodySemibold, { color: colors.textRole.primary }]}>
        Your account
      </Text>
      <Text style={[styles.body, { color: colors.textRole.secondary }]}>
        Deleting your account starts a 24-hour recovery cooldown straight away.
      </Text>
      <TouchableOpacity
        accessibilityRole="button"
        onPress={() => { setError(null); clearDeleteAttempt(); setOpen(true); }}
        style={[styles.trigger, { borderColor: colors.accentRole.danger }]}
      >
        <Text style={[styles.triggerText, CompassFonts.bodySemibold, { color: colors.accentRole.danger }]}>Delete account</Text>
      </TouchableOpacity>

      <Modal visible={open} transparent animationType="fade" onRequestClose={() => { if (!busy) close(); }}>
        <View style={styles.overlay}>
          <View
            accessibilityViewIsModal
            style={[styles.card, { backgroundColor: colors.surface.raised, borderColor: colors.borderRole.subtle }]}
          >
            <Text accessibilityRole="header" style={[styles.modalTitle, CompassFonts.displayBold, { color: colors.textRole.primary }]}>
              Delete this account?
            </Text>
            <Text style={[styles.body, { color: colors.textRole.secondary }]}>
              Your account will be marked for deletion. A 24-hour recovery cooldown starts immediately, so another
              account cannot be created from this device until it ends.
            </Text>
            {error ? <AccountActionError message={error} /> : null}
            <View style={styles.actions}>
              <TouchableOpacity
                accessibilityRole="button"
                onPress={close}
                disabled={busy}
                style={[styles.button, { borderColor: colors.borderRole.subtle }]}
              >
                <Text style={[styles.buttonText, { color: colors.textRole.primary }]}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity
                accessibilityRole="button"
                accessibilityLabel={error ? "Try again to confirm delete account" : "Confirm delete account"}
                onPress={() => void confirmDelete()}
                disabled={busy}
                style={[styles.button, { backgroundColor: colors.accentRole.danger, borderColor: colors.accentRole.danger, opacity: busy ? 0.6 : 1 }]}
              >
                <Text style={[styles.buttonText, { color: colors.textRole.inverse }]}>{error ? "Try again" : "Delete account"}</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  panel: { borderWidth: 1, borderRadius: Radius.lg, padding: Spacing.lg, gap: Spacing.sm },
  heading: { fontSize: FontSize.md },
  body: { fontSize: FontSize.sm, lineHeight: FontSize.sm * 1.5 },
  trigger: { minHeight: 44, alignSelf: "flex-start", justifyContent: "center", borderWidth: 1, borderRadius: Radius.md, paddingHorizontal: Spacing.lg },
  triggerText: { fontSize: FontSize.sm },
  overlay: { flex: 1, alignItems: "center", justifyContent: "center", padding: Spacing.lg, backgroundColor: "rgba(15,23,42,0.45)" },
  card: { width: "100%", maxWidth: 440, borderWidth: 1, borderRadius: Radius.lg, padding: Spacing.lg, gap: Spacing.md },
  modalTitle: { fontSize: FontSize.lg },
  actions: { flexDirection: "row", justifyContent: "flex-end", gap: Spacing.sm },
  button: { minHeight: 44, minWidth: 96, alignItems: "center", justifyContent: "center", borderWidth: 1, borderRadius: Radius.md, paddingHorizontal: Spacing.md },
  buttonText: { fontSize: FontSize.sm, fontWeight: "600" },
});
