const mockStore = new Map<string, string>();
jest.mock("@react-native-async-storage/async-storage", () => ({
  __esModule: true,
  default: {
    getItem: async (k: string) => (mockStore.has(k) ? mockStore.get(k)! : null),
    setItem: async (k: string, v: string) => void mockStore.set(k, v),
    removeItem: async (k: string) => void mockStore.delete(k),
    getAllKeys: async () => [...mockStore.keys()],
    multiRemove: async (ks: string[]) => ks.forEach((k) => mockStore.delete(k)),
  },
}));
const mockSave = jest.fn();
jest.mock("./careerData", () => ({
  careerData: { saveStartingPoint: (...a: unknown[]) => mockSave(...a), getStartingPoint: jest.fn() },
}));
jest.mock("./onboardingDraft", () => ({
  ...jest.requireActual("./onboardingDraft"),
  checkedWriteHeaders: jest.fn(async () => undefined),
}));
jest.mock("@react-native-community/netinfo", () => ({
  __esModule: true,
  default: { fetch: jest.fn(), addEventListener: jest.fn(() => () => undefined) },
}));

import {
  MAX_STACK_ITEMS,
  PROFESSIONAL_STACK_KEY,
  addStackItem,
  looksLikeProfessionalContactDetail,
  professionalMissing,
  readProfessional,
  sanitiseStack,
  validateRole,
  writeProfessional,
} from "./professionalStack";
import { professionalHomeStatus, professionalNextAction } from "./professionalHome";
import { saveStartingPoint, clearStartingPoint } from "./startingPoint";

it.each([
  ["real", async () => ({ status: "real" }), true],
  ["not taken", async () => ({ status: "coming_soon" }), false],
  ["failed", async () => { throw new Error("offline"); }, false],
])("saveStartingPoint says whether the account has it (%s)", async (_name, answer, onAccount) => {
  mockSave.mockImplementationOnce(answer);
  expect(await saveStartingPoint({ userType: "jamb" } as never, "someone")).toBe(onAccount);
});
import { clearAllDeviceUserData, DEVICE_USER_DATA_PREFIXES } from "./localUserState";
import { addInterest, looksLikeContactDetail, withoutDeviceOnlyFields } from "./juniorSecondary";
import contactCases from "./__fixtures__/contactDetailCases.json";
import type { StartingPointProfile } from "../types/onboarding";

beforeEach(() => {
  mockStore.clear();
  mockSave.mockReset();
  mockSave.mockResolvedValue({ status: "real", data: {} });
});

const pro = (extra: Record<string, unknown> = {}) =>
  ({
    userType: "professional",
    professionalStack: { role: "Data analyst", items: ["SQL", "Excel"] },
    professionalGoal: "grow_current_role",
    ...extra,
  }) as unknown as StartingPointProfile;

describe("contact details: the table shared with the backend", () => {
  it.each(contactCases)("$text", ({ text, strict, professional }) => {
    expect(looksLikeContactDetail(text)).toBe(strict);
    expect(looksLikeProfessionalContactDetail(text)).toBe(professional);
  });
  it("tool names are accepted in the role and stack and survive storage; a JS student's interests stay strict", () => {
    expect(validateRole("ASP.NET developer")).toEqual({ ok: true, role: "ASP.NET developer" });
    expect(addStackItem([], "Socket.io")).toEqual({ ok: true, items: ["Socket.io"] });
    expect(sanitiseStack({ role: "ASP.NET developer", items: ["Socket.io"] })).toEqual({ role: "ASP.NET developer", items: ["Socket.io"] });
    expect(addInterest([], "Socket.io")).toMatchObject({ ok: false, reason: "contact" });
  });
});

describe("validation", () => {
  it("accepts plain text, trims and collapses space, and bounds length", () => {
    expect(addStackItem([], "  Project   planning ")).toEqual({ ok: true, items: ["Project planning"] });
    const long = addStackItem([], "x".repeat(200));
    expect(long.ok && long.items[0].length).toBe(40);
  });
  it("refuses empty, duplicate (any case), contact details and a full list", () => {
    expect(addStackItem([], "  ")).toMatchObject({ ok: false, reason: "empty" });
    expect(addStackItem(["SQL"], "sql")).toMatchObject({ ok: false, reason: "duplicate" });
    for (const t of ["me@x.com", "08031234567", "https://x.io", "@handle"]) {
      expect(addStackItem([], t)).toMatchObject({ ok: false, reason: "contact" });
    }
    const full = Array.from({ length: MAX_STACK_ITEMS }, (_, i) => `Item ${i}`);
    expect(addStackItem(full, "One more")).toMatchObject({ ok: false, reason: "full" });
  });
  it("role: empty clears it, contact details are refused", () => {
    expect(validateRole("  ")).toEqual({ ok: true, role: undefined });
    expect(validateRole("Site engineer")).toEqual({ ok: true, role: "Site engineer" });
    expect(validateRole("call 0803 123 4567")).toEqual({ ok: false, reason: "contact" });
  });
  it("Continue needs a stack entry and a goal", () => {
    expect(professionalMissing({})).toHaveLength(2);
    expect(professionalMissing({ professionalStack: { items: [] }, professionalGoal: "explore_transition" })).toHaveLength(1);
    expect(professionalMissing({ professionalStack: { items: ["SQL"] } })).toEqual(["your goal"]);
    expect(professionalMissing({ professionalStack: { role: "Nurse", items: [] }, professionalGoal: "grow_current_role" })).toEqual([]);
  });
  it("sanitiseStack drops contact-like, duplicate and non-string entries", () => {
    expect(sanitiseStack({ role: "a@b.com", items: ["SQL", "sql", 5, "x@y.com", ""] })).toEqual({ items: ["SQL"] });
  });
});

describe("saving without the account notice: device-only", () => {
  it("never sends the stack or goal to the server or into the cached profile", async () => {
    await saveStartingPoint(pro(), "u1");
    const body = mockSave.mock.calls[0][0];
    expect(body.userType).toBe("professional");
    expect(body).not.toHaveProperty("professionalStack");
    expect(body).not.toHaveProperty("professionalGoal");
    expect(mockStore.get("@levelup_starting_point_v1:u1")).not.toMatch(/Data analyst|SQL|grow_current_role/);
    expect(await readProfessional("u1")).toEqual({ stack: { role: "Data analyst", items: ["SQL", "Excel"] }, goal: "grow_current_role" });
  });
  it("keeps it on the device even when the server save fails", async () => {
    mockSave.mockRejectedValue(new Error("offline"));
    await saveStartingPoint(pro(), "u1");
    expect((await readProfessional("u1"))?.stack.role).toBe("Data analyst");
  });
  it("is per user", async () => {
    await saveStartingPoint(pro(), "u1");
    expect(await readProfessional("u2")).toBeNull();
  });
  it("saving another user type removes a stored stack; clearing the starting point removes it too", async () => {
    await saveStartingPoint(pro(), "u1");
    await saveStartingPoint({ userType: "graduate" } as StartingPointProfile, "u1");
    expect(await readProfessional("u1")).toBeNull();
    await saveStartingPoint(pro(), "u1");
    await clearStartingPoint("u1");
    expect(await readProfessional("u1")).toBeNull();
  });
  it("withoutDeviceOnlyFields strips the stack from any profile and leaves others untouched", () => {
    const stripped = withoutDeviceOnlyFields(pro());
    expect(stripped).not.toHaveProperty("professionalStack");
    const plain = { userType: "graduate" } as StartingPointProfile;
    expect(withoutDeviceOnlyFields(plain)).toBe(plain);
  });
  it("a corrupt stored value reads as nothing", async () => {
    mockStore.set(`${PROFESSIONAL_STACK_KEY}:u1`, "{not json");
    expect(await readProfessional("u1")).toBeNull();
    await writeProfessional("u1", {});
    expect(await readProfessional("u1")).toBeNull();
  });
});

describe("sanitised on read", () => {
  it("a poisoned, oversized or contact-like stored stack is cleaned when read", async () => {
    mockStore.set(
      `${PROFESSIONAL_STACK_KEY}:u1`,
      JSON.stringify({
        stack: {
          role: "x".repeat(500),
          items: ["SQL", "sql", "a@b.com", "08031234567", 7, null, "y".repeat(300), ...Array.from({ length: 40 }, (_, i) => `Item ${i}`)],
        },
        goal: "get_promoted",
      }),
    );
    const read = await readProfessional("u1");
    expect(read?.goal).toBeUndefined();
    expect(read?.stack.role).toHaveLength(60);
    expect(read?.stack.items).toHaveLength(12);
    expect(read?.stack.items[0]).toBe("SQL");
    expect(read?.stack.items.every((i) => i.length <= 40 && !/@|0803/.test(i))).toBe(true);
    expect(new Set(read?.stack.items.map((i) => i.toLowerCase())).size).toBe(12);
  });
  it("a contact-like role is dropped on read", async () => {
    mockStore.set(`${PROFESSIONAL_STACK_KEY}:u1`, JSON.stringify({ stack: { role: "me@x.com", items: ["SQL"] } }));
    expect(await readProfessional("u1")).toEqual({ stack: { items: ["SQL"] } });
  });
});

describe("sign-out clearing", () => {
  it("the key family is declared and wiped, other keys stay", async () => {
    await saveStartingPoint(pro(), "u1");
    const key = `${PROFESSIONAL_STACK_KEY}:u1`;
    expect(mockStore.has(key)).toBe(true);
    expect(DEVICE_USER_DATA_PREFIXES.some((p) => key.startsWith(p))).toBe(true);
    mockStore.set("@sifter_theme_mode_v3", "dark");
    await clearAllDeviceUserData("u1");
    expect(mockStore.has(key)).toBe(false);
    expect(mockStore.get("@sifter_theme_mode_v3")).toBe("dark");
  });
  it("is also wiped when the user id is unknown", async () => {
    mockStore.set(`${PROFESSIONAL_STACK_KEY}:u9`, "x");
    await clearAllDeviceUserData(null);
    expect(mockStore.has(`${PROFESSIONAL_STACK_KEY}:u9`)).toBe(false);
  });
});

describe("home logic", () => {
  it("status: loading, empty (nothing on this device), ready", () => {
    expect(professionalHomeStatus({ loaded: false, stack: null, goal: undefined })).toBe("loading");
    expect(professionalHomeStatus({ loaded: true, stack: null, goal: undefined })).toBe("empty");
    expect(professionalHomeStatus({ loaded: true, stack: { items: [] }, goal: undefined })).toBe("empty");
    expect(professionalHomeStatus({ loaded: true, stack: { items: ["SQL"] }, goal: undefined })).toBe("ready");
  });
  it("next action follows the goal and only uses the typed role", () => {
    expect(professionalNextAction("grow_current_role", { role: "Nurse", items: [] })).toMatchObject({ kind: "search_roles", query: "Nurse" });
    expect(professionalNextAction("grow_current_role", { items: ["SQL"] })).toMatchObject({ kind: "search_roles" });
    expect(professionalNextAction("grow_current_role", { items: ["SQL"] }).query).toBeUndefined();
    expect(professionalNextAction("explore_transition", { role: "Nurse", items: [] })).toMatchObject({ kind: "browse_fields" });
    expect(professionalNextAction("explore_transition", { role: "Nurse", items: [] }).query).toBeUndefined();
  });
});
