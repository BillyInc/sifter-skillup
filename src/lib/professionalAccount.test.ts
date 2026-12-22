/**
 * Saving a professional's stack to their account: what is sent, by whom, and
 * which copy wins. The network is a fake; the store, guard and rules are real.
 */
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
const mockRequest = jest.fn();
let mockToken: string | null = null;
jest.mock("./api", () => ({
  request: (...a: unknown[]) => mockRequest(...a),
  API: { getToken: async () => mockToken },
}));
jest.mock("@react-native-community/netinfo", () => ({
  __esModule: true,
  default: { fetch: jest.fn(), addEventListener: jest.fn(() => () => undefined) },
}));

import { checkProfessionalAccount, ACCOUNT_CHECK_TIMEOUT_MS } from "./professionalAccount";
import {
  PROFESSIONAL_STACK_KEY,
  STACK_ACCOUNT_NOTE,
  STACK_DEVICE_NOTE,
  STACK_DIFFERS_NOTE,
  STACK_NOT_IN_ACCOUNT_NOTE,
  STACK_REPLACE_ACCOUNT_NOTICE,
  STACK_REPLACE_NOTICE,
  STACK_SAVE_FAILED_NOTE,
  chooseAccountVersion,
  clearProfessional,
  readProfessional,
  stackReplaceNotice,
  stackStorage,
  startingPointBody,
  writeProfessional,
} from "./professionalStack";
import { getStartingPoint, saveStartingPoint, TypeChangeNotSavedError } from "./startingPoint";
import { professionalLeftOnDevice } from "./professionalLeave";
import { completeSignOut } from "./sessionLifecycle";
import { cancelPendingOnboardingDraft, checkedWriteHeaders, getOnboardingDraft, patchOnboardingDraft, flushOnboardingDraft } from "./onboardingDraft";
import type { StartingPointProfile } from "../types/onboarding";

const tokenFor = (sub: string) => `h.${Buffer.from(JSON.stringify({ sub })).toString("base64url")}.s`;
const META = { accountFields: ["professionalStack", "professionalGoal"] };
const A = { role: "Data analyst", items: ["SQL"] };
const B = { role: "Nurse", items: ["Triage"] };

/** One fake server row; `old` behaves like a backend without the fields. */
let row: Record<string, unknown> | null;
let old = false;
let offline = false;
let remoteDraft: unknown = null;
const posts: { body: any; headers: any }[] = [];
const serve = (data: any) => {
  if (!old) return { status: "real", data, meta: META };
  if (!data) return { status: "real", data: null, meta: null };
  const { professionalStack: _s, professionalGoal: _g, ...rest } = data;
  return { status: "real", data: rest, meta: null };
};

beforeEach(async () => {
  mockStore.clear();
  posts.length = 0;
  row = null;
  old = false;
  offline = false;
  remoteDraft = null;
  mockToken = tokenFor("u1");
  cancelPendingOnboardingDraft();
  await clearProfessional("u1");
  mockRequest.mockReset();
  mockRequest.mockImplementation(async (path: string, options: any = {}) => {
    if (offline) throw new Error("offline");
    if (path === "/api/users/onboarding-draft" && !options.method) return remoteDraft;
    if (path !== "/api/student/starting-point") return null;
    if (options.method !== "POST") return serve(row);
    const body = JSON.parse(options.body);
    posts.push({ body, headers: options.headers });
    const kept = row?.userType === "professional" ? { professionalStack: row.professionalStack, professionalGoal: row.professionalGoal } : {};
    row = { userId: "u1", professionalStack: null, professionalGoal: null, ...kept, ...body };
    if (row && body.userType !== "professional") {
      delete row.professionalStack;
      delete row.professionalGoal;
    }
    return serve(row);
  });
});

const profile = (stack = A, toAccount: boolean | undefined = true, extra = {}) =>
  ({ userType: "professional", professionalStack: stack, professionalGoal: "grow_current_role", professionalSaveToAccount: toAccount, ...extra }) as StartingPointProfile;
const save = async (p: StartingPointProfile) => saveStartingPoint(p, "u1", await checkedWriteHeaders("u1"));
const note = async () => stackStorage("u1", await readProfessional("u1"));
const serverHas = (stack: unknown) => {
  row = { userId: "u1", userType: "professional", professionalStack: stack, professionalGoal: stack ? "explore_transition" : null };
};

describe("an explicit save", () => {
  it("sends the stack with this user's own token and records that the account has it", async () => {
    await save(profile());
    expect(posts).toHaveLength(1);
    expect(posts[0].headers).toEqual({ Authorization: `Bearer ${tokenFor("u1")}` });
    expect(posts[0].body).toMatchObject({ professionalStack: A, professionalGoal: "grow_current_role" });
    expect(posts[0].body).not.toHaveProperty("professionalSaveToAccount");
    expect(await readProfessional("u1")).toEqual({ stack: A, goal: "grow_current_role", sync: "account" });
    expect(await note()).toEqual({ note: STACK_ACCOUNT_NOTE, differs: false });
    // Not in the general profile cache.
    expect(mockStore.get("@levelup_starting_point_v1:u1")).not.toMatch(/Data analyst|SQL|SaveToAccount/);
  });
  it.each([false, undefined])("without the account notice (%s) nothing is sent and the account is not claimed", async (flag) => {
    await save({ ...profile(), professionalSaveToAccount: flag });
    expect(JSON.stringify(posts)).not.toMatch(/professional(Stack|Goal)|Data analyst/);
    expect(await readProfessional("u1")).toEqual({ stack: A, goal: "grow_current_role" });
  });
  it("without a checked token it is never sent, even with the notice", async () => {
    await saveStartingPoint(profile(), "u1", undefined);
    expect(JSON.stringify(posts)).not.toMatch(/professionalStack/);
    expect((await readProfessional("u1"))?.sync).toBeUndefined();
  });
  it("another account's token stops the save before anything is sent", async () => {
    mockToken = tokenFor("u2");
    await expect(save(profile())).rejects.toThrow("session_changed");
    expect(posts).toHaveLength(0);
  });
  it("contact details never leave, even from a tampered profile", async () => {
    await save(profile({ role: "me@x.com", items: ["SQL", "08031234567"] }));
    expect(posts[0].body.professionalStack).toEqual({ items: ["SQL"] });
  });
  it("offline: the stack stays on the device and the note says the save failed", async () => {
    offline = true;
    await save(profile());
    expect(await readProfessional("u1")).toEqual({ stack: A, goal: "grow_current_role", sync: "failed" });
    expect((await note()).note).toBe(STACK_SAVE_FAILED_NOTE);
  });
  it("an older backend that ignores the fields is not reported as saved", async () => {
    old = true;
    await save(profile());
    expect((await readProfessional("u1"))?.sync).toBe("failed");
  });
  it("a server that stored something else is not reported as saved", async () => {
    mockRequest.mockResolvedValueOnce({ status: "real", meta: META, data: { userId: "u1", userType: "professional", professionalStack: B, professionalGoal: null } });
    await save(profile());
    expect((await readProfessional("u1"))?.sync).toBe("failed");
  });
});

describe("a stack saved before accounts could hold it", () => {
  const legacy = () => mockStore.set(`${PROFESSIONAL_STACK_KEY}:u1`, JSON.stringify({ stack: A, goal: "grow_current_role" }));
  it("is not uploaded by reading, checking or saving a draft; the note says where it is", async () => {
    legacy();
    serverHas(null);
    await getStartingPoint("u1");
    await checkProfessionalAccount("u1");
    await patchOnboardingDraft("u1", { mode: "student", choice: "professional", studentProfile: profile() });
    await flushOnboardingDraft("u1");
    const sent = mockRequest.mock.calls.filter(([, o]) => o?.body).map(([, o]) => o.body).join();
    expect(sent).toMatch(/professional/); // the draft itself was sent
    expect(sent).not.toMatch(/Data analyst|SQL|grow_current_role|SaveToAccount/);
    expect(row!.professionalStack).toBeNull();
    expect(await readProfessional("u1")).toEqual({ stack: A, goal: "grow_current_role" });
    expect(await note()).toEqual({ note: STACK_NOT_IN_ACCOUNT_NOTE, differs: false });
  });
  it("keeps the device-only note with an older backend", async () => {
    legacy();
    serverHas(null);
    old = true;
    await getStartingPoint("u1");
    expect(await checkProfessionalAccount("u1")).toBe(false);
    expect((await note()).note).toBe(STACK_DEVICE_NOTE);
  });
});

describe("conflict rule", () => {
  it("a new device takes the account's copy", async () => {
    serverHas(B);
    const sp = await getStartingPoint("u1");
    expect(sp).not.toHaveProperty("professionalStack");
    expect(await readProfessional("u1")).toEqual({ stack: B, goal: "explore_transition", sync: "account" });
  });
  it("a device copy that came from the account follows the account", async () => {
    await save(profile());
    serverHas(B);
    await getStartingPoint("u1");
    expect((await readProfessional("u1"))?.stack).toEqual(B);
    serverHas(null); // cleared elsewhere
    await getStartingPoint("u1");
    expect(await readProfessional("u1")).toBeNull();
  });
  it("a device copy that is not in the account is kept, labelled, and can be swapped for the account's", async () => {
    offline = true;
    await save(profile());
    offline = false;
    serverHas(B);
    await getStartingPoint("u1");
    expect((await readProfessional("u1"))?.stack).toEqual(A);
    expect(posts).toHaveLength(0);
    expect(await note()).toEqual({ note: `${STACK_DIFFERS_NOTE} ${STACK_SAVE_FAILED_NOTE}`, differs: true });
    expect(await chooseAccountVersion("u1")).toEqual({ stack: B, goal: "explore_transition", sync: "account" });
    expect((await note()).differs).toBe(false);
  });
  it("identical copies are simply marked as in the account", async () => {
    await writeProfessional("u1", { professionalStack: B, professionalGoal: "explore_transition" });
    serverHas(B);
    await getStartingPoint("u1");
    expect((await readProfessional("u1"))?.sync).toBe("account");
  });
  it("another account's row is ignored", async () => {
    serverHas(B);
    row!.userId = "u2";
    await getStartingPoint("u1");
    expect(await readProfessional("u1")).toBeNull();
  });
  it("a read that started before a save cannot undo it", async () => {
    serverHas(B);
    let release!: (v: unknown) => void;
    mockRequest.mockImplementationOnce(() => new Promise((r) => { release = r; }));
    const stale = getStartingPoint("u1");
    const answer = serve({ ...row });
    await save(profile());
    release(answer);
    await stale;
    expect(await readProfessional("u1")).toEqual({ stack: A, goal: "grow_current_role", sync: "account" });
  });
  it("a read under way at sign-out does not put the stack back", async () => {
    serverHas(B);
    let release!: (v: unknown) => void;
    mockRequest.mockImplementationOnce(() => new Promise((r) => { release = r; }));
    const late = getStartingPoint("u1");
    await clearProfessional("u1");
    release(serve({ ...row }));
    await late;
    expect(await readProfessional("u1")).toBeNull();
  });
  it("offline keeps a saved copy and still says it is in the account", async () => {
    await save(profile());
    offline = true;
    await getStartingPoint("u1");
    expect((await note()).note).toBe(STACK_ACCOUNT_NOTE);
  });
});

describe("switching user type", () => {
  it("clears the device and the account, and never sends the stack along", async () => {
    await save(profile());
    await save({ ...profile(), userType: "graduate" });
    expect(posts[1].body).not.toHaveProperty("professionalStack");
    expect(row).not.toHaveProperty("professionalStack");
    expect(await readProfessional("u1")).toBeNull();
  });
  it.each(["graduate", "js1", "senior_secondary"] as const)("a change to %s the server did not store changes nothing and is reported", async (userType) => {
    await save(profile());
    offline = true;
    await expect(save({ userType } as StartingPointProfile)).rejects.toBeInstanceOf(TypeChangeNotSavedError);
    expect(await readProfessional("u1")).toMatchObject({ stack: A, sync: "account" });
    expect(JSON.parse(mockStore.get("@levelup_starting_point_v1:u1")!).userType).toBe("professional");
    offline = false;
    await save({ userType } as StartingPointProfile);
    expect(await readProfessional("u1")).toBeNull();
  });
  it("someone who was never a professional keeps the offline fallback", async () => {
    offline = true;
    await save({ userType: "graduate" } as StartingPointProfile);
    expect(JSON.parse(mockStore.get("@levelup_starting_point_v1:u1")!).userType).toBe("graduate");
  });
  it("the chooser says what will be removed", async () => {
    expect(stackReplaceNotice("u1", null)).toBeNull();
    expect(stackReplaceNotice("u1", { stack: A })).toBe(STACK_REPLACE_NOTICE);
    await save(profile());
    expect(stackReplaceNotice("u1", await readProfessional("u1"))).toBe(STACK_REPLACE_ACCOUNT_NOTICE);
  });
  it("a JS student's interests stay on the device whatever the profile carries", () => {
    const body = startingPointBody({ ...profile(), userType: "js1", interestAreas: ["Drawing"] } as StartingPointProfile);
    expect(body).toEqual({ userType: "js1" });
  });
});

describe("Continue later (sign-out that keeps unfinished work)", () => {
  const DRAFT = "@levelup_onboarding_draft_v1:u1";
  const draft = (stack: unknown) =>
    mockStore.set(DRAFT, JSON.stringify({ choice: "professional", updatedAt: "x", studentProfile: { userType: "professional", professionalStack: stack, professionalGoal: "grow_current_role" } }));
  it("removes the device copies of what the account has, and keeps the rest of the draft", async () => {
    await save(profile());
    draft(A);
    expect(await professionalLeftOnDevice("u1")).toBe(false);
    await completeSignOut({ userId: "u1", preserveLocalUserState: true });
    expect(await readProfessional("u1")).toBeNull();
    expect(JSON.parse(mockStore.get(DRAFT)!)).toMatchObject({ choice: "professional", studentProfile: { userType: "professional" } });
    expect([...mockStore.values()].join()).not.toMatch(/Data analyst|SQL/);
  });
  it("keeps typed words the account does not have through sign-out and back, although the server draft wins", async () => {
    await save(profile());
    draft(B);
    expect(await professionalLeftOnDevice("u1")).toBe(true);
    await completeSignOut({ userId: "u1", preserveLocalUserState: true });
    // Back in: the newer server draft never had the stack, and Home reads the account first.
    remoteDraft = { choice: "professional", updatedAt: "z", studentProfile: { userType: "professional" } };
    await getOnboardingDraft("u1");
    await getStartingPoint("u1");
    expect(await readProfessional("u1")).toEqual({ stack: B, goal: "grow_current_role" });
    expect((await note()).differs).toBe(true);
    expect(JSON.stringify(row)).not.toMatch(/Nurse/);
  });
  it("a refresh keeps typed words when the newer server draft wins, for the same choice only", async () => {
    draft(B);
    remoteDraft = { choice: "professional", updatedAt: "z", step: 2, studentProfile: { userType: "professional", regions: ["Nigeria"] } };
    expect(await getOnboardingDraft("u1")).toMatchObject({ step: 2, studentProfile: { regions: ["Nigeria"], professionalStack: B, professionalGoal: "grow_current_role" } });
    expect(mockStore.get(DRAFT)).toMatch(/Nurse/);
    remoteDraft = { choice: "graduate", updatedAt: "zz", studentProfile: { userType: "graduate" } };
    expect(JSON.stringify(await getOnboardingDraft("u1"))).not.toMatch(/Nurse/);
  });
  it("keeps a device-only stack", async () => {
    await writeProfessional("u1", { professionalStack: A, professionalGoal: "grow_current_role" });
    expect(await professionalLeftOnDevice("u1")).toBe(true);
    await completeSignOut({ userId: "u1", preserveLocalUserState: true });
    expect((await readProfessional("u1"))?.stack).toEqual(A);
    expect(await professionalLeftOnDevice("nobody")).toBe(false);
  });
});

it("with nothing stored, no note claims anything about a stack", () => {
  expect(stackStorage("u1", null)).toEqual({ note: null, differs: false });
});

describe("account check", () => {
  it("true only for this user's session on a server that lists the fields", async () => {
    expect(await checkProfessionalAccount("u1")).toBe(true); // no row yet
    expect(await checkProfessionalAccount(null)).toBe(false);
    mockToken = null;
    expect(await checkProfessionalAccount("u1")).toBe(false);
    mockToken = tokenFor("u2");
    expect(await checkProfessionalAccount("u1")).toBe(false);
    mockToken = tokenFor("u1");
    offline = true;
    expect(await checkProfessionalAccount("u1")).toBe(false);
  });
  it("gives up after the time limit", async () => {
    jest.useFakeTimers();
    try {
      mockRequest.mockImplementation(() => new Promise(() => undefined));
      const result = checkProfessionalAccount("u1");
      await jest.advanceTimersByTimeAsync(ACCOUNT_CHECK_TIMEOUT_MS);
      expect(await result).toBe(false);
    } finally {
      jest.useRealTimers();
    }
  });
});
