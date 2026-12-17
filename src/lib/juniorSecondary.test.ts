import {
  JS_USER_TYPES,
  MAX_INTERESTS,
  MAX_INTEREST_LENGTH,
  addInterest,
  cleanInterest,
  isJsUserType,
  looksLikeContactDetail,
  withoutDeviceOnlyFields,
  jsUserTypeLabel,
  sanitiseJuniorProfile,
} from "./juniorSecondary";
import type { StartingPointProfile } from "@/types/onboarding";

describe("isJsUserType", () => {
  it.each(JS_USER_TYPES)("accepts %s", (t) => expect(isJsUserType(t)).toBe(true));
  it.each(["senior_secondary", "ss1", "JS1", "js4", "", undefined, null, 1])("rejects %p", (t) =>
    expect(isJsUserType(t)).toBe(false),
  );
});

describe("interests", () => {
  it("cleans control characters, spacing and length", () => {
    expect(cleanInterest("  a\u0000b \n c  ")).toBe("a b c");
    expect(cleanInterest("x".repeat(100))).toHaveLength(MAX_INTEREST_LENGTH);
  });
  it("adds, rejects empty, duplicates (case-insensitive) and a full list", () => {
    expect(addInterest(undefined, "Drawing")).toEqual({ ok: true, interests: ["Drawing"] });
    expect(addInterest(["Drawing"], "  ")).toMatchObject({ ok: false, reason: "empty" });
    expect(addInterest(["Drawing"], "drawing")).toMatchObject({ ok: false, reason: "duplicate" });
    const full = Array.from({ length: MAX_INTERESTS }, (_, i) => `i${i}`);
    expect(addInterest(full, "one more")).toMatchObject({ ok: false, reason: "full" });
  });
});

describe("sanitiseJuniorProfile", () => {
  const stale = {
    userType: "js3",
    ssClass: "ss1",
    stream: "science",
    ssDoor: "unsure",
    olevelSubjects: ["Mathematics"],
    olevelGrades: { Mathematics: "A1" },
    olevelExamBody: "waec",
    jambSubjects: ["English"],
    intendedProgramme: "Law",
    intendedJambProgrammeId: "p1",
    preferredSchoolId: "u1",
    programmeName: "Law",
    secondarySchoolId: "s1",
    secondarySchoolName: "Probe JSS",
    schoolCode: "SCHOOL-1",
    interestAreas: ["Drawing", "drawing", " ", "Music"],
    completedAt: "2026-01-01T00:00:00.000Z",
  } as unknown as StartingPointProfile;

  it("removes everything a JS student is not asked for and keeps school, code, interests and completedAt", () => {
    const out = sanitiseJuniorProfile(stale) as unknown as Record<string, unknown>;
    for (const k of ["ssClass", "stream", "ssDoor", "olevelSubjects", "olevelGrades", "olevelExamBody", "jambSubjects",
      "intendedProgramme", "intendedJambProgrammeId", "preferredSchoolId", "programmeName"]) {
      expect(k in out).toBe(false);
    }
    expect(out).toMatchObject({
      userType: "js3",
      secondarySchoolId: "s1",
      secondarySchoolName: "Probe JSS",
      schoolCode: "SCHOOL-1",
      interestAreas: ["Drawing", "Music"],
      completedAt: "2026-01-01T00:00:00.000Z",
    });
  });
  it("does not mutate its input", () => {
    sanitiseJuniorProfile(stale);
    expect(stale.stream).toBe("science");
  });
  it("leaves every other user type untouched (same object)", () => {
    const ss = { userType: "senior_secondary", ssClass: "ss1", stream: "art" } as StartingPointProfile;
    expect(sanitiseJuniorProfile(ss)).toBe(ss);
  });
  it("drops an empty interest list", () => {
    expect("interestAreas" in sanitiseJuniorProfile({ userType: "js1", interestAreas: [" "] })).toBe(false);
  });
});

describe("jsUserTypeLabel", () => {
  it("labels JS stages and nothing else", () => {
    expect(jsUserTypeLabel("js2")).toBe("JS2 student");
    expect(jsUserTypeLabel("senior_secondary")).toBeUndefined();
  });
});

describe("looksLikeContactDetail", () => {
  it.each(["me@example.com", "@handle", "08031234567", "0803 123 4567", "+234 803 123 4567", "(080) 312-3456", "https://x.org", "http://x", "www.site.com", "site.com", "x.ng"])(
    "flags %p",
    (t) => expect(looksLikeContactDetail(t)).toBe(true),
  );
  it.each(["Football", "Drawing", "Grade 7 maths", "Music and dance", "Class 12", "Science 101", "Minecraft 1.20", "Maths 101", "Fortnite 2024", "Top 10 songs", "FIFA 23", "Top 100 2024 songs", "Grade 100 200", "Class of 2024 2025", "1990 1995", "2024", "Maths 101 201"])(
    "allows %p",
    (t) => expect(looksLikeContactDetail(t)).toBe(false),
  );
  it.each(["123456", "1234567", "080 1234", "+234 803 123", "0803 123 4567", "080 3123 45", "tel: +234 (803) 123-4567", "123 4567", "2348031234567"])("still flags phone-like %p", (t) =>
    expect(looksLikeContactDetail(t)).toBe(true),
  );
  it("addInterest rejects it with reason contact and leaves the list unchanged", () => {
    expect(addInterest(["Art"], "call 0803 123 4567")).toEqual({ ok: false, reason: "contact", interests: ["Art"] });
  });
  it("sanitiseJuniorProfile drops contact-like interests already in a draft", () => {
    expect(sanitiseJuniorProfile({ userType: "js1", interestAreas: ["Art", "a@b.co"] }).interestAreas).toEqual(["Art"]);
  });
});

describe("withoutDeviceOnlyFields", () => {
  it("removes interests for a JS profile only, without mutating", () => {
    const js: Partial<StartingPointProfile> = { userType: "js1", interestAreas: ["Art"], secondarySchoolName: "S" };
    expect(withoutDeviceOnlyFields(js)).toEqual({ userType: "js1", secondarySchoolName: "S" });
    expect(js.interestAreas).toEqual(["Art"]);
    const ss: Partial<StartingPointProfile> = { userType: "senior_secondary", interestAreas: ["Sciences"] };
    expect(withoutDeviceOnlyFields(ss)).toBe(ss);
  });
});
