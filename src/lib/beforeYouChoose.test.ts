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
  BYC_STORAGE_PREFIX,
  PANEL_COPY,
  QUESTIONS_KEY,
  RESUME_KEY,
  STATUS_LEGEND,
  STAGE_COPY,
  exploreJsStage,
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
    expect(title("js2")).not.toBe(title("js3"));
    for (const stage of ["js1", "js2", "js3"] as const) {
      for (const r of entryRoutesFor(stage)) expect(`${r.title} ${r.prompt}`).not.toMatch(/compar/i);
    }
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
  it("covers the strings the panel renders and the corrected legend and JS3 wording", () => {
    const all = allBeforeYouChooseCopy();
    for (const text of Object.values(PANEL_COPY)) expect(all).toContain(text);
    expect(STAGE_COPY.js3.body).not.toMatch(/compare/i);
    expect(STATUS_LEGEND[0].meaning).toMatch(/not when the institution confirmed it/);
    expect(STATUS_LEGEND[0].meaning).not.toMatch(/with a source and a date/);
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

describe("resolveJsStage reads the user type", () => {
  it.each(["js1", "js2", "js3"] as const)("%s as userType resolves with ssClass unset", (stage) => {
    expect(resolveJsStage(profile({ userType: stage }))).toBe(stage);
  });
  it("the user type wins over a legacy ssClass", () => {
    expect(resolveJsStage(profile({ userType: "js2", ssClass: "js1" }))).toBe("js2");
  });
  it("an SS stage is never read as a JS stage", () => {
    for (const ssClass of ["ss1", "ss2", "ss3"]) expect(resolveJsStage(profile({ userType: "senior_secondary", ssClass }))).toBeNull();
    for (const userType of ["ss3_secondary", "jamb", "student", "graduate", "professional", "skilled_worker"]) {
      expect(resolveJsStage(profile({ userType }))).toBeNull();
    }
  });
  it("an unknown JS-looking user type is not a stage", () => {
    expect(resolveJsStage(profile({ userType: "js4" }))).toBeNull();
    expect(resolveJsStage(profile({ userType: "JS1" }))).toBeNull();
  });
});

describe("exploreJsStage gating", () => {
  const sp = (ssClass?: string, userType = "senior_secondary") => profile({ userType, ssClass });
  const base = { isGuest: false, startingPointResolved: true };
  it.each(["js1", "js2", "js3"] as const)("shows the panel for %s", (stage) => {
    expect(exploreJsStage({ ...base, startingPoint: sp(stage) })).toBe(stage);
  });
  it("shows nothing for guests, admin audiences, an unresolved profile, SS stages, graduates or no profile", () => {
    expect(exploreJsStage({ ...base, isGuest: true, startingPoint: sp("js1") })).toBeNull();
    expect(exploreJsStage({ ...base, adminAudience: "school", startingPoint: sp("js1") })).toBeNull();
    expect(exploreJsStage({ ...base, startingPointResolved: false, startingPoint: sp("js1") })).toBeNull();
    for (const c of ["ss1", "ss2", "ss3"]) expect(exploreJsStage({ ...base, startingPoint: sp(c) })).toBeNull();
    expect(exploreJsStage({ ...base, startingPoint: sp("js1", "graduate") })).toBeNull();
    expect(exploreJsStage({ ...base, startingPoint: null })).toBeNull();
    expect(exploreJsStage({ ...base, startingPoint: null })).toBeNull();
  });
});

describe("exploreJsStage with JS as a user type", () => {
  const base = { isGuest: false, startingPointResolved: true };
  it.each(["js1", "js2", "js3"] as const)("shows the panel for userType %s", (stage) => {
    expect(exploreJsStage({ ...base, startingPoint: profile({ userType: stage }) })).toBe(stage);
  });
  it("still shows nothing for guests, admin audiences or an unresolved profile", () => {
    const sp = profile({ userType: "js1" });
    expect(exploreJsStage({ ...base, isGuest: true, startingPoint: sp })).toBeNull();
    expect(exploreJsStage({ ...base, adminAudience: "school", startingPoint: sp })).toBeNull();
    expect(exploreJsStage({ ...base, startingPointResolved: false, startingPoint: sp })).toBeNull();
  });
});

describe("question writes on a read failure", () => {
  const storage = () => (jest.requireMock("@react-native-async-storage/async-storage") as { default: { getItem: unknown } }).default;
  it("does not overwrite the stored list when it cannot be read", async () => {
    await addQuestion("u1", "Keep me");
    const real = storage().getItem;
    storage().getItem = async () => { throw new Error("read failed"); };
    const added = await addQuestion("u1", "Would overwrite");
    await expect(removeQuestion("u1", "Keep me")).rejects.toThrow("read failed");
    storage().getItem = real;
    expect(added).toMatchObject({ ok: false, reason: "read_failed" });
    expect(await readQuestions("u1")).toEqual(["Keep me"]);
  });
});

describe("storage keys", () => {
  it("every Before You Choose key sits under the prefix that sign-out clears", () => {
    expect(RESUME_KEY.startsWith(BYC_STORAGE_PREFIX)).toBe(true);
    expect(QUESTIONS_KEY.startsWith(BYC_STORAGE_PREFIX)).toBe(true);
  });
});
