/** The rules every guidance save follows. A small fake account stands in for the API. */
import { guidanceRow } from "@/lib/testing/guidanceServer";

let mockRow = guidanceRow();
let mockRead: jest.Mock;
let mockSave: jest.Mock;
let mockToken = "u1";
jest.mock("./onboardingDraft", () => {
  const actual = jest.requireActual("./onboardingDraft");
  return { ...actual, checkedWriteHeaders: async (id: string) => { if (id !== mockToken) throw new actual.SessionChangedError(); return { Authorization: `Bearer ${id}` }; } };
});
jest.mock("./careerData", () => ({ careerData: { getGuidancePath: (...a: unknown[]) => mockRead(...a), saveGuidancePath: (...a: unknown[]) => mockSave(...a), getProgrammeForStudent: (id: string) => mockProgrammes(id), getJambProgramme: (id: string) => mockJamb(id) } }));
const mockProgrammes = jest.fn();
const mockJamb = jest.fn();
const mockAdmin = { getGuidancePath: jest.fn(), saveGuidancePath: jest.fn() };
jest.mock("./provisioningData", () => ({ provisioningData: { getGuidancePath: (...a: unknown[]) => mockAdmin.getGuidancePath(...a), saveGuidancePath: (...a: unknown[]) => mockAdmin.saveGuidancePath(...a) } }));

let mockHere: string | null = null;
jest.mock("./careerCache", () => ({ ...jest.requireActual("./careerCache"), careerAccount: () => (mockHere ? { userId: mockHere } : null) }));

import { ApiError } from "./errors";
import { changeGuidancePath, clearedNotice, forProgramme, lookUpProgrammeName, markKept, newSnapshotId, sameChoices, sameProgramme, versionToReplace, withPageChanges, type GuidancePath } from "./guidanceSave";
import { SessionChangedError } from "./onboardingDraft";
import { hearPlan } from "./planTurns";

const law = { id: "law", name: "Law" };
const sociology = { id: "soc", name: "Sociology" };
const route = (snapshotId: string, extra = {}) => ({ snapshotId, stacks: [], choice: snapshotId, ...extra });
const change = (edit: (stored: GuidancePath) => GuidancePath | null, options = {}) =>
  changeGuidancePath({ userId: "u1", ...options, edit: (stored) => { const path = edit(stored); return path && { path }; } });
const sentBody = () => mockSave.mock.lastCall[0];

beforeEach(() => {
  mockToken = "u1";
  mockRow = guidanceRow();
  mockRead = jest.fn(async () => ({ status: "real", data: mockRow.read() }));
  mockSave = jest.fn(async ({ path, ...save }) => (mockRow.save(path, save) ? { status: "real", data: mockRow.read() } : { status: "error", data: null, outOfDate: true }));
  mockAdmin.getGuidancePath.mockReset().mockImplementation(async () => mockRow.read());
  mockAdmin.saveGuidancePath.mockReset().mockImplementation(async (_id, path, _headers, onto) => {
    if (!mockRow.save(path, onto)) throw new ApiError("Changed", 409);
    return mockRow.read();
  });
});

describe("whatever shows the plan hears what it holds after a save", () => {
  const listen = (owner: string, page = {}) => { const heard: unknown[] = []; const stop = hearPlan(owner, page, (path) => heard.push(path?.domains ?? null)); return { heard, stop, page }; };
  const add = (options = {}) => change((stored) => ({ ...stored, domains: [{ id: "D1", name: "Education" }] }), options);

  it("stored, held on this device, and not saved (then it asks)", async () => {
    const { heard, stop } = listen("u1");
    await add();
    mockSave.mockResolvedValueOnce({ status: "pending", data: null });
    await change((stored) => ({ ...stored, domains: [] }));
    mockSave.mockResolvedValueOnce({ status: "error", data: null });
    await change((stored) => ({ ...stored, domains: [] }));
    mockToken = "u2";
    await expect(add()).rejects.toThrow(SessionChangedError);
    stop();
    expect(heard).toEqual([[{ id: "D1", name: "Education" }], [], null, null]);
  });

  it("the student's plan and the staff member's own are told apart, and a page is not told about its own save", async () => {
    const [staff, student, page] = [listen("u1"), listen("stu"), listen("stu")];
    await add({ studentId: "stu", page: page.page });
    [staff, student, page].forEach(({ stop }) => stop());
    expect([staff.heard, student.heard, page.heard]).toEqual([[], [[{ id: "D1", name: "Education" }]], []]);
  });
});

it("says that a refused read was refused", async () => {
  mockRead.mockResolvedValueOnce({ status: "locked", data: null, meta: { notice: "Sign in again to save this." } });
  expect(await change((stored) => stored)).toMatchObject({ status: "failed", refused: true, notice: "Sign in again to save this." });
});

describe("lookUpProgrammeName", () => {
  it.each([
    ["its own name, not the first JAMB name linked to it", { name: "Law", studentName: "Civil Law", studentNames: ["Civil Law", "Islamic Law"] }, "Law"],
    ["its own name in JAMB's spelling", { name: "MASS COMMUNICATION — P12, P13", studentName: "Mass Communication" }, "Mass Communication"],
    ["the student name when it has no other", { name: "", studentName: "Law" }, "Law"],
    ["nothing when it was not read", null, undefined],
  ])("gives a curriculum programme %s", async (_what, data, name) => {
    mockProgrammes.mockResolvedValue({ status: data ? "real" : "error", data });
    expect(await lookUpProgrammeName("prog")).toBe(name);
  });

  it("gives the JAMB programme's name when the learner is in one", async () => {
    mockJamb.mockResolvedValue({ status: "real", data: { studentName: "Civil Law", jambName: "CIVIL LAW" } });
    mockProgrammes.mockReset().mockRejectedValue(new Error("offline"));
    expect(await lookUpProgrammeName("prog", "jamb")).toBe("Civil Law");
    expect(await lookUpProgrammeName("prog")).toBeUndefined();
  });
});

describe("changeGuidancePath", () => {
  it("reads past every cache, and sends the time back as it was received", async () => {
    mockRow = guidanceRow({ notes: ["mine"] });
    await change((stored) => ({ ...stored, subjects: { utme: ["Biology"] } }));
    expect(mockRead).toHaveBeenCalledWith({ fresh: true, headers: { Authorization: "Bearer u1" } });
    expect(sentBody().expectedUpdatedAt).toBe("2026-12-01T10:00:00.000100+00:00");
    expect(mockRow.stored).toMatchObject({ notes: ["mine"], subjects: { utme: ["Biology"] } });
  });

  it("saves nothing once someone else is here, also when no sign-in is stored", async () => {
    const saving = change((stored) => { mockHere = "guest_1"; return { ...stored, notes: ["mine"] }; });
    await expect(saving).rejects.toThrow(SessionChangedError);
    await expect(change((stored) => stored)).rejects.toThrow(SessionChangedError);
    mockHere = null;
    expect(mockRead).toHaveBeenCalledTimes(1);
    expect(mockSave).not.toHaveBeenCalled();
  });

  it.each([undefined, "stu-1"])("saves nothing when the read fails (student: %s)", async (studentId) => {
    mockRead.mockResolvedValue({ status: "error", data: null, meta: { notice: "No answer." } });
    mockAdmin.getGuidancePath.mockRejectedValue(new ApiError("Down", 500));
    const result = await change(() => ({ notes: ["x"] }), { studentId });
    expect(result.status).toBe("failed");
    expect(mockSave).not.toHaveBeenCalled();
    expect(mockAdmin.saveGuidancePath).not.toHaveBeenCalled();
  });

  it.each([undefined, "stu-1"])("makes the change again on what another device saved meanwhile (student: %s)", async (studentId) => {
    mockRow = guidanceRow({ notes: ["mine"] });
    let first = true;
    const result = await change((stored) => {
      if (first) mockRow.save({ notes: ["theirs"] });
      first = false;
      return { ...stored, subjects: { utme: ["Biology"] } };
    }, { studentId });
    expect(result.status).toBe("saved");
    expect(mockRow.stored).toMatchObject({ notes: ["theirs"], subjects: { utme: ["Biology"] } });
  });

  it("gives up after three tries, and says so", async () => {
    mockRow = guidanceRow({ notes: ["mine"] });
    let n = 0;
    const result = await change((stored) => { mockRow.save({ notes: [`theirs ${(n += 1)}`] }); return { ...stored, subjects: { utme: ["Biology"] } }; });
    expect(result).toMatchObject({ status: "failed", notice: expect.stringMatching(/changed somewhere else/) });
    expect(n).toBe(3);
    expect(mockRow.stored.subjects).toBeUndefined();
  });

  it("an admin's save whose reply was lost is not made twice", async () => {
    const save = mockAdmin.saveGuidancePath.getMockImplementation()!;
    mockAdmin.saveGuidancePath.mockImplementationOnce(async (...a) => { await save(...a); throw new TypeError("Network request failed"); });
    const result = await change((stored) => ({ ...stored, learningPlanSnapshot: route("r1") }), { studentId: "stu-1" });
    expect(result.status).toBe("saved");
    expect(mockRow.writes).toBe(1);
  });

  it("a second save that arrived without a reply is found, and nothing is sent after it", async () => {
    mockRow = guidanceRow({ notes: ["old"] });
    const saves = mockAdmin.saveGuidancePath;
    saves.mockImplementationOnce(async () => { throw new ApiError("Changed", 409); });
    saves.mockImplementationOnce(async (_id, path, _headers, save) => { mockRow.save(path as never, save as never); throw new TypeError("no reply"); });
    expect((await change((stored) => ({ ...stored, notes: ["new"] }), { studentId: "stu-1" })).status).toBe("saved");
    expect(saves).toHaveBeenCalledTimes(2);
  });

  it("a second save that never arrived is reported, and not sent again", async () => {
    const saves = mockAdmin.saveGuidancePath.mockImplementation(async () => { throw new TypeError("offline"); });
    expect((await change((stored) => ({ ...stored, notes: ["new"] }), { studentId: "stu-1" })).status).toBe("failed");
    expect(saves).toHaveBeenCalledTimes(2);
  });

  it("hands on what the server answered, so a refused seat can be told", async () => {
    mockAdmin.saveGuidancePath.mockRejectedValue(new ApiError("Not allowed", 403));
    expect(await change((stored) => stored, { studentId: "stu-1" })).toMatchObject({ status: "failed", error: { status: 403 } });
    expect(mockAdmin.saveGuidancePath).toHaveBeenCalledTimes(1);
  });

  it("another account's token: reads nothing, sends nothing", async () => {
    mockToken = "u2";
    await expect(change((stored) => stored)).rejects.toBeInstanceOf(SessionChangedError);
    expect(mockRead).not.toHaveBeenCalled();
  });

  it("the account changes between the read and the save: sends nothing", async () => {
    await expect(change((stored) => { mockToken = "u2"; return stored; })).rejects.toBeInstanceOf(SessionChangedError);
    expect(mockSave).not.toHaveBeenCalled();
  });

  it("an unchanged route is saved under a new id, continues itself, and loses a copied mark", async () => {
    const kept = markKept(route("v1", { reportPathContext: { programme: sociology, notes: ["old"] } }), true);
    mockRow = guidanceRow({ programme: sociology, notes: ["old"], learningPlanSnapshot: kept, learningPlanSnapshots: [kept] });
    await change((stored) => ({ ...stored, notes: ["new"] }));
    const { path, continuesSnapshotIds } = sentBody();
    expect(path.learningPlanSnapshot.snapshotId).not.toBe("v1");
    expect(path.learningPlanSnapshot.keptAs).toBeUndefined();
    expect(path.learningPlanSnapshot.reportPathContext.notes).toEqual(["new"]);
    expect(continuesSnapshotIds).toEqual(["v1"]);
    expect(path.learningPlanSnapshots).toBeUndefined(); // the account has it already
    expect(mockRow.stored.learningPlanSnapshots).toEqual([kept]);
  });

  it("sends only the version that is new", async () => {
    mockRow = guidanceRow({ learningPlanSnapshots: [route("v1")] });
    await change((stored) => ({ ...stored, learningPlanSnapshots: [...stored.learningPlanSnapshots!, route("v2")] }));
    expect(sentBody().path.learningPlanSnapshots).toEqual([route("v2")]);
  });

  it("a route replaced by a programme change is kept automatically, even if the page continued it", async () => {
    mockRow = guidanceRow({ programme: law, learningPlanSnapshot: route("law-route") });
    const result = await changeGuidancePath({ userId: "u1", edit: (stored) => ({ path: forProgramme(stored, sociology), continues: ["law-route"] }) });
    expect(result).toMatchObject({ status: "saved", path: { automaticLearningPlanSnapshots: [{ snapshotId: "law-route" }] } });
    expect(mockRow.stored.learningPlanSnapshot).toBeUndefined();
  });
});

describe("changing programme", () => {
  const path: GuidancePath = {
    programme: law, university: { id: "u", name: "Test University" }, requirements: { a: 1 }, universityRequirements: { b: 1 },
    domains: [{ id: "d", name: "D" }], subgroups: [{ id: "s", name: "S" }], roles: [{ id: "r", name: "R" }], learningFocus: [] as never,
    learningPlanSnapshot: route("law"), notes: ["mine"], subjects: { utme: ["Biology"] },
  };

  it("clears what was chosen for the old one and nothing else", () => {
    const next = forProgramme(path, sociology);
    expect(next).toEqual({ programme: sociology, learningPlanSnapshot: null, notes: ["mine"], subjects: { utme: ["Biology"] }, resume: { stage: "domains", status: "in_progress" } });
    expect(clearedNotice(path, next)).toBe("Cleared, because they were chosen for Law: Test University, the entry requirements, 1 field, 1 specialisation and 1 job. The route for Law is still in My World.");
  });

  it("is not one when only the kind of id differs, or when there was none", () => {
    expect(sameProgramme({ id: "x", jambProgrammeId: "j" }, { id: "j" })).toBe(true);
    expect(sameProgramme({ id: "x", name: "Law " }, { id: "y", name: "law" })).toBe(true);
    expect(sameProgramme({ id: "x" }, {})).toBe(false);
    expect(forProgramme(path, { id: "other-id", name: "LAW" })).toBe(path);
    expect(forProgramme({ domains: path.domains }, law)).toEqual({ domains: path.domains, programme: law });
    expect(clearedNotice(path, path)).toBeNull();
    expect(clearedNotice({ programme: law, learningPlanSnapshot: route("law") }, { programme: sociology })).toBe("The route for Law is still in My World.");
  });

  it("brings back what was saved with a version of the new programme that is opened", () => {
    const version = route("v1", { reportPathContext: { programme: sociology, university: { id: "u2", name: "Other" } } });
    expect(forProgramme({ ...path, learningPlanSnapshots: [version] }, sociology, "v1")).toMatchObject({ university: { id: "u2" }, learningPlanSnapshot: version });
    expect(forProgramme({ ...path, learningPlanSnapshots: [version] }, { id: "med", name: "Medicine" }, "v1").university).toBeUndefined();
  });
});

describe("a page that holds the whole path", () => {
  const entries = (...ids: string[]) => ids.map((id) => ({ id, name: id }));
  const base: GuidancePath = { programme: law, domains: entries("a", "b"), notes: ["old"] };

  it("sends only its own changes, onto what is stored now", () => {
    expect(withPageChanges({ ...base, notes: ["theirs"] }, base, { ...base, domains: entries("b") })).toEqual({ ...base, notes: ["theirs"], domains: entries("b") });
  });

  it("keeps both sides when both changed the choices", () => {
    expect(withPageChanges({ ...base, domains: entries("a", "b", "c") }, base, { ...base, domains: entries("b", "d") }).domains).toEqual(entries("b", "c", "d"));
  });

  it("changes entries both sides had, field by field, when another device added one", () => {
    const pair = (a: string, b: string): GuidancePath => ({ ...base, domains: [{ id: "a", name: "a", intent: a }, { id: "b", name: "b", intent: b }] as never });
    const stored = pair("primary", "secondary");
    stored.domains = [...stored.domains!, { id: "c", name: "c", intent: "secondary" }] as never;
    expect(withPageChanges(stored, pair("primary", "secondary"), pair("secondary", "primary")).domains).toMatchObject([{ id: "a", intent: "secondary" }, { id: "b", intent: "primary" }, { id: "c" }]);
    const focus = (...routeKeys: string[]): GuidancePath => ({ ...base, learningFocus: [{ id: "i", name: "i", routeKeys }] as never });
    expect(withPageChanges(focus("r1", "r2", "theirs"), focus("r1", "r2"), focus("r2", "mine")).learningFocus).toMatchObject([{ routeKeys: ["r2", "theirs", "mine"] }]);
  });

  it("the plan's order and removed items keep what another device changed", () => {
    const plan = (order: object | undefined, removed: string[], byRoute: object = {}): GuidancePath => ({ ...base, learningPlanOrderByRoute: order as never, learningPlanRemovedIds: removed, learningPlanRemovedIdsByRoute: byRoute as never });
    const before = plan(undefined, ["x"], { r1: ["x"] });
    const theirs = plan({ r1: ["b", "a"] }, ["x", "y"], { r1: ["x", "y"], r2: ["z"] });
    expect(withPageChanges(theirs, before, { ...before, domains: entries("a", "b", "c") })).toMatchObject({ ...theirs, domains: entries("a", "b", "c") });
    expect(withPageChanges(theirs, before, plan({ r3: ["c"] }, ["mine"], { r1: ["mine"] }))).toMatchObject(plan({ r1: ["b", "a"], r3: ["c"] }, ["y", "mine"], { r1: ["y", "mine"], r2: ["z"] }));
    // Nothing changed elsewhere: exactly what the page has, also what it took away.
    expect(withPageChanges(theirs, theirs, before)).toEqual(JSON.parse(JSON.stringify(before)));
  });

  it("does not mix programmes: the page's own one brings its own choices", () => {
    const stored: GuidancePath = { programme: sociology, university: { id: "u", name: "U" }, domains: entries("c"), notes: ["old"] };
    expect(withPageChanges(stored, base, base)).toMatchObject({ programme: law, domains: entries("a", "b"), notes: ["old"] });
    expect(withPageChanges(stored, base, base).university).toBeUndefined();
  });
});

describe("versions", () => {
  const kept = (n: number) => markKept(route(`v${n}`), true);
  const twenty = Array.from({ length: 20 }, (_, n) => kept(n));

  it("names one to replace only when all 20 were saved on purpose", () => {
    expect(versionToReplace({ learningPlanSnapshots: twenty })?.snapshotId).toBe("v0");
    expect(versionToReplace({ learningPlanSnapshots: twenty.slice(1) })).toBeNull();
    expect(versionToReplace({ learningPlanSnapshots: [...twenty.slice(1), route("unmarked")] })).toBeNull();
    // A mark copied from another version does not count.
    expect(versionToReplace({ learningPlanSnapshots: [...twenty.slice(1), { ...route("copy"), keptAs: { snapshotId: "v1", kind: "deliberate" } }] } as GuidancePath)).toBeNull();
  });

  it("never uses an id twice", () => {
    expect(new Set(Array.from({ length: 50 }, () => newSnapshotId("x"))).size).toBe(50);
  });
});

describe("a refused save", () => {
  const save = (options = {}) => change((stored) => ({ ...stored, notes: ["a"] }), options);

  it("cannot have arrived, unless an earlier send of it had no clear answer", async () => {
    mockSave.mockResolvedValue({ status: "locked", data: null });
    expect(await save()).toMatchObject({ status: "failed", refused: true });
    mockSave.mockResolvedValueOnce({ status: "error", data: null, outOfDate: true });
    expect(await save()).toMatchObject({ status: "failed", refused: false });
    mockSave.mockResolvedValue({ status: "error", data: null });
    expect(await save()).toMatchObject({ status: "failed", refused: false });
  });

  it.each([[403, true], [422, true], [408, false], [503, false]])("for a student: %s", async (status, refused) => {
    mockAdmin.saveGuidancePath.mockRejectedValue(new ApiError("No", status));
    expect(await save({ studentId: "s" })).toMatchObject({ status: "failed", refused });
    mockAdmin.saveGuidancePath.mockRejectedValueOnce(new Error("no reply"));
    expect(await save({ studentId: "s" })).toMatchObject({ status: "failed", refused: false });
  });
});

describe("sameChoices", () => {
  const domains = (...ids: string[]) => ids.map((id, index) => ({ id, name: id, intent: index ? "secondary" as const : "primary" as const, sequence: index + 1 }));
  const tool = (itemKey: string, routeKeys?: string[]) => ({ id: itemKey, name: itemKey, contextLevel: "subgroup" as const, contextKey: "a1", itemType: "tool" as const, itemKey, ...(routeKeys ? { routeKeys } : {}) });
  const same = (first: unknown, second: unknown, ignored?: Set<string>) => sameChoices(first as GuidancePath, second as GuidancePath, ignored);

  it("looks past what a page adds by itself", () => {
    expect(same({ domains: [{ id: "A", name: "A" }] }, { domains: domains("A"), subgroups: [], roles: [], resume: { stage: "roles" }, learningPlanRemovedIds: ["x"] })).toBe(true);
    expect(same({}, { programme: law, domains: [] })).toBe(true);
    expect(same({ domains: domains("A", "B", "C") }, { domains: domains("A", "C", "B") })).toBe(true);
    expect(same({ learningFocus: [tool("x"), tool("y")] }, { learningFocus: [tool("y"), tool("x")] })).toBe(true);
    expect(same({ learningFocus: [tool("x"), tool("y")] }, { learningFocus: [tool("x"), tool("y")], learningPlanOrderByRoute: { r: ["area:a1:tool:x", "gone", "area:a1:tool:y"] } })).toBe(true);
    expect(same({ learningFocus: [tool("x")] }, {}, new Set(["subgroup:a1:tool:x"]))).toBe(true);
  });

  it.each([
    ["a field", { domains: domains("A") }, { domains: domains("A", "B") }],
    ["the primary field", { domains: domains("A", "B") }, { domains: domains("B", "A") }],
    ["an area", { subgroups: [{ id: "a1" }] }, {}],
    ["a role's area", { roles: [{ id: "r", subgroupId: "a1" }] }, { roles: [{ id: "r", subgroupId: "a2" }] }],
    ["a learning item", { learningFocus: [tool("x")] }, {}],
    ["the route of an item", { learningFocus: [tool("x", ["r1"])] }, { learningFocus: [tool("x", ["r1", "r2"])] }],
    ["an order the learner set", { learningFocus: [tool("x"), tool("y")] }, { learningFocus: [tool("x"), tool("y")], learningPlanOrderByRoute: { r: ["area:a1:tool:y", "area:a1:tool:x"] } }],
  ])("sees a change of %s", (_what, first, second) => expect(same(first, second)).toBe(false));
});
