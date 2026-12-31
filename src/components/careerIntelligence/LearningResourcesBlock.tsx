import React, { useEffect, useMemo } from "react";
import { useRouter } from "expo-router";
import { Pressable, StyleSheet, Text, View, type ViewStyle } from "react-native";
import { CompassFonts, FontSize, FontWeight, Radius, Spacing, useTheme } from "../../theme";
import type { CareerLearningResource } from "../../types/career";
import { useAuth } from "@/hooks/useAuth";
import { keepGuestSave } from "../../lib/guestSave";
import { SAVED_ON_DEVICE } from "../../lib/heldOnDevice";
import { askSavedItems, findSaved, saveItem, saveWord, useSavedItems } from "../../lib/savedItems";
import { SectionLabel } from "./RedesignPrimitives";
import { ExternalLinkGuard } from "./ExternalLinkGuard";
import { isStudentResource } from "./resourceLinks";
import { LearningResourceBadge } from "./LearningResourceBadge";
import { sortLearningResources } from "./learningResourcePresentation";
import { CompactResourceRow } from "./CompactResourceRow";
import { placeInResource, resourceTitle } from "@/lib/resourceTitle";

export interface LearningResourcesBlockProps {
  resources?: CareerLearningResource[];
  title?: string;
  style?: ViewStyle;
  /** Compact, individual external-link buttons for orientation references. */
  presentation?: "standard" | "buttons" | "compact";
  buttonLabel?: string;
  contextLevel?: "programme" | "domain" | "subgroup" | "role";
  testID?: string;
}

const RESOURCE_OWNERS_BY_SURFACE: Record<NonNullable<LearningResourcesBlockProps["contextLevel"]>, string[]> = {
  programme: ["programme"],
  domain: ["domain"],
  subgroup: ["domain", "subgroup"],
  role: ["domain", "subgroup", "role"],
};

/** One row per link and place in it. */
const rowOf = (resource: CareerLearningResource) =>
  `${resource.url.trim().toLowerCase()}|${String(resource.sourceProvenance?.locator ?? resource.sourceProvenance?.section ?? "").trim().toLowerCase()}`;

function isAllowedOnSurface(resource: CareerLearningResource, contextLevel?: LearningResourcesBlockProps["contextLevel"]): boolean {
  return isStudentResource(resource)
    && (!contextLevel || (resource.ownershipScope != null && RESOURCE_OWNERS_BY_SURFACE[contextLevel].includes(resource.ownershipScope)));
}

function resourceOwnerContext(resource: CareerLearningResource): NonNullable<LearningResourcesBlockProps["contextLevel"]> | undefined {
  return resource.ownershipScope === "programme"
    || resource.ownershipScope === "domain"
    || resource.ownershipScope === "subgroup"
    || resource.ownershipScope === "role"
    ? resource.ownershipScope
    : undefined;
}

const GROUPS: {
  types: CareerLearningResource["resourceType"][];
  label: string;
  description: string;
}[] = [
  {
    types: ["programme_reading", "domain_overview", "role_reference"],
    label: "Start here",
    description: "Understand the programme, field or kind of work before choosing what to learn next.",
  },
  {
    types: ["skill_learning", "skill_reference", "competency_reference"],
    label: "Build next",
    description: "Strengthen the skills and competencies attached to this route.",
  },
  {
    types: ["tool_learning", "certification_exam", "professional_body"],
    label: "Explore later",
    description: "Explore tools, professional references and qualifications as your direction becomes clearer.",
  },
];

function accessLabel(resource: CareerLearningResource): string {
  if (resource.price != null && resource.currency) {
    const period = resource.pricePeriod ? ` (${resource.pricePeriod})` : "";
    return `${resource.currency} ${resource.price}${period}`;
  }
  if (resource.accessType === "free") return "Free to access";
  if (resource.accessType === "paid") return "Paid; check provider";
  if (resource.accessType === "mixed") return "Free and paid options";
  return "Check current details";
}

function openLabel(resource: CareerLearningResource): string {
  switch (resource.resourceType) {
    case "programme_reading":
      return "Open reading reference";
    case "skill_reference":
      return "Open skill reference";
    case "skill_learning":
      return "Open learning link";
    case "tool_learning":
      return "Open tool guide";
    case "certification_exam":
    case "professional_body":
      return "Open qualification information";
    default:
      return "Open resource";
  }
}

function resourceKind(resource: CareerLearningResource): string {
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

export function LearningResourcesBlock({
  resources,
  title = "Where to learn and go next",
  style,
  presentation = "standard",
  buttonLabel = "Learn more",
  contextLevel,
  testID,
}: LearningResourcesBlockProps) {
  const { colors } = useTheme();
  const router = useRouter();
  const isGuest = useAuth().user?.auth_provider === "guest";
  const list = useSavedItems(!isGuest);
  const [saving, setSaving] = React.useState<Record<string, boolean>>({});
  /** The last resource saved here, or why it was not. `row` is where the button was pressed. */
  const [lastSave, setLastSave] = React.useState<{ url: string; row: string; problem?: string } | null>(null);
  const [expandedStages, setExpandedStages] = React.useState<Record<string, boolean>>({});
  const grouped = useMemo(() => {
    const unique = new Map<string, CareerLearningResource>();
    for (const resource of resources ?? []) {
      if (!resource.url) continue;
      if (!isAllowedOnSurface(resource, contextLevel)) continue;
      unique.set(rowOf(resource), resource);
    }
    return GROUPS.map((group) => ({
      ...group,
      resources: sortLearningResources(Array.from(unique.values())
        .filter((resource) => group.types.includes(resource.resourceType))),
    })).filter((group) => group.resources.length > 0);
  }, [contextLevel, resources]);

  useEffect(() => { if (!isGuest) void askSavedItems(); }, [isGuest]);

  const savedAs = (url: string) => findSaved(list, { entityType: "resource", entityId: url.trim() });
  const wordFor = (url: string) => saveWord(savedAs(url), saving[url.trim()]);
  const lastWord = lastSave && !lastSave.problem ? wordFor(lastSave.url) : null;
  const saveNotice = lastSave?.problem
    ?? (lastWord === "Saved" ? "Saved to My World" : lastWord === "Only on this device" ? SAVED_ON_DEVICE : null);

  if (!grouped.length) return null;

  if (presentation === "buttons") {
    const buttonResources = grouped.flatMap((group) => group.resources);
    return (
      <View style={[styles.buttonList, style]}>
        {buttonResources.map((resource, index) => {
          const label = buttonResources.length > 1
            ? `${buttonLabel}${index ? ` (${index + 1})` : ""}`
            : buttonLabel;
          return (
            <ExternalLinkGuard
              key={`${resource.resourceType}|${resource.targetName}|${resource.provider}`}
              url={resource.url}
              label={label}
              description={`Open ${resourceTitle(resource)} from ${resource.provider}.`}
              style={[styles.resourceButton, { borderColor: colors.accentRole.action, backgroundColor: colors.surface.subtle }]}
              textStyle={[styles.resourceButtonText, { color: colors.accentRole.action }]}
            />
          );
        })}
      </View>
    );
  }

  // In the row whose button was pressed: at the end of a long list it would be off screen.
  const saveAnswer = (resource: CareerLearningResource) => saveNotice && lastSave?.row === rowOf(resource)
    ? <Text accessibilityLiveRegion="polite" style={[styles.saveNotice, { color: lastSave.problem ? colors.textRole.primary : colors.textRole.muted }]}>{saveNotice}</Text>
    : null;

  const saveResource = async (resource: CareerLearningResource) => {
    const key = resource.url?.trim();
    if (!key || savedAs(key) || saving[key]) return;
    if (isGuest) {
      // As SaveButton: a guest's own record is not one they can come back to.
      keepGuestSave({ entityType: "resource", entityId: key, label: resourceTitle(resource) });
      router.push("/(auth)/signup" as never);
      return;
    }
    const row = rowOf(resource);
    setSaving((current) => ({ ...current, [key]: true }));
    try {
      const result = await saveItem("resource", key, resourceTitle(resource));
      setLastSave(result.status === "real" || result.status === "pending"
        ? { url: key, row }
        : { url: key, row, problem: result.meta?.notice ?? "Sign in to save resources to My World." });
    } catch {
      setLastSave({ url: key, row, problem: "Could not save this resource yet. Try again." });
    } finally {
      setSaving((current) => ({ ...current, [key]: false }));
    }
  };

  if (presentation === "compact") {
    const compactResources = grouped.flatMap((group) => group.resources);
    const expanded = Boolean(expandedStages.compact);
    const visibleResources = expanded ? compactResources : compactResources.slice(0, 4);
    return (
      <View style={[styles.compactContainer, style]}>
        <Text accessibilityRole="header" style={[styles.compactTitle, { color: colors.textRole.primary }, CompassFonts.bodySemibold]}>{title}</Text>
        <Text style={[styles.compactIntro, { color: colors.textRole.secondary }]}>Each link is optional. Its title and “Where to start” note show what it covers and where to begin.</Text>
        <View style={styles.compactRows}>
          {visibleResources.map((resource) => (
            <View key={`${resource.url}|${resource.sourceProvenance?.locator ?? resource.targetName}`} style={styles.compactResource}>
              <CompactResourceRow
                resource={resource}
                contextLevel={resourceOwnerContext(resource)}
                saveText={wordFor(resource.url)}
                onSave={() => { void saveResource(resource); }}
              />
              {saveAnswer(resource)}
              <View style={styles.compactMeta}>
                <LearningResourceBadge resource={resource} />
                <Text style={[styles.meta, { color: colors.textRole.muted }]}>{resource.provider} · {accessLabel(resource)}</Text>
              </View>
              {placeInResource(resource.sourceProvenance?.locator) ? (
                <Text style={[styles.description, { color: colors.textRole.secondary }]}>Where to start: {placeInResource(resource.sourceProvenance?.locator)}</Text>
              ) : null}
              {resource.description ? (
                <Text style={[styles.description, { color: colors.textRole.secondary }]} numberOfLines={3}>Why this resource is here: {resource.description}</Text>
              ) : null}
            </View>
          ))}
        </View>
        {compactResources.length > 4 ? <Pressable accessibilityRole="button" accessibilityState={{ expanded }} onPress={() => setExpandedStages((current) => ({ ...current, compact: !expanded }))} style={[styles.moreButton, { borderColor: colors.borderRole.subtle }]}><Text style={[styles.moreText, { color: colors.accentRole.action }]}>{expanded ? "Show fewer resources" : `See all ${compactResources.length} resources`}</Text></Pressable> : null}
      </View>
    );
  }

  return (
      <View testID={testID} style={[styles.container, style]}>
      <SectionLabel>{title}</SectionLabel>
      <Text style={[styles.intro, { color: colors.textRole.muted }]}>
        Each link is shown for the specific programme, field, skill, tool or role it supports. Check its note to see why it is relevant and what it helps you explore.
      </Text>
       {grouped.map((group) => {
         const expanded = Boolean(expandedStages[group.label]);
         const visibleResources = expanded ? group.resources : group.resources.slice(0, 4);
         return (
         <View key={group.label} style={styles.group}>
          <Text style={[styles.groupLabel, { color: colors.textRole.muted }]}>
            {group.label}
          </Text>
          <Text style={[styles.groupDescription, { color: colors.textRole.secondary }]}>{group.description}</Text>
           {visibleResources.map((resource) => (
            <Pressable
              key={`${resource.resourceType}|${resource.targetName}|${resource.provider}`}
              accessibilityRole="link"
               onPress={undefined}
              style={({ pressed }) => [
                styles.resource,
                {
                  backgroundColor: pressed ? colors.surface.subtle : colors.surface.raised,
                  borderColor: colors.borderRole.subtle,
                },
              ]}
            >
              <View style={styles.copy}>
                <Text style={[styles.name, { color: colors.textRole.primary }, CompassFonts.bodySemibold]}>
                  {resourceTitle(resource)}
                </Text>
                <LearningResourceBadge resource={resource} />
                <Text style={[styles.meta, { color: colors.textRole.muted }]}>
                  {resourceKind(resource)} · {resource.provider} · {accessLabel(resource)}
                </Text>
                {placeInResource(resource.sourceProvenance?.locator) ? (
                  <Text style={[styles.description, { color: colors.textRole.secondary }]}>Where to start: {placeInResource(resource.sourceProvenance?.locator)}</Text>
                ) : null}
                {resource.description ? (
                  <Text style={[styles.description, { color: colors.textRole.secondary }]} numberOfLines={3}>
                    Why this resource is here: {resource.description}
                  </Text>
                ) : null}
                {saveAnswer(resource)}
              </View>
              <View style={styles.actions}>
                <ExternalLinkGuard url={resource.url} label={openLabel(resource)} description={resource.description || `This opens the resource recorded for ${resourceTitle(resource)}.`} textStyle={[styles.open, { color: colors.accentRole.action }]} />
                <Pressable
                  accessibilityRole="button"
                  onPress={(event) => {
                    event?.stopPropagation?.();
                    void saveResource(resource);
                  }}
                  accessibilityLabel={wordFor(resource.url) === "Save" ? "Save resource" : `Resource ${wordFor(resource.url).toLowerCase()}`}
                  accessibilityState={{ disabled: wordFor(resource.url) !== "Save" }}
                  style={styles.saveButton}
                >
                  <Text style={[styles.saveText, { color: colors.accentRole.action }]}>{wordFor(resource.url)}</Text>
                </Pressable>
              </View>
            </Pressable>
           ))}
           {group.resources.length > 4 ? <Pressable accessibilityRole="button" accessibilityState={{ expanded }} onPress={() => setExpandedStages((current) => ({ ...current, [group.label]: !expanded }))} style={[styles.moreButton, { borderColor: colors.borderRole.subtle }]}><Text style={[styles.moreText, { color: colors.accentRole.action }]}>{expanded ? "Show fewer resources" : `See all ${group.resources.length} resources`}</Text></Pressable> : null}
         </View>
         );
       })}
    </View>
  );
}

export default LearningResourcesBlock;

const styles = StyleSheet.create({
  container: { gap: Spacing.md },
  compactContainer: { gap: Spacing.sm, paddingTop: Spacing.xs },
  compactTitle: { fontSize: 16, lineHeight: 22 },
  compactIntro: { fontSize: 14, lineHeight: 20 },
  compactRows: { gap: Spacing.sm },
  compactResource: { gap: 4 },
  compactMeta: { flexDirection: "row", alignItems: "center", flexWrap: "wrap", gap: Spacing.xs, paddingLeft: Spacing.xs },
  buttonList: { flexDirection: "row", flexWrap: "wrap", gap: Spacing.sm },
  resourceButton: { minHeight: 46, flexDirection: "row", alignItems: "center", justifyContent: "center", borderWidth: 1, borderRadius: Radius.md, paddingHorizontal: Spacing.md, paddingVertical: Spacing.sm },
  resourceButtonText: { fontSize: FontSize.sm, fontWeight: "800", textDecorationLine: "none" },
  intro: {
    fontSize: FontSize.sm,
    lineHeight: FontSize.sm * 1.45,
    marginTop: -Spacing.xs,
  },
  group: { gap: Spacing.sm },
  groupLabel: {
    fontSize: FontSize.xs,
    fontWeight: FontWeight.semibold,
    letterSpacing: 0.8,
    textTransform: "uppercase",
  },
  groupDescription: { fontSize: FontSize.sm, lineHeight: FontSize.sm * 1.4, marginTop: -Spacing.xs },
  resource: {
    alignItems: "center",
    borderRadius: Radius.md,
    borderWidth: StyleSheet.hairlineWidth,
    flexDirection: "row",
    gap: Spacing.sm,
    minHeight: 58,
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.sm,
  },
  copy: { flex: 1, gap: 2 },
  actions: { alignItems: "flex-end", gap: Spacing.xs },
  name: { fontSize: FontSize.sm, lineHeight: FontSize.sm * 1.3 },
  meta: { fontSize: FontSize.xs, lineHeight: FontSize.xs * 1.3 },
  description: { fontSize: FontSize.xs, lineHeight: FontSize.xs * 1.35 },
  open: { fontSize: FontSize.xs, fontWeight: FontWeight.semibold, textDecorationLine: "underline" },
  saveButton: { paddingVertical: 3, paddingHorizontal: 2 },
  saveText: { fontSize: FontSize.xs, fontWeight: FontWeight.semibold },
  saveNotice: { fontSize: FontSize.sm, lineHeight: FontSize.sm * 1.4 },
  moreButton: { alignSelf: "flex-start", borderRadius: Radius.md, borderWidth: 1, paddingHorizontal: Spacing.md, paddingVertical: Spacing.sm },
  moreText: { fontSize: FontSize.xs, fontWeight: FontWeight.semibold },
});
