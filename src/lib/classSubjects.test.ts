const mockRequest = jest.fn();
const mockHeaders = jest.fn();
jest.mock("./api", () => ({ request: (...a: unknown[]) => mockRequest(...a) }));
jest.mock("./onboardingDraft", () => ({ checkedWriteHeaders: (...a: unknown[]) => mockHeaders(...a) }));
jest.mock("./educatorProfile", () => ({ needsSecurityCode: (e: { message?: string }) => e?.message === "code" }));

import { ApiError } from "./errors";
import { classSummary, lastUpdated, readClassSubjects, saveClassSubjects, unavailableNote, type SchoolClass } from "./classSubjects";

const row = (over: Partial<SchoolClass> = {}): SchoolClass => ({
  classKey: "science", state: "listed", listComplete: false, subjects: [{ code: "PHY", name: "Physics" }],
  unavailableCount: 0, confirmedByRole: "owner", confirmedAt: "2026-12-23T10:00:00Z", version: 1, ...over,
});
const INPUT = { offered: true, subjectCodes: ["PHY"], listComplete: false, expectedVersion: 0 };

beforeEach(() => {
  mockRequest.mockReset();
  mockHeaders.mockReset().mockResolvedValue({ Authorization: "Bearer checked" });
});

describe("reading", () => {
  it("asks as the checked account, past any cache", async () => {
    const data = { schoolVerified: true, classes: [], catalogue: [] };
    mockRequest.mockResolvedValue({ status: "real", data });
    await expect(readClassSubjects("u1")).resolves.toEqual({ kind: "ready", data });
    expect(mockHeaders).toHaveBeenCalledWith("u1");
    expect(mockRequest).toHaveBeenCalledWith("/api/institutions/me/class-subjects", { cache: "no-store", headers: { Authorization: "Bearer checked" } });
  });

  it("sends nothing when the stored session belongs to someone else", async () => {
    mockHeaders.mockRejectedValue(new Error("other account"));
    await expect(readClassSubjects("u1")).resolves.toEqual({ kind: "failed" });
    await expect(saveClassSubjects("u1", "science", INPUT)).resolves.toMatchObject({ kind: "failed" });
    expect(mockRequest).not.toHaveBeenCalled();
  });

  it("keeps not switched on, refused, a missing code and a failure apart", async () => {
    mockRequest.mockResolvedValueOnce({ status: "coming_soon", data: null });
    await expect(readClassSubjects("u1")).resolves.toEqual({ kind: "unavailable" });
    for (const status of [403, 409]) {
      mockRequest.mockRejectedValueOnce(new ApiError("No.", status));
      await expect(readClassSubjects("u1")).resolves.toEqual({ kind: "refused", message: "No." });
    }
    mockRequest.mockRejectedValueOnce(new ApiError("code", 403));
    await expect(readClassSubjects("u1")).resolves.toEqual({ kind: "code" });
    for (const status of [404, 500, 503]) {
      mockRequest.mockRejectedValueOnce(new ApiError("x", status));
      await expect(readClassSubjects("u1")).resolves.toEqual({ kind: "failed" });
    }
    mockRequest.mockResolvedValueOnce({ status: "real", data: null });
    await expect(readClassSubjects("u1")).resolves.toEqual({ kind: "failed" });
  });
});

describe("saving", () => {
  it("is saved only when the server returns the row", async () => {
    mockRequest.mockResolvedValueOnce({ status: "real", data: row() });
    await expect(saveClassSubjects("u1", "art", INPUT)).resolves.toEqual({ kind: "saved", row: row() });
    expect(mockRequest).toHaveBeenCalledWith("/api/institutions/me/class-subjects/art", {
      method: "PUT", body: JSON.stringify(INPUT), headers: { Authorization: "Bearer checked" },
    });
    mockRequest.mockResolvedValueOnce({ status: "coming_soon", data: null });
    await expect(saveClassSubjects("u1", "art", INPUT)).resolves.toMatchObject({ kind: "failed" });
  });

  it("tells a changed list from a failure", async () => {
    mockRequest.mockRejectedValueOnce(new ApiError("Changed.", 409));
    await expect(saveClassSubjects("u1", "art", INPUT)).resolves.toEqual({ kind: "changed", message: "Changed." });
    mockRequest.mockRejectedValueOnce(new ApiError("Nope.", 503));
    await expect(saveClassSubjects("u1", "art", INPUT)).resolves.toEqual({ kind: "failed", message: "Nope." });
    mockRequest.mockRejectedValueOnce(new TypeError("offline"));
    await expect(saveClassSubjects("u1", "art", INPUT)).resolves.toEqual({
      kind: "failed", message: "Could not confirm the save. Check your connection and try again.",
    });
  });
});

describe("what is said about a class", () => {
  it("says only what the school has said", () => {
    expect(classSummary(row({ state: "not_filled", subjects: [], version: 0 }))).toBe("Not filled in yet");
    expect(classSummary(row({ state: "not_filled", subjects: [] }))).toBe("Offered. No subjects listed yet.");
    expect(classSummary(row({ state: "not_offered", subjects: [] }))).toBe("Not offered at your school");
    expect(classSummary(row())).toBe("1 subject · still adding");
    expect(classSummary(row({ listComplete: true, subjects: [{ code: "A", name: "A" }, { code: "B", name: "B" }] }))).toBe("2 subjects · full list");
  });

  it("names a role and a day, never a person, and nothing before the first save", () => {
    expect(lastUpdated(row())).toBe("Last updated 23 Dec 2026 by an owner");
    expect(lastUpdated(row({ confirmedByRole: "something_new" }))).toBe("Last updated 23 Dec 2026 by a member of staff");
    expect(lastUpdated(row({ confirmedAt: null }))).toBeNull();
    expect(lastUpdated(row({ confirmedAt: "nonsense" }))).toBeNull();
  });

  it("counts subjects that left the list", () => {
    expect(unavailableNote(row())).toBeNull();
    expect(unavailableNote(row({ unavailableCount: 1 }))).toContain("1 saved subject is");
    expect(unavailableNote(row({ unavailableCount: 2 }))).toContain("2 saved subjects are");
  });
});
