/**
 * Learning-interest capture under a stale tab. Another tab signed in as u2 and
 * replaced the stored token while this tab still belongs to u1. The REAL
 * request() runs with a stubbed fetch, so the assertions are on what reaches
 * fetch: the checked token for the same user, nothing at all for a stale one,
 * and never a throw into the UI.
 */
import { recordLearningInterest } from "@/lib/learningInterest";
import { harness, jwt, resetHarness, wrote } from "@/lib/testing/staleTabHarness";

jest.mock("expo-secure-store", () => require("@/lib/testing/staleTabHarness").secureStoreMock);
jest.mock("@/lib/deviceId", () => ({ getOrCreateDeviceId: jest.fn().mockResolvedValue("device-1") }));
jest.mock("@/lib/config", () => ({ API_BASE: "https://example.invalid" }));
jest.mock("@/lib/careerCache", () => ({
  flushQueue: jest.fn().mockResolvedValue(0),
  pendingWrites: jest.fn().mockResolvedValue(0),
  queueWrite: jest.fn().mockResolvedValue({ id: "queued" }),
}));

const EVENT = "/api/analytics/learning-interest/event";
const settle = () => new Promise((resolve) => setTimeout(resolve, 20));
const { queueWrite, pendingWrites } = jest.requireMock("@/lib/careerCache") as { queueWrite: jest.Mock; pendingWrites: jest.Mock };

describe("recordLearningInterest under a stale tab", () => {
  beforeEach(() => {
    queueWrite.mockClear();
  });

  it("sends the checked token when the stored token is the tab's own user", async () => {
    const t1 = jwt("u1");
    resetHarness(t1);
    recordLearningInterest("u1", "selection_added", "tool", "python", "Python", { programme_id: "p1" });
    await settle();
    const sent = wrote(EVENT);
    expect(sent).toHaveLength(1);
    expect(sent[0].auth).toBe(`Bearer ${t1}`);
    expect(JSON.parse(sent[0].body)).toMatchObject({ action: "selection_added", entity_id: "python", programme_id: "p1" });
  });

  it("sends the checked token even if the stored token changes right after it is read", async () => {
    const t1 = jwt("u1");
    resetHarness(t1);
    harness.swapAfterRead = jwt("u2");
    recordLearningInterest("u1", "selection_removed", "tool", "python", "Python");
    await settle();
    const sent = wrote(EVENT);
    expect(sent).toHaveLength(1);
    expect(sent[0].auth).toBe(`Bearer ${t1}`);
  });

  it("sends nothing, queues nothing and does not throw when the stored token is another user's", async () => {
    resetHarness(jwt("u2"));
    const unhandled = jest.fn();
    process.on("unhandledRejection", unhandled);
    expect(() => recordLearningInterest("u1", "selection_added", "tool", "python", "Python")).not.toThrow();
    expect(() => recordLearningInterest("u1", "selection_copied", "domain", "D078", "Sociology")).not.toThrow();
    await settle();
    process.off("unhandledRejection", unhandled);
    expect(wrote(EVENT)).toHaveLength(0);
    expect(harness.seen).toHaveLength(0);
    expect(queueWrite).not.toHaveBeenCalled();
    expect(unhandled).not.toHaveBeenCalled();
  });

  it("attributes the event to the explicit owner, not to whoever signs in later", async () => {
    // The stored token is u2's by send time; the explicit owner is u1: dropped.
    resetHarness(jwt("u2"));
    recordLearningInterest("u1", "selection_added", "tool", "python", "Python");
    await settle();
    expect(wrote(EVENT)).toHaveLength(0);
    // And with u2 as the explicit owner the same stored token is the right one.
    const t2 = jwt("u2");
    resetHarness(t2);
    recordLearningInterest("u2", "selection_added", "tool", "python", "Python");
    await settle();
    expect(wrote(EVENT).map((r) => r.auth)).toEqual([`Bearer ${t2}`]);
  });

  it.each([[undefined], [null], [""]])("with no owner (%p) nothing is sent or queued", async (owner) => {
    resetHarness(jwt("u1"));
    recordLearningInterest(owner, "selection_added", "tool", "python", "Python");
    await settle();
    expect(harness.seen).toHaveLength(0);
    expect(queueWrite).not.toHaveBeenCalled();
  });

  it("an event queued behind pending writes carries its owner", async () => {
    resetHarness(jwt("u1"));
    pendingWrites.mockResolvedValueOnce(1);
    recordLearningInterest("u1", "selection_added", "tool", "python", "Python");
    await settle();
    expect(queueWrite).toHaveBeenCalledWith(expect.objectContaining({ endpoint: EVENT, ownerUserId: "u1" }));
    expect(harness.seen).toHaveLength(0);
  });

  it("an event queued after a transient failure carries its owner", async () => {
    resetHarness(jwt("u1"));
    global.fetch = (async () => { throw new TypeError("Network request failed"); }) as typeof fetch;
    recordLearningInterest("u1", "selection_added", "tool", "python", "Python");
    await settle();
    expect(queueWrite).toHaveBeenCalledWith(expect.objectContaining({ endpoint: EVENT, ownerUserId: "u1" }));
  });
});
