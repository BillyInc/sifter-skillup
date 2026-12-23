import React, { type ReactNode } from "react";
import { View, Text, StyleSheet, ActivityIndicator, Pressable } from "react-native";
import { Feather } from "@expo/vector-icons";
import { useTheme, Spacing, Radius, FontSize } from "../../theme";
import { TOUCH_TARGET_MIN } from "../../theme/touchTarget";
import type { DataState, DataStatus } from "../../types/career";

const PRESET: Record<Exclude<DataStatus, "real">, { icon: keyof typeof Feather.glyphMap; title: string; body: string }> = {
  coming_soon: { icon: "info", title: "Not available yet", body: "This surface is waiting for verified data." },
  locked: { icon: "lock", title: "Locked", body: "Create an account or wait for release to unlock this surface." },
  pending: { icon: "clock", title: "Loading your saved items", body: "We’re loading the information available for this view." },
  fallback: { icon: "info", title: "Standard data", body: "Showing the national standard while detailed data is added." },
  error: { icon: "alert-triangle", title: "Something went wrong", body: "Please try again in a moment." },
};

export interface DataStateViewProps<T> {
  state: DataState<T>;
  children: (data: T) => ReactNode;
  empty?: (data: T) => boolean;
  emptyTitle?: string;
  emptyBody?: string;
  spinnerOnPending?: boolean;
  compact?: boolean;
  /** Retry a transient request failure. */
  onRetry?: () => void;
}

export function DataStateView<T>({
  state,
  children,
  empty,
  emptyTitle = "Nothing here yet",
  emptyBody = "There is nothing to show right now.",
  spinnerOnPending,
  compact,
  onRetry,
}: DataStateViewProps<T>) {
  const { colors } = useTheme();

  if (state.status === "pending" && spinnerOnPending) {
    return <View style={styles.spinner}><ActivityIndicator color={colors.accentRole.action} /></View>;
  }

  if (state.status === "real" && state.data != null) {
    if (empty && empty(state.data)) {
      return <StatePanel icon="inbox" title={emptyTitle} body={state.meta?.notice ?? emptyBody} compact={compact} />;
    }
    return (
      <>
        {state.meta?.fromDevice && state.meta.notice ? (
          <Text accessibilityLiveRegion="polite" style={[styles.deviceNotice, { color: colors.textRole.secondary }]}>{state.meta.notice}</Text>
        ) : null}
        {children(state.data)}
      </>
    );
  }

  const preset = state.status === "coming_soon"
    ? lockedPreviewFor(state.meta?.notice)
    : PRESET[state.status as Exclude<DataStatus, "real">] ?? PRESET.coming_soon;
  return <StatePanel icon={preset.icon} title={preset.title} body={state.meta?.notice ?? preset.body} compact={compact} retry={state.status === "error" ? onRetry : undefined} />;

  function StatePanel({
    icon,
    title,
    body,
    compact: compactState,
    retry,
  }: {
    icon: keyof typeof Feather.glyphMap;
    title: string;
    body: string;
    compact?: boolean;
    retry?: () => void;
  }) {
    if (compactState) {
      return (
        <View style={[styles.compact, { backgroundColor: colors.surface.subtle, borderColor: colors.borderRole.subtle }]}>
          <Feather name={icon} size={15} color={colors.state.locked} />
          <View style={styles.compactContent}>
            <Text style={[styles.compactText, { color: colors.textRole.muted }]} numberOfLines={2}>
              {title} - {body}
            </Text>
            {retry ? (
              <Pressable accessibilityRole="button" accessibilityLabel="Retry loading this content" onPress={retry} style={styles.compactRetry}>
                <Text style={[styles.retryText, { color: colors.accentRole.action }]}>Try again</Text>
              </Pressable>
            ) : null}
          </View>
        </View>
      );
    }
    return (
      <View style={[styles.panel, { backgroundColor: colors.surface.raised, borderColor: colors.borderRole.subtle }]}>
        <View style={[styles.panelIcon, { backgroundColor: colors.state.lockedSoft }]}>
          <Feather name={icon} size={20} color={colors.state.locked} />
        </View>
        <Text style={[styles.panelTitle, { color: colors.textRole.primary }]}>{title}</Text>
        <Text style={[styles.panelBody, { color: colors.textRole.secondary }]}>{body}</Text>
        {retry ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Retry loading this content"
            onPress={retry}
            style={[styles.retry, { borderColor: colors.borderRole.subtle }]}
          >
            <Text style={[styles.retryText, { color: colors.accentRole.action }]}>Try again</Text>
          </Pressable>
        ) : null}
      </View>
    );
  }
}

function lockedPreviewFor(notice?: string): { icon: keyof typeof Feather.glyphMap; title: string; body: string } {
  const copy = notice?.trim();
  const lower = copy?.toLowerCase() ?? "";
  const icon = lower.includes("scholarship") || lower.includes("application window")
    ? "calendar"
    : lower.includes("admission") || lower.includes("jamb")
      ? "book-open"
      : lower.includes("elite")
        ? "award"
        : lower.includes("phd")
          ? "search"
          : lower.includes("charter") || lower.includes("credential")
            ? "file-text"
            : lower.includes("qualification") || lower.includes("upgrade")
              ? "trending-up"
              : lower.includes("opportunit") || lower.includes("internship") || lower.includes("job")
                ? "briefcase"
                : lower.includes("employer") || lower.includes("organisation")
                  ? "home"
                  : lower.includes("domain") || lower.includes("role") || lower.includes("search")
                    ? "compass"
                    : lower.includes("salary") || lower.includes("demand") || lower.includes("market")
                      ? "bar-chart-2"
                      : lower.includes("note") || lower.includes("saved")
                        ? "folder"
                        : "lock";
  return {
    icon,
    title: "Not available yet",
    body: copy ?? "This page is ready and waiting for verified data before it opens.",
  };
}

export default DataStateView;

const styles = StyleSheet.create({
  deviceNotice: { fontSize: FontSize.md, lineHeight: FontSize.md * 1.5, marginBottom: Spacing.sm },
  spinner: { paddingVertical: Spacing.xxl, alignItems: "center" },
  panel: { borderWidth: StyleSheet.hairlineWidth, borderRadius: Radius.md, padding: Spacing.xl, alignItems: "center", gap: 4 },
  panelIcon: { width: 42, height: 42, borderRadius: Radius.md, alignItems: "center", justifyContent: "center" },
  panelTitle: { fontSize: FontSize.lg, fontWeight: "600", marginTop: Spacing.xs },
  panelBody: { fontSize: FontSize.md, lineHeight: FontSize.md * 1.5, textAlign: "center", maxWidth: 360 },
  retry: { minHeight: TOUCH_TARGET_MIN, minWidth: TOUCH_TARGET_MIN, alignItems: "center", justifyContent: "center", marginTop: Spacing.sm, borderWidth: 1, borderRadius: Radius.md, paddingHorizontal: Spacing.md, paddingVertical: Spacing.sm },
  compactRetry: { minHeight: TOUCH_TARGET_MIN, minWidth: TOUCH_TARGET_MIN, justifyContent: "center", alignSelf: "flex-start" },
  retryText: { fontSize: FontSize.md, fontWeight: "700" },
  compact: { flexDirection: "row", alignItems: "center", gap: Spacing.sm, borderWidth: StyleSheet.hairlineWidth, borderRadius: Radius.md, paddingHorizontal: Spacing.md, paddingVertical: Spacing.sm },
  compactText: { flex: 1, fontSize: FontSize.md, fontWeight: "600" },
  compactContent: { flex: 1, gap: 2 },
});
