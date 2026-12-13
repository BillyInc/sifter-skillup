/** Queued position writes carry the account acting at call time. */
let mockUser: { id: string } | null = { id: "u1" };
jest.mock("./useAuth", () => ({ useAuth: () => ({ user: mockUser }) }));
jest.mock("../lib/offlineStorage", () => ({
  enqueueWrite: jest.fn().mockResolvedValue(undefined),
  saveLastPosition: jest.fn().mockResolvedValue(undefined),
  getLastPosition: jest.fn().mockResolvedValue(null),
}));

import { act, renderHook } from "@testing-library/react-native";
import { useResume } from "./useResume";
import { enqueueWrite } from "../lib/offlineStorage";

const POS = { trackId: "t", trackName: "T", level: "junior", labId: "l", labTitle: "L", lessonId: "x", lessonTitle: "X", lessonIndex: 0, labIndex: 0 } as const;

describe("useResume owner binding", () => {
  beforeEach(() => { (enqueueWrite as jest.Mock).mockClear(); mockUser = { id: "u1" }; });
  it("savePosition and clearPosition pass the signed-in user as owner", async () => {
    const { result } = renderHook(() => useResume());
    await act(async () => { await result.current.savePosition({ ...POS }); await result.current.clearPosition(); });
    expect((enqueueWrite as jest.Mock).mock.calls.map((c) => [c[0], c[1], c[4]])).toEqual([
      ["/api/users/last-position", "POST", "u1"],
      ["/api/users/last-position", "DELETE", "u1"],
    ]);
  });
  it("follows a change of signed-in user, never the earlier one", async () => {
    const { result, rerender } = renderHook(() => useResume());
    mockUser = { id: "u2" };
    rerender({});
    await act(async () => { await result.current.savePosition({ ...POS }); });
    expect((enqueueWrite as jest.Mock).mock.calls[0][4]).toBe("u2");
  });
  it("passes no owner when signed out (the queue then stamps its recorded account, or none)", async () => {
    mockUser = null;
    const { result } = renderHook(() => useResume());
    await act(async () => { await result.current.savePosition({ ...POS }); });
    expect((enqueueWrite as jest.Mock).mock.calls[0][4]).toBeUndefined();
  });
});
