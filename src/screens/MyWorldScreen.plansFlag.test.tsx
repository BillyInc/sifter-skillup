/** My World mounts My plans only when the saved plans flag is on, in both of its layouts. */
import React from "react";
import { act, render, screen } from "@testing-library/react-native";
import { ThemeProvider } from "@/theme";

const mockRequest = jest.fn();
jest.mock("@/lib/featureFlags", () => ({ featureFlags: { savedPlans: false, myWorldLive: false } }));
jest.mock("@/lib/api", () => ({ API: { getToken: async () => null }, request: (...a: unknown[]) => mockRequest(...a) }));
jest.mock("@/hooks/useAuth", () => ({ useAuth: () => ({ user: { id: "u1", auth_provider: "email" } }) }));
jest.mock("@/screens/myworld/CollectionsSection", () => ({ CollectionsSection: () => null }));
jest.mock("@/screens/myworld/PlansSection", () => {
  const { Text } = jest.requireActual("react-native");
  return { PlansSection: () => <Text>plans section</Text> };
});
jest.mock("expo-router", () => ({
  useRouter: () => ({ push: jest.fn(), replace: jest.fn(), back: jest.fn() }),
  useFocusEffect: (effect: () => void) => jest.requireActual("react").useEffect(effect, [effect]),
}));

import { featureFlags } from "@/lib/featureFlags";
import MyWorldScreen from "./MyWorldScreen";

async function show(flags: Partial<Record<"savedPlans" | "myWorldLive", boolean>>) {
  Object.assign(featureFlags, { savedPlans: false, myWorldLive: false }, flags);
  mockRequest.mockReset().mockResolvedValue({ status: "real", data: [] });
  render(<ThemeProvider><MyWorldScreen /></ThemeProvider>);
  await act(async () => undefined);
}

it.each([false, true])("flag off: no section and no plan request (live layout: %p)", async (myWorldLive) => {
  await show({ myWorldLive });
  expect(screen.getByText("Find something to save")).toBeTruthy();
  expect(screen.queryByText("plans section")).toBeNull();
  expect(mockRequest.mock.calls.filter(([path]) => String(path).includes("/career/plans"))).toEqual([]);
});

it.each([false, true])("flag on: the section is there (live layout: %p)", async (myWorldLive) => {
  await show({ myWorldLive, savedPlans: true });
  expect(screen.getByText("plans section")).toBeTruthy();
});

it("live layout: each way into the learning world is a button", async () => {
  await show({ myWorldLive: true });
  for (const name of [/Stage 1\/8/, "Hub", "Diary", "Streaks"]) expect(screen.getByRole("button", { name })).toBeTruthy();
});
