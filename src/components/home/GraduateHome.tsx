/**
 * Graduate Home. A graduate is a distinct user type, not an undergraduate
 * variant: the page starts from a completed programme OR from skills, tools
 * and methods, and keeps those two kinds of connection apart.
 * Pure presentation: the screen supplies data and every handler.
 */
import React from "react";
import { View, Text, TouchableOpacity, ActivityIndicator } from "react-native";
import { Feather } from "@expo/vector-icons";
import { useTheme, CompassFonts } from "../../theme";
import type { HomeConnectionGroup } from "../../lib/homeStage";
import {
  GRADUATE_CONNECTION_NOTES,
  GRADUATE_RELATIONSHIP_NOTE,
  GRADUATE_SKILLS_NOTE,
  type GraduateConnectionsStatus,
} from "../../lib/graduateHome";
import { ProgrammeConnections, SkillsMatcherCard, homeStyles as styles } from "./StageHome";

export interface GraduateHomeProps {
  programme: { university: string | null; programme: string | null };
  programmeHref: string | null;
  connections: HomeConnectionGroup[];
  connectionsStatus: GraduateConnectionsStatus;
  onOpenProgramme: () => void;
  /** Restarts setup from the starting-point chooser; saved answers are not pre-filled. */
  onStartOver: () => void;
  /** Re-requests the programme's domain links after a failed load. */
  onRetryConnections: () => void;
  onOpenDomain: (domainId: string, matchType: string) => void;
  onOpenSkillsMatcher: () => void;
  onOpenSaved: () => void;
}

export function GraduateHome(props: GraduateHomeProps) {
  const { colors } = useTheme();
  const { programme, connectionsStatus } = props;
  const card = {
    backgroundColor: colors.surface.raised,
    borderColor: colors.borderRole.subtle,
  };
  const note =
    connectionsStatus === "ready" || connectionsStatus === "loading"
      ? null
      : GRADUATE_CONNECTION_NOTES[connectionsStatus];

  return (
    <View style={styles.wrap} testID="graduate-home">
      <View style={[styles.stageStrip, card]}>
        <View style={{ flex: 1 }}>
          <Text style={[styles.eyebrow, { color: colors.textRole.muted }, CompassFonts.bodyBold]}>
            I am a
          </Text>
          <Text
            style={[styles.stageValue, { color: colors.textRole.primary }, CompassFonts.displayBold]}
            testID="graduate-label"
          >
            Graduate
          </Text>
        </View>
        <TouchableOpacity
          accessibilityRole="button"
          accessibilityLabel="Start over and choose my starting point again"
          activeOpacity={0.7}
          onPress={props.onStartOver}
          style={styles.edit}
          testID="graduate-start-over"
        >
          <Text style={[styles.editText, { color: colors.accentRole.action }, CompassFonts.bodyBold]}>
            Start over
          </Text>
        </TouchableOpacity>
      </View>

      <View style={[styles.primary, card]}>
        <Text
          accessibilityRole="header"
          style={[styles.title, { color: colors.textRole.primary }, CompassFonts.displayBold]}
        >
          Your education and skills can connect to more than one career direction
        </Text>
        <Text style={[styles.body, { color: colors.textRole.secondary }, CompassFonts.body]}>
          Start from the programme you completed, or from the skills, tools and
          methods you have gained. Connections are possible routes, not
          guaranteed outcomes.
        </Text>
      </View>

      <View style={[styles.primary, card]} testID="graduate-programme">
        <Text
          accessibilityRole="header"
          style={[styles.eyebrow, { color: colors.accentRole.action }, CompassFonts.bodyBold]}
        >
          Start from my programme
        </Text>
        {programme.programme ? (
          <Text
            style={[styles.routeTitle, { color: colors.textRole.primary }, CompassFonts.bodyBold]}
            testID="graduate-programme-name"
          >
            {[programme.university, programme.programme].filter(Boolean).join(" · ")}
          </Text>
        ) : null}
        {connectionsStatus === "loading" ? (
          <View
            accessibilityRole="progressbar"
            accessibilityLabel="Loading programme connections"
            accessibilityLiveRegion="polite"
          >
            <ActivityIndicator color={colors.accentRole.action} />
          </View>
        ) : null}
        {note ? (
          <Text
            style={[styles.body, { color: colors.textRole.muted }, CompassFonts.body]}
            accessibilityLiveRegion="polite"
            testID="graduate-programme-note"
          >
            {note}
          </Text>
        ) : null}
        <View style={styles.actions}>
          {programme.programme && props.programmeHref ? (
            <TouchableOpacity
              accessibilityRole="button"
              accessibilityLabel="Open programme intelligence"
              activeOpacity={0.85}
              onPress={props.onOpenProgramme}
              style={[styles.cta, { backgroundColor: colors.accentRole.action }]}
              testID="graduate-open-programme"
            >
              <Text style={[styles.ctaText, CompassFonts.bodyBold]}>Open programme intelligence</Text>
            </TouchableOpacity>
          ) : null}
          {connectionsStatus === "unavailable" ? (
            <TouchableOpacity
              accessibilityRole="button"
              accessibilityLabel="Try loading the programme connections again"
              activeOpacity={0.7}
              onPress={props.onRetryConnections}
              style={styles.cardLink}
              testID="graduate-retry-connections"
            >
              <Text style={[styles.editText, { color: colors.accentRole.action }, CompassFonts.bodyBold]}>
                Try again
              </Text>
            </TouchableOpacity>
          ) : null}
        </View>
      </View>

      {connectionsStatus === "ready" ? (
        <>
          <ProgrammeConnections
            groups={props.connections}
            onOpenDomain={props.onOpenDomain}
            title="Programme connections"
            body="The domains recorded as linked to your programme, grouped by how closely they connect. Choose one to see its roles."
            testID="graduate-connections"
          />
          <Text
            style={[styles.body, { color: colors.textRole.muted }, CompassFonts.body]}
            testID="graduate-relationship-note"
          >
            {GRADUATE_RELATIONSHIP_NOTE}
          </Text>
        </>
      ) : null}

      <View style={[styles.primary, card]} testID="graduate-skills">
        <Text
          accessibilityRole="header"
          style={[styles.eyebrow, { color: colors.accentRole.action }, CompassFonts.bodyBold]}
        >
          Start from my skills
        </Text>
        <Text style={[styles.body, { color: colors.textRole.muted }, CompassFonts.body]}>
          {GRADUATE_SKILLS_NOTE}
        </Text>
        <SkillsMatcherCard
          onOpen={props.onOpenSkillsMatcher}
          heading="Add skills, tools and methods"
          body="See the domains and roles they could connect to. This is separate from your programme connections."
          testID="graduate-skills-matcher"
        />
      </View>

      <TouchableOpacity
        accessibilityRole="button"
        accessibilityLabel="Open my saved options"
        activeOpacity={0.88}
        onPress={props.onOpenSaved}
        style={[styles.route, card]}
        testID="graduate-open-saved"
      >
        <Feather name="bookmark" size={22} color={colors.accentRole.action} />
        <View style={{ flex: 1, gap: 2 }}>
          <Text style={[styles.eyebrow, { color: colors.accentRole.action }, CompassFonts.bodyBold]}>
            Continue working
          </Text>
          <Text style={[styles.routeTitle, { color: colors.textRole.primary }, CompassFonts.bodyBold]}>
            Your saved options
          </Text>
        </View>
        <Feather name="arrow-right" size={18} color={colors.textRole.muted} />
      </TouchableOpacity>
    </View>
  );
}
