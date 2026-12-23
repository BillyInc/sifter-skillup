/** My World on a connection that hangs: each part shows as soon as it is known, and can be corrected later. */
import React from "react";
import { act, render, screen } from "@testing-library/react-native";
import { ThemeProvider } from "@/theme";
import type { DataState, SavedItem } from "@/types/career";

type Saved = DataState<SavedItem[]>;
let mockSaved: (options: { onLate: (state: Saved) => void }) => Promise<Saved>;
let mockNotes: () => Promise<unknown>;
let mockPath: () => Promise<unknown>;
const never = () => new Promise<never>(() => undefined);

jest.mock("expo-router", () => {
  const router = { push: jest.fn(), replace: jest.fn(), back: jest.fn() };
  return { useRouter: () => router, useFocusEffect: (effect: () => void) => jest.requireActual("react").useEffect(effect, [effect]) };
});
jest.mock("@/hooks/useAuth", () => ({ useAuth: () => ({ user: { id: "u1", auth_provider: "email" } }) }));
jest.mock("@/screens/myworld/CollectionsSection", () => ({ CollectionsSection: () => null }));
jest.mock("@/lib/careerData", () => ({
  careerData: new Proxy({}, {
    get: (_target, name) => ({
      getSavedItems: (options: never) => mockSaved(options),
      getAllNotes: () => mockNotes(),
      getGuidancePath: () => mockPath(),
    } as Record<string, unknown>)[String(name)] ?? (async () => ({ status: "real", data: [] })),
  }),
}));

import MyWorldScreen from "./MyWorldScreen";

const item = (id: string, label: string): SavedItem => ({ id, entityType: "role", entityId: `D001|${id}`, label, createdAt: "2026-12-01T00:00:00Z" });
const settle = async () => { for (let i = 0; i < 6; i += 1) await act(async () => { await new Promise((r) => setTimeout(r, 0)); }); };
const show = async () => {
  const view = render(<ThemeProvider><MyWorldScreen /></ThemeProvider>);
  await settle();
  return view;
};
const copy: Saved = { status: "real", data: [item("s1", "Nurse")], meta: { fromDevice: true, notice: "This is the copy." } };

beforeEach(() => {
  mockSaved = never;
  mockNotes = never;
  mockPath = never;
});

it("says it is loading, not nothing, while no part has an answer", async () => {
  await show();
  expect(screen.getByText("Loading your saved items…")).toBeTruthy();
  expect(screen.getByText("Loading your notes…")).toBeTruthy();
  expect(screen.queryByText("Nothing saved yet")).toBeNull();
});

it("shows the saved items while the notes hang, and the notes while the saved items hang", async () => {
  mockSaved = async () => copy;
  const { unmount } = await show();
  expect(screen.getByText("Nurse")).toBeTruthy();
  expect(screen.getByText("This is the copy.")).toBeTruthy();
  unmount();
  mockSaved = never;
  mockNotes = async () => ({ status: "real", data: [] });
  await show();
  expect(screen.getByText("No notes yet")).toBeTruthy();
});

it("replaces the copy once the account answers", async () => {
  let late: (state: Saved) => void = () => undefined;
  mockSaved = async ({ onLate }) => { late = onLate; return copy; };
  await show();
  await act(async () => late({ status: "real", data: [item("s2", "Pilot")] }));
  expect(screen.getByText("Pilot")).toBeTruthy();
  expect(screen.queryByText("Nurse")).toBeNull();
  expect(screen.queryByText("This is the copy.")).toBeNull();
});

it("marks the item that is only on this device", async () => {
  mockSaved = async () => ({ status: "real", data: [item("local_role_Nurse", "Nurse"), item("s2", "Pilot"), { ...item("local_role_Vet", "Vet"), sending: true }] });
  await show();
  expect(screen.getAllByText("Only on this device")).toHaveLength(1);
  expect(screen.getAllByText("Saved in My World")).toHaveLength(1);
  expect(screen.getAllByText("Being saved")).toHaveLength(1);
});
