/**
 * OnboardingBackGuard intercepts hardware back and browser back during
 * account onboarding.
 *
 * Prevents the broken back-to-signup loop after account creation.
 * Covers Android BackHandler, iOS gesture, and browser popstate.
 *
 * Someone whose set-up is already complete opened these pages to change
 * something and can leave: see UpdateExit.
 */
import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  View,
  Text,
  StyleSheet,
  Modal,
  BackHandler,
  Platform,
  AccessibilityInfo,
  findNodeHandle,
} from "react-native";
import { useNavigation } from "@react-navigation/native";
import { useTheme, Spacing, Radius, FontSize, Brand } from "../../theme";
import { useAuth } from "@/hooks/useAuth";
import { SifterButton } from "../ui";
import { onboardingFocusScope } from "./a11y";
import { releaseRouteFocus } from "@/lib/routeFocus";
import { AccountActionError } from "../account/AccountActionError";
import { STACK_LEAVE_NOTE, withPlanCopyNote } from "@/lib/professionalStack";
import { professionalLeftOnDevice } from "@/lib/professionalLeave";
import { deleteAccountFailureMessage, isSessionExpiredError } from "@/lib/accountDeletion";
import { isAdminAccount, needsLegacyTypeSelection, type AccountType } from "@/lib/accountType";
import { UpdateExit } from "./UpdateExit";
import { pushGuardEntry } from "./guardEntry";

/** Shown with "Continue later". True because of reconcileDeviceOwner and completeSignIn; a guest is not "someone else signs in". */
export const CONTINUE_LATER_NOTE =
  "Continue later signs you out. Anything that is not in your account yet, such as your interests and unsent notes, stays on this device until you come back or someone else signs in. If someone else signs in first, it is removed.";

/** Wait for the native Modal content to be presented before moving screen-reader focus. */
export const NATIVE_FOCUS_DELAY_MS = 150;

type GuardUser = ReturnType<typeof useAuth>["user"];

/** Set-up is finished, so there is an account to go back to. */
function setupComplete(user: GuardUser): boolean {
  return user?.onboarding_completed === true && user.auth_provider !== "guest"
    // These accounts never chose a type; every other page sends them back here.
    && !needsLegacyTypeSelection(user);
}

export function OnboardingBackGuard() {
  const { user } = useAuth();
  // Decided when the page opens for this person: finishing first set-up
  // completes the account while the form is still on screen.
  const opened = useRef<{ id?: string; complete: boolean }>({ complete: false });
  if (opened.current.id !== user?.id) opened.current = { id: user?.id, complete: setupComplete(user) };
  return user && opened.current.complete
    ? <UpdateExit key={user.id} userId={user.id} administrator={isAdminAccount(user.account_type as AccountType | undefined)} />
    : <FirstSetupGuard />;
}

function FirstSetupGuard() {
  const navigation = useNavigation();
  const { signOut, deleteAccount, clearDeleteAttempt, user } = useAuth();
  const { colors } = useTheme();
  const [showModal, setShowModal] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const deleteInFlight = useRef(false);
  const pendingPop = useRef<(() => void) | null>(null);
  const continueButtonRef = useRef<any>(null);

  const canGuard =
    !!user &&
    user.auth_provider !== "guest";

  // Android hardware back. iOS has no back button and react-native-web's
  // BackHandler only logs "not supported on web", so register on Android only;
  // browser Back is handled by the popstate guard below.
  useEffect(() => {
    if (!canGuard || Platform.OS !== "android") return;

    const handler = BackHandler.addEventListener("hardwareBackPress", () => {
      setShowModal(true);
      return true; // prevent default
    });

    return () => handler.remove();
  }, [canGuard]);

  // Browser Back/Forward must pause onboarding and ask what to do next.
  useEffect(() => {
    if (!canGuard || Platform.OS !== "web" || typeof window === "undefined") return;
    // Put one guard entry above the real one so Back always has an in-app page
    // to land on. The chooser and the setup form each mount a guard, so skip
    // the push when the current entry is already this document's guard entry; otherwise every step would stack another entry.
    pushGuardEntry();
    let restoring = false;
    let restoringTimer: ReturnType<typeof setTimeout> | undefined;
    const onPopState = (event: PopStateEvent) => {
      // The web shell dispatches a synthetic popstate after its own
      // pushState/replaceState so the router re-reads the URL. That is not
      // Back or Forward: treating it as one would open the dialog on a normal
      // in-app navigation and swallow the next real Back.
      if (!event.isTrusted) return;
      if (restoring) {
        restoring = false;
        if (restoringTimer) clearTimeout(restoringTimer);
        return;
      }
      restoring = true;
      // If there was no forward entry to return to, no event follows; do not
      // let the flag swallow the next real Back.
      restoringTimer = setTimeout(() => { restoring = false; }, 500);
      window.history.go(1);
      // The page heading may hold route focus (routeFocus.ts). Release it so the
      // Modal's focus trap does not take it as the element to return focus to.
      releaseRouteFocus();
      setShowModal(true);
    };
    window.addEventListener("popstate", onPopState);
    return () => {
      window.removeEventListener("popstate", onPopState);
      if (restoringTimer) clearTimeout(restoringTimer);
    };
  }, [canGuard]);

  // React Navigation pop intercept for native stacks and router actions.
  useEffect(() => {
    if (!canGuard) return;

    const unsubscribe = navigation.addListener("beforeRemove", (e) => {
      // Let the action through only if the user explicitly confirms
      if (e.data.action.type === "GO_BACK" || e.data.action.type === "POP") {
        e.preventDefault();
        pendingPop.current = () => navigation.dispatch(e.data.action);
        setShowModal(true);
      }
    });

    return () => unsubscribe();
  }, [canGuard, navigation]);

  // Initial focus goes to the safe action, never to the destructive one. The
  // web Modal's own focus trap focuses the first control (Delete account) when
  // it mounts; this effect runs after the Modal's own, so it has the last word.
  // Native has no DOM focus: a screen reader starts on the first control, which
  // is also Delete account, so its accessibility focus is moved to the safe
  // action once the modal content is in the window (a short delay; setting it
  // on the same frame the Modal mounts is ignored on iOS).
  useEffect(() => {
    if (!showModal) return;
    if (Platform.OS === "web") {
      continueButtonRef.current?.focus?.();
      return;
    }
    const timer = setTimeout(() => {
      try {
        const handle = findNodeHandle(continueButtonRef.current);
        if (handle != null) void AccessibilityInfo.setAccessibilityFocus(handle);
      } catch {
        // A renderer without native view handles cannot move native focus.
      }
    }, NATIVE_FOCUS_DELAY_MS);
    return () => clearTimeout(timer);
  }, [showModal]);

  // Showing or hiding the dialog starts a fresh deletion attempt.
  useEffect(() => { clearDeleteAttempt?.(); }, [showModal, clearDeleteAttempt]);

  // Continue later keeps unfinished work on this device; say so when that
  // includes a work stack the account does not have.
  const [stackStays, setStackStays] = useState(false);
  useEffect(() => {
    if (!showModal) return;
    let live = true;
    professionalLeftOnDevice(user?.id)
      .then((stays) => { if (live) setStackStays(stays); })
      .catch(() => undefined);
    return () => { live = false; };
  }, [showModal, user?.id]);

  const handleContinueLater = useCallback(async () => {
    setShowModal(false);
    try {
      await signOut({ preserveLocalUserState: true });
    } catch {
      // signOut is best-effort
    }
    // After signOut, user is null and the auth layout shows sign in/sign up.
  }, [signOut]);

  const handleDeleteAccount = useCallback(async () => {
    if (deleteInFlight.current) return;
    deleteInFlight.current = true;
    setDeleting(true);
    setDeleteError(null);
    try {
      await deleteAccount();
      setShowModal(false);
    } catch (error) {
      if (isSessionExpiredError(error)) {
        // deleteAccount already ended the dead session; the auth layout takes over.
        setShowModal(false);
      } else {
        // Nothing was deleted and the user is still signed in: keep the dialog
        // open with an accurate message; the same button retries.
        setDeleteError(deleteAccountFailureMessage(error));
      }
    } finally {
      deleteInFlight.current = false;
      setDeleting(false);
    }
  }, [deleteAccount]);

  const handleContinue = useCallback(() => {
    if (deleteInFlight.current) return;
    setDeleteError(null);
    setShowModal(false);
    pendingPop.current = null;
  }, []);

  if (!canGuard) return null;

  return (
    <Modal
      visible={showModal}
      transparent
      animationType="fade"
      onRequestClose={handleContinue}
    >
      <View style={styles.overlay}>
        <View
          {...onboardingFocusScope()}
          style={[
            styles.dialog,
            {
              backgroundColor: colors.card,
              borderColor: colors.border,
            },
          ]}
        >
          <Text style={[styles.title, { color: colors.text }]}>
            Leave onboarding?
          </Text>
          <Text style={[styles.body, { color: colors.textSoft }]}>
            Going back will leave onboarding. You can continue later with this
            account, or delete the account and start again.
          </Text>
          <Text style={[styles.body, { color: colors.textSoft, fontSize: FontSize.md, lineHeight: FontSize.md * 1.5 }]}>{CONTINUE_LATER_NOTE}</Text>
          {stackStays ? (
            <Text testID="leave-stack-note" style={[styles.body, { color: colors.text, fontSize: FontSize.md, lineHeight: FontSize.md * 1.5 }]}>
              {withPlanCopyNote(STACK_LEAVE_NOTE)}
            </Text>
          ) : null}
          {deleteError ? <AccountActionError message={deleteError} /> : null}

          <View style={styles.actions}>
            <SifterButton
              label={deleteError ? "Try again" : "Delete account"}
              disabled={deleting}
              onPress={handleDeleteAccount}
              variant="ghost"
              size="md"
              fullWidth
            />
            <SifterButton
              label="Continue later"
              disabled={deleting}
              onPress={handleContinueLater}
              variant="ghost"
              size="md"
              fullWidth
            />
            <SifterButton
              label="Continue onboarding"
              buttonRef={continueButtonRef}
              disabled={deleting}
              onPress={handleContinue}
              variant="track"
              color={Brand.primary}
              size="md"
              fullWidth
            />
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.45)",
    alignItems: "center",
    justifyContent: "center",
    padding: Spacing.xl,
  },
  dialog: {
    width: "100%",
    maxWidth: 380,
    borderRadius: Radius.xl,
    borderWidth: 1,
    padding: Spacing.xl,
    gap: Spacing.md,
  },
  title: {
    fontSize: FontSize.xl,
    fontWeight: "900",
    textAlign: "center",
  },
  body: {
    fontSize: FontSize.sm,
    lineHeight: FontSize.sm * 1.5,
    textAlign: "center",
  },
  actions: {
    gap: Spacing.sm,
    marginTop: Spacing.sm,
  },
});
