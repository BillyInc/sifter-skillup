/**
 * The words of the guidance report card in My World.
 *
 * Every line that could say where a plan is kept is chosen here, so that one
 * rule covers them all: while the choices wait on this device (`onDeviceOnly`),
 * nothing on the card is called saved. That includes the versions listed below
 * the plan, because a version kept while offline waits here as well.
 */
import type { JsStage } from "./beforeYouChoose";
import { CHOICES_ON_DEVICE } from "./heldOnDevice";

export interface GuidanceReportFacts {
  /** The account has not confirmed these choices. */
  onDeviceOnly: boolean;
  /** A listed version other than the current route is open. */
  olderVersionOpen: boolean;
  /** A professional whose route has no programme: nothing here asks for one. */
  roleOnly: boolean;
  /** It is not known yet who is reading, which decides what this card may ask for. */
  readerUnknown: boolean;
  /** A JS learner without a programme or a university. Their pages call those steps optional, so nothing here asks for it or speaks of a report. */
  exploring?: JsStage | null;
  /** There is a field, area or role to open. */
  canOpenRoute: boolean;
  /** What the heading of the plan is about. */
  plan: "plan" | "current without plan" | "nothing current";
  checkingReport: boolean;
  ready: boolean;
  /** Set for a Social Sciences route: the programme it belongs to. */
  sociologyProgramme?: string;
  programmeName: string;
  institution: string;
  resumeInProgress: boolean;
  /** Why the server would not print it. */
  refusedBecause?: string;
}

/** The server's label for a university named in set-up but not chosen for this programme. */
const SET_UP_UNIVERSITY = "University in your set-up: ";

/** What each stage's own pages say about what is still to be chosen. */
const EXPLORING: Record<JsStage, string> = {
  js1: "You are only exploring, so there is nothing else you need to choose.",
  js2: "You can keep comparing, and there is nothing else you need to choose.",
  js3: "You can change them at any time. Looking at universities is optional.",
};

/** Nothing is said about a report: the reader needs none, or it is not known yet who is reading. */
const isQuiet = (facts: GuidanceReportFacts) => !facts.ready && Boolean(facts.exploring || facts.readerUnknown);

function bodyText(facts: GuidanceReportFacts): string {
  const { onDeviceOnly, sociologyProgramme, programmeName, institution } = facts;
  if (facts.roleOnly) {
    if (!facts.canOpenRoute) return "Choose a field or a job in Explore and it is kept here.";
    return onDeviceOnly
      ? "Open your choices to keep reading or to change them."
      : "Your choices are saved. Open them to keep reading or to change them.";
  }
  if (isQuiet(facts)) {
    return `${onDeviceOnly ? "Your choices are kept here." : "Your choices are saved."} ${facts.exploring ? EXPLORING[facts.exploring] : "You can read or change them."}`;
  }
  if (onDeviceOnly) {
    if (facts.olderVersionOpen) return "You can read or reopen this version here, but it cannot be printed yet.";
    return sociologyProgramme
      ? "Your Social Sciences route can be reopened, but it cannot be printed yet."
      : "Your choices are kept here so you can read or change them.";
  }
  if (facts.checkingReport) return `Your saved route for ${programmeName}. Checking whether it can be printed.`;
  const inSetUp = institution.startsWith(SET_UP_UNIVERSITY)
    ? `The report names ${institution.slice(SET_UP_UNIVERSITY.length)} only as the university in your set-up.`
    : null;
  if (sociologyProgramme) {
    return facts.ready
      ? `Your saved Social Sciences route is ready to print${inSetUp ? `. ${inSetUp}` : ` with ${institution}.`} University-specific admission requirements are included only when a university is selected.`
      : "Your saved Social Sciences route can be reopened, but it cannot be printed yet.";
  }
  if (facts.ready && inSetUp) return `Your saved route for ${programmeName} is ready to print, save or share. ${inSetUp}`;
  if (facts.ready) return `Your saved route connects ${programmeName} with ${institution}. Open the report when you are ready to print, save or share it.`;
  if (facts.olderVersionOpen) return "This saved route is not complete enough to create a report.";
  return facts.resumeInProgress
    ? "Your choices are saved, but they cannot be printed yet."
    : "Your saved guidance is not complete enough to create a report yet.";
}

function planTitle({ onDeviceOnly, plan }: GuidanceReportFacts): string {
  if (plan === "nothing current") return onDeviceOnly ? "No current route. Select one below." : "No current route. Select a saved one below.";
  if (plan === "current without plan") return "No learning plan for this route yet";
  return onDeviceOnly ? "Focused learning plan" : "Focused learning plan saved";
}

/** Why it cannot be printed, or where the choices are. Null when there is nothing to add. */
function noteText(facts: GuidanceReportFacts): string | null {
  const asksForProgramme = !facts.roleOnly && !isQuiet(facts);
  if (facts.onDeviceOnly) {
    if (!asksForProgramme) return CHOICES_ON_DEVICE;
    return facts.olderVersionOpen
      ? "Your latest choices are only on this device. You can print this version once they have been saved to your account."
      : "This path is only on this device. You can print it once it has been saved to your account.";
  }
  if (facts.ready || facts.checkingReport || !asksForProgramme) return null;
  return facts.refusedBecause || "Printing is unavailable until a named university, secondary school, or tutorial centre is attached.";
}

export function guidanceReportCopy(facts: GuidanceReportFacts) {
  const { onDeviceOnly } = facts;
  const version = onDeviceOnly ? "Version" : "Saved version";
  const quiet = isQuiet(facts);
  return {
    eyebrow: quiet ? "YOUR CHOICES" : "YOUR GUIDANCE REPORT",
    rowSelected: quiet ? "Selected" : "Selected for preview and export",
    rowOther: quiet ? "Tap to select" : "Tap to preview and export",
    ownChoices: `Each route keeps its own methods, specialisation, job and added learning choices${quiet ? "" : " in the report"}.`,
    separateRoutes: quiet ? "Routes remain separate." : "Routes remain separate in the report.",
    body: bodyText(facts),
    planTitle: planTitle(facts),
    note: noteText(facts),
    versionsTitle: `${version}s`,
    versionsLabel: onDeviceOnly ? "Learning plan versions" : "Saved learning plan versions",
    stacksLabel: onDeviceOnly ? "Learning plan route stacks" : "Saved learning plan route stacks",
    editLabel: onDeviceOnly ? "Edit learning plan" : "Edit saved learning plan",
    twoParts: `These choices ${onDeviceOnly ? "are" : "were saved"} in two parts, shown together here. ${quiet ? "To keep them as one, open them below and press Save." : "The printed report may leave some out. To print all of them, open them below and press Save first."}`,
    versionName: (number: number) => `${version} ${number}`,
    routeName: (number: number) => `${onDeviceOnly ? "Route" : "Saved route"} ${number}`,
    deleteLabel: (name: string) => `Delete ${version.toLowerCase()} ${name}`,
    // Said about any version, wherever it is kept, and may stay on screen when that changes.
    deleteTitle: "Delete this version?",
    deleteBody: "This removes this version from your My World archive. It will not change your other versions.",
    deleted: "Version deleted from My World.",
    deleteFailed: "This version could not be deleted. Try again when you are online.",
    versionGone: "That version is no longer available. Select another version to continue.",
    cannotReopen: "This Social Sciences route could not be restored from its details. Select another version or try again later.",
    cannotCheck: "Your route could not be checked, so nothing was printed. Try again when you are online.",
  };
}
