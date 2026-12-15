const mockStore = new Map<string, string>();
jest.mock("expo-secure-store", () => require("@/lib/testing/staleTabHarness").secureStoreMock);
jest.mock("@/lib/deviceId", () => ({ getOrCreateDeviceId: jest.fn().mockResolvedValue("device-1") }));
jest.mock("@/lib/config", () => ({ API_BASE: "https://example.invalid" }));
jest.mock("@react-native-async-storage/async-storage", () => ({
  __esModule: true,
  default: {
    getItem: async (k: string) => (mockStore.has(k) ? mockStore.get(k)! : null),
    setItem: async (k: string, v: string) => void mockStore.set(k, v),
    removeItem: async (k: string) => void mockStore.delete(k),
  },
}));

import {
  MAX_QUESTIONS,
  MAX_QUESTION_LENGTH,
  addQuestion,
  allBeforeYouChooseCopy,
  cleanQuestion,
  entryRoutesFor,
  readQuestions,
  readResume,
  removeQuestion,
  resolveJsStage,
  streamComparisonView,
  writeResume,
} from "./beforeYouChoose";
import { SessionChangedError } from "./onboardingDraft";
import { jwt, resetHarness } from "@/lib/testing/staleTabHarness";
import type { StartingPointProfile } from "@/types/onboarding";

const profile = (patch: Record<string, unknown>) =>
  ({ userType: "senior_secondary", ...patch }) as unknown as StartingPointProfile;

beforeEach(() => {
  mockStore.clear();
  resetHarness(jwt("u1"));
});

describe("resolveJsStage", () => {
  it.each(["js1", "js2", "js3", "JS2", " js3 "])("reads %p as recorded", (value) => {
    expect(resolveJsStage(profile({ ssClass: value }))).toBe(value.trim().toLowerCase());
  });
  it.each([["ss1"], ["ss2"], ["ss3"], [undefined], ["js4"], [""]])("never derives a JS stage from %p", (value) => {
    expect(resolveJsStage(profile({ ssClass: value }))).toBeNull();
  });
  it("is null for other user types, a missing profile, and non-string values", () => {
    expect(resolveJsStage(null)).toBeNull();
    expect(resolveJsStage(undefined)).toBeNull();
    expect(resolveJsStage(profile({ userType: "graduate", ssClass: "js1" }))).toBeNull();
    expect(resolveJsStage(profile({ userType: "ss3_secondary", ssClass: "js3" }))).toBeNull();
    expect(resolveJsStage(profile({ ssClass: 2 as unknown as string }))).toBeNull();
  });
});

describe("stage-aware entry routes", () => {
  it("offers the four routes at every stage and changes the stream route by stage", () => {
    for (const stage of ["js1", "js2", "js3"] as const) {
      expect(entryRoutesFor(stage).map((r) => r.key)).toEqual(["career_in_mind", "field_i_like", "discover", "compare_streams"]);
    }
    const title = (s: "js1" | "js2" | "js3") => entryRoutesFor(s).find((r) => r.key === "compare_streams")!.title;
    expect(title("js1")).toBe("What are streams?");
    expect(title("js2")).toBe(title("js3"));
  });
});

describe("language guard", () => {
  const banned = [
    /guarantee/i, /\bwill (get|become|be admitted|secure)\b/i, /ensures?\b/i, /closes?\b/i, /locks? you/i,
    /only way/i, /you must (choose|pick)/i, /best stream/i, /\bperfect\b/i, /determines? your (career|future)/i,
  ];
  it("contains no promise, closure or pressure wording", () => {
    for (const text of allBeforeYouChooseCopy()) {
      for (const pattern of banned) expect({ text, pattern: String(pattern), hit: pattern.test(text) }).toMatchObject({ hit: false });
    }
  });
  it("never offers a numeric claim or percentage", () => {
    for (const text of allBeforeYouChooseCopy()) expect(text).not.toMatch(/\d+\s?%/);
  });
});

describe("streamComparisonView (JS3)", () => {
  const complete = { name: "Stream A", subjects: ["Mathematics"], source: "School letter", confirmedOn: "2026-01-05", verification: "verified" as const };
  it("says the school has not confirmed streams when there is no data", () => {
    expect(streamComparisonView(null).status).toBe("school_not_confirmed");
    expect(streamComparisonView(undefined).status).toBe("school_not_confirmed");
    expect(streamComparisonView([]).status).toBe("school_not_confirmed");
  });
  it.each([
    ["no name", { ...complete, name: " " }],
    ["no subjects", { ...complete, subjects: [] }],
    ["no source", { ...complete, source: "" }],
    ["no date", { ...complete, confirmedOn: null }],
    ["unverified", { ...complete, verification: "needs_confirmation" as const }],
    ["no verification", { ...complete, verification: null }],
  ])("never presents a record with %s as confirmed", (_label, record) => {
    expect(streamComparisonView([record]).status).toBe("school_not_confirmed");
  });
  it("shows only complete records and counts the rest as incomplete", () => {
    const view = streamComparisonView([complete, { ...complete, name: "Stream B", source: null }]);
    expect(view).toMatchObject({ status: "ready", incomplete: 1 });
    expect((view as { streams: unknown[] }).streams).toHaveLength(1);
  });
});

describe("resume record", () => {
  it("round-trips per user and ignores corrupt data", async () => {
    await writeResume("u1", "js2", "field_i_like", new Date("2026-12-15T10:00:00Z"));
    expect(await readResume("u1")).toEqual({ route: "field_i_like", stage: "js2", openedAt: "2026-12-15T10:00:00.000Z" });
    expect(await readResume("u2")).toBeNull();
    expect(await readResume(null)).toBeNull();
    mockStore.set("@levelup_before_you_choose_resume_v1:u1", JSON.stringify({ route: "x", stage: "js2", openedAt: "2026-12-15" }));
    expect(await readResume("u1")).toBeNull();
    mockStore.set("@levelup_before_you_choose_resume_v1:u1", "not json");
    expect(await readResume("u1")).toBeNull();
  });
  it("writes nothing when another tab replaced the token with a different account", async () => {
    resetHarness(jwt("u2"));
    await expect(writeResume("u1", "js1", "discover")).rejects.toBeInstanceOf(SessionChangedError);
    expect(mockStore.size).toBe(0);
  });
});

describe("saved questions (device only)", () => {
  it("cleans, dedupes, caps and removes", async () => {
    expect(cleanQuestion("  a\u0000b \n\n c ")).toBe("a b c");
    expect(cleanQuestion("x".repeat(500))).toHaveLength(MAX_QUESTION_LENGTH);
    expect((await addQuestion("u1", "   ")).ok).toBe(false);
    expect((await addQuestion("u1", "Which subjects?")).ok).toBe(true);
    expect(await addQuestion("u1", "which SUBJECTS?")).toMatchObject({ ok: false, reason: "duplicate" });
    for (let i = 0; i < MAX_QUESTIONS; i += 1) await addQuestion("u1", `Question ${i}`);
    expect(await readQuestions("u1")).toHaveLength(MAX_QUESTIONS);
    expect(await addQuestion("u1", "one too many")).toMatchObject({ ok: false, reason: "full" });
    expect(await removeQuestion("u1", "Which subjects?")).toHaveLength(MAX_QUESTIONS - 1);
    expect(await readQuestions("u2")).toEqual([]);
  });
  it("does not write under another account's token", async () => {
    resetHarness(jwt("u2"));
    await expect(addQuestion("u1", "Hello")).rejects.toBeInstanceOf(SessionChangedError);
    await expect(removeQuestion("u1", "Hello")).rejects.toBeInstanceOf(SessionChangedError);
    expect(mockStore.size).toBe(0);
  });
  it("never touches the network", async () => {
    await addQuestion("u1", "Private question");
    await writeResume("u1", "js2", "discover");
    expect(require("@/lib/testing/staleTabHarness").harness.seen).toHaveLength(0);
  });
});
