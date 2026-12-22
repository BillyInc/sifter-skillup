import { AppState, Platform } from "react-native";
import { act, renderHook } from "@testing-library/react-native";

const OFFLINE = { isConnected: false, isInternetReachable: false };
const mockFetch = jest.fn(async () => OFFLINE);
jest.mock("@react-native-community/netinfo", () => ({
  __esModule: true,
  default: { fetch: () => mockFetch(), addEventListener: () => () => undefined },
}));
const mockFlushQueue = jest.fn(async () => 0);
jest.mock("../lib/careerCache", () => ({ flushQueue: () => mockFlushQueue() }));

import { useCareerQueueFlush } from "./useCareerQueueFlush";

describe("useCareerQueueFlush in a browser", () => {
  const listeners = new Map<string, () => void>();
  const os = Platform.OS;
  const before = { add: window.addEventListener, remove: window.removeEventListener };
  beforeEach(() => {
    listeners.clear();
    mockFlushQueue.mockClear();
    (Platform as { OS: string }).OS = "web";
    window.addEventListener = ((type: string, l: () => void) => { listeners.set(type, l); }) as never;
    window.removeEventListener = ((type: string) => { listeners.delete(type); }) as never;
    jest.spyOn(AppState, "addEventListener").mockReturnValue({ remove: jest.fn() } as never);
  });
  afterEach(() => {
    (Platform as { OS: string }).OS = os;
    window.addEventListener = before.add;
    window.removeEventListener = before.remove;
  });

  it("sends when the browser is online again, even if NetInfo has not noticed", async () => {
    const { unmount } = renderHook(() => useCareerQueueFlush("u1"));
    await act(async () => {});
    expect(mockFlushQueue).not.toHaveBeenCalled();
    listeners.get("online")?.();
    expect(mockFlushQueue).toHaveBeenCalledTimes(1);
    unmount();
    expect(listeners.has("online")).toBe(false);
  });

  it("does nothing while signed out", async () => {
    renderHook(() => useCareerQueueFlush(null));
    await act(async () => {});
    expect(listeners.has("online")).toBe(false);
  });
});
