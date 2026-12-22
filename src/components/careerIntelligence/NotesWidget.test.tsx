import React from "react";
import { act, fireEvent, render, screen } from "@testing-library/react-native";
import { ThemeProvider } from "@/theme";

const mockUseAuth = jest.fn();
jest.mock("@/hooks/useAuth", () => ({ useAuth: () => mockUseAuth() }));

const mockGetNotes = jest.fn();
const mockUpsertNote = jest.fn();
jest.mock("../../lib/careerData", () => ({
  careerData: {
    getNotes: (...a: unknown[]) => mockGetNotes(...a),
    upsertNote: (...a: unknown[]) => mockUpsertNote(...a),
  },
}));

import { NotesWidget } from "./NotesWidget";

function tree(entityId = "o1") {
  return (
    <ThemeProvider>
      <NotesWidget entityType="opportunity" entityId={entityId} />
    </ThemeProvider>
  );
}

// Neither the old "not live yet" line nor the old "kept on this device" claim.
const expectNoOldClaims = () =>
  expect(screen.queryByText(/come online|go live|stay on this device|kept locally/i)).toBeNull();

async function setup() {
  const view = render(tree());
  await act(async () => {});
  expectNoOldClaims();
  return view;
}

function deferred<T>() {
  let resolve!: (v: T) => void;
  const promise = new Promise<T>((r) => { resolve = r; });
  return { promise, resolve };
}

const input = () => screen.getByLabelText("My notes");
const saveButton = (name = /Save note/) => screen.getByRole("button", { name });
const isDisabled = (node: { props: { accessibilityState?: { disabled?: boolean } } }) =>
  node.props.accessibilityState?.disabled === true;
async function save(name?: RegExp) {
  await act(async () => { fireEvent.press(saveButton(name)); });
  expectNoOldClaims();
}

beforeEach(() => {
  jest.clearAllMocks();
  mockUseAuth.mockReturnValue({ user: { id: "u1", auth_provider: "email" } });
  mockGetNotes.mockResolvedValue({ status: "real", data: [] });
});

describe("NotesWidget", () => {
  it("says unsaved text is not saved, then confirms the save", async () => {
    mockUpsertNote.mockResolvedValue({ status: "real", data: { id: "n1", body: "My idea" } });
    await setup();
    expect(screen.getByText("Notes are saved to your account when you press Save note.")).toBeTruthy();
    expect(isDisabled(saveButton())).toBe(true);

    fireEvent.changeText(input(), "My idea");
    expect(screen.getByText("Not saved yet. Press Save note to keep it.")).toBeTruthy();

    await save();
    expect(mockUpsertNote).toHaveBeenCalledWith("opportunity", "o1", "My idea");
    expect(screen.getByText("Note saved to your account.")).toBeTruthy();
    expect(input().props.value).toBe("My idea");
    // Nothing left to save until the text changes.
    expect(isDisabled(saveButton())).toBe(true);
    fireEvent.changeText(input(), "My idea, longer");
    expect(isDisabled(saveButton())).toBe(false);
    expect(screen.queryByText("Note saved to your account.")).toBeNull();
  });

  it("shows the saved note on return", async () => {
    mockGetNotes.mockResolvedValue({ status: "real", data: [{ id: "n1", body: "Saved earlier" }] });
    await setup();
    expect(input().props.value).toBe("Saved earlier");
  });

  it.each([
    ["a server rejection", () => Promise.resolve({ status: "error", data: null })],
    ["an unavailable service", () => Promise.resolve({ status: "coming_soon", data: null })],
    ["a thrown error", () => Promise.reject(new Error("boom"))],
  ])("keeps the text and offers a retry after %s", async (_name, result) => {
    mockUpsertNote.mockImplementationOnce(result);
    await setup();
    fireEvent.changeText(input(), "Do not lose me");
    await save();
    expect(screen.getByText(/Your note was not saved\. Your text is still in the box/)).toBeTruthy();
    expect(input().props.value).toBe("Do not lose me");

    mockUpsertNote.mockResolvedValueOnce({ status: "real", data: { id: "n1", body: "Do not lose me" } });
    await save(/Try again/);
    expect(mockUpsertNote).toHaveBeenLastCalledWith("opportunity", "o1", "Do not lose me");
    expect(screen.getByText("Note saved to your account.")).toBeTruthy();
  });

  it("says to sign in again when the session has ended", async () => {
    mockUpsertNote.mockResolvedValue({ status: "locked", data: null });
    await setup();
    fireEvent.changeText(input(), "Keep");
    await save();
    expect(screen.getByText(/not saved\. Copy your text, then sign in again/)).toBeTruthy();
    expect(input().props.value).toBe("Keep");
  });

  it("does not call a note saved while it is only waiting to be sent", async () => {
    mockUpsertNote.mockResolvedValue({ status: "pending", data: null });
    await setup();
    fireEvent.changeText(input(), "Offline");
    await save();
    expect(screen.getByText(/^Not sent yet/)).toBeTruthy();
    expect(screen.queryByText(/saved to your account\.$/)).toBeNull();
    // A second press must not queue the same note twice.
    expect(isDisabled(saveButton())).toBe(true);
  });

  it("does not replace text typed while the saved note is loading", async () => {
    const gate = deferred<unknown>();
    mockGetNotes.mockReturnValue(gate.promise);
    render(tree());
    fireEvent.changeText(input(), "Typed early");
    await act(async () => { gate.resolve({ status: "real", data: [{ id: "n1", body: "Older note" }] }); });
    expect(input().props.value).toBe("Typed early");
  });

  it("keeps text typed while a save is running, and marks it unsaved", async () => {
    const gate = deferred<unknown>();
    mockUpsertNote.mockReturnValue(gate.promise);
    await setup();
    fireEvent.changeText(input(), "First");
    fireEvent.press(saveButton());
    fireEvent.changeText(input(), "First and more");
    await act(async () => { gate.resolve({ status: "real", data: { id: "n1", body: "First" } }); });
    expect(input().props.value).toBe("First and more");
    expect(screen.getByText("Not saved yet. Press Save note to keep it.")).toBeTruthy();
  });

  it("says so when the saved note could not be loaded", async () => {
    mockGetNotes.mockResolvedValue({ status: "coming_soon", data: null });
    await setup();
    expect(screen.getByText(/couldn't load your saved note/)).toBeTruthy();
  });

  it("does not carry a note, or a late save reply, over to another item", async () => {
    const gate = deferred<unknown>();
    mockUpsertNote.mockReturnValue(gate.promise);
    const view = await setup();
    fireEvent.changeText(input(), "About o1");
    fireEvent.press(saveButton());
    view.rerender(tree("o2"));
    await act(async () => { gate.resolve({ status: "real", data: { id: "n1", body: "About o1" } }); });
    expect(input().props.value).toBe("");
    expect(screen.queryByText("Note saved to your account.")).toBeNull();
  });

  it("asks guests to create an account and makes no request", async () => {
    mockUseAuth.mockReturnValue({ user: { id: "g", auth_provider: "guest" } });
    await setup();
    expect(screen.getByText("Create an account to keep private notes.")).toBeTruthy();
    expect(input().props.editable).toBe(false);
    expect(mockGetNotes).not.toHaveBeenCalled();
  });
});
