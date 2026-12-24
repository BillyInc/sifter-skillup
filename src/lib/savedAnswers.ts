/**
 * What a learner already told us, brought back into the setup forms when they
 * press Update or move to another class, so nothing has to be typed again and
 * nothing is removed by accident. Fields the next form does not ask for are
 * named (see `changeNotes`), never dropped in silence.
 */
import type { StartingPointProfile, UserType } from "../types/onboarding";
import { careerData } from "./careerData";
import {
  isJsUserType,
  readInterests,
  sanitiseJuniorProfile,
} from "./juniorSecondary";
import { isOlevelGrade } from "./olevelGrades";
import { checkedWriteHeaders } from "./onboardingDraft";
import { readStartingPoint, type SchoolRecord } from "./startingPoint";

type Profile = Partial<StartingPointProfile>;

export interface SavedAnswers {
  /**
   * `account`: read from the account (`profile` null means nothing is saved).
   * `device`: the account could not be read; this device's last copy is shown.
   * `unreadable`: neither could be read.
   */
  source: "account" | "device" | "unreadable";
  profile: Profile | null;
  /** The saved grades could not be read (they are stored apart from the rest). */
  gradesUnread?: boolean;
  /** What the school recorded, for a claimed account that has not finished setup. */
  school?: SchoolRecord;
}

export const SAVED_ANSWERS_TIMEOUT_MS = 8000;

/** No grade store on this server yet: there is nothing saved to miss. */
export const hasNoGradeStore = (state: { meta?: { notice?: string } | null }): boolean =>
  /not available yet/i.test(state.meta?.notice ?? "");

async function readGrades(
  headers?: Record<string, string>,
): Promise<Pick<Profile, "olevelGrades" | "olevelExamBody"> | null> {
  const state = await careerData.getSubjectGrades(headers);
  if (state.status !== "real") {
    return hasNoGradeStore(state) ? {} : null;
  }
  const current = state.data?.current;
  if (!current) return {};
  const names = state.data?.subjectNames ?? {};
  return {
    olevelGrades: Object.fromEntries(
      Object.entries(current.grades).map(([code, grade]) => [
        names[code] ?? code,
        grade,
      ]),
    ),
    olevelExamBody: current.examBody,
  };
}

async function load(userId: string): Promise<SavedAnswers> {
  const headers = await checkedWriteHeaders(userId); // throws when another account's token is stored
  const { profile, answered, schoolRecord, keptSubjects } =
    await readStartingPoint(userId, headers);
  if (!profile)
    return {
      source: answered ? "account" : "unreadable",
      profile: null,
      school: schoolRecord,
    };
  const interestAreas = await readInterests(userId);
  // The device copy normally has no grades: they are kept in the account only.
  const grades = answered
    ? await readGrades(headers).catch(() => null)
    : isEmpty(profile.olevelGrades)
      ? null
      : {};
  return {
    source: answered ? "account" : "device",
    profile: {
      ...profile,
      ...keptSubjects,
      ...(interestAreas.length ? { interestAreas } : {}),
      ...(grades ?? {}),
    },
    gradesUnread: grades === null,
  };
}

/** Never rejects and never waits longer than the limit above. */
export async function loadSavedAnswers(userId: string): Promise<SavedAnswers> {
  const unreadable: SavedAnswers = { source: "unreadable", profile: null };
  let timer: ReturnType<typeof setTimeout> | undefined;
  const late = new Promise<SavedAnswers>((resolve) => {
    timer = setTimeout(() => resolve(unreadable), SAVED_ANSWERS_TIMEOUT_MS);
  });
  try {
    return await Promise.race([load(userId).catch(() => unreadable), late]);
  } finally {
    clearTimeout(timer);
  }
}

// ─── Which answers each starting point asks for ───────────────────

type Field = keyof StartingPointProfile;
const COMMON: Field[] = [
  "regions",
  "workTypes",
  "notifications",
  "priorFieldDomainKey",
];
const SCHOOL: Field[] = ["secondarySchoolId", "secondarySchoolName"];
const CENTRE: Field[] = [
  "jambPrepMode",
  "tutorialCentreId",
  "tutorialCentreName",
];
const O_LEVEL: Field[] = ["stream", "olevelSubjects"];
const UTME: Field[] = ["jambSubjects", "olevelGrades", "olevelExamBody"];
/** Kept in the account under every type, so they come back whenever a form asks for them. */
const ALWAYS: Field[] = ["olevelSubjects", ...UTME];
/** A programme the learner is thinking about, not one they study. */
const GOAL: Field[] = [
  "intendedProgramme",
  "intendedJambProgrammeId",
  "intendedProgrammeId",
  "exploreIntent",
];
const GOAL_UNIVERSITY: Field[] = [
  "ssDoor",
  "preferredSchool",
  "preferredSchoolId",
  "preferredInstitutionType",
];
/** The university and programme someone studies or completed. */
const STUDY: Field[] = [
  "schoolName",
  "preferredSchoolId",
  "institutionType",
  "preferredInstitutionType",
  "programmeName",
  "intendedProgramme",
  "intendedJambProgrammeId",
  "intendedProgrammeId",
];

function fieldsFor(userType: UserType | undefined): Field[] {
  if (isJsUserType(userType)) return [...COMMON, ...SCHOOL, "interestAreas"];
  switch (userType) {
    case "senior_secondary":
      return [...COMMON, ...SCHOOL, ...O_LEVEL, ...GOAL];
    case "ss3_secondary":
      return [
        ...COMMON,
        ...SCHOOL,
        ...O_LEVEL,
        ...UTME,
        ...GOAL,
        ...GOAL_UNIVERSITY,
      ];
    case "jamb":
      return [
        ...COMMON,
        ...CENTRE,
        ...O_LEVEL,
        ...UTME,
        ...GOAL,
        ...GOAL_UNIVERSITY,
      ];
    case "student":
    case "graduate":
      return [...COMMON, ...STUDY];
    default:
      return COMMON;
  }
}

const studies = (t: UserType | undefined) =>
  t === "student" || t === "graduate";

/** The saved fields the next form also asks for. A considered programme is never carried over as one studied. */
function sharedFields(
  from: UserType | undefined,
  to: UserType | undefined,
): Field[] {
  const mine = fieldsFor(from);
  const sameKind = studies(from) === studies(to);
  return fieldsFor(to).filter(
    (f) =>
      ALWAYS.includes(f) ||
      (mine.includes(f) && (sameKind || COMMON.includes(f))),
  );
}

const isEmpty = (v: unknown) =>
  v === null ||
  v === undefined ||
  v === "" ||
  (typeof v === "object" && Object.keys(v as object).length === 0);

/** The opened form's starting values: the chosen stage plus the saved answers it asks for. */
export function prefill(preset: Profile, saved: SavedAnswers | null): Profile {
  const out: Profile = {};
  const profile = saved?.profile;
  if (profile) {
    for (const field of sharedFields(profile.userType, preset.userType)) {
      if (!isEmpty(profile[field]))
        (out as Record<string, unknown>)[field] = profile[field];
    }
    // All of them, also for subjects that are not chosen: the form shows those
    // when the subject is chosen, and names them before they would be removed.
    if (!isEmpty(out.olevelGrades)) out.gradesShown = true;
    // The form shows the saved subjects, so what it sends is meant.
    if (saved?.source === "account") out.subjectsReviewed = true;
  } else if (saved?.school) {
    const { schoolId, schoolName, institutionType, stream } = saved.school;
    const secondary =
      isJsUserType(preset.userType) ||
      preset.userType === "senior_secondary" ||
      preset.userType === "ss3_secondary";
    if (institutionType === "secondary_school" && secondary) {
      out.secondarySchoolId = schoolId;
      out.secondarySchoolName = schoolName ?? undefined;
      if (stream) out.stream = stream;
    } else if (
      institutionType === "tutorial_centre" &&
      preset.userType === "jamb"
    ) {
      out.jambPrepMode = "tutorial_centre";
      out.tutorialCentreId = schoolId;
      out.tutorialCentreName = schoolName ?? undefined;
    } else if (
      institutionType === "university" &&
      preset.userType === "student"
    ) {
      out.preferredSchoolId = schoolId;
      out.schoolName = schoolName ?? undefined;
    }
  }
  return sanitiseJuniorProfile({ ...out, ...preset });
}

const list = (items: string[]) =>
  items.length < 2
    ? items.join("")
    : `${items.slice(0, -1).join(", ")} and ${items[items.length - 1]}`;

/** What stops applying when moving from the saved starting point to `to`. Empty when nothing does. */
export function changeNotes(
  saved: SavedAnswers | null,
  to: UserType | undefined,
): string[] {
  const p = saved?.profile;
  if (!p || !to || p.userType === to) return [];
  const carried = new Set(sharedFields(p.userType, to));
  const lost = (field: Field) => !isEmpty(p[field]) && !carried.has(field);
  const kept = [
    lost("olevelSubjects") && "O-level subjects",
    lost("jambSubjects") && "UTME subjects",
    lost("olevelGrades") &&
      Object.values(p.olevelGrades ?? {}).some(isOlevelGrade) &&
      "O-level grades",
  ].filter((x): x is string => Boolean(x));
  const named = (what: string, name?: string) =>
    name ? `${what} (${name})` : what;
  const study = studies(p.userType);
  const dropped = [
    (lost("secondarySchoolName") || lost("secondarySchoolId")) &&
      named("your school", p.secondarySchoolName),
    (lost("tutorialCentreName") || lost("tutorialCentreId")) &&
      named("your tutorial centre", p.tutorialCentreName),
    lost("stream") && "your stream",
    lost("intendedProgramme") &&
      named(
        study ? "your programme" : "the programme you were considering",
        p.intendedProgramme,
      ),
    study
      ? lost("schoolName") && named("your university", p.schoolName)
      : lost("preferredSchool") &&
        fieldsFor(p.userType).includes("preferredSchool") &&
        named("the university you were considering", p.preferredSchool),
  ].filter((x): x is string => Boolean(x));
  return [
    kept.length
      ? `Your ${list(kept)} stay in your account, but this starting point does not use them.`
      : "",
    lost("interestAreas")
      ? "Your interests stay on this device, but this starting point does not use them."
      : "",
    dropped.length ? `Not carried over: ${list(dropped)}.` : "",
  ].filter(Boolean);
}

const STREAM_NAME: Record<string, string> = {
  science: "Science",
  art: "Arts",
  commercial: "Commercial",
  technical: "Technical / vocational",
};

/** Confirms a claim and says what the school recorded. */
export function claimedNote(school: SchoolRecord): string {
  const known = [
    school.stage?.toUpperCase(),
    school.stream ? `the ${STREAM_NAME[school.stream]} stream` : "",
  ].filter((x): x is string => Boolean(x));
  return [
    "Your claim worked: this account is now yours.",
    school.schoolName
      ? `It is connected to ${school.schoolName}.`
      : "It is connected to your school.",
    known.length
      ? `Your school recorded ${list(known)}. Check this before you continue.`
      : "",
  ]
    .filter(Boolean)
    .join(" ");
}

export const SAVED_FILLED_NOTE =
  "This is filled in with your saved answers. Change only what is different.";
export const SAVED_DEVICE_NOTE =
  "We could not reach your account, so this is filled in with the answers last saved on this device. Check them before you continue.";
export const SAVED_UNREADABLE_NOTE =
  "We could not read your saved answers, so the form will not be filled in. If you continue, your saved subjects are kept unless you choose new ones, and your other answers are replaced by what you enter.";
export const SAVED_GRADES_NOTE =
  "We could not read your saved grades, so none are shown. They are kept if you enter none here. If you enter any, only the ones you enter are kept.";
