/**
 * The way out of the set-up pages for someone whose set-up is already complete:
 * Back returns them where they came from, and so does the button. Nothing they
 * changed is saved, and they are asked first when they changed something.
 */
import React, { useCallback, useEffect, useRef, useState } from "react";
import { Platform, StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { Feather } from "@expo/vector-icons";
import { useNavigation } from "@react-navigation/native";
import { useRouter } from "expo-router";
import { CompassFonts, FontSize, Spacing, useTheme } from "@/theme";
import { TOUCH_TARGET_MIN } from "@/theme/touchTarget";
import { clearOnboardingDraft, watchOnboardingDraft, type OnboardingDraft } from "@/lib/onboardingDraft";
import { releaseRouteFocus } from "@/lib/routeFocus";
import { useAskBeforeUnload } from "@/screens/myworld/planForm";
import { PlanButton, PlanDialog, PlanText, planStyles } from "@/screens/myworld/planUi";
import { handOverGuardEntry, pushGuardEntry, takeOverGuardEntry } from "./guardEntry";

export const KEEP_STARTING_POINT_LABEL = "Cancel, keep my current starting point";
/** An administrator has no starting point, and an organisation form they started is continued next time. */
export const KEEP_ACCOUNT_LABEL = "Cancel, keep my account as it is";
export const LEAVE_UPDATE_TITLE = "Leave without saving?";
export const LEAVE_UPDATE_NOTE = "Your changes here are not saved. Your current starting point stays as it is.";

const empty = (value: unknown) =>
  value === undefined || value === null || value === "" || value === false
  || (typeof value === "object" && Object.keys(value as object).length === 0);

const STILL_HERE_MS = 1500;

/** What the form holds, without the fields that are still empty or only say how it is shown. */
function answersOf(draft: OnboardingDraft): string {
  const { gradesShown: _shown, subjectsReviewed: _reviewed, ...student } = draft.studentProfile ?? {};
  return JSON.stringify([student, draft.educatorProfile ?? {}].map((part) =>
    Object.entries(part).filter(([, value]) => !empty(value)).sort(([a], [b]) => a.localeCompare(b))));
}

/** True once the person changed an answer; answers the form filled in by itself do not count. */
function useChanged(userId: string): boolean {
  const [changed, setChanged] = useState(false);
  const typed = useTypedText();
  useEffect(() => {
    let opened: string | null = null;
    // The browser says whether anyone has touched the page. Without that, the first draft is what the form opened with.
    let touched = Platform.OS !== "web";
    const touch = () => { touched = true; };
    if (Platform.OS === "web") for (const kind of ["pointerdown", "keydown", "input"]) window.addEventListener(kind, touch, true);
    const stop = watchOnboardingDraft(userId, (draft) => {
      const answers = answersOf(draft);
      if (opened === null || !touched) opened = answers;
      setChanged(answers !== opened);
    });
    return () => {
      stop();
      if (Platform.OS === "web") for (const kind of ["pointerdown", "keydown", "input"]) window.removeEventListener(kind, touch, true);
    };
  }, [userId]);
  return changed || typed;
}

/** Web: text in a field that the form has not taken yet, such as a skill typed without pressing Add. */
function useTypedText(): boolean {
  const [typed, setTyped] = useState(false);
  useEffect(() => {
    if (Platform.OS !== "web") return;
    const fields = new Map<HTMLInputElement, string>();
    let timer: ReturnType<typeof setTimeout> | undefined;
    const check = () => setTyped([...fields].some(([field, before]) => field.isConnected && field.value !== before));
    // The form empties a field after taking its text, on a click or Enter.
    const later = () => { clearTimeout(timer); timer = setTimeout(check, 0); };
    const note = (event: Event) => {
      const field = event.target;
      if (field instanceof HTMLInputElement && !fields.has(field)) fields.set(field, field.value);
    };
    window.addEventListener("focusin", note);
    const kinds = ["input", "click", "keyup"];
    kinds.forEach((kind) => window.addEventListener(kind, later));
    return () => {
      clearTimeout(timer);
      window.removeEventListener("focusin", note);
      kinds.forEach((kind) => window.removeEventListener(kind, later));
    };
  }, []);
  return typed;
}

export function UpdateExit({ userId, administrator }: { userId: string; administrator: boolean }) {
  const navigation = useNavigation();
  const router = useRouter();
  const { colors } = useTheme();
  const edited = useChanged(userId);
  const changed = edited && !administrator;
  const changedRef = useRef(changed);
  changedRef.current = changed;
  const [asking, setAsking] = useState<{ go: () => void } | null>(null);
  const stay = useRef<View>(null);
  /** The person is on the way out, so nothing asks again. */
  const leaving = useRef(false);
  const leavingTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => () => clearTimeout(leavingTimer.current), []);
  /**
   * Whether the current history entry is the guard's own. Counted here step by
   * step: the router writes over history.state, so the entry cannot say.
   */
  const onGuard = useRef(false);
  useAskBeforeUnload(changed);

  // The unfinished form is only for this visit. Left behind, it would open the
  // next time as if it were theirs.
  const drop = useCallback((stillHere?: () => void) => {
    leaving.current = true;
    clearTimeout(leavingTimer.current);
    // Only reached when the page did not go away: there was nothing behind it.
    leavingTimer.current = setTimeout(() => {
      leaving.current = false;
      stillHere?.();
    }, STILL_HERE_MS);
    if (!administrator) void clearOnboardingDraft(userId);
  }, [administrator, userId]);
  // Until the page is gone the form can write once more. A page that goes away
  // because the form was finished, or the chooser making room for the form,
  // keeps its draft: that is for them to decide.
  useEffect(() => () => {
    if (leaving.current && !administrator) void clearOnboardingDraft(userId);
  }, [administrator, userId]);

  const back = () => {
    const home = () => router.replace((administrator ? "/" : "/(tabs)/home") as never);
    drop(home);
    if (!router.canGoBack()) {
      home();
    } else if (Platform.OS === "web") {
      window.history.go(onGuard.current ? -2 : -1);
    } else {
      router.back();
    }
  };

  // Browser Back. It is left alone until an answer is changed; from then on one
  // guard entry above the page gives the question somewhere to be asked.
  useEffect(() => {
    if (Platform.OS !== "web") return;
    onGuard.current = takeOverGuardEntry();
    return () => handOverGuardEntry(onGuard.current && !leaving.current);
  }, []);
  const standOnGuard = useCallback(() => {
    if (onGuard.current) return;
    pushGuardEntry();
    onGuard.current = true;
  }, []);
  useEffect(() => {
    if (Platform.OS === "web" && changed) standOnGuard();
  }, [changed, standOnGuard]);
  useEffect(() => {
    if (Platform.OS !== "web") return;
    let restoring = false;
    let gone = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const onPopState = (event: PopStateEvent) => {
      // A synthetic popstate is the web shell's own navigation, not Back.
      if (!event.isTrusted) return;
      if (gone) {
        if (!leaving.current && !administrator) void clearOnboardingDraft(userId);
        return;
      }
      if (restoring) {
        restoring = false;
        clearTimeout(timer);
        onGuard.current = true;
        return;
      }
      const cameFromGuard = onGuard.current;
      onGuard.current = false;
      if (leaving.current) return;
      if (cameFromGuard && changedRef.current) {
        restoring = true;
        // No entry above to return to: put a new one there, so that the next Back asks too.
        timer = setTimeout(() => {
          restoring = false;
          if (changedRef.current && !leaving.current) standOnGuard();
        }, 500);
        window.history.go(1);
        releaseRouteFocus();
        setAsking({ go: () => { drop(); window.history.go(onGuard.current ? -2 : -1); } });
        return;
      }
      drop();
      // The changes were undone, so only the guard entry was left behind: go on.
      if (cameFromGuard) window.history.back();
    };
    window.addEventListener("popstate", onPopState);
    return () => {
      clearTimeout(timer);
      // The router hears of Back first and can take the page away before this
      // listener is called, so it stays for the rest of that same event.
      gone = true;
      setTimeout(() => window.removeEventListener("popstate", onPopState), 0);
    };
  }, [administrator, drop, standOnGuard, userId]);

  // Android Back, the iOS gesture and router actions.
  useEffect(() => navigation.addListener("beforeRemove", (event) => {
    const { action } = event.data;
    if (leaving.current || (action.type !== "GO_BACK" && action.type !== "POP")) return;
    if (!changedRef.current) return drop();
    event.preventDefault();
    setAsking({ go: () => { drop(); navigation.dispatch(action); } });
  }), [drop, navigation]);

  const cancel = () => (changed ? setAsking({ go: back }) : back());

  return (
    <>
      <TouchableOpacity accessibilityRole="button" activeOpacity={0.78} onPress={cancel} style={styles.cancel}>
        <Feather name="arrow-left" size={16} color={colors.accentRole.action} />
        <Text style={[styles.label, CompassFonts.bodyBold, { color: colors.accentRole.action }]}>
          {administrator ? KEEP_ACCOUNT_LABEL : KEEP_STARTING_POINT_LABEL}
        </Text>
      </TouchableOpacity>
      <PlanDialog visible={asking !== null} title={LEAVE_UPDATE_TITLE} onClose={() => setAsking(null)} initialFocus={stay}>
        <PlanText>{LEAVE_UPDATE_NOTE}</PlanText>
        <View style={planStyles.actions}>
          <PlanButton label="Keep editing" tone="primary" buttonRef={stay} onPress={() => setAsking(null)} />
          <PlanButton
            label="Leave without saving"
            tone="danger"
            onPress={() => {
              const go = asking?.go;
              setAsking(null);
              go?.();
            }}
          />
        </View>
      </PlanDialog>
    </>
  );
}

const styles = StyleSheet.create({
  cancel: {
    alignSelf: "flex-start",
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.sm,
    minHeight: TOUCH_TARGET_MIN,
    paddingHorizontal: Spacing.sm,
  },
  label: { flexShrink: 1, fontSize: FontSize.md },
});
