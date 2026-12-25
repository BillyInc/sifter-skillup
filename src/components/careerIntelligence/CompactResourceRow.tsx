import React from "react";
import { StyleSheet, Text, View } from "react-native";
import type { CareerLearningResource } from "@/types/career";
import { resourceTitle } from "@/lib/resourceTitle";
import type { SaveWord } from "@/lib/savedItems";
import { FontSize, Radius, Spacing, useTheme } from "@/theme";
import { isStudentResource } from "./resourceLinks";
import { ExternalLinkGuard } from "./ExternalLinkGuard";
import { RouteButton } from "./RouteButton";

export function resourceKind(resource: CareerLearningResource): string {
  switch (resource.resourceType) {
    case "programme_reading": return "Programme reference";
    case "domain_overview": return "Field reference";
    case "role_reference": return "Role reference";
    case "skill_learning": return "Learning resource";
    case "skill_reference": return "Skill reference";
    case "tool_learning": return "Tool guide";
    case "competency_reference": return "Competency reference";
    case "certification_exam": return "Qualification information";
    case "professional_body": return "Professional body";
    default: return "Reference";
  }
}

export function CompactResourceRow({ resource, contextLevel, onSave, saveText = "Save" }: {
  resource: CareerLearningResource;
  contextLevel?: "programme" | "domain" | "subgroup" | "role";
  onSave?: () => void;
  saveText?: SaveWord;
}) {
  const { colors } = useTheme();
  const [savePlacement, setSavePlacement] = React.useState<"measure" | "inline" | "below">("measure");
  if (!resource.url || !isStudentResource(resource, contextLevel)) return null;
  const kind = resourceKind(resource);
  const title = resourceTitle(resource);
  // The long word would take the title's room.
  const saveFitsInline = Boolean(onSave && savePlacement === "inline" && saveText !== "Only on this device");
  // Beside the type and the button there is no room to read it: the title gets the first line.
  const titleOnTop = savePlacement === "below";
  const saveLabel = saveText === "Save" ? `Save ${title}` : `${title} ${saveText.toLowerCase()}`;
  const access = resource.accessType === "free" ? "Free to access"
    : resource.accessType === "paid" ? "Paid; check provider" : "Check current details";
  const kindChip = (
    <View key="kind" style={[styles.chip, { backgroundColor: colors.surface.raised, borderColor: colors.borderRole.subtle }]}>
      <Text style={[styles.chipText, { color: colors.textRole.secondary }]}>{kind}</Text>
    </View>
  );
  const titleText = (
    <Text
      key="title"
      accessibilityLabel={title}
      numberOfLines={titleOnTop ? undefined : 1}
      onLayout={(event) => {
        if (!onSave || savePlacement !== "measure") return;
        setSavePlacement(event.nativeEvent.layout.width >= MIN_INLINE_TITLE_WIDTH + SAVE_WIDTH ? "inline" : "below");
      }}
      style={[styles.title, titleOnTop ? styles.titleOnTop : null, { color: colors.textRole.primary, minWidth: saveFitsInline ? MIN_INLINE_TITLE_WIDTH : 20 }]}
    >{title}</Text>
  );
  return (
    <View testID="compact-resource-row-container" style={styles.container}>
      <View testID="compact-resource-row-line" style={[styles.row, titleOnTop ? styles.rowWithTitleOnTop : null, { borderColor: colors.borderRole.subtle, backgroundColor: colors.surface.subtle }]}>
        {titleOnTop ? [titleText, kindChip] : [kindChip, titleText]}
        <ExternalLinkGuard
          url={resource.url}
          label="Open"
          accessibilityLabel={`${kind}. ${title}. ${resource.provider}. ${access}. Open.`}
          description={`This opens ${kind.toLowerCase()}: ${title}, from ${resource.provider}. ${access}.`}
          controlRole="button"
          style={[styles.openButton, { borderColor: colors.accentRole.action }]}
          textStyle={styles.openButtonText}
        />
        {onSave && saveFitsInline ? <RouteButton label={saveText} accessibilityLabel={saveLabel} onPress={onSave} variant="quiet" /> : null}
      </View>
      {onSave && !saveFitsInline ? <RouteButton label={saveText} accessibilityLabel={saveLabel} onPress={onSave} variant="quiet" style={styles.saveBelow} /> : null}
    </View>
  );
}

const MIN_INLINE_TITLE_WIDTH = 120;
/** "Saved" button plus the row gap. The title is measured before Save takes its room. */
const SAVE_WIDTH = 96;

const styles = StyleSheet.create({
  container: { width: "100%", alignItems: "flex-start", gap: 8 },
  row: { width: "100%", minHeight: 44, flexDirection: "row", alignItems: "center", gap: 8, paddingHorizontal: 8, paddingVertical: 6, borderWidth: 1, borderRadius: Radius.md },
  saveBelow: { alignSelf: "flex-start" },
  chip: { minHeight: 22, justifyContent: "center", paddingHorizontal: 8, borderWidth: 1, borderRadius: Radius.full },
  chipText: { fontSize: 12, lineHeight: 16, fontWeight: "600" },
  title: { flex: 1, minWidth: 20, fontSize: 14, lineHeight: 18 },
  rowWithTitleOnTop: { flexWrap: "wrap", justifyContent: "space-between" },
  titleOnTop: { flexGrow: 1, flexShrink: 0, flexBasis: "100%", fontWeight: "600" },
  openButton: { minWidth: 44, minHeight: 44, justifyContent: "center", alignItems: "center", paddingHorizontal: 16, borderWidth: 1, borderRadius: Radius.md },
  openButtonText: { fontSize: 16, lineHeight: 20, fontWeight: "600" },
});

export default CompactResourceRow;
