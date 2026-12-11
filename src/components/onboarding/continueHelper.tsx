/**
 * "What is missing" helper shown with a setup form's Continue button.
 *
 * The lists below are computed from the same conditions that disable Continue,
 * so the sentence can never name a field the form does not actually require.
 * Each `*Missing` function returns the plain-language items still needed; an
 * empty list means Continue is enabled.
 */
import React, { useEffect, useState } from "react";
import { Text } from "react-native";
import { useTheme, FontSize } from "../../theme";
import { LiveStatus } from "./a11y";
import type { StartingPointProfile } from "../../types/onboarding";

type Profile = Partial<StartingPointProfile>;

const plural = (n: number, one: string, many: string) => (n === 1 ? one : many);

/** "a", "a and b", "a, b and c". */
export function joinMissing(items: string[]): string {
  if (items.length <= 1) return items.join("");
  return `${items.slice(0, -1).join(", ")} and ${items[items.length - 1]}`;
}

/** Sentence for a non-empty list; empty string when nothing is missing. */
export function missingSentence(items: string[]): string {
  return items.length ? `To continue, add ${joinMissing(items)}.` : "";
}

/** Choosing a stage on the first screen. */
export function stageMissing(choice: string | null | undefined): string[] {
  return choice ? [] : ["your starting point"];
}

/** SS1 / SS2 explore setup. */
export function seniorSecondaryMissing(value: Profile): string[] {
  const missing: string[] = [];
  if (!value.ssClass) missing.push("your class");
  if (!value.secondarySchoolId) missing.push("your school");
  if (!value.stream) missing.push("your subject stream");
  const subjects = value.olevelSubjects?.length ?? 0;
  if (subjects < 5 && !value.intendedJambProgrammeId) {
    const more = 5 - subjects;
    missing.push(
      subjects === 0
        ? "5 subjects or a programme"
        : `${more} more ${plural(more, "subject", "subjects")} or a programme`,
    );
  }
  return missing;
}

/** SS3 and JAMB admission setup (three doors). */
export function jambMissing(value: Profile): string[] {
  const missing: string[] = [];
  const isSs3 = value.userType === "ss3_secondary";
  if (isSs3) {
    if (!value.secondarySchoolId) missing.push("your school");
  } else if (value.jambPrepMode !== "self_taught" && !value.tutorialCentreId) {
    missing.push(value.jambPrepMode === "tutorial_centre" ? "your tutorial centre" : "how you are preparing");
  }

  const door = value.ssDoor;
  if (door !== "unsure" && door !== "know_what" && door !== "know_where") {
    missing.push("what you want to find out first");
    return missing;
  }
  if (door === "know_what") {
    if (!value.intendedJambProgrammeId) missing.push("your programme");
  } else if (door === "know_where") {
    if (!value.intendedJambProgrammeId) missing.push("your programme");
    if (!value.preferredSchoolId) missing.push("your preferred university");
  } else {
    // door === "unsure"
    const olevel = value.olevelSubjects?.length ?? 0;
    const utme = value.jambSubjects?.length ?? 0;
    const olevelShort = olevel < 5;
    const utmeShort = utme < 4;
    // The subject pickers only appear once a stream is chosen.
    if ((olevelShort || utmeShort) && !value.stream) missing.push("your subject stream");
    if (olevelShort) {
      const more = 5 - olevel;
      missing.push(`${more} more O-level ${plural(more, "subject", "subjects")}`);
    }
    if (utmeShort) {
      const more = 4 - utme;
      missing.push(`${more} more UTME ${plural(more, "subject", "subjects")}`);
    }
  }
  return missing;
}

/** Undergraduate setup. */
export function undergraduateMissing(value: Profile): string[] {
  const missing: string[] = [];
  if (!value.preferredSchoolId) missing.push("your university");
  if (!value.intendedJambProgrammeId) missing.push("your programme");
  return missing;
}

/** DOM id the Continue button points at with aria-describedby. */
export const CONTINUE_HELPER_ID = "continue-helper";

/** A missing item without its count: "2 more subjects or a programme" -> "subjects or a programme". */
function category(item: string): string {
  return item.replace(/^\d+ (more )?/, "").replace(/\bsubjects?\b/, "subjects");
}

/**
 * The visible sentence is not a live region: it changes on every subject tap
 * (the "N more" count), which doubled the picker's own announcement. A separate
 * hidden polite region says it again only when the set of missing categories
 * changes, or when the form becomes ready; its text carries no count, so it
 * cannot go stale between announcements.
 *
 * Both are always mounted so the live region is registered before its text
 * changes; the hidden one is absolutely positioned, so nothing shifts.
 */
export function ContinueHelper({
  missing,
  readyText = "Everything needed is filled in.",
  id = CONTINUE_HELPER_ID,
}: {
  missing: string[];
  readyText?: string;
  id?: string;
}) {
  const { colors } = useTheme();
  const categories = missing.map(category);
  const key = categories.join("|");
  const message = categories.length ? missingSentence(categories) : readyText;
  const [announced, setAnnounced] = useState(message);
  useEffect(() => {
    setAnnounced(message);
    // Only a change of categories (key) or readiness may announce.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  return (
    <>
      <Text
        nativeID={id}
        style={{
          color: colors.textRole.secondary,
          fontSize: FontSize.md,
          lineHeight: FontSize.md * 1.45,
          minHeight: FontSize.md * 1.45,
          fontWeight: "600",
        }}
      >
        {missing.length ? missingSentence(missing) : readyText}
      </Text>
      <LiveStatus message={announced} />
    </>
  );
}
