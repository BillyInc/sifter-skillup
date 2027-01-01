import React from "react";
import { act, fireEvent, render, screen } from "@testing-library/react-native";
import { ThemeProvider } from "@/theme";

let mockUser: { id: string; auth_provider?: string } | null = { id: "u1" };
jest.mock("@/hooks/useAuth", () => ({ useAuth: () => ({ user: mockUser }) }));
const mockUpsertNote = jest.fn();
jest.mock("../../lib/careerData", () => ({
  careerData: { upsertNote: (...a: unknown[]) => mockUpsertNote(...a) },
}));
const mockRefusedNote = jest.fn();
const mockDropRefusedNote = jest.fn();
jest.mock("../../lib/careerCache", () => ({
  refusedNote: (...a: unknown[]) => mockRefusedNote(...a),
  dropRefusedWrite: (...a: unknown[]) => mockDropRefusedNote(...a),
}));

import { NoteButton } from "./NoteButton";

const tree = () => <ThemeProvider><NoteButton /></ThemeProvider>;
const box = () => screen.getByPlaceholderText("Jot something down…");
const press = (node: Parameters<typeof fireEvent.press>[0]) => act(async () => { fireEvent.press(node); });
async function open() {
  const view = render(tree());
  await press(screen.getByLabelText("Add a note"));
  return view;
}

beforeEach(() => {
  mockUser = { id: "u1" };
  mockUpsertNote.mockReset();
  mockRefusedNote.mockReset().mockResolvedValue(null);
  mockDropRefusedNote.mockReset().mockResolvedValue(undefined);
});

describe("NoteButton", () => {
  it("keeps the text when the note was not saved, and clears it once it was", async () => {
    await open();
    fireEvent.changeText(box(), "Idea");
    mockUpsertNote.mockResolvedValueOnce({ status: "error", data: null, meta: { notice: "Your note wasn't accepted." } });
    await press(screen.getByText("Save note"));
    expect(box().props.value).toBe("Idea");
    expect(screen.getByText("Your note wasn't accepted.")).toBeTruthy();
    mockUpsertNote.mockResolvedValueOnce({ status: "real", data: null });
    await press(screen.getByText("Save note"));
    expect(box().props.value).toBe("");
    expect(screen.getByText("Note saved.")).toBeTruthy();
  });

  it("brings back a note refused later, and forgets it once it is saved", async () => {
    mockRefusedNote.mockResolvedValue({ id: "w1", body: "Refused", refused: true });
    await open();
    expect(mockRefusedNote).toHaveBeenCalledWith("global", undefined);
    expect(box().props.value).toBe("Refused");
    expect(screen.getByText(/wasn't accepted, so it isn't saved/)).toBeTruthy();
    mockUpsertNote.mockResolvedValueOnce({ status: "error", data: null });
    await press(screen.getByText("Save note"));
    expect(mockDropRefusedNote).not.toHaveBeenCalled();
    mockUpsertNote.mockResolvedValueOnce({ status: "real", data: null });
    await press(screen.getByText("Save note"));
    expect(mockDropRefusedNote).toHaveBeenCalledWith("w1");
  });

  it("discards a refused note only when the box was cleared before closing", async () => {
    mockRefusedNote.mockResolvedValue({ id: "w1", body: "Refused", refused: true });
    await open();
    await press(screen.getByText("Close"));
    expect(mockDropRefusedNote).not.toHaveBeenCalled();
    await press(screen.getByLabelText("Add a note"));
    fireEvent.changeText(box(), "");
    await press(screen.getByText("Close"));
    expect(mockDropRefusedNote).toHaveBeenCalledWith("w1");
  });

  it("does not replace text typed while the refused note is being read", async () => {
    let found!: (note: unknown) => void;
    mockRefusedNote.mockReturnValue(new Promise((resolve) => { found = resolve; }));
    await open();
    fireEvent.changeText(box(), "Typed early");
    await act(async () => { found({ id: "w1", body: "Refused", refused: true }); });
    expect(box().props.value).toBe("Typed early");
    expect(screen.queryByText(/wasn't accepted/)).toBeNull();
    // Nor does saving or clearing that text throw the refused note away.
    mockUpsertNote.mockResolvedValueOnce({ status: "real", data: null });
    await press(screen.getByText("Save note"));
    await press(screen.getByText("Close"));
    expect(mockDropRefusedNote).not.toHaveBeenCalled();
  });

  it("names the box and reads the result out in a region that is already there", async () => {
    await open();
    expect(screen.getByLabelText("Your quick note")).toBe(box());
    const regions = () => screen.UNSAFE_root.findAll((n: any) => typeof n.type === "string" && n.props.accessibilityLiveRegion === "polite");
    expect(regions()).toHaveLength(1);
    const region = regions()[0];
    expect(region.props.children).toBe("");
    fireEvent.changeText(box(), "Idea");
    mockUpsertNote.mockResolvedValueOnce({ status: "real", data: null });
    await press(screen.getByText("Save note"));
    expect(region.props.children).toBe("Note saved.");
  });

  it("does not show one account's text to the next", async () => {
    const view = await open();
    fireEvent.changeText(box(), "Private");
    mockUser = { id: "u2" };
    await act(async () => { view.rerender(tree()); });
    expect(box().props.value).toBe("");
  });

  it("tells a guest, who cannot read notes later, to create an account, and keeps nothing", async () => {
    mockUser = { id: "g1", auth_provider: "guest" };
    await open();
    expect(screen.getByText("Create an account to keep private notes.")).toBeTruthy();
    expect(box().props.editable).toBe(false);
    fireEvent.changeText(box(), "Idea");
    await press(screen.getByText("Save note"));
    expect(mockUpsertNote).not.toHaveBeenCalled();
    expect(mockRefusedNote).not.toHaveBeenCalled();
    expect(screen.queryByText("Note saved.")).toBeNull();
  });

  it("takes no more text while a note is being saved, which will empty the box", async () => {
    let answer: (value: unknown) => void = () => undefined;
    mockUpsertNote.mockImplementationOnce(() => new Promise((resolve) => { answer = resolve; }));
    await open();
    fireEvent.changeText(box(), "Idea");
    await press(screen.getByText("Save note"));
    expect(box().props.editable).toBe(false);
    await act(async () => answer({ status: "error", data: null }));
    expect(box().props.editable).toBe(true);
    expect(box().props.value).toBe("Idea");
  });
});
