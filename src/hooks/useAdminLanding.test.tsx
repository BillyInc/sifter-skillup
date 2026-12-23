/** Sign-in never waits long for the organisation; the admin page shows the wait and the retry. */
import { act, renderHook } from "@testing-library/react-native";
import { useAdminLanding } from "./useAdminLanding";

const mockProfile = jest.fn();
jest.mock("@/lib/educatorProfile", () => ({ getEducatorProfile: () => mockProfile() }));
jest.mock("@/lib/adminResume", () => ({ getAdminResume: () => Promise.resolve(null) }));
const flush = () => act(async () => { for (let i = 0; i < 8; i++) await Promise.resolve(); });

beforeEach(() => jest.useFakeTimers());
afterEach(() => jest.useRealTimers());

it("goes to the admin side after a few seconds when the server does not answer", async () => {
  mockProfile.mockReturnValue(new Promise(() => undefined));
  const { result } = renderHook(() => useAdminLanding("a1"));
  await flush();
  expect(result.current.ready).toBe(false);
  act(() => { jest.advanceTimersByTime(5_000); });
  await flush();
  expect(result.current).toEqual({ ready: true, adminHref: "/(admin)/guidance" });
});

it("uses the confirmed organisation when it answers in time", async () => {
  mockProfile.mockResolvedValue({ organizationType: "university" });
  const { result } = renderHook(() => useAdminLanding("a1"));
  await flush();
  expect(result.current).toEqual({ ready: true, adminHref: "/(admin)/dashboard" });
});
