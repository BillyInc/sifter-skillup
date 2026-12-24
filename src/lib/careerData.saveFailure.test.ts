/**
 * A save the SERVER rejected must not look saved. Only a transport failure
 * (fetch rejected, no response) may be queued as "saved on this device".
 */
const mockRequest = jest.fn();
const mockQueueWrite = jest.fn();
const mockFlushQueue = jest.fn();
const mockQueueNote = jest.fn();
const mockQueuedNote = jest.fn();
const mockQueueGuidancePath = jest.fn();
let mockWaiting: { id: string; body: unknown }[] = [];
let mockSentIds: string[] = [];
let mockRefusedIds: string[] = [];

jest.mock("./api", () => ({ API_READ_TIMEOUT_MS: 1000, request: (...a: unknown[]) => mockRequest(...a) }));
jest.mock("./careerCache", () => ({
  getCached: jest.fn(async () => null),
  getCachedStale: jest.fn(async () => null),
  setCached: jest.fn(async () => undefined),
  queueWrite: (...a: unknown[]) => mockQueueWrite(...a),
  queueNote: (...a: unknown[]) => mockQueueNote(...a),
  queuedNote: (...a: unknown[]) => mockQueuedNote(...a),
  careerAccount: () => null,
  isCurrentAccount: () => true,
  beginWrite: async () => ({ account: null }),
  sendAs: (_account: unknown, send: () => unknown) => send(),
  takeTurn: async (_account: unknown, send: () => unknown) => send(),
  onItsWay: (_account: unknown, op: object, write: (op: object) => unknown) => write({ ...op, id: "press-1" }),
  savedItemEndpoint: (id: string) => `/api/career/saved/${id}`,
  sendInOrder: (_ticket: unknown, send: () => unknown) => send(),
  settleSavedItem: async () => undefined,
  waitingGuidancePath: async () => null,
  settleGuidancePath: async () => undefined,
  queueGuidancePath: (...a: unknown[]) => mockQueueGuidancePath(...a),
  savesChanged: () => undefined,
  waitingSavedWrites: async () => mockWaiting,
  onQueueFlushed: (listener: (ids: Set<string>, refused: Set<string>) => void) => {
    mockFlushQueue.mockImplementation(async () => { listener(new Set(mockSentIds), new Set(mockRefusedIds)); return 0; });
    return () => undefined;
  },
  cancelQueuedSave: jest.fn(),
  flushQueue: (...a: unknown[]) => mockFlushQueue(...a),
}));

import { careerData } from "./careerData";
import { ApiError } from "./errors";

beforeEach(() => {
  mockRequest.mockReset();
  mockQueueWrite.mockReset().mockResolvedValue({ id: "w1" });
  mockWaiting = [{ id: "w1", body: {} }];
  mockFlushQueue.mockReset().mockResolvedValue(0);
  mockQueueNote.mockReset().mockResolvedValue({ id: "w1" });
  mockQueuedNote.mockReset().mockResolvedValue(null);
  mockSentIds = [];
  mockRefusedIds = [];
});

describe("careerData.saveItem failure handling", () => {
  it("a server 500 is an error, is not queued, and never claims to be saved", async () => {
    mockRequest.mockRejectedValue(new ApiError("Internal Server Error", 500));
    const result = await careerData.saveItem("programme", "p-1", "Sociology");
    expect(result.status).toBe("error");
    expect(result.meta?.notice).toMatch(/try again/i);
    expect(mockQueueWrite).not.toHaveBeenCalled();
  });

  it("a 401 is locked (sign in again) and not queued", async () => {
    mockRequest.mockRejectedValue(new ApiError("Unauthorized", 401));
    const result = await careerData.saveItem("programme", "p-1");
    expect(result.status).toBe("locked");
    expect(result.meta?.notice).toMatch(/sign in/i);
    expect(mockQueueWrite).not.toHaveBeenCalled();
  });

  it("a 422 validation rejection is an error and not queued", async () => {
    mockRequest.mockRejectedValue(new ApiError("Unprocessable", 422));
    const result = await careerData.saveItem("programme", "p-1");
    expect(result.status).toBe("error");
    expect(mockQueueWrite).not.toHaveBeenCalled();
  });

  it("a network failure (no response) is queued as saved on this device", async () => {
    mockRequest.mockRejectedValue(new TypeError("Network request failed"));
    const result = await careerData.saveItem("programme", "p-1", "Sociology");
    expect(result.status).toBe("pending");
    expect(result.meta?.notice).toMatch(/on this device/i);
    expect(mockQueueWrite).toHaveBeenCalledTimes(1);
  });

  it.each([
    ["save", () => careerData.saveItem("programme", "p-1", "Sociology")],
    ["removal", () => careerData.removeSavedItem("s1")],
  ])("a dropped %s that its own retry sent is real, not waiting", async (_name, write) => {
    mockRequest.mockRejectedValue(new TypeError("Network request failed"));
    mockFlushQueue.mockImplementation(async () => { mockWaiting = []; return 1; });
    expect((await write()).status).toBe("real");
  });

  it("a success is real", async () => {
    mockRequest.mockResolvedValue({ status: "real", data: { id: "s1", entityType: "programme", entityId: "p-1" } });
    const result = await careerData.saveItem("programme", "p-1");
    expect(result.status).toBe("real");
    expect(mockQueueWrite).not.toHaveBeenCalled();
  });
});

describe("careerData.removeSavedItem failure handling", () => {
  it("a server 500 is an error and not queued", async () => {
    mockRequest.mockRejectedValue(new ApiError("Internal Server Error", 500));
    const result = await careerData.removeSavedItem("s1");
    expect(result.status).toBe("error");
    expect(mockQueueWrite).not.toHaveBeenCalled();
  });

  it("a 404 means it is already gone: the removal succeeded", async () => {
    mockRequest.mockRejectedValue(new ApiError("Not found", 404));
    const result = await careerData.removeSavedItem("s1");
    expect(result.status).toBe("real");
    expect(mockQueueWrite).not.toHaveBeenCalled();
  });

  it("a network failure is queued as removed on this device", async () => {
    mockRequest.mockRejectedValue(new TypeError("Network request failed"));
    const result = await careerData.removeSavedItem("s1");
    expect(result.status).toBe("pending");
    expect(mockQueueWrite).toHaveBeenCalledTimes(1);
  });
});

describe("the same rule for notes and guidance paths", () => {
  it("a rejected note is an error and not queued", async () => {
    mockRequest.mockRejectedValue(new ApiError("Bad Request", 400));
    const result = await careerData.upsertNote("programme", "p-1", "hello");
    expect(result.status).toBe("error");
    expect(mockQueueNote).not.toHaveBeenCalled();
  });

  it("a note that fails on the network is still queued", async () => {
    mockRequest.mockRejectedValue(new TypeError("Network request failed"));
    const result = await careerData.upsertNote("programme", "p-1", "hello");
    expect(result.status).toBe("pending");
    expect(mockQueueNote).toHaveBeenCalledTimes(1);
    expect(mockQueueNote).toHaveBeenCalledWith({ entityType: "programme", entityId: "p-1", body: "hello" }, null, expect.objectContaining({ id: "press-1" }));
  });

  it("a queued note that is sent at once is reported as saved, another one is not", async () => {
    mockRequest.mockRejectedValue(new TypeError("Network request failed"));
    mockSentIds = ["w1"];
    expect((await careerData.upsertNote("programme", "p-1", "hello")).status).toBe("real");
    mockSentIds = ["w2"];
    expect((await careerData.upsertNote("programme", "p-1", "hello")).status).toBe("pending");
  });

  it("a queued note the server refuses is an error, not waiting for a connection", async () => {
    mockRequest.mockRejectedValue(new TypeError("Network request failed"));
    mockRefusedIds = ["w1"];
    const result = await careerData.upsertNote("programme", "p-1", "hello");
    expect(result.status).toBe("error");
    expect(result.meta?.notice).toMatch(/wasn't accepted/);
  });

  it("while an older note for the item is queued, a new save goes through the queue, not around it", async () => {
    mockQueuedNote.mockResolvedValue({ id: "w0", body: "old" });
    mockSentIds = ["w1"];
    const result = await careerData.upsertNote("programme", "p-1", "new");
    expect(result.status).toBe("real");
    expect(mockRequest).not.toHaveBeenCalled();
    expect(mockQueueNote).toHaveBeenCalledWith({ entityType: "programme", entityId: "p-1", body: "new" }, null, expect.objectContaining({ id: "press-1" }));
  });

  it("says the note was not saved when this device cannot store it", async () => {
    mockRequest.mockRejectedValue(new TypeError("Network request failed"));
    mockQueueNote.mockRejectedValue(new Error("CAREER_QUEUE_STORAGE_UNAVAILABLE"));
    expect((await careerData.upsertNote("programme", "p-1", "hello")).status).toBe("coming_soon");
  });

  it("a rejected guidance path is an error and not queued", async () => {
    mockRequest.mockRejectedValue(new ApiError("Internal Server Error", 500));
    const result = await careerData.saveGuidancePath({ path: {} as never });
    expect(result.status).toBe("error");
    expect(mockQueueGuidancePath).not.toHaveBeenCalled();
  });
});
