const mockSave = jest.fn();
const mockHeaders = jest.fn();
const mockCache = jest.fn();
jest.mock("./careerData", () => ({ careerData: { saveStartingPoint: (...a: unknown[]) => mockSave(...a) } }));
jest.mock("./onboardingDraft", () => {
  class SessionChangedError extends Error {}
  return {
    SessionChangedError,
    FINISH_ERROR_SESSION_CHANGED: "session changed",
    checkedWriteHeaders: (...a: unknown[]) => mockHeaders(...a),
  };
});
jest.mock("./startingPoint", () => ({ cacheStartingPoint: (...a: unknown[]) => mockCache(...a) }));

import {
  GRADUATE_EDIT_ERROR,
  applyGraduateEdit,
  graduateEditChanged,
  graduateEditDraft,
  saveGraduateEdit,
} from "./graduateProfileEdit";
import { SessionChangedError } from "./onboardingDraft";

const SAVED: any = {
  userType: "graduate",
  completedAt: "2026-01-01",
  schoolName: "UNILAG",
  preferredSchoolId: "u1",
  programmeName: "Sociology",
  intendedProgramme: "Sociology",
  intendedJambProgrammeId: "J1",
  regions: ["Lagos"],
};

beforeEach(() => {
  mockSave.mockReset();
  mockHeaders.mockReset().mockResolvedValue(undefined);
  mockCache.mockReset().mockResolvedValue(undefined);
});

it("prefills only the graduate setup fields from the saved profile", () => {
  const d = graduateEditDraft(SAVED);
  expect(d).toEqual({
    userType: "graduate",
    schoolName: "UNILAG",
    preferredSchoolId: "u1",
    programmeName: "Sociology",
    intendedProgramme: "Sociology",
    intendedJambProgrammeId: "J1",
  });
});

it("an edit keeps every other saved field and removes a cleared programme", () => {
  const next = applyGraduateEdit(SAVED, { userType: "graduate", schoolName: "UI", preferredSchoolId: "u2" });
  expect(next.completedAt).toBe("2026-01-01");
  expect(next.regions).toEqual(["Lagos"]);
  expect(next.schoolName).toBe("UI");
  expect("programmeName" in next).toBe(false);
  expect("intendedJambProgrammeId" in next).toBe(false);
  // The saved object is not mutated.
  expect(SAVED.programmeName).toBe("Sociology");
});

it("detects whether anything changed", () => {
  expect(graduateEditChanged(SAVED, graduateEditDraft(SAVED))).toBe(false);
  expect(graduateEditChanged(SAVED, { ...graduateEditDraft(SAVED), programmeName: "Law" })).toBe(true);
});

it("a confirmed save is cached and returned", async () => {
  mockSave.mockResolvedValue({ status: "real" });
  mockHeaders.mockResolvedValue({ Authorization: "Bearer t" });
  const r = await saveGraduateEdit(SAVED, { ...graduateEditDraft(SAVED), programmeName: "Law" }, "u1");
  expect(r.ok).toBe(true);
  expect(mockSave).toHaveBeenCalledTimes(1);
  expect(mockSave.mock.calls[0][0].programmeName).toBe("Law");
  expect(mockSave.mock.calls[0][1]).toEqual({ Authorization: "Bearer t" });
  expect(mockCache).toHaveBeenCalledWith(expect.objectContaining({ programmeName: "Law" }), "u1");
});

it("a non-real server answer is a failure and nothing is cached", async () => {
  mockSave.mockResolvedValue({ status: "coming_soon" });
  const r = await saveGraduateEdit(SAVED, { ...graduateEditDraft(SAVED), programmeName: "Law" }, "u1");
  expect(r).toEqual({ ok: false, message: GRADUATE_EDIT_ERROR });
  expect(mockCache).not.toHaveBeenCalled();
});

it("a thrown request is a failure", async () => {
  mockSave.mockRejectedValue(new Error("offline"));
  const r = await saveGraduateEdit(SAVED, graduateEditDraft(SAVED), "u1");
  expect(r).toEqual({ ok: false, message: GRADUATE_EDIT_ERROR });
  expect(mockCache).not.toHaveBeenCalled();
});

it("another account's token blocks the write", async () => {
  mockHeaders.mockRejectedValue(new SessionChangedError());
  const r = await saveGraduateEdit(SAVED, graduateEditDraft(SAVED), "u1");
  expect(r).toEqual({ ok: false, message: "session changed" });
  expect(mockSave).not.toHaveBeenCalled();
});
