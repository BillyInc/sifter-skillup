/**
 * What the Explore "entry card" does for each user type. Kept out of the
 * screen so every branch can be tested without rendering Explore.
 */
import type { StartingPointProfile } from "../types/onboarding";

type EntryNav = {
  programme: (router: never, programmeId: string, context?: Record<string, unknown>) => void;
  /** Browse fields and roles. Optional so older callers and tests keep working. */
  domains?: (router: never) => void;
  admissionHub: (router: never, mode?: "programme" | "subjects" | "school", adminType?: string | null, options?: Record<string, unknown>) => void;
};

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
    const programmeId = startingPoint.intendedJambProgrammeId ?? startingPoint.intendedProgrammeId;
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
  } else if (startingPoint?.userType === "student") {
    nav.admissionHub(r, "school", null, { userType: "student", journey: "undergraduate_programmes" });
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
 * Labels for the two "Browse by type" chips that open the programme and
 * university browsers. A graduate starts from a completed programme, not an
 * admission step, so the chips drop the JAMB / admission framing; the
 * destinations are unchanged. Every other type keeps its existing labels.
 */
export function browseByTypeLabels(startingPoint: StartingPointProfile | null): { programme: string; school: string } {
  if (startingPoint?.userType === "graduate") return { programme: "Browse programmes", school: "University programmes" };
  return { programme: "JAMB programmes", school: "Universities" };
}
