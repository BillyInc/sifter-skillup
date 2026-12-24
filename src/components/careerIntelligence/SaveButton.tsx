/**
 * SaveButton — a bookmark toggle for any career-intelligence entity.
 *
 * Calls careerData.saveItem / removeSavedItem. Because those methods currently
 * return a `coming_soon` envelope, the toggle DEGRADES GRACEFULLY: it only
 * reflects a real saved state when `result.status === 'real'`. Otherwise it
 * surfaces a brief transient "Saving comes online soon" hint and does NOT claim
 * the item was saved.
 */
import React, { useCallback, useEffect, useRef, useState } from "react";
import { onQueueFlushed } from "@/lib/careerCache";
import { SAVED_ON_DEVICE } from "@/lib/heldOnDevice";
import { isOnlyOnDevice } from "@/lib/personalRows";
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
import { useTheme, Spacing, Radius, FontSize } from "../../theme";
import { Spring, useReducedMotion } from "../../theme/motion";
import { careerData } from "../../lib/careerData";
import type { DataState, SavedEntityType, SavedItem } from "../../types/career";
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
  const isGuest = !user || user.auth_provider === "guest";
  const reduced = useReducedMotion();
  const [saved, setSaved] = useState(initialSaved);
  const [savedItemId, setSavedItemId] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [hint, setHint] = useState<string | null>(null);
  const hintTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const scale = useSharedValue(1);
  // A ref, not state: two quick presses can arrive before a re-render, and the
  // second must not start a second request.
  const inFlight = useRef(false);

  useEffect(() => {
    if (isGuest) return;
    let active = true;
    const show = (result: DataState<SavedItem[]>) => {
      if (!active || result.status !== "real" || !result.data) return;
      const match = result.data.find((item) => item.entityType === entityType && item.entityId === entityId);
      setSaved(Boolean(match));
      setSavedItemId(match?.id ?? null);
    };
    void careerData.getSavedItems({ onLate: show }).then(show);
    return () => {
      active = false;
    };
  }, [entityId, entityType, isGuest]);

  // "Saved" only once the account has it: ask again when what waited was sent.
  const onlyHere = saved && savedItemId !== null && isOnlyOnDevice({ id: savedItemId });
  useEffect(() => {
    if (!onlyHere) return undefined;
    let active = true;
    const stop = onQueueFlushed((sentIds, refusedIds) => {
      if (!sentIds.size && !refusedIds.size) return;
      void careerData.getSavedItems().then((result) => {
        if (!active || inFlight.current || result.status !== "real" || !result.data) return;
        const match = result.data.find((item) => item.entityType === entityType && item.entityId === entityId);
        setSaved(Boolean(match));
        setSavedItemId(match?.id ?? null);
      });
    });
    return () => {
      active = false;
      stop();
    };
  }, [entityId, entityType, onlyHere]);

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
      showHint("Create an account to save this item.");
      return;
    }
    if (saved && !savedItemId) {
      showHint("Could not identify this saved item yet. Try again.");
      return;
    }
    inFlight.current = true;
    pop();
    setHint(null);
    clearToast(toastSource);
    // Optimistic: show the new state at once, restore it if the request fails.
    const wasSaved = saved;
    const wasItemId = savedItemId;
    const next = !wasSaved;
    setSaved(next);
    setBusy(true);
    const rollback = (message: string, variant: "warning" | "error") => {
      setSaved(wasSaved);
      setSavedItemId(wasItemId);
      if (!compact) showHint(message);
      showToast(message, variant, undefined, toastSource);
    };
    try {
      const result = wasSaved
        ? await careerData.removeSavedItem(wasItemId as string)
        : await careerData.saveItem(entityType, entityId, label);

      if (result.status === "real" || result.status === "pending") {
        setSavedItemId(next && result.data && "id" in result.data ? result.data.id : next ? `local_${entityType}_${entityId}` : null);
        onChange?.(next);
        if (result.status === "pending") {
          showHint(result.meta?.notice ?? SAVED_ON_DEVICE);
        } else showHint(next ? "Saved to My World." : "Removed from My World.");
      } else if (result.status === "error") {
        // The server rejected the write (not offline): roll back, say so, and
        // leave the button usable as the retry.
        rollback(result.meta?.notice ?? "Couldn't save just now. Try again.", "error");
      } else {
        rollback(result.meta?.notice ?? "Saving comes online soon", "warning");
      }
    } catch {
      rollback("Couldn't save just now. Try again.", "error");
    } finally {
      inFlight.current = false;
      setBusy(false);
    }
  };

  const text = !saved ? "Save" : busy ? "Saving…" : onlyHere ? "Only on this device" : "Saved";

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
              // Saved is a solid fill, unsaved an outline: the two read apart
              // without relying on hue alone (Feather has no filled bookmark).
              backgroundColor: saved ? colors.accentRole.action : colors.surface.raised,
              borderColor: saved ? colors.accentRole.action : colors.borderRole.control,
              opacity: busy ? 0.85 : 1,
            },
          ]}
        >
          <Feather
            name="bookmark"
            size={compact ? 16 : 15}
            color={saved ? "#FFFFFF" : colors.textRole.secondary}
          />
          {!compact && (
            <Text
              style={[
                styles.label,
                { color: saved ? "#FFFFFF" : colors.textRole.secondary },
              ]}
            >
              {text}
            </Text>
          )}
        </TouchableOpacity>
      </Animated.View>

      {hint ? (
        <Text
          accessibilityLiveRegion="polite"
          style={[
            styles.hint,
            { color: colors.textRole.muted },
          ]}
        >
          {hint}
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
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: Radius.full,
    minHeight: 44,
  },
  btnFull: { paddingHorizontal: Spacing.lg, paddingVertical: Spacing.sm },
  btnCompact: { width: 44, height: 44, borderRadius: Radius.full },
  label: { fontSize: FontSize.sm, fontWeight: "600" },
  hint: { fontSize: FontSize.sm, fontWeight: "600", maxWidth: 220 },
});

export default SaveButton;
