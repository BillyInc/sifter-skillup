import { useEffect, useState } from "react";
import { useLocalSearchParams } from "expo-router";
import { ActivityIndicator, Text, View } from "react-native";
import { getEducatorProfile } from "@/lib/educatorProfile";
import { useAuth } from "@/hooks/useAuth";
import { CompassFonts, Spacing, useTheme } from "@/theme";
import type { EducatorProfile } from "@/types/institution";
import AdminExplorePage, { type AdminScope } from "@/screens/admin/AdminExplorePage";
import { parseExploreQuery } from "@/lib/exploreQuery";

/**
 * Separate administrator catalogue landing inside the persistent admin shell.
 * It shares the route/data primitives with student Explore, not its page
 * composition or audience-specific actions. Query and scope seed the workbench.
 */
export default function AdminExploreRoute() {
  const params = useLocalSearchParams<{ q?: string | string[]; scope?: string | string[] }>();
  const { user } = useAuth();
  const [profile, setProfile] = useState<EducatorProfile | null>(null);
  const [pending, setPending] = useState(true);
  const { colors } = useTheme();

  useEffect(() => {
    let active = true;
    setPending(true);
    getEducatorProfile(user?.id).then(
      (p) => {
        if (!active) return;
        setProfile(p);
        setPending(false);
      },
      () => {
        if (!active) return;
        // The library is the same for every organisation: open it without one.
        setProfile(null);
        setPending(false);
      },
    );
    return () => {
      active = false;
    };
  }, [user?.id]);

  const initialQueryState = parseExploreQuery(params);
  const supportedScopes: readonly AdminScope[] = ["all", "programmes", "universities", "domains", "areas", "roles", "skills", "tools", "certifications"];
  const initialScope: AdminScope = supportedScopes.includes(initialQueryState.scope as AdminScope) ? initialQueryState.scope as AdminScope : "all";
  if (pending) {
    return <View style={{ flex: 1, alignItems: "center", justifyContent: "center", gap: Spacing.sm, padding: Spacing.lg }}>
      <ActivityIndicator color={colors.accentRole.action} />
      <Text style={[CompassFonts.bodySemibold, { color: colors.textRole.primary }]}>
        Loading your organisation…
      </Text>
    </View>;
  }
  return <AdminExplorePage profile={profile} initialQuery={initialQueryState.text} initialScope={initialScope} />;
}
