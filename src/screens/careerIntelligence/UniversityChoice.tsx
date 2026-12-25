/**
 * For a learner whose choice of a university is not made by opening its page
 * (SS1 and SS2): says whether the plan has it, and how to put it there.
 */
import { useEffect, useRef } from "react";
import { StyleSheet, Text, View } from "react-native";
import { Feather } from "@expo/vector-icons";
import { RouteButton } from "@/components/careerIntelligence/RouteButton";
import { HELD_ON_DEVICE } from "@/lib/heldOnDevice";
import { focusOn } from "@/screens/myworld/planUi";
import { CompassFonts, Spacing, useTheme } from "@/theme";

export type UniversityChoiceState = "open" | "saving" | "failed" | "held" | "chosen";

export const OPENING_SAVES_NOTHING = "Opening this page does not save this university.";
export const CHOOSE_UNIVERSITY = "Choose this university";

export function UniversityChoice({ state, university, programme, replaces, onChoose }: {
  state: UniversityChoiceState;
  university: string;
  programme: string;
  /** What the plan has now, that this choice takes the place of. */
  replaces?: string;
  onChoose: () => void;
}) {
  const { colors } = useTheme();
  const answer = useRef<Text>(null);
  const pressed = useRef(false);
  const inPlan = state === "chosen" || state === "held";
  // The button goes away once the choice is made, so the keyboard goes on from the answer.
  useEffect(() => {
    if (!inPlan || !pressed.current) return;
    pressed.current = false;
    focusOn(answer.current);
  }, [inPlan]);
  const body = [styles.body, CompassFonts.body, { color: colors.textRole.secondary }];
  if (inPlan) {
    return (
      <View style={styles.choice}>
        <View style={styles.line}>
          <Feather name="check-circle" size={18} color={colors.accentRole.success} />
          <Text ref={answer} accessibilityLiveRegion="polite" style={[styles.body, styles.shrink, CompassFonts.bodySemibold, { color: colors.textRole.primary }]}>
            {state === "held" ? `You chose ${university} for ${programme}. ${HELD_ON_DEVICE}` : `${university} is in your learning plan, with ${programme}.`}
          </Text>
        </View>
        <Text style={body}>{`To change it, open another university and choose that one. To take it out, remove ${programme} from your learning plan.`}</Text>
      </View>
    );
  }
  return (
    <View style={styles.choice}>
      <Text style={body}>{`${OPENING_SAVES_NOTHING} To add it to your learning plan with ${programme}, press “${CHOOSE_UNIVERSITY}”.${replaces ? ` ${replaces}` : ""}`}</Text>
      {state === "failed" ? <Text accessibilityLiveRegion="polite" style={[styles.body, CompassFonts.body, { color: colors.textRole.primary }]}>This university is not saved yet. Check your connection and try again.</Text> : null}
      <RouteButton
        label={state === "saving" ? "Saving…" : state === "failed" ? "Try again" : CHOOSE_UNIVERSITY}
        accessibilityLabel={state === "saving" ? `Saving ${university}…` : `${state === "failed" ? "Try again to choose" : "Choose"} this university: ${university}`}
        variant="primary"
        onPress={() => { pressed.current = true; onChoose(); }}
        style={styles.button}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  choice: { gap: Spacing.sm, marginTop: Spacing.sm },
  line: { flexDirection: "row", alignItems: "flex-start", gap: Spacing.sm },
  body: { fontSize: 16, lineHeight: 24 },
  shrink: { flexShrink: 1 },
  button: { alignSelf: "flex-start" },
});
