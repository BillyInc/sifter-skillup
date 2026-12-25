import AsyncStorage from "@react-native-async-storage/async-storage";
import { BYC_STORAGE_PREFIX, allBeforeYouChooseCopy } from "./beforeYouChoose";
import { SessionChangedError } from "./onboardingDraft";
import {
  CLASS_COPY,
  CONSIDERING_KEY,
  OPENED_KEY,
  allClassCopy,
  checkedAsText,
  compareMyClasses,
  identifyProgrammes,
  notOfferedText,
  readConsidering,
  readMyClasses,
  readOpenedProgrammes,
  reasonText,
  recordOpenedProgramme,
  resultText,
  setConsidering,
  sourceText,
  updatedText,
  type ComparedClass,
  type MyClass,
} from "./schoolClasses";
import { harness, jwt, resetHarness } from "./testing/staleTabHarness";

jest.mock("expo-secure-store", () => jest.requireActual("@/lib/testing/staleTabHarness").secureStoreMock);
jest.mock("@/lib/deviceId", () => ({ getOrCreateDeviceId: jest.fn().mockResolvedValue("device-1") }));
jest.mock("@/lib/config", () => ({ API_BASE: "https://example.invalid" }));

const science: MyClass = { classKey: "science", state: "listed", listComplete: true, subjects: [{ code: "PHY", name: "Physics" }], updatedAt: "2026-12-23T10:00:00Z" };
const row = (patch: Partial<ComparedClass>): ComparedClass => ({ classKey: "art", result: "some_missing", reason: null, missing: [], namesDiffer: false, ...patch });

beforeEach(async () => {
  await AsyncStorage.clear();
  resetHarness(jwt("u1"));
});

describe("reading", () => {
  const answers = (data: unknown) => { harness.responses = [["class-subjects", { status: "real", data }]]; };

  it("reads the lists as the signed-in student", async () => {
    answers({ state: "ready", schoolId: "s1", classes: [science] });
    expect(await readMyClasses("u1")).toEqual({ kind: "ready", schoolId: "s1", classes: [science] });
    expect(harness.seen[0]).toMatchObject({ method: "GET", path: "/api/student/class-subjects", auth: `Bearer ${jwt("u1")}` });
  });
  it("keeps 'not confirmed', 'failed' and 'another account' apart", async () => {
    answers({ state: "not_confirmed", schoolId: null, classes: [] });
    expect(await readMyClasses("u1")).toEqual({ kind: "not_confirmed" });
    expect(await compareMyClasses("u1", ["p"])).toEqual({ kind: "not_confirmed" });
    answers(null);
    expect(await readMyClasses("u1")).toEqual({ kind: "failed" });
    global.fetch = (async () => { throw new Error("offline"); }) as never;
    expect(await readMyClasses("u1")).toEqual({ kind: "failed" });
    expect(await compareMyClasses("u1", ["p"])).toEqual({ kind: "failed" });
  });
  it("asks nothing when the stored session is someone else's", async () => {
    harness.token = jwt("u2");
    expect(await readMyClasses("u1")).toEqual({ kind: "session_changed" });
    expect(await compareMyClasses("u1", ["p"])).toEqual({ kind: "session_changed" });
    expect(harness.seen).toHaveLength(0);
  });
  it("sends only programme ids", async () => {
    answers({ state: "ready", programmes: [] });
    await compareMyClasses("u1", ["a", "b c"]);
    expect(harness.seen[0].path).toBe("/api/student/class-subjects/compare?programmeIds=a,b%20c");
  });
  it("identifies every programme once, fifty at a time, and asks nothing for none", async () => {
    answers([{ programmeId: "x", jambProgrammeId: "x", name: "X", reason: null }]);
    expect(await identifyProgrammes("u1", [])).toEqual([]);
    expect(harness.seen).toHaveLength(0);
    const ids = Array.from({ length: 51 }, (_, i) => `p${i}`);
    expect(await identifyProgrammes("u1", [...ids, "p0"])).toHaveLength(2);
    expect(harness.seen.map((call) => call.path.split("=")[1].split(","))).toEqual([ids.slice(0, 50), ids.slice(50)]);
  });
  it("throws, never an empty answer, when the programmes could not be identified", async () => {
    answers(null);
    await expect(identifyProgrammes("u1", ["a"])).rejects.toThrow();
    harness.token = jwt("u2");
    await expect(identifyProgrammes("u1", ["a"])).rejects.toBeInstanceOf(SessionChangedError);
  });
});

describe("words", () => {
  it.each([
    [row({ classKey: "science", result: "all_listed" }), "Science: the subjects this programme asks for are on your school's list."],
    [row({ missing: [{ kind: "subject", name: "Physics" }, { kind: "subject", name: "Chemistry" }] }), "Art: not on your school's list: Physics; Chemistry."],
    [row({ missing: [{ kind: "choose", count: 1, from: ["Biology", "Geography"] }] }), "Art: not on your school's list: one of Biology, Geography."],
    [row({ missing: [{ kind: "choose", count: 2, from: Array(7).fill("X") }] }), "Art: not on your school's list: two subjects from a longer list (open the programme to see it)."],
    [row({ missing: [{ kind: "more", count: 1 }] }), "Art: not on your school's list: one more O-level subject."],
    [row({ missing: [{ kind: "choose", count: 1, from: ["Biology"] }, { kind: "choose", count: 1, from: ["Biology", "Physics"], other: true }, { kind: "choose", count: 2, from: Array(7).fill("X"), other: true }] }),
      "Art: not on your school's list: one of Biology; one other of Biology, Physics; two other subjects from a longer list (open the programme to see it)."],
    [row({ missing: [{ kind: "all" }] }), "Art: none of the subjects this programme asks for are on your school's list."],
    [row({ missing: [{ kind: "subject", name: "Physics" }], namesDiffer: true }), "Art: not on your school's list: Physics. Two subject names look alike but are not the same. Ask your school which one it teaches."],
    [row({ result: "needs_checking", reason: "list_not_finished" }), "Art: Needs checking. Your school has not finished this list."],
    // Never a claim when the answer does not carry one.
    [row({ missing: [] }), "Art: Needs checking. Sifter could not check this programme."],
  ])("%#", (value, text) => expect(resultText(value)).toBe(text));

  it("gives every reason its own words and an unknown one claims nothing about the record", () => {
    const reasons = ["no_record", "not_verified", "no_usable_rule", "list_not_finished", "names_differ", "several_programmes", "no_jamb_programme"].map(reasonText);
    expect(new Set(reasons).size).toBe(7);
    expect(reasonText("new_reason")).toBe(CLASS_COPY.notChecked);
    expect(checkedAsText("Law")).toBe("Checked as Law, the JAMB programme Sifter has linked to it.");
  });
  it("names the school and the date, and the source or that there is none", () => {
    expect(updatedText("2026-12-23T10:00:00Z")).toBe("Your school, last updated 23 Dec 2026");
    expect(updatedText("nonsense")).toBe("Your school");
    expect(notOfferedText("art")).toBe("Your school says it does not have an Art class.");
    const programme = { jambProgrammeId: "p", name: "P", reason: null, classes: [], sourceLabel: null, recordedOn: "2026-09-11" };
    expect(sourceText(programme)).toBe("The source of this programme's rule is not confirmed. Sifter recorded it on 11 Sept 2026.".replace("Sept", new Date("2026-09-11").toLocaleDateString("en-GB", { month: "short" })));
    expect(sourceText({ ...programme, sourceLabel: "JAMB brochure, Sciences, page 2", recordedOn: null })).toBe("Source: JAMB brochure, Sciences, page 2.");
  });
  it("is covered by the language guard, and never scores or promises", () => {
    const all = allBeforeYouChooseCopy();
    for (const text of allClassCopy()) expect(all).toContain(text);
    for (const text of Object.values(CLASS_COPY)) expect(all).toContain(text);
    for (const text of allClassCopy()) expect(text).not.toMatch(/\bscore|per cent|%|best|qualif|eligible|admitted/i);
  });
});

describe("kept on this device", () => {
  it("uses the key family that sign-out removes", () => {
    for (const key of [CONSIDERING_KEY, OPENED_KEY]) expect(key.startsWith(BYC_STORAGE_PREFIX)).toBe(true);
  });
  it("marks and unmarks a class with the list date, and sends nothing", async () => {
    await setConsidering("u1", "s1", science, true);
    await setConsidering("u1", "s1", { ...science, classKey: "art" }, true);
    expect(await readConsidering("u1", "s1")).toMatchObject([{ classKey: "science", listUpdatedAt: science.updatedAt }, { classKey: "art" }]);
    await setConsidering("u1", "s1", science, false);
    expect((await readConsidering("u1", "s1")).map((c) => c.classKey)).toEqual(["art"]);
    expect(harness.seen).toHaveLength(0);
  });
  it("ignores another school's and another student's classes", async () => {
    await setConsidering("u1", "s1", science, true);
    expect(await readConsidering("u1", "s2")).toEqual([]);
    expect(await readConsidering("u2", "s1")).toEqual([]);
  });
  it("survives nonsense in storage", async () => {
    await AsyncStorage.setItem(`${CONSIDERING_KEY}:u1`, "{not json");
    await AsyncStorage.setItem(`${OPENED_KEY}:u1`, JSON.stringify([null, 3, { name: "x" }, { programmeId: "p", name: "P" }]));
    expect(await readConsidering("u1", "s1")).toEqual([]);
    expect(await readOpenedProgrammes("u1")).toEqual([{ programmeId: "p", name: "P" }]);
    await AsyncStorage.setItem(`${CONSIDERING_KEY}:u1`, JSON.stringify({ schoolId: "s1", classes: [null, { classKey: "music" }] }));
    expect(await readConsidering("u1", "s1")).toEqual([]);
  });
  it("writes nothing for another account's session, or over a record it could not read", async () => {
    await setConsidering("u1", "s1", science, true);
    harness.token = jwt("u2");
    await expect(setConsidering("u1", "s1", science, false)).rejects.toBeInstanceOf(SessionChangedError);
    await expect(recordOpenedProgramme("u1", { programmeId: "p", name: "P" })).rejects.toBeInstanceOf(SessionChangedError);
    harness.token = jwt("u1");
    (AsyncStorage.getItem as jest.Mock).mockRejectedValueOnce(new Error("blocked"));
    await expect(setConsidering("u1", "s1", { ...science, classKey: "art" }, true)).rejects.toThrow("blocked");
    expect((await readConsidering("u1", "s1")).map((c) => c.classKey)).toEqual(["science"]);
    expect(await readOpenedProgrammes("u1")).toEqual([]);
  });
  it("keeps the last five opened programmes, newest first, once each", async () => {
    for (const n of [1, 2, 3, 4, 5, 6, 3]) await recordOpenedProgramme("u1", { programmeId: `p${n}`, name: `P${n}` });
    expect((await readOpenedProgrammes("u1")).map((p) => p.programmeId)).toEqual(["p3", "p6", "p5", "p4", "p2"]);
  });
});
