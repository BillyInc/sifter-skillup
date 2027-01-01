import React, { useCallback, useEffect, useRef } from "react";
import {
  AccessibilityInfo,
  Animated,
  Platform,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
  type StyleProp,
  type ViewStyle,
} from "react-native";
import { Feather } from "@expo/vector-icons";
import NetInfo from "@react-native-community/netinfo";
import { SafeAreaInsetsContext } from "react-native-safe-area-context";
import {
  FontSize,
  FontWeight,
  Radius,
  Spacing,
  useTheme,
} from "../../theme";

// ── Toast types ────────────────────────────────────────────────

export type ToastVariant = "celebration" | "info" | "error" | "warning";

// ── Toast state (singleton) ────────────────────────────────────

/** A way on from the message, such as Undo. Pressing it also closes the message. */
export type ToastAction = { label: string; onPress: () => void };

let _showToast: ((msg: string, variant: ToastVariant, duration?: number, source?: string, actions?: ToastAction[]) => void) | null = null;
let _clearToast: ((source: string) => void) | null = null;

/**
 * Programmatic toast — call from anywhere with a reference to the provider.
 *
 * `source` names the control a message reports on. Its next message takes the
 * place of the one before, so the toast always matches the last action.
 */
export function showToast(msg: string, variant: ToastVariant = "info", duration = 3000, source?: string, actions?: ToastAction[]) {
  _showToast?.(msg, variant, duration, source, actions);
}

/** The control is used again: what the toast said about it no longer holds. */
export function clearToast(source: string) {
  _clearToast?.(source);
}

// ── Helpers ────────────────────────────────────────────────────

function toastPalette(
  variant: ToastVariant,
  colors: ReturnType<typeof useTheme>["colors"],
) {
  switch (variant) {
    case "celebration":
      return { icon: "award" as const, bg: colors.apricotWash, border: `${colors.apricot}40`, text: colors.apricot };
    case "info":
      return { icon: "info" as const, bg: colors.accentRole.status + "12", border: `${colors.accentRole.status}30`, text: colors.accentRole.status };
    case "error":
      return { icon: "alert-circle" as const, bg: colors.dangerSoft, border: `${colors.danger}30`, text: colors.danger };
    case "warning":
      return { icon: "alert-triangle" as const, bg: colors.warningSoft, border: `${colors.warning}30`, text: colors.warning };
  }
}

// ── Toast Provider (wrap root) ─────────────────────────────────

type ToastItem = { msg: string; variant: ToastVariant; duration: number; source?: string; actions?: ToastAction[] };

/**
 * A control's message ends its own earlier one, and any earlier confirmation.
 * Another control's failure stays: it still has to be read.
 */
const isOutdatedBy = (earlier: ToastItem, next: ToastItem) =>
  Boolean(earlier.source && next.source) && (earlier.source === next.source || earlier.variant === "info");

const FADE_MS = 200;
const MAX_QUEUED = 3;
const MIN_TARGET = 44;
/** OfflineBanner takes the top row while it shows. Toasts float over the whole screen, so they leave room for it. */
const OFFLINE_BANNER_OFFSET = 44;

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const { colors } = useTheme();
  const insets = React.useContext(SafeAreaInsetsContext);
  const [visible, setVisible] = React.useState(false);
  const [message, setMessage] = React.useState("");
  const [variant, setVariant] = React.useState<ToastVariant>("info");
  const [actions, setActions] = React.useState<ToastAction[]>([]);
  const [offline, setOffline] = React.useState(false);
  const opacity = useRef(new Animated.Value(0)).current;
  const translateY = useRef(new Animated.Value(-12)).current;
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const currentRef = useRef<ToastItem | null>(null);
  const queueRef = useRef<ToastItem[]>([]);
  const hidingRef = useRef(false);
  const reduceMotionRef = useRef(false);
  const mountedRef = useRef(true);
  const hideRef = useRef<() => void>(() => undefined);

  useEffect(() => {
    let live = true;
    AccessibilityInfo.isReduceMotionEnabled?.()
      .then(v => { if (live) reduceMotionRef.current = !!v; })
      .catch(() => undefined);
    const sub = AccessibilityInfo.addEventListener?.("reduceMotionChanged", v => {
      reduceMotionRef.current = !!v;
    });
    return () => { live = false; sub?.remove?.(); };
  }, []);

  useEffect(() => {
    const unsub = NetInfo.addEventListener?.(state => {
      setOffline(!(state.isConnected && state.isInternetReachable !== false));
    });
    return () => { if (typeof unsub === "function") unsub(); };
  }, []);

  const dur = () => (reduceMotionRef.current ? 0 : FADE_MS);

  const display = useCallback(
    (item: ToastItem) => {
      currentRef.current = item;
      hidingRef.current = false;
      if (timerRef.current) clearTimeout(timerRef.current);
      setMessage(item.msg);
      setVariant(item.variant);
      setActions(item.actions ?? []);
      setVisible(true);
      Animated.parallel([
        Animated.timing(opacity, { toValue: 1, duration: dur(), useNativeDriver: true }),
        Animated.timing(translateY, { toValue: 0, duration: dur(), useNativeDriver: true }),
      ]).start();
      // iOS has no live regions: announce explicitly. Android/web use the
      // always-mounted polite live region below.
      if (Platform.OS === "ios") AccessibilityInfo.announceForAccessibility?.(item.msg);
      timerRef.current = setTimeout(() => hideRef.current(), item.duration);
    },
    [opacity, translateY],
  );

  const hide = useCallback(() => {
    if (!currentRef.current || hidingRef.current) return;
    hidingRef.current = true;
    const hiding = currentRef.current;
    if (timerRef.current) clearTimeout(timerRef.current);
    Animated.parallel([
      Animated.timing(opacity, { toValue: 0, duration: dur(), useNativeDriver: true }),
      Animated.timing(translateY, { toValue: -12, duration: dur(), useNativeDriver: true }),
    ]).start(({ finished }) => {
      if (!mountedRef.current) return;
      if (!finished) {
        // Interrupted fade-out. If another toast took over, leave it showing.
        // If nothing did, this toast is still marked "hiding" and would block
        // every later toast: finish hiding it here.
        if (currentRef.current !== hiding || !hidingRef.current) return;
        opacity.setValue(0);
        translateY.setValue(-12);
      }
      const next = queueRef.current.shift();
      if (next) {
        display(next);
      } else {
        currentRef.current = null;
        hidingRef.current = false;
        setVisible(false);
      }
    });
  }, [display, opacity, translateY]);
  hideRef.current = hide;

  const show = useCallback(
    (msg: string, v: ToastVariant = "info", duration = 3000, source?: string, next?: ToastAction[]) => {
      const item: ToastItem = { msg, variant: v, duration, ...(source ? { source } : {}), ...(next?.length ? { actions: next } : {}) };
      const cur = currentRef.current;
      queueRef.current = queueRef.current.filter((waiting) => !isOutdatedBy(waiting, item));
      if (!cur || isOutdatedBy(cur, item)) { display(item); return; }
      if (cur.msg === msg && cur.variant === v && !hidingRef.current) {
        // Same toast again: keep it up and restart its timer.
        if (timerRef.current) clearTimeout(timerRef.current);
        timerRef.current = setTimeout(() => hideRef.current(), duration);
        return;
      }
      // A different toast never overwrites the one being read: it waits its turn
      // (also during the fade-out). The queue is short; the oldest waiting one
      // is dropped first.
      const q = queueRef.current;
      if (q.some(i => i.msg === msg && i.variant === v)) return;
      q.push(item);
      if (q.length > MAX_QUEUED) q.shift();
    },
    [display],
  );

  const clear = useCallback((source: string) => {
    queueRef.current = queueRef.current.filter((waiting) => waiting.source !== source);
    if (currentRef.current?.source === source) hideRef.current();
  }, []);

  useEffect(() => {
    mountedRef.current = true;
    _showToast = show;
    _clearToast = clear;
    return () => {
      mountedRef.current = false;
      // A newer provider may already have registered itself: only clear our own.
      if (_showToast === show) _showToast = null;
      if (_clearToast === clear) _clearToast = null;
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, [clear, show]);

  const p = toastPalette(variant, colors);
  const top = (insets?.top ?? 0) + (Platform.OS === "web" ? 20 : 8) + (offline ? OFFLINE_BANNER_OFFSET : 0);

  // The live region is mounted from the start (and stays mounted) so assistive
  // tech sees the message as a change inside an existing region.
  return (
    <>
      {children}
      <Animated.View
        pointerEvents="box-none"
        accessibilityLiveRegion="polite"
        style={[
          styles.toastWrapper,
          { top, opacity, transform: [{ translateY }] },
        ]}
      >
        {visible ? (
          // The tints are see-through, so they sit on a solid base.
          <View testID="toast-base" style={[styles.toastBase, { backgroundColor: colors.surface.raised }]}>
            <View
              style={[
                styles.toast,
                { backgroundColor: p.bg, borderColor: p.border },
              ]}
            >
              <Feather name={p.icon} size={16} color={p.text} />
              <Text style={[styles.toastText, { color: p.text }]} numberOfLines={2}>
                {message}
              </Text>
              {actions.map((action) => (
                <TouchableOpacity
                  key={action.label}
                  activeOpacity={0.7}
                  onPress={() => { hide(); action.onPress(); }}
                  accessibilityRole="button"
                  style={styles.toastAction}
                >
                  <Text style={[styles.toastActionText, { color: p.text }]}>{action.label}</Text>
                </TouchableOpacity>
              ))}
              <TouchableOpacity
                activeOpacity={0.7}
                onPress={hide}
                accessibilityRole="button"
                accessibilityLabel="Dismiss notification"
                style={styles.dismiss}
              >
                <Feather name="x" size={14} color={p.text} />
              </TouchableOpacity>
            </View>
          </View>
        ) : null}
      </Animated.View>
    </>
  );
}

// ── Inline Toast (for embedding in screens) ────────────────────

export function Toast({
  message,
  variant = "info",
  onDismiss,
  style,
}: {
  message: string;
  variant?: ToastVariant;
  onDismiss?: () => void;
  style?: StyleProp<ViewStyle>;
}) {
  const { colors } = useTheme();
  const p = toastPalette(variant, colors);

  return (
    <View
      style={[
        styles.toast,
        { backgroundColor: p.bg, borderColor: p.border },
        style,
      ]}
    >
      <Feather name={p.icon} size={16} color={p.text} />
      <Text style={[styles.toastText, { color: p.text }]} numberOfLines={2}>
        {message}
      </Text>
      {onDismiss ? (
        <TouchableOpacity
          activeOpacity={0.7}
          onPress={onDismiss}
          accessibilityRole="button"
          accessibilityLabel="Dismiss notification"
          style={styles.dismiss}
        >
          <Feather name="x" size={14} color={p.text} />
        </TouchableOpacity>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  toastWrapper: {
    position: "absolute",
    left: 0,
    right: 0,
    zIndex: 9999,
    alignItems: "center",
    paddingHorizontal: Spacing.lg,
  },
  toastBase: { borderRadius: Radius.md, maxWidth: 420, width: "100%" },
  toast: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.sm,
    borderRadius: Radius.md,
    borderWidth: 1,
    paddingVertical: Spacing.sm,
    paddingHorizontal: Spacing.md,
    maxWidth: 420,
    width: "100%",
    elevation: 4,
  },
  toastAction: { minHeight: MIN_TARGET, justifyContent: "center", paddingHorizontal: Spacing.xs },
  toastActionText: { fontSize: FontSize.sm, fontWeight: "800", textDecorationLine: "underline" },
  dismiss: {
    minWidth: MIN_TARGET,
    minHeight: MIN_TARGET,
    marginVertical: -Spacing.sm,
    marginRight: -Spacing.sm,
    alignItems: "center",
    justifyContent: "center",
  },
  toastText: {
    flex: 1,
    fontSize: FontSize.sm,
    fontWeight: FontWeight.medium,
  },
});
