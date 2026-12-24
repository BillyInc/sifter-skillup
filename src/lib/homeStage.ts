/**
 * Pure stage logic for the student Home (blueprint sections 3-7).
 *
 * Everything here is derived from the saved starting point only: no scores,
 * no recommendations and no values that the student did not supply. Profiles
 * outside the four student stages (graduate, professional, skilled worker) and
 * profiles without a usable stage resolve to `null`, which keeps the existing
 * Home behaviour.
 */
import type { StartingPointProfile } from "../types/onboarding";

export type HomeStageKey = "early_secondary" | "admission" | "undergraduate";

export interface HomeStageInfo {
  key: HomeStageKey;
  /** Short label shown after "My learning stage". */
  label: string;
}

export type HomeRouteKey =
  | "subjects"
  | "programme_in_mind"
  | "know_both"
  | "know_programme"
  | "not_sure";

export interface HomeRoute {
  key: HomeRouteKey;
  title: string;
  body: string;
  /** Mode and options for the existing `exploreNav.admissionHub`. */
  mode: "programme" | "subjects";
  options: {
    entry: "programme_and_university" | "programme_search" | "subject_match";
    userType?: string;
    className?: string;
    stream?: string;
    examType?: "olevel" | "combined";
  };
}

export function resolveHomeStage(
  p: StartingPointProfile | null | undefined,
): HomeStageInfo | null {
  if (!p) return null;
  switch (p.userType) {
    case "senior_secondary":
      if (p.ssClass === "ss1" || p.ssClass === "ss2") {
        return { key: "early_secondary", label: p.ssClass.toUpperCase() };
      }
      if (p.ssClass === "ss3") return { key: "admission", label: "SS3" };
      return null;
    case "ss3_secondary":
      return { key: "admission", label: "SS3" };
    case "jamb":
      return { key: "admission", label: "UTME applicant" };
    case "student":
      return { key: "undergraduate", label: "Undergraduate" };
    default:
      return null;
  }
}

/** The explicit routes for a stage, in display order (existing Explore flows). */
export function homeRoutesFor(
  stage: HomeStageKey,
  p: StartingPointProfile,
): HomeRoute[] {
  const base = {
    userType: p.userType,
    className: p.ssClass,
    stream: p.stream,
  };
  const examType = p.userType === "senior_secondary" ? "olevel" : "combined";
  if (stage === "early_secondary") {
    return [
      {
        key: "subjects",
        title: "Start with my subjects",
        body: "View or add your O-level subjects and see programmes that may match them.",
        mode: "subjects",
        options: { ...base, entry: "subject_match", examType: "olevel" },
      },
      {
        key: "programme_in_mind",
        title: "I have a programme in mind",
        body: "Search a programme, then see the universities that offer it.",
        mode: "programme",
        options: { ...base, entry: "programme_search" },
      },
    ];
  }
  if (stage === "admission") {
    return [
      {
        key: "know_both",
        title: "I know my university and programme",
        body: "Pick your programme and open the details for that university.",
        mode: "programme",
        options: { ...base, entry: "programme_and_university" },
      },
      {
        key: "know_programme",
        title: "I know my programme, not the university",
        body: "See which universities offer it, then review each one's requirements.",
        mode: "programme",
        options: { ...base, entry: "programme_search" },
      },
      {
        key: "not_sure",
        title: "I am not sure about either",
        body: "Enter your O-level and UTME subjects separately to see possible matches and the reasons.",
        mode: "subjects",
        options: { ...base, entry: "subject_match", examType },
      },
    ];
  }
  return [];
}

function listNames(names: string[]): string {
  if (names.length <= 3) {
    return names.length > 1
      ? `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}`
      : names[0];
  }
  return `${names.slice(0, 3).join(", ")} and ${names.length - 3} more`;
}

/** "Because you selected ..." only when the student actually selected subjects. */
export function subjectReason(
  p: StartingPointProfile | null | undefined,
): string | null {
  if (!p) return null;
  // English and Mathematics are added for everyone, so they are never
  // attributed to the student's own selection; only subjects beyond them count.
  const chosen = (list?: readonly string[]) =>
    cleanList(list).filter((s) => !FIXED_SUBJECTS.has(s.toLowerCase()));
  const olevel = chosen(p.olevelSubjects);
  const utme = chosen(p.jambSubjects);
  if (olevel.length && utme.length) {
    const leftOut = olevel.length + utme.length < cleanList(p.olevelSubjects).length + cleanList(p.jambSubjects).length;
    return `Because you selected ${olevel.length} O-level and ${utme.length} UTME subjects${leftOut ? ", not counting English and Mathematics" : ""}`;
  }
  if (olevel.length) return `Because you selected ${listNames(olevel)}`;
  if (utme.length) return `Because you selected ${listNames(utme)} for UTME`;
  return null;
}

/** Smallest lists the subject matcher accepts (its API fails closed below these). */
export const MIN_OLEVEL_SUBJECTS = 5;
export const MIN_UTME_SUBJECTS = 4;

/**
 * Subjects the onboarding pickers add for every student as soon as a stream is
 * chosen. They are not a choice the student made, so they never count as
 * "subjects added".
 */
const FIXED_SUBJECTS = new Set(["english language", "mathematics", "use of english"]);

export interface SubjectCount {
  /** Subjects saved in the list (including the automatically added ones). */
  have: number;
  need: number;
}

export type SubjectReadiness =
  /** Stages that do not use subject matching (undergraduate, graduate, ...). */
  | { status: "not_applicable" }
  /** Every list the stage needs is at or above its minimum. */
  | { status: "ready" }
  /** Nothing beyond the automatically added subjects has been chosen. */
  | { status: "none"; olevel: SubjectCount; utme?: SubjectCount }
  /** Some subjects are saved but at least one list is below its minimum. */
  | { status: "partial"; olevel: SubjectCount; utme?: SubjectCount };

const cleanList = (list?: readonly string[]) => (list ?? []).map((s) => s?.trim()).filter(Boolean) as string[];

/**
 * Whether the saved subject lists are enough for the subject matcher. This is
 * DERIVED from the saved lists only: there is no stored "skipped" flag, so a
 * student who chose "I'll add my subjects later" and one who never reached the
 * question look the same, and both need the same action. A list below its
 * minimum is "not enough to match" and is never a match input.
 */
export function subjectReadiness(p: StartingPointProfile | null | undefined): SubjectReadiness {
  if (!p) return { status: "not_applicable" };
  const needsUtme = p.userType === "ss3_secondary" || p.userType === "jamb";
  if (p.userType !== "senior_secondary" && !needsUtme) return { status: "not_applicable" };
  // JS1-JS3 are not asked for O-level subjects: never prompt them to add any.
  if (/^js[1-3]$/.test(String(p.ssClass ?? "").trim().toLowerCase())) return { status: "not_applicable" };
  // Only students who were gated on subjects: SS1/SS2, and the SS3 / UTME
  // "I don't know the programme yet" door. Programme-door students were never
  // asked for subjects, so they get no reduced-guidance state.
  if (needsUtme && p.ssDoor !== "unsure") return { status: "not_applicable" };
  // The onboarding gate only asks for subjects when no programme was chosen
  // (`!intendedJambProgrammeId`); a student who picked a programme was never
  // gated on subjects, whatever their class.
  if (typeof p.intendedJambProgrammeId === "string" && p.intendedJambProgrammeId.trim()) {
    return { status: "not_applicable" };
  }
  const olevel = cleanList(p.olevelSubjects);
  const utme = cleanList(p.jambSubjects);
  const olevelCount: SubjectCount = { have: olevel.length, need: MIN_OLEVEL_SUBJECTS };
  const utmeCount: SubjectCount | undefined = needsUtme
    ? { have: utme.length, need: MIN_UTME_SUBJECTS }
    : undefined;
  if (olevelCount.have >= olevelCount.need && (!utmeCount || utmeCount.have >= utmeCount.need)) {
    return { status: "ready" };
  }
  const chosen = (list: string[]) => list.filter((s) => !FIXED_SUBJECTS.has(s.toLowerCase())).length;
  const none = chosen(olevel) === 0 && (!needsUtme || chosen(utme) === 0);
  return { status: none ? "none" : "partial", olevel: olevelCount, ...(utmeCount ? { utme: utmeCount } : {}) };
}

export interface SubjectNotice {
  title: string;
  body: string;
  /** Label of the action that opens the matcher's subject mode. */
  action: string;
}

/**
 * Copy for the reduced-guidance state. It states only what is saved and never
 * claims a match, a rank or that the student chose the automatically added
 * subjects.
 */
export function subjectNotice(readiness: SubjectReadiness): SubjectNotice | null {
  if (readiness.status === "none") {
    return {
      title: "No subjects added yet",
      body: "Programme and university requirements are still available. Add your subjects to see possible matches.",
      action: "Add subjects",
    };
  }
  if (readiness.status === "partial") {
    const parts = [
      `${readiness.olevel.have} O-level ${readiness.olevel.have === 1 ? "subject" : "subjects"} (${readiness.olevel.need} needed)`,
      ...(readiness.utme
        ? [`${readiness.utme.have} UTME ${readiness.utme.have === 1 ? "subject" : "subjects"} (${readiness.utme.need} needed)`]
        : []),
    ];
    return {
      title: "Not enough subjects to match yet",
      body: `Saved so far: ${parts.join(" and ")}. Programme and university requirements are still available. Add your subjects to see possible matches.`,
      action: "Add or edit subjects",
    };
  }
  return null;
}

/**
 * Link to the existing subject matcher in subject mode. It carries no subject
 * lists: saved subjects can belong to a minor and a partial list must not be
 * written into a URL. The matcher reads the saved profile itself (under a
 * checked token) to seed its pickers.
 */
export function subjectsEditorHref(p: StartingPointProfile): string {
  const needsUtme = p.userType === "ss3_secondary" || p.userType === "jamb";
  const query = [
    "mode=subjects",
    "entry=subject_match",
    p.userType ? `user_type=${encodeURIComponent(p.userType)}` : "",
    p.ssClass ? `class_name=${encodeURIComponent(p.ssClass)}` : "",
    p.stream ? `stream=${encodeURIComponent(p.stream)}` : "",
    `exam_type=${needsUtme ? "combined" : "olevel"}`,
  ].filter(Boolean);
  return `/(tabs)/explore/admission?${query.join("&")}`;
}

/** University and programme only: no year of study and no faculty. */
export function undergraduateProgramme(p: StartingPointProfile): {
  university: string | null;
  programme: string | null;
} {
  const clean = (v?: string) => (v && v.trim() ? v.trim() : null);
  return {
    university: clean(p.schoolName),
    programme: clean(p.programmeName) ?? clean(p.intendedProgramme),
  };
}

export type ConnectionTier = "direct" | "functional" | "adjacent";

export interface HomeConnectionDomain {
  domainId: string;
  domainName: string;
}

export interface HomeConnectionGroup {
  key: ConnectionTier;
  title: string;
  /** Short plain-language definition of the relationship label. */
  hint: string;
  domains: HomeConnectionDomain[];
}

/**
 * Relationship labels and their definitions, in display order. The wording is
 * the one already used by DomainMappingExplainer, so the labels are never shown
 * as unexplained badges.
 */
const CONNECTION_TIERS: Array<{
  key: ConnectionTier;
  title: string;
  hint: string;
}> = [
  {
    key: "direct",
    title: "Direct",
    hint: "The programme's stated purpose is the domain's core function.",
  },
  {
    key: "functional",
    title: "Functional",
    hint: "The curriculum content maps into the domain even though the title points elsewhere.",
  },
  {
    key: "adjacent",
    title: "Adjacent",
    hint: "Foundational or transferable overlap only; bridging skills are needed first.",
  },
];

/**
 * The JAMB programme id that the programme-to-domain links are stored under.
 * Only an explicit JAMB id counts: a CCMAS or custom programme id would query
 * a different registry, so it is never substituted. `savedJambProgrammeId` is
 * the id from the saved guidance path, when there is one.
 */
export function undergraduateJambProgrammeId(
  p: StartingPointProfile | null | undefined,
  savedJambProgrammeId?: string | null,
): string | null {
  const clean = (v?: string | null) => (v && v.trim() ? v.trim() : null);
  return clean(p?.intendedJambProgrammeId) ?? clean(savedJambProgrammeId);
}

/**
 * Groups the programme's existing domain links by their stored match type
 * (`direct | functional | adjacent`). Nothing is inferred: a link with any
 * other match type is left out, a domain appears once (under its strongest
 * tier) and an empty tier is dropped. No links means no groups, so the block
 * stays hidden.
 */
export function groupProgrammeConnections(
  domains:
    | ReadonlyArray<{
        domainId?: string | null;
        domainName?: string | null;
        matchType?: string | null;
      }>
    | null
    | undefined,
): HomeConnectionGroup[] {
  if (!domains?.length) return [];
  const seen = new Set<string>();
  const groups: HomeConnectionGroup[] = [];
  for (const tier of CONNECTION_TIERS) {
    const items: HomeConnectionDomain[] = [];
    for (const d of domains) {
      const id = d.domainId?.trim();
      const name = d.domainName?.trim();
      if (d.matchType !== tier.key || !id || !name || seen.has(id)) continue;
      seen.add(id);
      items.push({ domainId: id, domainName: name });
    }
    if (items.length) groups.push({ ...tier, domains: items });
  }
  return groups;
}
