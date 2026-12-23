import type { StartingPointProfile, UserType } from "../types/onboarding";

const mockRead = jest.fn();
const mockGrades = jest.fn();
const mockInterests = jest.fn();
const mockHeaders = jest.fn();
jest.mock("./startingPoint", () => ({
  readStartingPoint: (...a: unknown[]) => mockRead(...a),
}));
jest.mock("./careerData", () => ({
  careerData: { getSubjectGrades: (...a: unknown[]) => mockGrades(...a) },
}));
jest.mock("./onboardingDraft", () => ({
  checkedWriteHeaders: (...a: unknown[]) => mockHeaders(...a),
}));
jest.mock("./juniorSecondary", () => ({
  ...jest.requireActual("./juniorSecondary"),
  readInterests: (...a: unknown[]) => mockInterests(...a),
}));

import {
  changeNotes,
  claimedNote,
  loadSavedAnswers,
  prefill,
  type SavedAnswers,
} from "./savedAnswers";

const FIVE = [
  "English Language",
  "Mathematics",
  "Biology",
  "Chemistry",
  "Physics",
];
const school = {
  secondarySchoolId: "s1",
  secondarySchoolName: "Testville Secondary School",
};
const goal = {
  intendedProgramme: "Computer Science",
  intendedJambProgrammeId: "p1",
  ssDoor: "know_where" as const,
  preferredSchool: "Testville University",
  preferredSchoolId: "u9",
};
const exam = {
  stream: "science" as const,
  olevelSubjects: FIVE,
  jambSubjects: FIVE.slice(1),
  olevelGrades: { Biology: "B3" },
  olevelExamBody: "neco" as const,
};
const account = (profile: Partial<StartingPointProfile>): SavedAnswers => ({
  source: "account",
  profile,
});
const SS1 = account({
  userType: "senior_secondary",
  ssClass: "ss1",
  stream: "science",
  olevelSubjects: FIVE,
  ...school,
});
const SS3 = account({
  userType: "ss3_secondary",
  ssClass: "ss3",
  ...exam,
  ...school,
  ...goal,
});
const JAMB = account({
  userType: "jamb",
  jambPrepMode: "tutorial_centre",
  tutorialCentreId: "t1",
  tutorialCentreName: "Testville Tutors",
  ...exam,
  ...goal,
});
const JS2 = account({ userType: "js2", ...school, interestAreas: ["drawing"] });
const STUDENT = account({
  userType: "student",
  schoolName: "Testville University",
  preferredSchoolId: "u9",
  programmeName: "Computer Science",
  intendedProgramme: "Computer Science",
  intendedJambProgrammeId: "p1",
});

beforeEach(() => {
  mockRead.mockReset();
  mockGrades.mockReset().mockResolvedValue({
    status: "real",
    data: {
      current: { examBody: "neco", grades: { BIO: "B3" } },
      subjectNames: { BIO: "Biology" },
    },
  });
  mockInterests.mockReset().mockResolvedValue([]);
  mockHeaders.mockReset().mockResolvedValue({ Authorization: "Bearer t" });
});

describe("prefill", () => {
  it.each([
    ["JS2", JS2],
    ["SS1", SS1],
    ["SS3", SS3],
    ["JAMB", JAMB],
    ["undergraduate", STUDENT],
  ] as const)("Update as %s opens with every saved answer", (_n, saved) => {
    const { userType, ssClass } = saved.profile!;
    expect(
      prefill({ userType, ...(ssClass ? { ssClass } : {}) }, saved),
    ).toMatchObject(saved.profile!);
  });

  it("SS1 to SS2 keeps school, stream and subjects and takes the new class", () => {
    expect(
      prefill({ userType: "senior_secondary", ssClass: "ss2" }, SS1),
    ).toEqual({ ...SS1.profile, ssClass: "ss2", subjectsReviewed: true });
  });

  it("SS2 to SS3 brings back UTME subjects and grades kept from before", () => {
    const saved = account({
      ...SS1.profile,
      jambSubjects: exam.jambSubjects,
      olevelGrades: exam.olevelGrades,
    });
    expect(
      prefill({ userType: "ss3_secondary", ssClass: "ss3" }, saved),
    ).toMatchObject({
      jambSubjects: exam.jambSubjects,
      olevelGrades: { Biology: "B3" },
    });
  });

  it("JS2 to SS1 keeps the school and brings back subjects kept from an earlier class", () => {
    // loadSavedAnswers adds the kept lists to what was read.
    const saved = account({ ...JS2.profile, olevelSubjects: FIVE });
    expect(
      prefill({ userType: "senior_secondary", ssClass: "ss1" }, saved),
    ).toEqual({
      userType: "senior_secondary",
      ssClass: "ss1",
      ...school,
      olevelSubjects: FIVE,
      subjectsReviewed: true,
    });
  });

  it("remembers that the form has the saved grades, so clearing them can be saved", () => {
    const to = { userType: "ss3_secondary", ssClass: "ss3" } as const;
    const graded = { ...SS1.profile, olevelGrades: { Biology: "B3" } };
    expect(prefill(to, account(graded))).toHaveProperty("gradesShown", true);
    for (const olevelGrades of [undefined, {}])
      expect(
        prefill(to, account({ ...SS1.profile, olevelGrades })),
      ).not.toHaveProperty("gradesShown");
    // Also for a subject that is not chosen now: choosing it shows the grade.
    expect(
      prefill(to, account({ ...SS1.profile, olevelGrades: { Music: "B3" } })),
    ).toMatchObject({ olevelGrades: { Music: "B3" }, gradesShown: true });
  });

  it("a JS form never receives subjects, a stream or a programme", () => {
    expect(prefill({ userType: "js3" }, SS3)).not.toHaveProperty(
      "olevelSubjects",
    );
    expect(prefill({ userType: "js3" }, SS3)).toMatchObject(school);
  });

  it("a programme someone is considering is not carried over as the one they study", () => {
    expect(prefill({ userType: "student" }, SS3)).toEqual({
      userType: "student",
      subjectsReviewed: true,
    });
    expect(prefill({ userType: "graduate" }, STUDENT)).toMatchObject({
      programmeName: "Computer Science",
      schoolName: "Testville University",
    });
  });

  it("answers from this device do not count as the saved list being reviewed", () => {
    expect(
      prefill(
        { userType: "senior_secondary", ssClass: "ss2" },
        { ...SS1, source: "device" },
      ),
    ).not.toHaveProperty("subjectsReviewed");
  });

  it("nothing saved leaves the plain starting point", () => {
    expect(prefill({ userType: "jamb" }, null)).toEqual({ userType: "jamb" });
    expect(
      prefill({ userType: "jamb" }, { source: "unreadable", profile: null }),
    ).toEqual({ userType: "jamb" });
  });

  it("fills in what the school recorded after a claim, only where it fits", () => {
    const saved: SavedAnswers = {
      source: "account",
      profile: null,
      school: {
        schoolId: "s1",
        schoolName: "Testville Secondary School",
        institutionType: "secondary_school",
        stage: "ss1",
        stream: "science",
      },
    };
    expect(
      prefill({ userType: "senior_secondary", ssClass: "ss1" }, saved),
    ).toMatchObject({ ...school, stream: "science" });
    expect(prefill({ userType: "js1" }, saved)).toEqual({
      userType: "js1",
      ...school,
    });
    expect(prefill({ userType: "student" }, saved)).toEqual({
      userType: "student",
    });
  });
});

describe("changeNotes", () => {
  const to = (saved: SavedAnswers, type: UserType) =>
    changeNotes(saved, type).join(" ");

  it("says nothing when the starting point stays the same kind", () => {
    expect(to(SS1, "senior_secondary")).toBe("");
    expect(to(SS1, "ss3_secondary")).toBe("");
    expect(to(STUDENT, "graduate")).toBe("");
    expect(changeNotes(null, "jamb")).toEqual([]);
  });

  it("names what stays in the account and what is not carried over", () => {
    expect(to(SS3, "senior_secondary")).toBe(
      "Your UTME subjects and O-level grades stay in your account, but this starting point does not use them. Not carried over: the university you were considering (Testville University).",
    );
    expect(to(SS3, "jamb")).toBe(
      "Not carried over: your school (Testville Secondary School).",
    );
    expect(to(JAMB, "ss3_secondary")).toBe(
      "Not carried over: your tutorial centre (Testville Tutors).",
    );
    expect(to(SS1, "js1")).toBe(
      "Your O-level subjects stay in your account, but this starting point does not use them. Not carried over: your stream.",
    );
    expect(to(JS2, "senior_secondary")).toBe(
      "Your interests stay on this device, but this starting point does not use them.",
    );
    expect(to(STUDENT, "jamb")).toBe(
      "Not carried over: your programme (Computer Science) and your university (Testville University).",
    );
    expect(to(SS3, "student")).toContain(
      "the programme you were considering (Computer Science)",
    );
  });
});

describe("loadSavedAnswers", () => {
  it("reads the profile, the grades by subject name and the interests", async () => {
    mockRead.mockResolvedValue({ profile: SS1.profile, answered: true });
    mockInterests.mockResolvedValue(["drawing"]);
    expect(await loadSavedAnswers("u1")).toMatchObject({
      source: "account",
      gradesUnread: false,
      profile: {
        olevelGrades: { Biology: "B3" },
        olevelExamBody: "neco",
        interestAreas: ["drawing"],
        olevelSubjects: FIVE,
      },
    });
  });

  it("adds the lists the account kept from another starting point", async () => {
    mockRead.mockResolvedValue({
      profile: { ...SS1.profile, jambSubjects: [] },
      answered: true,
      keptSubjects: { jambSubjects: exam.jambSubjects },
    });
    expect((await loadSavedAnswers("u1")).profile).toMatchObject({
      olevelSubjects: FIVE,
      jambSubjects: exam.jambSubjects,
    });
  });

  it("says when only the grades could not be read", async () => {
    mockRead.mockResolvedValue({ profile: SS1.profile, answered: true });
    mockGrades.mockResolvedValue({
      status: "coming_soon",
      data: null,
      meta: { notice: "Saved grades are temporarily unavailable." },
    });
    expect((await loadSavedAnswers("u1")).gradesUnread).toBe(true);
  });

  it("says the grades were not read when the device copy, which holds none, is used", async () => {
    mockRead.mockResolvedValue({ profile: SS1.profile, answered: false });
    expect(await loadSavedAnswers("u1")).toMatchObject({
      source: "device",
      gradesUnread: true,
    });
    expect(mockGrades).not.toHaveBeenCalled();
    // Grades that this device does hold are shown, and need no such message.
    mockRead.mockResolvedValue({
      profile: { ...SS1.profile, olevelGrades: { Biology: "B3" } },
      answered: false,
    });
    expect((await loadSavedAnswers("u1")).gradesUnread).toBe(false);
  });

  it("falls back to this device, then to unreadable, and never rejects", async () => {
    mockRead.mockResolvedValue({ profile: SS1.profile, answered: false });
    expect((await loadSavedAnswers("u1")).source).toBe("device");
    mockRead.mockResolvedValue({ profile: null, answered: false });
    expect((await loadSavedAnswers("u1")).source).toBe("unreadable");
    mockHeaders.mockRejectedValue(new Error("session_changed"));
    expect(await loadSavedAnswers("u1")).toEqual({
      source: "unreadable",
      profile: null,
    });
  });

  it("gives up after the time limit", async () => {
    jest.useFakeTimers();
    mockRead.mockReturnValue(new Promise(() => {}));
    const answer = loadSavedAnswers("u1");
    await jest.advanceTimersByTimeAsync(8000);
    expect((await answer).source).toBe("unreadable");
    jest.useRealTimers();
  });
});

it("confirms the claim with what the school recorded", () => {
  expect(
    claimedNote({
      schoolId: "s1",
      schoolName: "Testville Secondary School",
      stage: "ss1",
      stream: "science",
    }),
  ).toBe(
    "Your claim worked: this account is now yours. It is connected to Testville Secondary School. Your school recorded SS1 and the Science stream. Check this before you continue.",
  );
  expect(claimedNote({ schoolId: "s1" })).toBe(
    "Your claim worked: this account is now yours. It is connected to your school.",
  );
});
