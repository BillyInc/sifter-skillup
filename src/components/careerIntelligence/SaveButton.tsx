/**
 * SaveButton — a bookmark toggle for any career-intelligence entity.
 *
 * What it says about the item comes from lib/savedItems, like every other place
 * that shows a save. Only the press itself, until it is answered, is its own.
 */
import React, { useCallback, useEffect, useRef, useState } from "react";
import { careerAccount, isCurrentAccount } from "@/lib/careerCache";
import { keepGuestSave } from "@/lib/guestSave";
import { SAVED_ON_DEVICE } from "@/lib/heldOnDevice";
import { askSavedItems, findSaved, removeSavedItem, saveItem, saveWord, useSavedItems } from "@/lib/savedItems";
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
  /** Icon-only rendering for dense rows. */
  compact?: boolean;
  style?: StyleProp<ViewStyle>;
}

export function SaveButton({
  entityType,
  entityId,
  label,
  saved: initialSaved = false,
  onChange,
  compact = false,
  style,
}: SaveButtonProps) {
  const { colors } = useTheme();
  const { user } = useAuth();
  const router = useRouter();
  const isGuest = !user || user.auth_provider === "guest";
  const reduced = useReducedMotion();
  const list = useSavedItems(!isGuest);
  const item = findSaved(list, { entityType, entityId });
  /** What the last press asked for, until it is answered. */
  const [asked, setAsked] = useState<boolean | null>(null);
  const busy = asked !== null;
  const saved = asked ?? (list?.status === "real" ? Boolean(item) : initialSaved);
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

  const onPress = async () => {
    if (inFlight.current) return;
    if (isGuest) {
      // Saving is what an account is for: ask here, and save this item once
      // there is one (GuestSaveCarrier).
      keepGuestSave({ entityType, entityId, label });
      router.push("/(auth)/signup" as never);
      return;
    }
    if (saved && !item) {
      showHint("Could not identify this saved item yet. Try again.");
      return;
    }
    inFlight.current = true;
    const account = careerAccount();
    pop();
    setHint(null);
    clearToast(toastSource);
    // Optimistic: show the new state at once. After the answer the list says what is true.
    const next = !item;
    setAsked(next);
    const sayFailed = (message: string, variant: "warning" | "error") => {
      if (!compact) showHint(message);
      showToast(message, variant, undefined, toastSource);
    };
    try {
      const result = item ? await removeSavedItem(item) : await saveItem(entityType, entityId, label);
      // The toast outlives this page: an answer for someone who has left is not said to the next.
      if (!isCurrentAccount(account)) return;

      if (result.status === "real" || result.status === "pending") {
        onChange?.(next);
        if (result.status === "pending") {
          showHint(result.meta?.notice ?? SAVED_ON_DEVICE);
        } else showHint(next ? "Saved to My World." : "Removed from My World.");
      } else if (result.status === "error") {
        // The server rejected the write (not offline): say so, and leave the
        // button usable as the retry.
        sayFailed(result.meta?.notice ?? "Couldn't save just now. Try again.", "error");
      } else {
        sayFailed(result.meta?.notice ?? "Saving comes online soon", "warning");
      }
    } catch {
      if (isCurrentAccount(account)) sayFailed("Couldn't save just now. Try again.", "error");
    } finally {
      inFlight.current = false;
      setAsked(null);
    }
  };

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
          disabled={busy}
          activeOpacity={0.7}
          accessibilityRole="button"
          accessibilityLabel={
            label ? `${label}, ${text.toLowerCase()}` : saved ? "Remove from My World" : "Save item"
          }
          accessibilityHint={saved ? "Removes it from My World" : "Saves it to My World"}
          accessibilityState={{ busy, selected: saved }}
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
            size={compact ? 18 : 15}
            color={tint}
          />
          {!compact && (
            <Text
              style={[
                styles.label,
                { color: tint },
              ]}
            >
              {text}
            </Text>
          )}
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
  btnCompact: { width: TOUCH_TARGET_MIN, height: TOUCH_TARGET_MIN },
  label: { fontSize: FontSize.sm, fontWeight: "600" },
  hint: { fontSize: FontSize.sm, fontWeight: "600", maxWidth: 220 },
});

export default SaveButton;
