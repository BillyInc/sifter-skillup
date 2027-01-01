/**
 * SaveButton — the one way to keep anything: Save, then Saved, with Undo.
 *
 * What it says about the item comes from lib/savedItems, like every other place
 * that shows a save. Only the press itself, until it is answered, is its own.
 */
import React, { useCallback, useEffect, useRef, useState } from "react";
import { careerAccount, isCurrentAccount } from "@/lib/careerCache";
import { keepGuestSave } from "@/lib/guestSave";
import { SAVED_ON_DEVICE } from "@/lib/heldOnDevice";
import { compareHref } from "@/lib/compareTwo";
import { askSavedItems, findSaved, removeSavedItem, savedItemsNow, savedNow, saveItem, saveWord, useSavedItems } from "@/lib/savedItems";
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  type StyleProp,
  type ViewStyle,
} from "react-native";
import Animated, { useSharedValue, useAnimatedStyle, withSpring, withSequence } from "react-native-reanimated";
import { Feather } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import { useTheme, Spacing, Radius, FontSize } from "../../theme";
import { TOUCH_TARGET_MIN } from "../../theme/touchTarget";
import { Spring, useReducedMotion } from "../../theme/motion";
import type { SavedEntityType } from "../../types/career";
import { useAuth } from "@/hooks/useAuth";
import { clearToast, showToast } from "./Toast";

export interface SaveButtonProps {
  entityType: SavedEntityType;
  entityId: string;
  label?: string;
  /** Initial saved state (e.g. from a list query). */
  saved?: boolean;
  onChange?: (saved: boolean) => void;
  /** Smaller, for rows. The word is always there. */
  compact?: boolean;
  /** For example while its own name is not known yet. */
  disabled?: boolean;
  /**
   * The learning plan's own record of the same item. One press keeps or removes
   * both, so nobody has to know that there are two.
   */
  plan?: { selected: boolean; set: (on: boolean) => void };
  style?: StyleProp<ViewStyle>;
}

export function SaveButton({
  entityType,
  entityId,
  label,
  saved: initialSaved = false,
  onChange,
  compact = false,
  disabled = false,
  plan,
  style,
}: SaveButtonProps) {
  const router = useRouter();
  const { colors } = useTheme();
  const { user } = useAuth();
  const isGuest = !user || user.auth_provider === "guest";
  const reduced = useReducedMotion();
  const list = useSavedItems(!isGuest);
  const item = findSaved(list, { entityType, entityId });
  /** What the last press asked for, until it is answered. */
  const [asked, setAsked] = useState<boolean | null>(null);
  const busy = asked !== null;
  const inPlan = Boolean(plan?.selected);
  const saved = asked ?? (inPlan || (list?.status === "real" ? Boolean(item) : initialSaved));
  const [hint, setHint] = useState<string | null>(null);
  const hintTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const scale = useSharedValue(1);
  // A ref, not state: two quick presses can arrive before a re-render, and the
  // second must not start a second request.
  const inFlight = useRef(false);

  useEffect(() => {
    if (!isGuest) void askSavedItems();
  }, [entityId, entityType, isGuest]);

  const pop = useCallback(() => {
    if (reduced) return;
    scale.value = withSequence(
      withSpring(0.9, Spring.press),
      withSpring(1.15, Spring.arrive),
      withSpring(1, Spring.press),
    );
  }, [reduced, scale]);

  const btnStyle = useAnimatedStyle(() => ({
    transform: [{ scale: scale.value }],
  }));

  // The toast says what the last press did, never an earlier one.
  const toastSource = `save:${entityType}:${entityId}`;

  // A dense row has no room for a message: the app-wide toast, always on top, says it.
  const showHint = (msg: string) => {
    if (compact) {
      showToast(msg, "info", undefined, toastSource);
      return;
    }
    setHint(msg);
    if (hintTimer.current) clearTimeout(hintTimer.current);
    hintTimer.current = setTimeout(() => setHint(null), 2600);
  };

  /** With a plan, the last press counts even while an earlier one is being answered. */
  const wanted = useRef<boolean | null>(null);

  const onPress = async () => {
    if (isGuest) {
      // Saving is what an account is for: ask here, and save this item once
      // there is one (GuestSaveCarrier).
      keepGuestSave({ entityType, entityId, label });
      router.push("/(auth)/signup" as never);
      return;
    }
    if (inFlight.current) {
      if (!plan) return;
      wanted.current = !saved;
      setAsked(!saved);
      plan.set(!saved);
      return;
    }
    if (saved && !item && !inPlan) {
      showHint("Could not identify this saved item yet. Try again.");
      return;
    }
    inFlight.current = true;
    const account = careerAccount();
    pop();
    setHint(null);
    clearToast(toastSource);
    // Optimistic: show the new state at once. After the answer the list says what is true.
    let next = !saved;
    let now = item;
    wanted.current = next;
    setAsked(next);
    plan?.set(next);
    const sayFailed = (message: string, variant: "warning" | "error") => {
      if (!compact) showHint(message);
      showToast(message, variant, undefined, toastSource);
    };
    try {
      for (;;) {
        const result = next
          ? now ? { status: "real" as const, data: now, meta: undefined } : await saveItem(entityType, entityId, label)
          : now ? await removeSavedItem(now) : { status: "real" as const, data: null, meta: undefined };
        // The toast outlives this page: an answer for someone who has left is not said to the next.
        if (!isCurrentAccount(account)) return;
        if (wanted.current !== next && (result.status === "real" || result.status === "pending")) {
          // Pressed again meanwhile: go on to what was asked for last.
          next = wanted.current === true;
          now = savedNow({ entityType, entityId });
          continue;
        }

        if (result.status === "real" || result.status === "pending") {
          onChange?.(next);
          if (result.status === "pending") {
            showHint(result.meta?.notice ?? SAVED_ON_DEVICE);
          } else {
            const undo = { label: "Undo", onPress: () => void press.current() };
            // With a second one of its kind saved, the next question is how the two differ.
            const compare = next ? compareHref(savedItemsNow(), entityType) : undefined;
            showToast(next ? "Saved to My World." : "Removed from My World.", "info", 6000, toastSource, next
              ? [undo, compare
                ? { label: "See how these differ", onPress: () => router.push(compare as never) }
                : { label: "See it", onPress: () => router.push("/(tabs)/myworld" as never) }]
              : [undo]);
          }
        } else if (result.status === "error") {
          // The server rejected the write (not offline): say so, and leave the
          // button usable as the retry.
          sayFailed(result.meta?.notice ?? "Couldn't save just now. Try again.", "error");
        } else {
          sayFailed(result.meta?.notice ?? "Saving comes online soon", "warning");
        }
        return;
      }
    } catch {
      if (isCurrentAccount(account)) sayFailed("Couldn't save just now. Try again.", "error");
    } finally {
      inFlight.current = false;
      wanted.current = null;
      setAsked(null);
    }
  };

  // Undo is pressed after this render, so it uses the newest press.
  const press = useRef(onPress);
  press.current = onPress;

  const text = !saved ? "Save" : busy || item ? saveWord(item, busy) : "Saved";

  // Saved is a solid fill, unsaved an outline (Feather has no filled bookmark).
  // One that waits here has an outline and the phone My World marks it with, so
  // the three read apart without relying on hue.
  const onlyHere = text === "Only on this device";
  const filled = saved && !onlyHere;
  const tint = filled ? colors.textRole.inverse : onlyHere ? colors.accentRole.action : colors.textRole.secondary;

  // Sent since that was said.
  const message = hint === SAVED_ON_DEVICE && text === "Saved" ? null : hint;

  return (
    <View style={[styles.wrap, style]}>
      <Animated.View style={btnStyle}>
        <TouchableOpacity
          onPress={onPress}
          disabled={disabled || (busy && !plan)}
          activeOpacity={0.7}
          accessibilityRole="button"
          accessibilityLabel={
            label ? `${label}, ${text.toLowerCase()}` : saved ? "Remove from My World" : "Save item"
          }
          accessibilityHint={saved ? "Removes it from My World" : "Saves it to My World"}
          accessibilityState={{ busy, disabled: disabled || (busy && !plan), selected: saved }}
          {...({ "aria-pressed": saved } as object)}
          style={[
            styles.btn,
            compact ? styles.btnCompact : styles.btnFull,
            {
              backgroundColor: filled ? colors.accentRole.action : colors.surface.raised,
              borderColor: saved ? colors.accentRole.action : colors.borderRole.control,
              opacity: busy ? 0.85 : 1,
            },
          ]}
        >
          <Feather
            name={onlyHere ? "smartphone" : "bookmark"}
            size={15}
            color={tint}
          />
          <Text style={[styles.label, { color: tint }]}>{text}</Text>
        </TouchableOpacity>
      </Animated.View>

      {message ? (
        <Text
          accessibilityLiveRegion="polite"
          style={[
            styles.hint,
            { color: colors.textRole.muted },
          ]}
        >
          {message}
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: 4, alignItems: "flex-start" },
  btn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: Spacing.sm,
    borderWidth: 1,
    borderRadius: Radius.full,
    minHeight: TOUCH_TARGET_MIN,
  },
  btnFull: { paddingHorizontal: Spacing.lg, paddingVertical: Spacing.sm },
  btnCompact: { paddingHorizontal: Spacing.md, gap: Spacing.xs },
  label: { fontSize: FontSize.sm, fontWeight: "600" },
  hint: { fontSize: FontSize.sm, fontWeight: "600", maxWidth: 220 },
});

export default SaveButton;
