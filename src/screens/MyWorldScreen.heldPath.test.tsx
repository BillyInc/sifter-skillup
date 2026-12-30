/**
 * My World when a guidance path may be waiting or set aside: the box that asks
 * which one to keep, the report card that must follow the answer, and the
 * reason given when a saved version was not deleted.
 */
import React from "react";
import { act, fireEvent, render, screen } from "@testing-library/react-native";
import { ThemeProvider } from "@/theme";

jest.mock("expo-router", () => {
  const { useEffect } = jest.requireActual("react");
  return {
    useRouter: () => ({ push: jest.fn(), replace: jest.fn(), back: jest.fn() }),
    useFocusEffect: (effect: () => void) => useEffect(effect, [effect]),
  };
});
jest.mock("expo-secure-store", () => ({ getItemAsync: jest.fn(async () => null), setItemAsync: jest.fn(), deleteItemAsync: jest.fn() }));
jest.mock("@/hooks/useAuth", () => ({ useAuth: () => ({ user: { id: "u1", auth_provider: "email", account_type: "student" } }) }));
jest.mock("@/components/icons/GlyphIcon", () => ({ GlyphIcon: () => null }));
jest.mock("@expo/vector-icons", () => ({ Feather: () => null, MaterialCommunityIcons: () => null, Ionicons: () => null }));
jest.mock("expo-clipboard", () => ({ setStringAsync: jest.fn() }));
jest.mock("@/screens/myworld/CollectionsSection", () => ({ CollectionsSection: () => null }));
let mockChanged: () => void;
jest.mock("@/screens/myworld/HeldPathNotice", () => ({
  HeldPathNotice: ({ onChanged }: { onChanged: () => void }) => {
    const { Text } = jest.requireActual("react-native");
    mockChanged = onChanged;
    return <Text>HELD PATH BOX</Text>;
  },
}));
let mockPath: Record<string, unknown>;
const mockDelete = jest.fn();
jest.mock("@/lib/careerData", () => {
  const actual = jest.requireActual("@/lib/careerData");
  return {
    ...actual,
    careerData: new Proxy({}, {
      get: (_target, name) => ({
        getGuidancePath: async () => ({ status: "real", data: { path: mockPath } }),
        deleteGuidanceSnapshot: (id: string) => mockDelete(id),
      } as Record<string, unknown>)[String(name)] ?? (() => new Promise(() => undefined)),
    }),
  };
});

import { featureFlags } from "@/lib/featureFlags";
import MyWorldScreen from "./MyWorldScreen";

const pathFor = (name: string) => ({
  programme: { id: name, name },
  university: { id: "u", name: "Test University" },
  resume: { stage: "review", status: "complete" },
  learningPlanSnapshots: [{ snapshotId: "v1", stacks: [] }],
});
const flush = async () => { for (let i = 0; i < 4; i += 1) await act(async () => { await new Promise((r) => setTimeout(r, 0)); }); };

describe.each([["Saved page", false], ["My World hub", true]])("%s", (_name, live) => {
  beforeEach(async () => {
    (featureFlags as { myWorldLive: boolean }).myWorldLive = live;
    mockPath = pathFor("Account programme");
    render(<ThemeProvider><MyWorldScreen /></ThemeProvider>);
    await flush();
  });

  it("asks about a path that was set aside, and shows the one the learner picks", async () => {
    expect(screen.getByText("HELD PATH BOX")).toBeTruthy();
    expect(screen.getAllByText(/Account programme/).length).toBeGreaterThan(0);
    mockPath = pathFor("Device programme");
    await act(async () => { mockChanged(); });
    await flush();
    expect(screen.getAllByText(/Device programme/).length).toBeGreaterThan(0);
    expect(screen.queryByText(/Account programme/)).toBeNull();
  });

  it("says why a saved version was not deleted", async () => {
    mockDelete.mockResolvedValue({ status: "coming_soon", data: null, meta: { notice: "Your latest path is still waiting." } });
    fireEvent.press(screen.getByRole("button", { name: /Delete saved version/ }));
    fireEvent.press(screen.getByText("Delete version"));
    await flush();
    expect(mockDelete).toHaveBeenCalledWith("v1");
    expect(screen.getByText("Your latest path is still waiting.")).toBeTruthy();
  });
});
