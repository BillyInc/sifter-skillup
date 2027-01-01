/**
 * The one layout of every field, programme, specialisation and job page: a few
 * questions, each with a short answer, and the full detail one press behind it,
 * opened in place. A line with nothing to say is left out by its page.
 */
import React, { forwardRef, useState, type ReactNode } from "react";
import { StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { Feather } from "@expo/vector-icons";
import { CompassFonts, Spacing, useTheme } from "@/theme";
import { a11yState } from "@/components/onboarding/a11y";

/** The questions, in the order every page asks them. */
export const DETAIL_QUESTIONS = {
  what: "What this is",
  have: "What you already have",
  add: "What you may need to add",
  next: "Where it can take you",
} as const;

export function DetailLines({ children }: { children: ReactNode }) {
  return <View style={styles.lines}>{children}</View>;
}

export interface DetailLineProps {
  question: string;
  /** The short answer, always shown. */
  children?: ReactNode;
  /** The full detail. Drawn only once it is opened. */
  more?: (() => ReactNode) | null;
  /** Something else on the page points at this, inside the detail: it is opened. */
  openFor?: string | null;
  /** What is behind the button, for example "More about this field". */
  moreLabel?: string;
}

export const DetailLine = forwardRef<View, DetailLineProps>(function DetailLine({ question, children, more, moreLabel = "More", openFor = null }, ref) {
  const { colors } = useTheme();
  const [open, setOpen] = useState(false);
  const [openedFor, setOpenedFor] = useState<string | null>(null);
  if (openFor !== openedFor) {
    setOpenedFor(openFor);
    if (openFor) setOpen(true);
  }
  return (
    <View ref={ref} tabIndex={-1} style={[styles.line, { borderBottomColor: colors.borderRole.subtle }]}>
      <Text accessibilityRole="header" aria-level={2} style={[styles.question, CompassFonts.bodySemibold, { color: colors.textRole.primary }]}>{question}</Text>
      {children}
      {more ? <TouchableOpacity
        accessibilityRole="button"
        {...a11yState({ expanded: open })}
        onPress={() => setOpen((value) => !value)}
        style={styles.more}
      >
        <Text style={[styles.moreText, CompassFonts.bodySemibold, { color: colors.accentRole.action }]}>{open ? "Show less" : moreLabel}</Text>
        <Feather name={open ? "chevron-up" : "chevron-down"} size={16} color={colors.accentRole.action} />
      </TouchableOpacity> : null}
      {more && open ? <View style={styles.detail}>{more()}</View> : null}
    </View>
  );
});

/** The text of a short answer. */
export function DetailAnswer({ children, muted = false }: { children: ReactNode; muted?: boolean }) {
  const { colors } = useTheme();
  return <Text style={[styles.answer, { color: muted ? colors.textRole.muted : colors.textRole.secondary }]}>{children}</Text>;
}

/** One press to another page. */
export function LinkRow({ label, onPress }: { label: string; onPress: () => void }) {
  const { colors } = useTheme();
  return <TouchableOpacity accessibilityRole="button" onPress={onPress} style={styles.link}>
    <Text style={[styles.linkText, { color: colors.textRole.primary }]}>{label}</Text>
    <Feather name="chevron-right" size={18} color={colors.textRole.muted} />
  </TouchableOpacity>;
}

/** "A, B and C", or "A, B and 4 more". */
export function shortList(names: string[], most = 3): string {
  const unique = [...new Set(names.map((name) => name.trim()).filter(Boolean))];
  const shown = unique.length > most + 1 ? [...unique.slice(0, most), `${unique.length - most} more`] : unique;
  return shown.length > 1 ? `${shown.slice(0, -1).join(", ")} and ${shown.at(-1)}` : shown[0] ?? "";
}

const styles = StyleSheet.create({
  lines: { gap: 0 },
  line: { borderBottomWidth: 1, paddingVertical: Spacing.md, gap: Spacing.xs },
  question: { fontSize: 18, lineHeight: 25 },
  answer: { fontSize: 16, lineHeight: 24 },
  more: { alignSelf: "flex-start", minHeight: 44, flexDirection: "row", alignItems: "center", gap: Spacing.xs },
  moreText: { fontSize: 16, lineHeight: 22 },
  detail: { gap: Spacing.md },
  link: { minHeight: 48, flexDirection: "row", alignItems: "center", gap: Spacing.sm },
  linkText: { flex: 1, fontSize: 16, lineHeight: 22 },
});
