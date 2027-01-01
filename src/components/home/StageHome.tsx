/**
 * Stage-aware primary block for the student Home (blueprint sections 5-7).
 * Pure presentation: the screen decides the stage and supplies every href.
 */
import React from "react";
import { View, Text, StyleSheet, TouchableOpacity } from "react-native";
import { Feather } from "@expo/vector-icons";
import { useTheme, Spacing, Radius, FontSize, CompassFonts } from "../../theme";
import { WRAP_LONG_WORDS } from "../../theme/wrapText";
import { SubjectNotice } from "./SubjectNotice";
import type {
  SubjectReadiness,
  HomeStageInfo,
  HomeRoute,
  HomeConnectionGroup,
} from "../../lib/homeStage";

export interface StageHomeProps {
  stage: HomeStageInfo;
  routes: HomeRoute[];
  /** "Because you selected ..." for the subject-based routes, when it exists. */
  subjectReason: string | null;
  /** Undergraduate only. */
  programme?: { university: string | null; programme: string | null };
  programmeHref?: string | null;
  onOpenRoute: (route: HomeRoute) => void;
  onOpenProgramme: () => void;
  onEditStage: () => void;
  /** Undergraduate only: the programme's existing domain links, by relationship. */
  connections?: HomeConnectionGroup[];
  onOpenDomain?: (domainId: string, matchType: string) => void;
  /** Derived from the saved subject lists; drives the reduced-guidance notice. */
  subjectReadiness?: SubjectReadiness;
  /** Opens the existing subject matcher in subject mode ("Add or edit subjects"). */
  onAddSubjects?: () => void;
  /** SS1 to SS3 and JAMB, once the saved subjects are enough: the programmes that fit them. */
  matches?: React.ReactNode;
}

const HEADINGS: Record<HomeStageInfo["key"], { title: string; body: string }> =
  {
    early_secondary: {
      title: "Where would you like to start?",
      body: "Use your subjects, or start with a programme you are curious about.",
    },
    admission: {
      title: "What do you know already?",
      body: "You can change your answer at any time.",
    },
    undergraduate: {
      title: "Your programme",
      body: "Read what it covers, or change it here.",
    },
  };

export function StageHome(props: StageHomeProps) {
  const { colors } = useTheme();
  const { stage } = props;
  const answered = Boolean(props.matches);
  // The answer already stands above, so the way to ask for it is not offered again.
  const routes = answered ? props.routes.filter((route) => route.mode !== "subjects") : props.routes;
  const head = HEADINGS[stage.key];
  const programmeName = props.programme?.programme ?? null;
  const card = {
    backgroundColor: colors.surface.raised,
    borderColor: colors.borderRole.subtle,
  };

  return (
    <View style={homeStyles.wrap} testID="stage-home">
      <View style={[homeStyles.stageStrip, card]}>
        <View style={{ flex: 1 }}>
          <Text
            style={[
              homeStyles.eyebrow,
              { color: colors.textRole.muted },
              CompassFonts.bodyBold,
            ]}
          >
            My learning stage
          </Text>
          <Text
            style={[
              homeStyles.stageValue,
              { color: colors.textRole.primary },
              CompassFonts.displayBold,
            ]}
            testID="stage-label"
          >
            {stage.label}
          </Text>
        </View>
        <TouchableOpacity
          accessibilityRole="button"
          accessibilityLabel="Edit my learning stage"
          activeOpacity={0.7}
          onPress={props.onEditStage}
          style={homeStyles.edit}
          testID="stage-edit"
        >
          <Text
            style={[
              homeStyles.editText,
              { color: colors.accentRole.action },
              CompassFonts.bodyBold,
            ]}
          >
            Edit
          </Text>
        </TouchableOpacity>
      </View>

      {stage.key !== "undergraduate" && props.subjectReadiness && props.onAddSubjects ? (
        <SubjectNotice
          readiness={props.subjectReadiness}
          onAdd={props.onAddSubjects}
          testID="home-subject-notice"
        />
      ) : null}

      {props.matches}
      {stage.key === "undergraduate" && props.connections?.length ? (
        <ProgrammeConnections
          groups={props.connections}
          onOpenDomain={props.onOpenDomain}
          title={programmeName ? `Where can ${programmeName} take you?` : undefined}
        />
      ) : null}

      <View style={[homeStyles.primary, card]}>
        <Text
          accessibilityRole="header"
          style={[
            homeStyles.title,
            { color: colors.textRole.primary },
            CompassFonts.displayBold,
          ]}
        >
          {answered ? "Or start from a programme" : head.title}
        </Text>
        {answered ? null : <Text
          style={[
            homeStyles.body,
            { color: colors.textRole.secondary },
            CompassFonts.body,
          ]}
        >
          {head.body}
        </Text>}

        {stage.key === "undergraduate" ? (
          <UndergraduateProgramme {...props} />
        ) : (
          <View
            style={[
              homeStyles.routes,
              stage.key === "early_secondary" && homeStyles.routesRow,
            ]}
          >
            {routes.map((route, i) => {
              const reason =
                route.mode === "subjects" ? props.subjectReason : null;
              return (
                <TouchableOpacity
                  key={route.key}
                  accessibilityRole="button"
                  accessibilityLabel={route.title}
                  activeOpacity={0.85}
                  onPress={() => props.onOpenRoute(route)}
                  style={[
                    homeStyles.route,
                    stage.key === "early_secondary" && homeStyles.routeHalf,
                    {
                      borderColor: colors.borderRole.subtle,
                      backgroundColor: colors.surface.base,
                    },
                  ]}
                  testID={`home-route-${route.key}`}
                >
                  {stage.key === "admission" && !answered ? (
                    <Text
                      style={[
                        homeStyles.routeNum,
                        { color: colors.accentRole.action },
                        CompassFonts.displayBold,
                      ]}
                    >
                      {i + 1}
                    </Text>
                  ) : null}
                  <View style={{ flex: 1, gap: 2 }}>
                    <Text
                      style={[
                        homeStyles.routeTitle,
                        { color: colors.textRole.primary },
                        CompassFonts.bodyBold,
                      ]}
                    >
                      {route.title}
                    </Text>
                    <Text
                      style={[
                        homeStyles.body,
                        { color: colors.textRole.muted },
                        CompassFonts.body,
                      ]}
                    >
                      {route.body}
                    </Text>
                    {reason ? (
                      <Text
                        style={[
                          homeStyles.reason,
                          { color: colors.textRole.secondary },
                          CompassFonts.body,
                        ]}
                      >
                        {reason}
                      </Text>
                    ) : null}
                  </View>
                  <Feather
                    name="arrow-right"
                    size={18}
                    color={colors.textRole.muted}
                  />
                </TouchableOpacity>
              );
            })}
          </View>
        )}
        {!answered && stage.key !== "undergraduate" &&
        props.subjectReadiness?.status === "ready" &&
        props.onAddSubjects ? (
          <TouchableOpacity
            accessibilityRole="button"
            accessibilityLabel="Add or edit subjects"
            activeOpacity={0.7}
            onPress={props.onAddSubjects}
            style={homeStyles.cardLink}
            testID="home-edit-subjects"
          >
            <Text
              style={[
                homeStyles.editText,
                { color: colors.accentRole.action },
                CompassFonts.bodyBold,
              ]}
            >
              Add or edit subjects
            </Text>
          </TouchableOpacity>
        ) : null}
      </View>

    </View>
  );
}

/** How many fields of each kind show before the rest are asked for. */
const FIRST_FIELDS = 5;

export function ProgrammeConnections({
  groups,
  onOpenDomain,
  title = "Fields you can go into",
  body = "Choose a field to see what people do in it and its jobs. These are directions to look at, not promises.",
  testID = "home-connections",
}: {
  groups: HomeConnectionGroup[];
  onOpenDomain?: (domainId: string, matchType: string) => void;
  title?: string;
  body?: string;
  testID?: string;
}) {
  const { colors } = useTheme();
  const [open, setOpen] = React.useState<ReadonlySet<string>>(new Set());
  return (
    <View
      style={[
        homeStyles.primary,
        {
          backgroundColor: colors.surface.raised,
          borderColor: colors.borderRole.subtle,
        },
      ]}
      testID={testID}
    >
      <Text
        accessibilityRole="header"
        style={[
          homeStyles.title,
          { color: colors.textRole.primary },
          CompassFonts.displayBold,
        ]}
      >
        {title}
      </Text>
      <Text
        style={[
          homeStyles.body,
          { color: colors.textRole.secondary },
          CompassFonts.body,
        ]}
      >
        {body}
      </Text>
      {groups.map((group) => {
        const all = open.has(group.key) || group.domains.length <= FIRST_FIELDS + 1;
        return (
        <View
          key={group.key}
          style={homeStyles.tier}
          testID={`home-connections-${group.key}`}
        >
          <Text
            style={[
              homeStyles.routeTitle,
              { color: colors.textRole.primary },
              CompassFonts.bodyBold,
            ]}
          >
            {group.title} · {group.domains.length}
          </Text>
          <Text
            style={[
              homeStyles.body,
              { color: colors.textRole.muted },
              CompassFonts.body,
            ]}
          >
            {group.hint}
          </Text>
          <View style={homeStyles.chips}>
            {(all ? group.domains : group.domains.slice(0, FIRST_FIELDS)).map((d) => (
              <TouchableOpacity
                key={d.domainId}
                accessibilityRole="button"
                accessibilityLabel={`${d.domainName}, ${group.title} link`}
                activeOpacity={0.85}
                onPress={() => onOpenDomain?.(d.domainId, group.key)}
                style={[
                  homeStyles.chip,
                  {
                    borderColor: colors.borderRole.control,
                    backgroundColor: colors.surface.base,
                  },
                ]}
                testID={`home-domain-${d.domainId}`}
              >
                <Text
                  style={[
                    homeStyles.chipText,
                    { color: colors.textRole.primary },
                    CompassFonts.bodyMedium,
                  ]}
                >
                  {d.domainName}
                </Text>
              </TouchableOpacity>
            ))}
            {all ? null : (
              <TouchableOpacity
                accessibilityRole="button"
                accessibilityLabel={`Show all ${group.domains.length} fields: ${group.title}`}
                onPress={() => setOpen((now) => new Set(now).add(group.key))}
                style={homeStyles.cardLink}
                testID={`home-connections-${group.key}-all`}
              >
                <Text style={[homeStyles.editText, { color: colors.accentRole.action }, CompassFonts.bodyBold]}>
                  Show all {group.domains.length}
                </Text>
              </TouchableOpacity>
            )}
          </View>
        </View>
        );
      })}
    </View>
  );
}

export function SkillsMatcherCard({
  onOpen,
  heading = "Start from what you can do",
  body = "Add skills you have or want to learn and see the fields and jobs they could connect to.",
  testID = "home-skills-matcher",
}: {
  onOpen: () => void;
  heading?: string;
  body?: string;
  testID?: string;
}) {
  const { colors } = useTheme();
  return (
    <TouchableOpacity
      accessibilityRole="button"
      accessibilityLabel="Skills Matcher. See where your skills could connect to fields and jobs."
      activeOpacity={0.88}
      onPress={onOpen}
      style={[
        homeStyles.route,
        {
          backgroundColor: colors.surface.raised,
          borderColor: colors.borderRole.subtle,
        },
      ]}
      testID={testID}
    >
      <Feather name="compass" size={22} color={colors.accentRole.action} />
      <View style={{ flex: 1, gap: 2 }}>
        <Text
          style={[
            homeStyles.eyebrow,
            { color: colors.accentRole.action },
            CompassFonts.bodyBold,
          ]}
        >
          Skills Matcher
        </Text>
        <Text
          style={[
            homeStyles.routeTitle,
            { color: colors.textRole.primary },
            CompassFonts.bodyBold,
          ]}
        >
          {heading}
        </Text>
        <Text
          style={[
            homeStyles.body,
            { color: colors.textRole.muted },
            CompassFonts.body,
          ]}
        >
          {body}
        </Text>
      </View>
      <Feather name="arrow-right" size={18} color={colors.textRole.muted} />
    </TouchableOpacity>
  );
}

function UndergraduateProgramme(props: StageHomeProps) {
  const { colors } = useTheme();
  const { programme, programmeHref } = props;
  const hasProgramme = Boolean(programme?.programme);
  return (
    <View style={homeStyles.routes}>
      {hasProgramme ? (
        <Text
          style={[
            homeStyles.routeTitle,
            { color: colors.textRole.primary },
            CompassFonts.bodyBold,
          ]}
          testID="home-programme"
        >
          {[programme?.university, programme?.programme]
            .filter(Boolean)
            .join(" · ")}
        </Text>
      ) : (
        <Text
          style={[
            homeStyles.body,
            { color: colors.textRole.muted },
            CompassFonts.body,
          ]}
        >
          No programme is saved yet. Add your university and programme to see
          where it connects.
        </Text>
      )}
      <View style={homeStyles.actions}>
        {hasProgramme && programmeHref ? (
          <TouchableOpacity
            accessibilityRole="button"
            accessibilityLabel={`See what you learn in ${programme?.programme}`}
            activeOpacity={0.85}
            onPress={props.onOpenProgramme}
            style={[homeStyles.cta, { backgroundColor: colors.accentRole.action }]}
            testID="home-open-programme"
          >
            <Text style={[homeStyles.ctaText, CompassFonts.bodyBold]}>
              See what you learn
            </Text>
          </TouchableOpacity>
        ) : null}
        <TouchableOpacity
          accessibilityRole="button"
          accessibilityLabel={
            hasProgramme ? "Edit details" : "Add programme details"
          }
          activeOpacity={0.7}
          onPress={props.onEditStage}
          style={homeStyles.cardLink}
          testID="home-edit-programme"
        >
          <Text
            style={[
              homeStyles.editText,
              { color: colors.accentRole.action },
              CompassFonts.bodyBold,
            ]}
          >
            {hasProgramme ? "Edit details" : "Add programme details"}
          </Text>
        </TouchableOpacity>
      </View>
    </View>
  );
}

export const homeStyles = StyleSheet.create({
  wrap: { gap: Spacing.sm },
  stageStrip: {
    flexDirection: "row",
    alignItems: "center",
    borderWidth: 1,
    borderRadius: Radius.lg,
    paddingVertical: Spacing.sm,
    paddingHorizontal: Spacing.md,
  },
  eyebrow: {
    fontSize: FontSize.md,
    letterSpacing: 0.5,
    textTransform: "uppercase",
  },
  stageValue: { fontSize: FontSize.lg },
  edit: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    minHeight: 44,
    minWidth: 44,
    justifyContent: "center",
    paddingHorizontal: Spacing.sm,
  },
  editText: { fontSize: FontSize.md },
  primary: {
    borderWidth: 1,
    borderRadius: Radius.lg,
    padding: Spacing.md,
    gap: Spacing.sm,
  },
  title: { fontSize: FontSize.xl },
  body: { fontSize: FontSize.md, lineHeight: FontSize.md * 1.5 },
  routes: { gap: Spacing.sm },
  route: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.md,
    borderWidth: 1,
    borderRadius: Radius.md,
    padding: Spacing.md,
    minHeight: 64,
  },
  routesRow: { flexDirection: "row", flexWrap: "wrap" },
  routeHalf: { flex: 1, flexBasis: 260, minWidth: 0 },
  routeNum: { fontSize: FontSize.xl, width: 24, textAlign: "center" },
  routeTitle: { fontSize: FontSize.md },
  reason: { fontSize: FontSize.md, fontStyle: "italic" },
  actions: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    gap: Spacing.md,
  },
  cta: {
    minHeight: 44,
    borderRadius: Radius.md,
    paddingHorizontal: Spacing.lg,
    justifyContent: "center",
  },
  ctaText: { color: "#fff", fontSize: FontSize.md },
  cardLink: { minHeight: 44, justifyContent: "center" },
  tier: { gap: 4, marginTop: Spacing.xs },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: Spacing.xs },
  chip: {
    minHeight: 44,
    justifyContent: "center",
    borderWidth: 1,
    borderRadius: Radius.md,
    paddingHorizontal: Spacing.md,
    // A long domain name wraps inside its chip instead of running off the card.
    maxWidth: "100%",
  },
  chipText: { fontSize: FontSize.md, flexShrink: 1, ...WRAP_LONG_WORDS },
});
