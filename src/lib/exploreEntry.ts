/**
 * What the Explore "entry card" does for each user type. Kept out of the
 * screen so every branch can be tested without rendering Explore.
 */
import type { StartingPointProfile } from "../types/onboarding";
import { resolveJsStage, type JsStage } from "./beforeYouChoose";

type EntryNav = {
  programme: (router: never, programmeId: string, context?: Record<string, unknown>) => void;
  /** Browse fields and roles. Optional so older callers and tests keep working. */
  domains?: (router: never) => void;
  admissionHub: (router: never, mode?: "programme" | "subjects" | "school", adminType?: string | null, options?: Record<string, unknown>) => void;
};

/** The programme saved in the starting point, if it has an id that can be opened. */
export function savedProgrammeId(p: StartingPointProfile | null | undefined): string | undefined {
  return p?.intendedJambProgrammeId?.trim() || p?.intendedProgrammeId?.trim() || undefined;
}

/** Choose a university and see its programmes, as an undergraduate. */
export function openUndergraduateProgrammes(router: { push: (href: never) => void }, nav: Pick<EntryNav, "admissionHub">) {
  nav.admissionHub(router as never, "school", null, { userType: "student", journey: "undergraduate_programmes" });
}

export function openExploreEntry(
  router: { push: (href: never) => void },
  nav: EntryNav,
  input: { isGuest: boolean; startingPoint: StartingPointProfile | null },
) {
  const { isGuest, startingPoint } = input;
  const r = router as never;
  if (isGuest) {
    router.push("/(auth)/signup" as never);
  } else if (startingPoint?.userType === "graduate") {
    // A completed programme is background, not an admission step: open its
    // page when it is saved, else the programme lookup (graduate wording, no
    // Subjects tab).
    const programmeId = savedProgrammeId(startingPoint);
    if (programmeId) {
      nav.programme(r, programmeId, {
        userType: "graduate",
        jambProgrammeId: startingPoint.intendedJambProgrammeId,
        entryPath: "/(tabs)/explore",
      });
    } else {
      nav.admissionHub(r, "programme", null, { userType: "graduate" });
    }
  } else if (startingPoint?.userType === "professional" && nav.domains) {
    // A professional starts from current work, not admission: browse fields and roles.
    nav.domains(r);
  } else if (startingPoint?.userType === "student" && savedProgrammeId(startingPoint)) {
    // The programme is already known: open it at the student's own university.
    nav.programme(r, savedProgrammeId(startingPoint) as string, {
      userType: "student",
      jambProgrammeId: startingPoint.intendedJambProgrammeId,
      schoolId: startingPoint.preferredSchoolId,
      journeyMode: "undergraduate_career",
      resumeStage: "programme_preview",
      entryPath: "/(tabs)/explore",
    });
  } else if (startingPoint?.userType === "student") {
    openUndergraduateProgrammes(router, nav);
  } else {
    nav.admissionHub(r, "programme");
  }
}

/**
 * "Browse by type" chips (JAMB programmes / Universities). A graduate is typed
 * so the browser shows its graduate layout instead of the admission one;
 * everyone else keeps the untyped call.
 */
export function openBrowseByType(
  router: { push: (href: never) => void },
  nav: EntryNav,
  mode: "programme" | "school",
  startingPoint: StartingPointProfile | null,
) {
  if (startingPoint?.userType === "graduate") nav.admissionHub(router as never, mode, null, { userType: "graduate" });
  else nav.admissionHub(router as never, mode);
}

/**
 * Stage wording for the two "Browse by type" chips. JS1 explores without
 * pressure, JS2 browses programmes and the subjects they list, JS3 looks things
 * up one at a time. Each chip says what it opens: a search. None of it uses
 * JAMB / admission framing; the destinations are unchanged.
 */
const JS_BROWSE_LABELS: Record<JsStage, { programme: string; school: string }> = {
  js1: { programme: "Explore programmes", school: "Explore universities" },
  js2: { programme: "Browse programmes", school: "Browse universities" },
  js3: { programme: "Look up programmes", school: "Look up universities" },
};

/**
 * Labels for the two "Browse by type" chips that open the programme and
 * university browsers. A graduate starts from a completed programme, and JS1,
 * JS2 and JS3 explore before any admission step, so those chips drop the JAMB /
 * admission framing; the destinations are unchanged. Every other type keeps
 * its existing labels.
 */
export function browseByTypeLabels(startingPoint: StartingPointProfile | null): { programme: string; school: string } {
  if (startingPoint?.userType === "graduate") return { programme: "Browse programmes", school: "University programmes" };
  const stage = resolveJsStage(startingPoint);
  if (stage) return { ...JS_BROWSE_LABELS[stage] };
  return { programme: "JAMB programmes", school: "Universities" };
}
