/**
 * Short, type-aware entry prompt for Opportunities and Build. Renders nothing
 * for guests, SS / JAMB / undergraduate users or when the profile cannot be
 * read, so those screens are unchanged for them.
 */
import React, { useEffect, useState } from "react";
import { StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { useRouter } from "expo-router";
import { useAuth } from "@/hooks/useAuth";
import { getStartingPoint } from "@/lib/startingPoint";
import { useExploreNav } from "@/lib/exploreNav";
import { resolveSurfaceType, typePrompt, type PromptActionKind, type PromptSurface, type SurfaceUserType } from "@/lib/typeSurfaces";
import { CompassFonts, FontSize, Radius, Spacing, useTheme } from "@/theme";

export function TypeSurfacePromptView({
  type,
  surface,
  onAction,
}: {
  type: SurfaceUserType;
  surface: PromptSurface;
  onAction: (kind: PromptActionKind) => void;
}) {
  const { colors } = useTheme();
  const prompt = typePrompt(type, surface);
  return (
    <View
      style={[styles.card, { backgroundColor: colors.surface.raised, borderColor: colors.borderRole.subtle }]}
    >
      <Text style={[styles.eyebrow, CompassFonts.bodyBold, { color: colors.accentRole.action }]}>{prompt.eyebrow}</Text>
      <Text accessibilityRole="header" style={[styles.title, CompassFonts.bodyBold, { color: colors.textRole.primary }]}>{prompt.title}</Text>
      <Text style={[styles.body, { color: colors.textRole.secondary }]}>{prompt.body}</Text>
      {prompt.action ? (
        <TouchableOpacity
          accessibilityRole="button"
          accessibilityLabel={prompt.action.label}
          onPress={() => onAction(prompt.action!.kind)}
          style={styles.action}
        >
          <Text style={[styles.actionText, CompassFonts.bodySemibold, { color: colors.accentRole.action }]}>{prompt.action.label} →</Text>
        </TouchableOpacity>
      ) : null}
    </View>
  );
}

export function TypeSurfacePrompt({ surface }: { surface: PromptSurface }) {
  const router = useRouter();
  const exploreNav = useExploreNav();
  const { user } = useAuth();
  const userId = user && user.auth_provider !== "guest" ? user.id : undefined;
  // Keyed on the user so a previous user's type is never shown for another.
  const [state, setState] = useState<{ userId: string; type: SurfaceUserType | null } | null>(null);
  useEffect(() => {
    let live = true;
    if (!userId) return () => { live = false; };
    void getStartingPoint(userId)
      .then((p) => { if (live) setState({ userId, type: resolveSurfaceType(p) }); })
      .catch(() => undefined);
    return () => { live = false; };
  }, [userId]);
  const type = state && state.userId === userId ? state.type : null;
  if (!type) return null;
  return (
    <TypeSurfacePromptView
      type={type}
      surface={surface}
      onAction={(kind) => {
        if (kind === "skills_matcher") exploreNav.skillsMatcher(router);
        else if (kind === "browse_fields") exploreNav.domains(router);
        else router.push("/(tabs)/explore" as never);
      }}
    />
  );
}

const styles = StyleSheet.create({
  card: { borderWidth: 1, borderRadius: Radius.lg, padding: Spacing.md, gap: Spacing.xs },
  eyebrow: { fontSize: FontSize.sm, letterSpacing: 0.8 },
  title: { fontSize: FontSize.md },
  body: { fontSize: FontSize.sm, lineHeight: FontSize.sm * 1.5 },
  action: { alignSelf: "flex-start", minHeight: 44, justifyContent: "center" },
  actionText: { fontSize: FontSize.sm },
});
