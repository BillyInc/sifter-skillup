const mockSave = jest.fn();
const mockHeaders = jest.fn();
const mockCache = jest.fn();
const mockRead = jest.fn();
jest.mock("./careerData", () => ({ careerData: { saveStartingPoint: (...a: unknown[]) => mockSave(...a) } }));
jest.mock("./onboardingDraft", () => {
  class SessionChangedError extends Error {}
  return { SessionChangedError, checkedWriteHeaders: (...a: unknown[]) => mockHeaders(...a) };
});
jest.mock("./startingPoint", () => ({
  cacheStartingPoint: (...a: unknown[]) => mockCache(...a),
  readStartingPoint: (...a: unknown[]) => mockRead(...a),
}));

import { SessionChangedError } from "./onboardingDraft";
import { noSubjectsChosen, sameSubjects, saveSubjects } from "./subjectEdit";

const HEADERS = { Authorization: "Bearer u1" };
const FIVE = ["English Language", "Mathematics", "Biology", "Chemistry", "Physics"];
const UTME = ["English Language", "Biology", "Chemistry", "Physics"];
const jamb: any = { userType: "jamb", ssDoor: "know_what", intendedProgramme: "Nursing", stream: "science", olevelSubjects: [], jambSubjects: [] };
const account = (profile: unknown, answered = true) => mockRead.mockResolvedValue({ profile, answered });

beforeEach(() => {
  mockHeaders.mockReset().mockResolvedValue(HEADERS);
  mockSave.mockReset().mockResolvedValue({ status: "real" });
  mockCache.mockReset().mockResolvedValue(undefined);
  mockRead.mockReset();
  account(jamb);
});

it("saves added subjects with every other saved answer unchanged", async () => {
  await expect(saveSubjects("u1", { olevelSubjects: FIVE, jambSubjects: UTME })).resolves.toBe("saved");
  const next = { ...jamb, olevelSubjects: FIVE, jambSubjects: UTME };
  expect(mockRead).toHaveBeenCalledWith("u1", HEADERS);
  expect(mockSave).toHaveBeenCalledWith(next, HEADERS);
  expect(mockCache).toHaveBeenCalledWith(next, "u1");
});

it("sends back a saved list that was not on screen, or was left blank", async () => {
  account({ ...jamb, olevelSubjects: FIVE });
  await saveSubjects("u1", { jambSubjects: UTME });
  expect(mockSave).toHaveBeenLastCalledWith(expect.objectContaining({ olevelSubjects: FIVE, jambSubjects: UTME }), HEADERS);
  account({ ...jamb, jambSubjects: UTME });
  await saveSubjects("u1", { olevelSubjects: FIVE, jambSubjects: ["English Language"] }, true);
  expect(mockSave).toHaveBeenLastCalledWith(expect.objectContaining({ olevelSubjects: FIVE, jambSubjects: UTME }), HEADERS);
});

it("never takes a saved subject away unless asked", async () => {
  account({ ...jamb, jambSubjects: ["English Language", "Government"] });
  await expect(saveSubjects("u1", { jambSubjects: UTME })).resolves.toBe("replaces");
  expect(mockSave).not.toHaveBeenCalled();
  await expect(saveSubjects("u1", { jambSubjects: UTME }, true)).resolves.toBe("saved");
  expect(mockSave).toHaveBeenCalledTimes(1);
});

it("sends nothing when the account already has the subjects, in any order", async () => {
  account({ ...jamb, olevelSubjects: FIVE, jambSubjects: ["Use of English", ...UTME.slice(1)] });
  await expect(saveSubjects("u1", { olevelSubjects: [...FIVE].reverse(), jambSubjects: UTME })).resolves.toBe("unchanged");
  expect(mockSave).not.toHaveBeenCalled();
});

it.each(["student", "graduate", "professional", "js1", "js2", "js3"])("sends nothing for a %s account", async (userType) => {
  account({ userType });
  await expect(saveSubjects("u1", { olevelSubjects: FIVE }, true)).resolves.toBe("unchanged");
  expect(mockSave).not.toHaveBeenCalled();
});

it("keeps UTME subjects out of an SS1 or SS2 account", async () => {
  account({ userType: "senior_secondary", ssClass: "ss1" });
  await saveSubjects("u1", { olevelSubjects: FIVE, jambSubjects: UTME });
  expect(mockSave.mock.calls[0][0]).toEqual({ userType: "senior_secondary", ssClass: "ss1", olevelSubjects: FIVE });
});

it("writes nothing over an account that could not be read", async () => {
  account(jamb, false);
  await expect(saveSubjects("u1", { olevelSubjects: FIVE })).resolves.toBe("failed");
  expect(mockSave).not.toHaveBeenCalled();
});

it("a refused save is a failure and is not kept as if it was saved", async () => {
  mockSave.mockResolvedValue({ status: "coming_soon" });
  await expect(saveSubjects("u1", { olevelSubjects: FIVE })).resolves.toBe("failed");
  expect(mockCache).not.toHaveBeenCalled();
});

it("another account's session reads and writes nothing", async () => {
  mockHeaders.mockRejectedValue(new SessionChangedError());
  await expect(saveSubjects("u1", { olevelSubjects: FIVE })).resolves.toBe("session_changed");
  expect(mockRead).not.toHaveBeenCalled();
  expect(mockSave).not.toHaveBeenCalled();
});

it("English on its own is not a chosen subject, and compares equal under both names", () => {
  expect(noSubjectsChosen(["English Language"])).toBe(true);
  expect(noSubjectsChosen(["Use of English"])).toBe(true);
  expect(noSubjectsChosen(["English Language", "Biology"])).toBe(false);
  expect(sameSubjects(["Use of English", "Biology"], ["biology ", "English Language"])).toBe(true);
  expect(sameSubjects(["Biology"], ["Physics"])).toBe(false);
});
