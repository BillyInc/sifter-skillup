import React from "react";
import { Feather } from "@expo/vector-icons";
import { Text, View, StyleSheet } from "react-native";
import { CompassFonts, FontSize, Radius, Spacing, useTheme } from "@/theme";
import type { DomainStudentOrientation } from "@/types/career";

export interface HierarchyOrientationCardProps {
  level: "area" | "role";
  title: string;
  parentLabel: string;
  summary?: string | null;
  description?: string | null;
  workContext?: Array<{ name: string; frequency?: string; share?: number }>;
  activities?: string[];
  orientation?: DomainStudentOrientation;
  /** The page has already said the title and `alreadySaid`. Only what that leaves out is shown. */
  detailsOnly?: boolean;
  alreadySaid?: string;
}

const normaliseCopy = (value?: string | null) => (value ?? "").trim().replace(/\s+/g, " ").toLocaleLowerCase();
/** Text that is not in `said` in full. A shortened version does not count. */
const addsTo = (said: string | undefined, text?: string | null) => Boolean(normaliseCopy(text)) && !normaliseCopy(said).includes(normaliseCopy(text));

/** Whether the card has anything left to show once the page has said `alreadySaid`. */
export function orientationAdds({ alreadySaid, description, workContext, orientation }: Pick<HierarchyOrientationCardProps, "alreadySaid" | "description" | "workContext" | "orientation">): boolean {
  const { shortIntro, whatItStudies, whatPeopleDo, questions, outputs, howWorkHappens, whereProgrammeFits, decisionGuide, sourceNote } = orientation ?? {};
  return [description, shortIntro, whatItStudies, whatPeopleDo].some((text) => addsTo(alreadySaid, text))
    || [questions, outputs, howWorkHappens, workContext, whereProgrammeFits, decisionGuide, sourceNote].some((value) => Boolean(value?.length));
}

/** Shared, source-grounded orientation for subgroup and role routes. */
export function HierarchyOrientationCard({
  level,
  title,
  parentLabel,
  summary,
  description,
  workContext = [],
  activities = [],
  orientation,
  detailsOnly = false,
  alreadySaid,
}: HierarchyOrientationCardProps) {
  const { colors } = useTheme();
  const cleanWorkContext = Array.from(
    new Map(
      workContext
        .map((item) => ({
          ...item,
          name: item.name.trim(),
          frequency: item.frequency?.trim(),
        }))
        .filter((item) => item.name)
        .map((item) => [item.name.toLocaleLowerCase(), item]),
    ).values(),
  ).slice(0, 5);
  const cleanActivities = Array.from(new Set(activities.map((item) => item.trim()).filter(Boolean))).slice(0, 4);
  const questions = Array.from(new Set((orientation?.questions ?? []).map((item) => item.trim()).filter(Boolean))).slice(0, 4);
  const outputs = Array.from(new Set((orientation?.outputs ?? []).map((item) => item.trim()).filter(Boolean))).slice(0, 4);
  const workSequence = Array.from(new Set((orientation?.howWorkHappens ?? []).map((item) => item.trim()).filter(Boolean))).slice(0, 5);
  const summaryCopy = normaliseCopy(summary);
  const studiesCopy = normaliseCopy(orientation?.whatItStudies);
  const peopleDoCopy = normaliseCopy(orientation?.whatPeopleDo);
  const descriptionCopy = normaliseCopy(description);
  // With details only, a text is left out when the page has said all of it.
  const isNew = (copy: string) => detailsOnly ? addsTo(alreadySaid, copy) : copy !== summaryCopy;
  const showSummary = Boolean(summaryCopy) && (!detailsOnly || (isNew(summaryCopy) && ![studiesCopy, peopleDoCopy, descriptionCopy].includes(summaryCopy)));
  const showStudies = Boolean(orientation?.whatItStudies && isNew(studiesCopy));
  const showPeopleDo = Boolean(orientation?.whatPeopleDo && isNew(peopleDoCopy));
  const showDescription = Boolean(descriptionCopy && isNew(descriptionCopy) && descriptionCopy !== studiesCopy && descriptionCopy !== peopleDoCopy);
  const area = level === "area";

  return (
    <View style={[styles.card, { borderColor: colors.borderRole.subtle, backgroundColor: colors.surface.raised }]}>
      {detailsOnly ? null : <View style={styles.heading}>
        <View style={[styles.icon, { backgroundColor: colors.accentRole.action + "18" }]}>
          <Feather name={area ? "grid" : "user"} size={18} color={colors.accentRole.action} />
        </View>
        <View style={styles.headingCopy}>
          <Text style={[styles.label, { color: colors.textRole.muted }]}>{area ? "Understand this specialisation" : "Understand this job"}</Text>
          <Text style={[styles.title, { color: colors.textRole.primary }, CompassFonts.bodySemibold]}>{title}</Text>
        </View>
      </View>}

      {showSummary ? <Text style={[styles.copy, { color: colors.textRole.secondary }]}>{summary}</Text> : null}
      {showDescription ? <Subsection title={area ? "Specialisation overview" : "Job overview"} colors={colors}><Text style={[styles.copy, { color: colors.textRole.secondary }]}>{description}</Text></Subsection> : null}
      {!detailsOnly && !showSummary && !showStudies && !showPeopleDo && !showDescription ? <Text style={[styles.copy, { color: colors.textRole.secondary }]}>
        {area
          ? `${title} is a focused route inside ${parentLabel}. Open the learning path below to see the capabilities, tools and qualifications recorded for it.`
          : `${title} is a job in ${parentLabel}. We do not have a description of the work yet.`}
      </Text> : null}
      {area && !detailsOnly ? <Text style={[styles.note, { color: colors.textRole.muted }]}>This specialisation keeps the foundation of {parentLabel} and adds a more focused way to study or work. Jobs belong inside this specialisation.</Text> : null}

      {showStudies ? <Subsection title={area ? "What this specialisation focuses on" : "What this job focuses on"} colors={colors}><Text style={[styles.copy, { color: colors.textRole.secondary }]}>{orientation?.whatItStudies}</Text></Subsection> : null}
      {showPeopleDo ? <Subsection title={area ? "What people do in this specialisation" : "What people do in this job"} colors={colors}><Text style={[styles.copy, { color: colors.textRole.secondary }]}>{orientation?.whatPeopleDo}</Text></Subsection> : null}

      {questions.length ? <Subsection title="Questions this path can help answer" colors={colors}>{questions.map((question) => <View key={question} style={styles.row}><Feather name="help-circle" size={14} color={colors.accentRole.action} /><Text style={[styles.copy, { color: colors.textRole.secondary }]}>{question}</Text></View>)}</Subsection> : null}
      {outputs.length ? <Subsection title="What the work can produce" colors={colors}>{outputs.map((output) => <View key={output} style={styles.row}><Feather name="file-text" size={14} color={colors.accentRole.action} /><Text style={[styles.copy, { color: colors.textRole.secondary }]}>{output}</Text></View>)}</Subsection> : null}
      {workSequence.length ? <Subsection title="How the work usually happens" colors={colors}>{workSequence.map((step, index) => <View key={step} style={styles.row}><View style={[styles.stepNumber, { backgroundColor: colors.accentRole.action }]}><Text style={styles.stepNumberText}>{index + 1}</Text></View><Text style={[styles.copy, { color: colors.textRole.secondary }]}>{step}</Text></View>)}</Subsection> : null}
      {cleanWorkContext.length ? <Subsection title="Work settings and conditions" colors={colors}>{cleanWorkContext.map((item) => <View key={item.name} style={styles.row}><Feather name="briefcase" size={14} color={colors.accentRole.action} /><Text style={[styles.copy, { color: colors.textRole.secondary }]}>{item.name}{item.frequency ? ` — ${item.frequency}` : ""}</Text></View>)}</Subsection> : null}
      {cleanActivities.length ? <Subsection title="Work activities recorded for this job" colors={colors}>{cleanActivities.map((activity) => <View key={activity} style={styles.row}><Feather name="check" size={14} color={colors.accentRole.action} /><Text style={[styles.copy, { color: colors.textRole.secondary }]}>{activity}</Text></View>)}</Subsection> : null}
      {orientation?.whereProgrammeFits ? <View style={styles.highlight}><Text style={[styles.subheading, { color: colors.textRole.primary }, CompassFonts.bodySemibold]}>How it connects to your programme</Text><Text style={[styles.copy, { color: colors.textRole.secondary }]}>{orientation.whereProgrammeFits}</Text></View> : null}
      {orientation?.decisionGuide ? <Subsection title="Could this path suit you?" colors={colors}><Text style={[styles.copy, { color: colors.textRole.secondary }]}>{orientation.decisionGuide}</Text></Subsection> : null}
      {orientation?.sourceNote ? <Text style={[styles.note, { color: colors.textRole.muted }]}>Reference basis: {orientation.sourceNote}</Text> : null}
    </View>
  );
}

function Subsection({ title, colors, children }: { title: string; colors: ReturnType<typeof useTheme>["colors"]; children: React.ReactNode }) {
  return <View style={styles.subsection}><Text style={[styles.subheading, { color: colors.textRole.primary }, CompassFonts.bodySemibold]}>{title}</Text>{children}</View>;
}

const styles = StyleSheet.create({
  card: { borderWidth: 1, borderRadius: Radius.lg, padding: Spacing.lg, gap: Spacing.sm },
  heading: { flexDirection: "row", alignItems: "center", gap: Spacing.sm },
  icon: { width: 38, height: 38, borderRadius: Radius.md, alignItems: "center", justifyContent: "center" },
  headingCopy: { flex: 1, gap: 2 },
  label: { fontSize: FontSize.xs, letterSpacing: 0.75, fontWeight: "800" },
  title: { fontSize: 20, lineHeight: 27 },
  copy: { fontSize: 16, lineHeight: 24 },
  note: { fontSize: 16, lineHeight: 24 },
  subsection: { gap: Spacing.xs, paddingTop: Spacing.xs },
  subheading: { fontSize: 18, lineHeight: 25 },
  row: { flexDirection: "row", alignItems: "flex-start", gap: Spacing.xs },
  stepNumber: { width: 22, height: 22, borderRadius: Radius.full, alignItems: "center", justifyContent: "center" },
  stepNumberText: { color: "#FFFFFF", fontSize: FontSize.xs, fontWeight: "800" },
  highlight: { borderLeftWidth: 3, paddingLeft: Spacing.sm, gap: Spacing.xs },
});

export default HierarchyOrientationCard;
