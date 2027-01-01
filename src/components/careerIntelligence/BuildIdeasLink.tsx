/**
 * "Things you can build" on a field's page. Shown only when reviewed ideas are
 * linked to that field, so it never opens an empty page; while that is being
 * read, and when it cannot be, the line is left out.
 */
import React, { useEffect, useState } from "react";
import { StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { useRouter } from "expo-router";
import { Feather } from "@expo/vector-icons";
import { entrepreneurshipData } from "@/lib/entrepreneurshipData";
import { useExploreNav } from "@/lib/exploreNav";
import { CompassFonts, FontSize, Radius, Spacing, useTheme } from "@/theme";

export function BuildIdeasLink({ domainId, domainName }: { domainId: string; domainName: string }) {
  const { colors } = useTheme();
  const router = useRouter();
  const exploreNav = useExploreNav();
  const [found, setFound] = useState<{ domainId: string; count: number } | null>(null);

  useEffect(() => {
    let active = true;
    void entrepreneurshipData.getOpportunityMap({ domainId }).then((state) => {
      const rows = state.status === "real" ? state.data?.roles ?? [] : [];
      const count = entrepreneurshipData.filterRoles(rows, { domainId, ventureModes: [], lenses: [] }).length;
      if (active) setFound({ domainId, count });
    });
    return () => { active = false; };
  }, [domainId]);

  const count = found?.domainId === domainId ? found.count : 0;
  if (!count) return null;
  const detail = `${count} project, service or business ${count === 1 ? "idea" : "ideas"} from ${domainName}`;
  return (
    <TouchableOpacity
      accessibilityRole="button"
      accessibilityLabel={`Things you can build. ${detail}`}
      activeOpacity={0.85}
      onPress={() => exploreNav.entrepreneurship(router, { domainId })}
      style={[styles.row, { backgroundColor: colors.surface.raised, borderColor: colors.borderRole.subtle }]}
    >
      <Feather name="layers" size={18} color={colors.accentRole.action} />
      <View style={styles.copy}>
        <Text style={[styles.title, CompassFonts.bodySemibold, { color: colors.textRole.primary }]}>Things you can build</Text>
        <Text style={[styles.detail, { color: colors.textRole.secondary }]}>{detail}</Text>
      </View>
      <Feather name="arrow-right" size={18} color={colors.textRole.muted} />
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", alignItems: "center", gap: Spacing.md, minHeight: 44, borderWidth: 1, borderRadius: Radius.lg, padding: Spacing.md, marginTop: Spacing.md },
  copy: { flex: 1, minWidth: 0, gap: 2 },
  title: { fontSize: FontSize.md },
  detail: { fontSize: FontSize.md, lineHeight: FontSize.md * 1.4 },
});
