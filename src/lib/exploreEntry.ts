/**
 * What the Explore "entry card" does for each user type. Kept out of the
 * screen so every branch can be tested without rendering Explore.
 */
import type { StartingPointProfile } from "../types/onboarding";
import { resolveJsStage } from "./beforeYouChoose";
import { savedMatchInput } from "./subjectMatches";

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

export type ExploreStart = { key: "own" | "subjects" | "skills" | "jobs" | "others"; label: string };

/**
 * The ways in under the search box, for somebody who has no name to type. The
 * first is the main one. A junior student has the stage panel instead.
 */
export function exploreStarts(p: StartingPointProfile | null): ExploreStart[] {
  if (resolveJsStage(p)) return [];
  const programme = p?.programmeName?.trim();
  if (p?.userType === "student" || p?.userType === "graduate") {
    const own: ExploreStart = { key: "own", label: !savedProgrammeId(p) ? "Find my programme" : programme ? `Where can ${programme} take me?` : "Where can my programme take me?" };
    return p.userType === "student" && savedProgrammeId(p)
      ? [own, { key: "skills", label: "I’m not sure yet" }, { key: "others", label: "Look at other programmes" }]
      : [own, { key: "skills", label: "Start from my skills" }];
  }
  if (p?.userType === "professional") return [{ key: "jobs", label: "Look up a job" }, { key: "skills", label: "Start from my skills" }];
  return [{ key: "subjects", label: "Use my subjects" }, { key: "skills", label: "I’m not sure yet" }];
}

/** "Use my subjects": the answer at once when enough subjects are saved, else the subject choice. */
export function openMySubjects(router: { push: (href: never) => void }, nav: Pick<EntryNav, "admissionHub">, p: StartingPointProfile | null) {
  const saved = savedMatchInput(p);
  nav.admissionHub(router as never, "subjects", null, {
    entry: "subject_match",
    userType: p?.userType,
    className: p?.ssClass,
    stream: p?.stream,
    examType: saved?.examType ?? (p?.userType === "senior_secondary" ? "olevel" : "combined"),
    ...(saved ? { results: true } : {}),
  });
}
