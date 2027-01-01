/**
 * For a learner whose choice of a university is not made by opening its page
 * (SS1 and SS2): says whether the plan has it, and how to put it there.
 */
import { useEffect, useRef } from "react";
import { StyleSheet, Text, View } from "react-native";
import { Feather } from "@expo/vector-icons";
import { RouteButton } from "@/components/careerIntelligence/RouteButton";
import type { GuidancePath } from "@/lib/guidanceSave";
import { HELD_ON_DEVICE } from "@/lib/heldOnDevice";
import { focusOn } from "@/screens/myworld/planUi";
import { CompassFonts, Spacing, useTheme } from "@/theme";

/** `ask`: pressed, but not saved, because the page had not said yet what it replaces. */
export type UniversityChoiceState = "open" | "ask" | "saving" | "failed" | "held" | "chosen";

export const OPENING_SAVES_NOTHING = "Opening this page does not save this university.";
export const CHOOSE_UNIVERSITY = "Choose this university";
export const NO_CONNECTION = "There is no connection to LevelUp, so nothing has been saved. Check your internet connection and try again.";

const several = (list: unknown, word: string) => (Array.isArray(list) && list.length ? `${word}${list.length > 1 ? "s" : ""}` : "");

/** What the plan is for now, when choosing here puts another programme in it, and what goes with the old one. */
export function replacedProgramme(path: GuidancePath, programme: string): string {
  const old = String(path.programme?.name ?? "");
  const gone = [
    path.university?.name ? "university" : "", several(path.domains, "field"), several(path.subgroups, "specialisation"),
    several(path.roles, "job"), several(path.learningFocus, "learning choice"),
  ].filter(Boolean);
  const list = gone.length > 1 ? `${gone.slice(0, -1).join(", ")} and ${gone.at(-1)}` : gone[0];
  return `Your learning plan is for ${old} now, and ${programme} takes its place.${list ? ` The ${list} you chose with ${old} will be removed too.` : ""}`;
}

export function UniversityChoice({ state, university, programme, replaces, reason, onChoose }: {
  state: UniversityChoiceState;
  university: string;
  programme: string;
  /** What the plan has now, that this choice takes the place of. */
  replaces?: string;
  /**
   * Why it was not saved, when that is known: what the answer said, or `NO_CONNECTION`.
   * Without a connection the choice is held on the device only if the device has a
   * copy of the plan to add it to. If it never read the plan, nothing is saved.
   */
  reason?: string;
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
      {state === "saving" ? null : state === "ask" ? <Text accessibilityLiveRegion="polite" style={[styles.body, CompassFonts.body, { color: colors.textRole.primary }]}>{`Not saved yet. ${replaces ? `${replaces} ` : ""}If you want that, press “${CHOOSE_UNIVERSITY}” again.`}</Text>
        : <Text style={body}>{`${OPENING_SAVES_NOTHING} To add it to your learning plan with ${programme}, press “${CHOOSE_UNIVERSITY}”.${replaces ? ` ${replaces}` : ""}`}</Text>}
      {state === "failed" ? <Text accessibilityLiveRegion="polite" style={[styles.body, CompassFonts.body, { color: colors.textRole.primary }]}>{`This university is not saved yet. ${reason ?? "Something went wrong while saving it. Try again."}`}</Text> : null}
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
