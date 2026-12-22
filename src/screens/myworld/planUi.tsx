/** Small shared pieces for the My plans section and its dialogs. */
import React, { useEffect, useRef } from "react";
import {
  AccessibilityInfo,
  KeyboardAvoidingView,
  Modal,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
  findNodeHandle,
} from "react-native";
import { Feather } from "@expo/vector-icons";
import { CompassFonts, FontSize, Radius, Spacing, useTheme } from "@/theme";
import { TOUCH_TARGET_MIN } from "@/theme/touchTarget";
import { WRAP_LONG_WORDS } from "@/theme/wrapText";
import { isModalOpen } from "@/lib/routeFocus";

/** Native: wait for new content to be on screen before moving screen-reader focus. */
const NATIVE_FOCUS_DELAY_MS = 150;

/** Put keyboard (web) or screen-reader (native) focus on something. */
export function focusOn(node: unknown): void {
  if (!node) return;
  if (Platform.OS === "web") {
    const el = node as HTMLElement;
    if (!el.hasAttribute?.("tabindex")) el.setAttribute?.("tabindex", "-1");
    el.focus?.();
    return;
  }
  setTimeout(() => {
    try {
      const handle = findNodeHandle(node as never);
      if (handle != null) AccessibilityInfo.setAccessibilityFocus(handle);
    } catch {
      // A renderer without native view handles cannot move focus.
    }
  }, NATIVE_FOCUS_DELAY_MS);
}

/**
 * Move focus to whatever `find` returns once no dialog is open. On web a closing
 * dialog leaves the page a few renders later: until then it pulls focus back
 * in, and as it goes it returns focus to the control that opened it.
 */
export function focusAfterDialogs(find: () => unknown): void {
  if (Platform.OS !== "web") return focusOn(find());
  let clear = 0;
  let checks = 0;
  const check = () => {
    clear = isModalOpen() ? 0 : clear + 1;
    checks += 1;
    if (clear >= 2) focusOn(find());
    else if (checks < 50) setTimeout(check, 20);
  };
  setTimeout(check, 0);
}

/** Heading level for browsers; native has no levels. */
export const headingLevel = (level: 2 | 3) => (Platform.OS === "web" ? ({ "aria-level": level } as object) : null);

export type PlanButtonProps = {
  label: string;
  onPress: () => void;
  /** Adds which plan it is for. Starts with the visible label. */
  accessibilityLabel?: string;
  tone?: "primary" | "outline" | "danger" | "link";
  icon?: keyof typeof Feather.glyphMap;
  role?: "button" | "link";
  /** Working. Stays focusable, so keyboard focus is not lost; presses are ignored. */
  busy?: boolean;
  buttonRef?: React.Ref<View>;
};

export function PlanButton({ label, onPress, accessibilityLabel, tone = "outline", icon, role = "button", busy = false, buttonRef }: PlanButtonProps) {
  const { colors } = useTheme();
  const color = tone === "primary" ? colors.textRole.inverse : tone === "danger" ? colors.accentRole.danger : colors.accentRole.action;
  return (
    <TouchableOpacity
      ref={buttonRef as never}
      accessibilityRole={role}
      accessibilityLabel={accessibilityLabel ?? label}
      aria-disabled={busy}
      aria-busy={busy}
      onPress={() => {
        if (!busy) onPress();
      }}
      style={[
        styles.button,
        tone === "link" ? styles.linkButton : null,
        tone === "primary" ? { backgroundColor: colors.accentRole.action, borderColor: colors.accentRole.action } : null,
        tone === "outline" || tone === "danger" ? { borderColor: tone === "danger" ? colors.accentRole.danger : colors.borderRole.control } : null,
        busy ? styles.busy : null,
      ]}
    >
      {icon ? <Feather name={icon} size={15} color={color} /> : null}
      <Text style={[styles.buttonText, CompassFonts.bodyBold, WRAP_LONG_WORDS, { color }]}>{label}</Text>
    </TouchableOpacity>
  );
}

/** Body text. */
export function PlanText({ children, muted, strong }: { children: React.ReactNode; muted?: boolean; strong?: boolean }) {
  const { colors } = useTheme();
  return (
    <Text
      style={[
        styles.text,
        strong ? CompassFonts.bodyBold : CompassFonts.body,
        WRAP_LONG_WORDS,
        { color: strong ? colors.textRole.primary : muted ? colors.textRole.muted : colors.textRole.secondary },
      ]}
    >
      {children}
    </Text>
  );
}

/** Something went wrong. Read out as soon as it appears. */
export function PlanAlert({ message, children }: { message: string; children?: React.ReactNode }) {
  const { colors } = useTheme();
  return (
    <View style={[styles.alert, { borderColor: colors.accentRole.danger, backgroundColor: colors.surface.base }]}>
      <View role="alert" accessibilityLiveRegion="assertive">
        <Text style={[styles.text, CompassFonts.bodySemibold, WRAP_LONG_WORDS, { color: colors.accentRole.danger }]}>{message}</Text>
      </View>
      {children ? <View style={styles.actions}>{children}</View> : null}
    </View>
  );
}

/**
 * The Social Sciences learning tray is pinned above everything (10000), also
 * above a web Modal (9999), where it would cover this dialog's buttons.
 */
function raiseAboveTray(inside: Text | null) {
  if (Platform.OS !== "web") return;
  let host = inside as unknown as HTMLElement | null;
  while (host?.parentElement && host.parentElement !== document.body) host = host.parentElement;
  if (host?.parentElement) Object.assign(host.style, { position: "relative", zIndex: "10001" });
}

/**
 * Dialog frame. Render it all the time and switch `visible`: react-native-web
 * paints a Modal only after a re-render. Its Modal keeps Tab inside, sends
 * Escape to `onClose` and gives focus back to what opened it. It is not
 * animated on web, where Escape and the dialog role would otherwise start only
 * after the animation. There is no press-outside-to-close, so a stray tap
 * cannot drop what was typed.
 */
export function PlanDialog({
  visible,
  title,
  onClose,
  initialFocus,
  titleRef,
  children,
}: {
  visible: boolean;
  title: string;
  onClose: () => void;
  /** Where focus starts. The title when absent. */
  initialFocus?: React.RefObject<View | null>;
  /** For moving focus back to the title later. */
  titleRef?: React.RefObject<Text | null>;
  children: React.ReactNode;
}) {
  const { colors } = useTheme();
  const ownTitle = useRef<Text>(null);
  const heading = titleRef ?? ownTitle;

  // Runs after the Modal's own focus effect, which picks the first control.
  useEffect(() => {
    if (!visible) return;
    raiseAboveTray(heading.current);
    focusOn(initialFocus?.current ?? heading.current);
  }, [visible, initialFocus, heading]);

  return (
    <Modal
      visible={visible}
      transparent
      animationType={Platform.OS === "web" ? "none" : "fade"}
      onRequestClose={onClose}
      {...(Platform.OS === "web" ? { "aria-label": title } : null)}
    >
      <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : undefined} style={[styles.backdrop, { backgroundColor: colors.overlay }]}>
        <View accessibilityViewIsModal style={[styles.sheet, { backgroundColor: colors.surface.raised, borderColor: colors.borderRole.subtle }]}>
          <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.sheetContent}>
            <Text
              ref={heading}
              accessibilityRole="header"
              {...headingLevel(2)}
              style={[styles.title, CompassFonts.displayBold, WRAP_LONG_WORDS, { color: colors.textRole.primary }]}
            >
              {title}
            </Text>
            {children}
          </ScrollView>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

export const planStyles = StyleSheet.create({
  stack: { gap: Spacing.sm },
  tight: { gap: 2 },
  actions: { flexDirection: "row", flexWrap: "wrap", gap: Spacing.sm },
});

const styles = StyleSheet.create({
  button: {
    minHeight: TOUCH_TARGET_MIN,
    minWidth: TOUCH_TARGET_MIN,
    maxWidth: "100%",
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: Spacing.xs,
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.xs,
    borderRadius: Radius.md,
    borderWidth: 1,
    borderColor: "transparent",
  },
  linkButton: { alignSelf: "flex-start", paddingHorizontal: 0 },
  busy: { opacity: 0.6 },
  buttonText: { fontSize: FontSize.md, flexShrink: 1 },
  text: { fontSize: FontSize.md, lineHeight: FontSize.md * 1.5 },
  alert: { borderWidth: 1, borderRadius: Radius.md, padding: Spacing.md, gap: Spacing.sm },
  actions: { flexDirection: "row", flexWrap: "wrap", gap: Spacing.sm },
  backdrop: { flex: 1, alignItems: "center", justifyContent: "center", padding: Spacing.md },
  sheet: { width: "100%", maxWidth: 520, maxHeight: "92%", borderWidth: 1, borderRadius: Radius.xl },
  sheetContent: { padding: Spacing.lg, gap: Spacing.md },
  title: { fontSize: FontSize.xl },
});
