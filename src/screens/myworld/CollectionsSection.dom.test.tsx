/**
 * @jest-environment jsdom
 *
 * The Collections windows on the web while a change is being sent: nothing
 * closes them or edits them, and afterwards they can be closed again.
 */
import React, { act } from "react";

jest.mock("react-native", () => jest.requireActual("react-native-web"));
jest.mock("@expo/vector-icons", () => ({ Feather: Object.assign(() => null, { glyphMap: {} }) }));
jest.mock("@/lib/savedItemNames", () => ({ useSavedItemNames: () => (item: { label: string }) => item.label }));
const mockData: Record<string, jest.Mock> = {};
jest.mock("@/lib/collectionsData", () => ({ collectionsData: new Proxy({}, { get: (_t, name: string) => mockData[name] }) }));

import type { SavedItem } from "@/types/career";
import { click, flush, mount, q, qa, type, type Mounted } from "../../components/onboarding/domTestHarness";
import { CollectionsSection } from "./CollectionsSection";

const real = (data: unknown) => ({ status: "real", data });
const saved = [
  { id: "s1", entityType: "programme", entityId: "p1", label: "BSc Sociology", createdAt: "2026-11-18" },
  { id: "s2", entityType: "role", entityId: "r1", label: "Data Analyst", createdAt: "2026-11-18" },
] as SavedItem[];
const NAMES = ["list", "starters", "create", "rename", "remove", "items", "addItems", "removeItem", "reorder", "setNote"];

let m: Mounted;
/** The open window. react-native-web shows and removes one when its animation ends. */
const sheet = () => q(document.body, '[aria-modal="true"]');
const settle = async () => {
  await flush();
  act(() => { qa(document.body, "body > div > div").forEach((el) => el.dispatchEvent(new Event("animationend", { bubbles: true }))); });
  await flush();
};
const named = (root: ParentNode, name: string) => {
  const found = qa(root, "button,[role='button'],[role='checkbox']").find((el) => (el.getAttribute("aria-label") ?? el.textContent) === name);
  if (!found) throw new Error(`no "${name}"`);
  return found;
};
const press = async (name: string, root: ParentNode = document.body) => { click(named(root, name)); await settle(); };
const escape = async () => { act(() => { document.dispatchEvent(new KeyboardEvent("keyup", { key: "Escape" })); }); await settle(); };
const field = () => q(sheet()!, "input,textarea") as HTMLInputElement | null;

beforeEach(async () => {
  for (const name of NAMES) mockData[name] = jest.fn(async () => real(null));
  mockData.list.mockResolvedValue(real([{ id: "c1", name: "Shortlist", kind: "custom", itemCount: 1 }]));
  mockData.starters.mockResolvedValue(real([]));
  mockData.items.mockResolvedValue(real([{ savedItemId: "s1", entityType: "programme", entityId: "p1", label: "BSc Sociology", position: 0, note: null }]));
  m = mount(<CollectionsSection saved={{ status: "real", data: saved }} />);
  await settle();
});
afterEach(() => m.unmount());

const open = () => press("Open collection Shortlist, 1 item");
const WINDOWS: [string, string, () => Promise<void>, string][] = [
  ["New collection", "create", async () => { await press("New collection"); type(field()!, "Ideas"); }, "Create collection"],
  ["Rename", "rename", async () => { await open(); await press("Rename"); type(field()!, "Ideas"); }, "Save name"],
  ["Note", "setNote", async () => { await open(); await press("Add note to BSc Sociology"); }, "Save note"],
  ["Add saved items", "addItems", async () => { await open(); await press("Add saved items"); await press("Data Analyst, Job", sheet()!); }, "Add 1 item"],
  ["Remove", "removeItem", async () => { await open(); await press("Remove BSc Sociology from this collection"); }, "Remove from collection"],
  ["Delete", "remove", async () => { await open(); await press("Delete collection"); }, "Delete collection"],
];

it.each(WINDOWS)("%s stays as it is until the change is answered", async (_name, change, show, confirm) => {
  let answer: (value: unknown) => void = () => undefined;
  mockData[change].mockImplementation(() => new Promise((resolve) => { answer = resolve; }));
  await show();
  await press(confirm, sheet()!);
  expect(mockData[change]).toHaveBeenCalledTimes(1);

  await escape();
  expect(sheet()).toBeTruthy();
  await press("Close dialog", sheet()!);
  expect(sheet()).toBeTruthy();
  const cancel = named(sheet()!, "Cancel");
  expect([cancel.getAttribute("aria-disabled"), (cancel as HTMLButtonElement).disabled]).toContain("true");
  click(cancel);
  await settle();
  expect(sheet()).toBeTruthy();
  if (field()) expect(field()!.readOnly).toBe(true);

  await act(async () => answer({ status: "error", data: null, meta: { notice: "Not now." } }));
  await settle();
  expect(q(sheet()!, '[role="alert"]')!.textContent).toBe("Not now.");
  if (field()) expect(field()!.readOnly).toBe(false);
  await escape();
  expect(sheet()).toBeNull();
});

it("does not show the last collection's items in the next one", async () => {
  const lists: Record<string, (value: unknown) => void> = {};
  const item = (id: string, label: string) => real([{ savedItemId: id, entityType: "role", entityId: id, label, position: 0, note: null }]);
  mockData.list.mockResolvedValue(real([{ id: "c1", name: "First", kind: "custom", itemCount: 1 }, { id: "c2", name: "Second", kind: "custom", itemCount: 1 }]));
  mockData.items.mockImplementation((id: string) => new Promise((resolve) => { lists[id] = resolve; }));
  m.unmount();
  const Section = () => <CollectionsSection saved={{ status: "real", data: saved }} />;
  m = mount(<Section />);
  await settle();
  await press("Open collection First, 1 item");
  await press("Back to all collections");
  await press("Open collection Second, 1 item");
  await act(async () => lists.c1(item("a", "From the first")));
  expect(document.body.textContent).not.toContain("From the first");
  await act(async () => lists.c2(item("b", "From the second")));
  expect(document.body.textContent).toContain("From the second");
});

describe("a note that is being written", () => {
  const ASKS = "Leave without saving?";
  const write = async (text = "Ask about fees") => { await open(); await press("Add note to BSc Sociology"); typeNote(text); };
  const typeNote = (text: string) => act(() => {
    Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value")!.set!.call(field(), text);
    field()!.dispatchEvent(new Event("input", { bubbles: true }));
  });
  const reload = () => { const event = new Event("beforeunload", { cancelable: true }); window.dispatchEvent(event); return event.defaultPrevented; };

  it.each([
    ["Cancel", () => press("Cancel", sheet()!)],
    ["Escape", escape],
    ["a press beside it", () => press("Close dialog", sheet()!)],
  ])("is not dropped by %s without asking", async (_name, close) => {
    await write();
    await close();
    expect(sheet()!.textContent).toContain(`${ASKS}Your changes to this note are not saved.`);
    expect(document.activeElement?.textContent).toBe("Keep editing");
    await press("Keep editing");
    expect(field()!.value).toBe("Ask about fees");
    expect(document.activeElement).toBe(field());
    await close();
    await press("Leave without saving");
    expect(sheet()).toBeNull();
    expect(mockData.setNote).not.toHaveBeenCalled();
    // Opened again, it is the saved note, and the question is gone.
    await press("Add note to BSc Sociology");
    expect(field()!.value).toBe("");
  });

  it("goes back to the text with Escape on the question", async () => {
    await write();
    await escape();
    await escape();
    expect(sheet()!.textContent).not.toContain(ASKS);
    expect(field()!.value).toBe("Ask about fees");
  });

  it("closes at once when only spaces were added", async () => {
    await write("  ");
    await escape();
    expect(sheet()).toBeNull();
  });

  it("makes the browser ask before the page is left, only while it is not saved", async () => {
    await open();
    await press("Add note to BSc Sociology");
    expect(reload()).toBe(false);
    typeNote("Ask about fees");
    expect(reload()).toBe(true);
    mockData.setNote.mockResolvedValue(real({ savedItemId: "s1", note: "Ask about fees" }));
    await press("Save note", sheet()!);
    expect(sheet()).toBeNull();
    expect(reload()).toBe(false);
  });
});
