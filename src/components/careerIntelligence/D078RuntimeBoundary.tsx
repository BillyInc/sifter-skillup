import React, { type ReactNode } from "react";
import { ActivityIndicator, StyleSheet, Text, View } from "react-native";
import { RouteButton } from "@/components/careerIntelligence/RouteButton";
import { DataStateView } from "@/components/careerIntelligence/DataStateView";
import { useD078Runtime, type D078RuntimeState } from "@/hooks/useD078Runtime";
import type { D078Runtime } from "@/lib/d078RuntimeAccess";
import { CompassFonts, FontSize, Spacing, useTheme } from "@/theme";

/** Shown while the D078 data downloads, or when the download fails. */
export function D078RuntimeStatus({ failed, onRetry }: { failed: boolean; onRetry: D078RuntimeState["retry"] }) {
  const { colors } = useTheme();
  if (failed) {
    return (
      <View accessibilityLiveRegion="polite">
        <DataStateView
          state={{ status: "error", data: null, meta: { notice: "We couldn’t load the Social Sciences route. Check your connection and try again." } }}
          onRetry={onRetry}
        >
          {() => null}
        </DataStateView>
      </View>
    );
  }
  return (
    <View accessibilityLiveRegion="polite" style={styles.loading}>
      <ActivityIndicator color={colors.accentRole.action} />
      <Text style={[styles.text, CompassFonts.body, { color: colors.textRole.secondary }]}>Loading the Social Sciences route…</Text>
    </View>
  );
}

/** Render D078 UI once its code and data are available (immediately on native). `back`: the way out until then, on a page where the D078 UI brings its own. */
export function D078RuntimeBoundary({ back, children }: { back?: { label: string; onPress: () => void }; children: (runtime: D078Runtime) => ReactNode }) {
  const { runtime, failed, retry } = useD078Runtime();
  return runtime ? <>{children(runtime)}</> : <>
    {back ? <RouteButton label={back.label} onPress={back.onPress} variant="secondary" style={styles.back} /> : null}
    <D078RuntimeStatus failed={failed} onRetry={retry} />
  </>;
}

const styles = StyleSheet.create({
  back: { alignSelf: "flex-start", marginBottom: Spacing.md },
  loading: { alignItems: "center", gap: Spacing.sm, paddingVertical: Spacing.xl },
  text: { fontSize: FontSize.md, textAlign: "center" },
});
