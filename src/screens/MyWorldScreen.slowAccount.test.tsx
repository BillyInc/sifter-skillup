/** My World on a connection that hangs: each part shows as soon as it is known, and can be corrected later. */
import React from "react";
import { Modal } from "react-native";
import { act, fireEvent, render, screen } from "@testing-library/react-native";
import { ThemeProvider } from "@/theme";
import type { DataState, SavedItem } from "@/types/career";

type Saved = DataState<SavedItem[]>;
let mockSaved: (options: { onLate: (state: Saved) => void }) => Promise<Saved>;
let mockNotes: () => Promise<unknown>;
const mockUpdateNote = jest.fn();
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
      updateNote: (...a: unknown[]) => mockUpdateNote(...a),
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
  expect(screen.queryByText("Loading your notes…")).toBeNull();
  expect(screen.getByText("Loading your saved items…")).toBeTruthy();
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

describe("an edited note", () => {
  const note = (body: string) => ({ id: "n1", entityType: "role", entityId: "r1", entityLabel: "Nurse", category: "Ideas", body, createdAt: "2026-12-01T00:00:00Z", updatedAt: "2026-12-01T00:00:00Z" });
  const notes = (body: string) => ({ status: "real", data: [note(body)] });
  let answer: (value: unknown) => void;
  const editTo = async (text: string) => {
    mockNotes = async () => notes("Before");
    await show();
    fireEvent.press(screen.getByText("Before"));
    fireEvent.changeText(screen.getByDisplayValue("Before"), text);
    mockUpdateNote.mockReset().mockImplementationOnce(() => new Promise((resolve) => { answer = resolve; }));
    await act(async () => { fireEvent.press(screen.getByLabelText("Save note")); });
  };

  it("stays open until the save is answered, with the text if it failed", async () => {
    await editTo("After");
    fireEvent.press(screen.getByTestId("note-editor-backdrop"));
    expect(screen.getByDisplayValue("After")).toBeTruthy();
    await act(async () => answer({ status: "coming_soon", data: null, meta: { notice: "Not now." } }));
    expect(screen.getByText("Not now.")).toBeTruthy();
    mockUpdateNote.mockResolvedValueOnce({ status: "real", data: null });
    await act(async () => { fireEvent.press(screen.getByLabelText("Save note")); });
    expect(mockUpdateNote).toHaveBeenLastCalledWith("n1", "After", "Ideas");
    expect(screen.queryByDisplayValue("After")).toBeNull();
  });

  it("is not closed by Escape or the device's Back button until the save is answered", async () => {
    const askToClose = () => act(() => { screen.UNSAFE_getAllByType(Modal).filter((m) => m.props.visible).forEach((m) => m.props.onRequestClose()); });
    await editTo("After");
    askToClose();
    expect(screen.getByDisplayValue("After")).toBeTruthy();
    await act(async () => answer({ status: "coming_soon", data: null }));
    askToClose();
    expect(screen.queryByDisplayValue("After")).toBeNull();
  });

  it("can be closed again after a failed save", async () => {
    await editTo("After");
    await act(async () => answer({ status: "coming_soon", data: null }));
    fireEvent.press(screen.getByTestId("note-editor-backdrop"));
    expect(screen.queryByDisplayValue("After")).toBeNull();
  });

  it("is not replaced by a list that was asked for before the save", async () => {
    await editTo("After");
    const lists: ((value: unknown) => void)[] = [];
    mockNotes = () => new Promise((resolve) => { lists.push(resolve); });
    await act(async () => answer({ status: "real", data: null })); // asks for the list again
    mockUpdateNote.mockResolvedValueOnce({ status: "real", data: null });
    fireEvent.press(screen.getByText("Before"));
    fireEvent.changeText(screen.getByDisplayValue("Before"), "Newest");
    await act(async () => { fireEvent.press(screen.getByLabelText("Save note")); });
    expect(lists).toHaveLength(2);
    await act(async () => lists[1](notes("Newest")));
    await act(async () => lists[0](notes("After")));
    expect(screen.getByText("Newest")).toBeTruthy();
    expect(screen.queryByText("After")).toBeNull();
  });
});

it("with nothing saved and no notes says what to do, without empty groups", async () => {
  mockSaved = async () => ({ status: "real", data: [] });
  mockNotes = async () => ({ status: "real", data: [] });
  await show();
  expect(screen.getByText("Save a programme, field or job and it will appear here.")).toBeTruthy();
  expect(screen.getByText("Find something to save")).toBeTruthy();
  for (const text of ["Saved items", "My notes", "Collections"]) expect(screen.queryByText(text)).toBeNull();
});

it("offers a note beside each saved item, named for it", async () => {
  mockSaved = async () => ({ status: "real", data: [item("s1", "Nurse")] });
  await show();
  expect(screen.getByLabelText("Add a note about Nurse")).toBeTruthy();
});
