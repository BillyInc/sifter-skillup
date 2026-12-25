/** My World never calls a plan saved while it waits on this device: for every learner, whichever version is open. */
import React from "react";
import { Pressable } from "react-native";
import { act, fireEvent, render, screen } from "@testing-library/react-native";
import { ThemeProvider } from "@/theme";

let mockState: unknown = null;
let mockType = "jamb";
let mockChanged: () => void = () => {};
jest.mock("expo-router", () => {
  const router = { push: jest.fn(), replace: jest.fn(), back: jest.fn() };
  return { useRouter: () => router, useFocusEffect: (effect: () => void) => jest.requireActual("react").useEffect(effect, [effect]) };
});
jest.mock("@/hooks/useAuth", () => ({ useAuth: () => ({ user: { id: "u1", auth_provider: "email" } }) }));
jest.mock("@/screens/myworld/CollectionsSection", () => ({ CollectionsSection: () => null }));
jest.mock("@/screens/myworld/HeldPathNotice", () => ({ HeldPathNotice: ({ onChanged }: { onChanged: () => void }) => { mockChanged = onChanged; return null; } }));
jest.mock("@/lib/startingPoint", () => ({ readStartingPoint: async () => ({ profile: { userType: mockType }, answered: true }) }));
jest.mock("@/lib/careerData", () => ({
  careerData: new Proxy({}, {
    get: (_target, name) => ({
      getGuidancePath: async () => mockState,
      getReportStatus: async () => ({ status: "real", data: { ready: true, institutionTypeLabel: "University", institutionName: "Test University" } }),
    } as Record<string, unknown>)[String(name)] ?? (async () => ({ status: "real", data: [] })),
  }),
}));

import MyWorldScreen from "./MyWorldScreen";

const settle = async () => { for (let i = 0; i < 6; i += 1) await act(async () => { await new Promise((r) => setTimeout(r, 0)); }); };
const TYPES = ["js1", "js2", "js3", "senior_secondary", "ss3_secondary", "jamb", "student", "graduate", "professional"];
const programme = { id: "law", name: "Law" };
const version = (snapshotId: string, day?: number, withProgramme = true) => ({ snapshotId, ...(day ? { createdAt: `2026-12-0${day}T10:00:00Z` } : {}), stacks: [{ selectedIds: ["a"] }], ...(withProgramme ? { reportPathContext: { programme } } : {}) });
/** The path on the device or the account. A professional's names a role and no programme. */
const pathFor = (type: string, listed: boolean) => {
  const own = type !== "professional";
  const now = version("now", 5, own);
  return {
    ...(own ? { programme, university: { id: "u", name: "Test University" } } : { roles: [{ id: "D001|dev", name: "Developer", domainId: "D001" }] }),
    learningPlanSnapshot: now,
    learningPlanSnapshots: [version("older", 1), version("undated"), ...(listed ? [now] : [])],
  };
};
const state = (path: unknown, pending: boolean) => ({ status: "real", data: { path }, ...(pending ? { meta: { verification: "pending" } } : {}) });

/** Every text and spoken name of the report card. */
type Json = { props?: Record<string, unknown>; children?: (Json | string)[] | null };
const spoken = (node: Json | string): string[] => (typeof node === "string" ? [node]
  : [...(typeof node.props?.accessibilityLabel === "string" ? [node.props.accessibilityLabel] : []), ...(node.children ?? []).flatMap(spoken)]);
const card = () => {
  const all = [screen.toJSON() as Json | Json[]].flat().flatMap(spoken);
  const start = all.findIndex((line) => /^YOUR (GUIDANCE REPORT|CHOICES)$/.test(line));
  expect(start).toBeGreaterThan(-1);
  return all.slice(start);
};
const claims = () => card().filter((line) => /\bsaved\b/i.test(line.replace(/once (it has|they have) been saved to your account/, "")));
const open = async (day: number) => { fireEvent.press(screen.getByText(new Date(`2026-12-0${day}T10:00:00Z`).toLocaleString())); await settle(); };

const table = TYPES.flatMap((type) => [true, false].flatMap((listed) => [true, false].map((older) => [type, listed, older] as const)));
it.each(table)("%s, current route also a listed version: %s, older version open: %s", async (type, listed, older) => {
  mockType = type;
  mockState = state(pathFor(type, listed), true); // offline, or the server keeps refusing
  render(<ThemeProvider><MyWorldScreen /></ThemeProvider>);
  await settle();
  if (older) await open(1);
  expect(screen.getByText("Focused learning plan")).toBeTruthy();
  expect(screen.getByText("Versions")).toBeTruthy();
  expect(screen.getAllByText(/only on this device/)).toHaveLength(1);
  expect(claims()).toEqual([]);
  fireEvent.press(screen.getAllByRole("button", { name: /^Delete version/ })[0]);
  expect(claims()).toEqual([]);
  // The dimmed area only answers a tap: it holds no name or focus of its own around the dialog.
  expect(screen.UNSAFE_getAllByType(Pressable).filter((area) => area.props.accessible !== false && !area.props.accessibilityRole)).toEqual([]);
  fireEvent.press(screen.getByText("Keep version"));

  mockState = state(pathFor(type, listed), false); // sent
  await act(async () => { mockChanged(); });
  await settle();
  expect(screen.getByText("Focused learning plan saved")).toBeTruthy();
  expect(screen.getByText("Saved versions")).toBeTruthy();
  expect(screen.queryByText(/only on this device/)).toBeNull();
});
