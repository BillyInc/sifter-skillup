/**
 * What the Explore "entry card" does for each user type. Kept out of the
 * screen so every branch can be tested without rendering Explore.
 */
import type { StartingPointProfile } from "../types/onboarding";

type EntryNav = {
  programme: (router: never, programmeId: string, context?: Record<string, unknown>) => void;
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
        schoolId: startingPoint.preferredSchoolId,
        entryPath: "/(tabs)/explore",
      });
    } else {
      nav.admissionHub(r, "programme", null, { userType: "graduate" });
    }
  } else if (startingPoint?.userType === "student") {
    nav.admissionHub(r, "school", null, { userType: "student", journey: "undergraduate_programmes" });
  } else {
    nav.admissionHub(r, "programme");
  }
}
