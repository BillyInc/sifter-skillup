import React from "react";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react-native";
import { ThemeProvider } from "@/theme";
import { CollectionsSection, REMOVE_FROM_COLLECTION_COPY } from "./CollectionsSection";
import type { SavedItem } from "@/types/career";

const mockData = {
  list: jest.fn(),
  starters: jest.fn(),
  create: jest.fn(),
  rename: jest.fn(),
  remove: jest.fn(),
  items: jest.fn(),
  addItems: jest.fn(),
  removeItem: jest.fn(),
  moveItem: jest.fn(),
  reorder: jest.fn(),
  setNote: jest.fn(),
};
jest.mock("@/lib/collectionsData", () => ({ collectionsData: new Proxy({}, { get: (_t, k: string) => (mockData as never)[k] }) }));

const savedState = (items: SavedItem[]) => ({ status: "real" as const, data: items });
const sociology: SavedItem = { id: "s1", entityType: "programme", entityId: "p1", label: "BSc Sociology", createdAt: "2026-11-18" };
const analyst: SavedItem = { id: "s2", entityType: "role", entityId: "r1", label: "Data Analyst", createdAt: "2026-11-18" };
const STARTERS = [
  { starterKey: "university_options", name: "My university options", description: "", created: false },
  { starterKey: "career_ideas", name: "Career ideas", description: "", created: false },
];

function renderSection(saved = savedState([sociology, analyst])) {
  return render(
    <ThemeProvider>
      <CollectionsSection saved={saved} />
    </ThemeProvider>,
  );
}

describe("CollectionsSection", () => {
  beforeEach(() => {
    Object.values(mockData).forEach((m) => m.mockReset());
    mockData.starters.mockResolvedValue({ status: "real", data: STARTERS });
  });

  it("shows an honest not-available state when the backend is unsupported", async () => {
    mockData.list.mockResolvedValue({ status: "coming_soon", data: null, meta: { notice: "Collections are not available yet." } });
    renderSection();
    await waitFor(() => expect(screen.getByText("Collections are not available yet")).toBeTruthy());
    expect(screen.queryByRole("button", { name: "New collection" })).toBeNull();
  });

  it("shows an error with retry", async () => {
    mockData.list.mockResolvedValueOnce({ status: "error", data: null, meta: { notice: "boom" } });
    renderSection();
    await waitFor(() => expect(screen.getByText("Collections could not load")).toBeTruthy());
    mockData.list.mockResolvedValueOnce({ status: "real", data: [] });
    fireEvent.press(screen.getByRole("button", { name: "Try again" }));
    await waitFor(() => expect(screen.getByText("No collections yet")).toBeTruthy());
  });

  it("offers starter names as suggestions and creates only on confirm", async () => {
    mockData.list.mockResolvedValue({ status: "real", data: [] });
    mockData.create.mockResolvedValue({ status: "real", data: { id: "c1", name: "Career ideas", kind: "starter", itemCount: 0 } });
    renderSection();
    await waitFor(() => expect(screen.getByText("No collections yet")).toBeTruthy());
    expect(mockData.create).not.toHaveBeenCalled();
    fireEvent.press(screen.getByRole("button", { name: "New collection" }));
    fireEvent.press(await screen.findByRole("button", { name: "Use suggestion Career ideas" }));
    expect(screen.getByLabelText("Collection name").props.value).toBe("Career ideas");
    fireEvent.press(screen.getByRole("button", { name: "Create collection" }));
    await waitFor(() => expect(mockData.create).toHaveBeenCalledWith("Career ideas", "career_ideas"));
  });

  it("disables create for an empty name and shows the server's duplicate message", async () => {
    mockData.list.mockResolvedValue({ status: "real", data: [] });
    mockData.create.mockResolvedValue({ status: "error", data: null, meta: { notice: "You already have a collection with that name." } });
    renderSection();
    await waitFor(() => expect(screen.getByText("No collections yet")).toBeTruthy());
    fireEvent.press(screen.getByRole("button", { name: "New collection" }));
    const create = await screen.findByRole("button", { name: "Create collection" });
    expect(create.props.accessibilityState.disabled).toBe(true);
    fireEvent.changeText(screen.getByLabelText("Collection name"), "Ideas");
    fireEvent.press(screen.getByRole("button", { name: "Create collection" }));
    await waitFor(() => expect(screen.getByText("You already have a collection with that name.")).toBeTruthy());
  });

  it("opens a collection, adds a saved item, and removes with the explicit confirmation copy", async () => {
    mockData.list.mockResolvedValue({ status: "real", data: [{ id: "c1", name: "Shortlist", kind: "custom", itemCount: 1 }] });
    mockData.items.mockResolvedValue({
      status: "real",
      data: [{ savedItemId: "s1", entityType: "programme", entityId: "p1", label: "BSc Sociology", position: 0 }],
    });
    mockData.addItems.mockResolvedValue({ status: "real", data: { added: 1, alreadyPresent: 0 } });
    mockData.removeItem.mockResolvedValue({ status: "real", data: null });
    renderSection();

    fireEvent.press(await screen.findByRole("button", { name: "Open collection Shortlist, 1 item" }));
    await waitFor(() => expect(screen.getByText("BSc Sociology")).toBeTruthy());

    // Add: only items not already in the collection are offered.
    fireEvent.press(screen.getByRole("button", { name: "Add saved items" }));
    expect(await screen.findByRole("checkbox", { name: /Data Analyst/ })).toBeTruthy();
    expect(screen.queryByRole("checkbox", { name: /BSc Sociology/ })).toBeNull();
    fireEvent.press(screen.getByRole("checkbox", { name: /Data Analyst/ }));
    fireEvent.press(screen.getByRole("button", { name: "Add 1 item" }));
    await waitFor(() => expect(mockData.addItems).toHaveBeenCalledWith("c1", ["s2"]));

    // Remove: explicit confirmation, exact copy, nothing happens before confirm.
    fireEvent.press(screen.getByRole("button", { name: "Remove BSc Sociology from this collection" }));
    expect(await screen.findByText(REMOVE_FROM_COLLECTION_COPY)).toBeTruthy();
    expect(REMOVE_FROM_COLLECTION_COPY).toBe(
      "This removes it from this collection. It does not delete the item you saved.",
    );
    expect(mockData.removeItem).not.toHaveBeenCalled();
    fireEvent.press(screen.getByRole("button", { name: "Remove from collection" }));
    await waitFor(() => expect(mockData.removeItem).toHaveBeenCalledWith("c1", "s1"));
  });

  it("says why a bookmark cannot be added yet", async () => {
    mockData.list.mockResolvedValue({ status: "real", data: [{ id: "c1", name: "Shortlist", kind: "custom", itemCount: 0 }] });
    mockData.items.mockResolvedValue({ status: "real", data: [] });
    // Sent, and the list has not been read since.
    renderSection(savedState([{ ...analyst, id: "local_1", sent: true } as SavedItem, { ...sociology, id: "local_2" }]));
    fireEvent.press(await screen.findByRole("button", { name: "Open collection Shortlist, 0 items" }));
    fireEvent.press(await screen.findByRole("button", { name: "Add saved items" }));
    expect((await screen.findByRole("checkbox", { name: /Data Analyst.*not ready to add yet/ })).props.accessibilityState.disabled).toBe(true);
    expect(screen.getByText(/· not ready to add yet/)).toBeTruthy();
    expect(screen.getByRole("checkbox", { name: /BSc Sociology.*waiting to sync/ })).toBeTruthy();
  });

  it("cancel in the remove confirmation keeps the item", async () => {
    mockData.list.mockResolvedValue({ status: "real", data: [{ id: "c1", name: "Shortlist", kind: "custom", itemCount: 1 }] });
    mockData.items.mockResolvedValue({
      status: "real",
      data: [{ savedItemId: "s1", entityType: "programme", entityId: "p1", label: "BSc Sociology", position: 0 }],
    });
    renderSection();
    fireEvent.press(await screen.findByRole("button", { name: "Open collection Shortlist, 1 item" }));
    await waitFor(() => expect(screen.getByText("BSc Sociology")).toBeTruthy());
    fireEvent.press(screen.getByRole("button", { name: "Remove BSc Sociology from this collection" }));
    await screen.findByText(REMOVE_FROM_COLLECTION_COPY);
    fireEvent.press(screen.getByRole("button", { name: "Cancel" }));
    expect(mockData.removeItem).not.toHaveBeenCalled();
  });

  describe("ordering, notes and export", () => {
    const THREE = [
      { savedItemId: "s1", entityType: "programme", entityId: "p1", label: "BSc Sociology", position: 0, note: "Ask about fees." },
      { savedItemId: "s2", entityType: "role", entityId: "r1", label: "Data Analyst", position: 1, note: null },
      { savedItemId: "s3", entityType: "programme", entityId: "p3", label: "BA History", position: 2, note: null },
    ];

    async function openDetail() {
      mockData.list.mockResolvedValue({ status: "real", data: [{ id: "c1", name: "Shortlist", kind: "custom", itemCount: 3 }] });
      mockData.items.mockResolvedValue({ status: "real", data: THREE });
      renderSection();
      fireEvent.press(await screen.findByRole("button", { name: "Open collection Shortlist, 3 items" }));
      await waitFor(() => expect(screen.getByText("BSc Sociology")).toBeTruthy());
    }

    const order = () => screen.getAllByRole("button", { name: /^Move .* up$/ }).map((b) => b.props.accessibilityLabel.replace(/^Move | up$/g, ""));

    it("moves an item with the buttons, saves the whole order, and disables the ends", async () => {
      mockData.reorder.mockResolvedValue({ status: "real", data: { count: 3 } });
      await openDetail();
      expect(screen.getByRole("button", { name: "Move BSc Sociology up" }).props.accessibilityState.disabled).toBe(true);
      expect(screen.getByRole("button", { name: "Move BA History down" }).props.accessibilityState.disabled).toBe(true);
      fireEvent.press(screen.getByRole("button", { name: "Move Data Analyst up" }));
      await waitFor(() => expect(mockData.reorder).toHaveBeenCalledWith("c1", ["s2", "s1", "s3"]));
      await waitFor(() => expect(order()).toEqual(["Data Analyst", "BSc Sociology", "BA History"]));
    });

    it("puts the old order back and says so when saving the order fails", async () => {
      mockData.reorder.mockResolvedValue({ status: "error", data: null, meta: { notice: "This collection changed. Reload it and try again." } });
      await openDetail();
      fireEvent.press(screen.getByRole("button", { name: "Move BA History up" }));
      expect(await screen.findByText("This collection changed. Reload it and try again.")).toBeTruthy();
      await waitFor(() => expect(order()).toEqual(["BSc Sociology", "Data Analyst", "BA History"]));
    });

    it("shows an existing note and keeps it private-labelled in the editor", async () => {
      await openDetail();
      expect(screen.getByText("Ask about fees.")).toBeTruthy();
      fireEvent.press(screen.getByRole("button", { name: "Edit note on BSc Sociology" }));
      expect(await screen.findByText("Only you can see this note. It is not shared with anyone.")).toBeTruthy();
      expect(screen.getByLabelText("Note").props.value).toBe("Ask about fees.");
    });

    it("saves a note, trimmed, and shows it", async () => {
      mockData.setNote.mockResolvedValue({ status: "real", data: { savedItemId: "s2", note: "Check entry rules." } });
      await openDetail();
      fireEvent.press(screen.getByRole("button", { name: "Add note to Data Analyst" }));
      fireEvent.changeText(await screen.findByLabelText("Note"), "  Check entry rules.  ");
      fireEvent.press(screen.getByRole("button", { name: "Save note" }));
      await waitFor(() => expect(mockData.setNote).toHaveBeenCalledWith("c1", "s2", "Check entry rules."));
      expect(await screen.findByText("Check entry rules.")).toBeTruthy();
    });

    it("keeps the typed note and offers retry when saving fails", async () => {
      mockData.setNote.mockResolvedValueOnce({ status: "error", data: null, meta: { notice: "Could not save the note." } });
      await openDetail();
      fireEvent.press(screen.getByRole("button", { name: "Add note to Data Analyst" }));
      fireEvent.changeText(await screen.findByLabelText("Note"), "Important");
      fireEvent.press(screen.getByRole("button", { name: "Save note" }));
      expect(await screen.findByText("Could not save the note.")).toBeTruthy();
      expect(screen.getByLabelText("Note").props.value).toBe("Important");
      // Retry resends exactly what was typed.
      mockData.setNote.mockResolvedValueOnce({ status: "real", data: { savedItemId: "s2", note: "Important" } });
      fireEvent.press(screen.getByRole("button", { name: "Try again" }));
      await waitFor(() => expect(mockData.setNote).toHaveBeenLastCalledWith("c1", "s2", "Important"));
      expect(mockData.setNote).toHaveBeenCalledTimes(2);
    });

    it("sends null to clear a note when the text is blank", async () => {
      mockData.setNote.mockResolvedValue({ status: "real", data: { savedItemId: "s1", note: null } });
      await openDetail();
      fireEvent.press(screen.getByRole("button", { name: "Edit note on BSc Sociology" }));
      fireEvent.changeText(await screen.findByLabelText("Note"), "   ");
      fireEvent.press(screen.getByRole("button", { name: "Save note" }));
      await waitFor(() => expect(mockData.setNote).toHaveBeenCalledWith("c1", "s1", null));
    });

    it("offers print only when the collection has items", async () => {
      await openDetail();
      expect(screen.getByRole("button", { name: /Print or save as PDF|Share this list/ })).toBeTruthy();
    });

    it("keeps the note open until its save is answered, so failed text can be tried again", async () => {
      let answer: (value: unknown) => void = () => undefined;
      mockData.setNote.mockImplementationOnce(() => new Promise((resolve) => { answer = resolve; }));
      await openDetail();
      fireEvent.press(screen.getByRole("button", { name: "Add note to Data Analyst" }));
      fireEvent.changeText(await screen.findByLabelText("Note"), "Important");
      fireEvent.press(screen.getByRole("button", { name: "Save note" }));
      expect(screen.getByLabelText("Note").props.editable).toBe(false);
      expect(screen.getByRole("button", { name: "Cancel" }).props.accessibilityState.disabled).toBe(true);
      fireEvent.press(screen.getByRole("button", { name: "Cancel" }));
      fireEvent.press(screen.getByLabelText("Close dialog", { includeHiddenElements: true }));
      expect(screen.getByLabelText("Note").props.value).toBe("Important");
      await act(async () => answer({ status: "error", data: null, meta: { notice: "Could not save the note." } }));
      expect(screen.getByLabelText("Note").props.value).toBe("Important");
      fireEvent.press(screen.getByLabelText("Close dialog", { includeHiddenElements: true }));
      expect(screen.queryByLabelText("Note")).toBeNull();
    });

    it("does not put an older note back from a list that was asked for before the save", async () => {
      await openDetail();
      const lists: ((value: unknown) => void)[] = [];
      mockData.items.mockImplementation(() => new Promise((resolve) => { lists.push(resolve); }));
      const row = (note: string | null) => ({ status: "real", data: [{ savedItemId: "s2", entityType: "role", entityId: "r1", label: "Data Analyst", position: 0, note }] });
      // Removing another item asks for the list again.
      mockData.removeItem.mockResolvedValue({ status: "real", data: null });
      fireEvent.press(screen.getByRole("button", { name: "Remove BA History from this collection" }));
      fireEvent.press(await screen.findByRole("button", { name: "Remove from collection" }));
      await waitFor(() => expect(lists).toHaveLength(1));

      mockData.setNote.mockResolvedValue({ status: "real", data: { savedItemId: "s2", note: "Newest" } });
      fireEvent.press(screen.getByRole("button", { name: "Add note to Data Analyst" }));
      fireEvent.changeText(await screen.findByLabelText("Note"), "Newest");
      await act(async () => { fireEvent.press(screen.getByRole("button", { name: "Save note" })); });
      expect(lists).toHaveLength(2);
      await act(async () => lists[0](row(null)));
      expect(screen.getByText("Newest")).toBeTruthy();
      await act(async () => lists[1](row("Newest")));
      expect(screen.getByText("Newest")).toBeTruthy();
    });

    it("does not put the old order back from a list that was asked for before the move", async () => {
      await openDetail();
      const lists: ((value: unknown) => void)[] = [];
      const before = await mockData.items.mock.results[0].value;
      mockData.items.mockImplementation(() => new Promise((resolve) => { lists.push(resolve); }));
      mockData.removeItem.mockResolvedValue({ status: "real", data: null });
      fireEvent.press(screen.getByRole("button", { name: "Remove BA History from this collection" }));
      fireEvent.press(await screen.findByRole("button", { name: "Remove from collection" }));
      await waitFor(() => expect(lists).toHaveLength(1));
      let moved: (value: unknown) => void = () => undefined;
      mockData.reorder.mockImplementation(() => new Promise((resolve) => { moved = resolve; }));
      await act(async () => { fireEvent.press(screen.getByRole("button", { name: "Move Data Analyst up" })); });
      await act(async () => lists[0](before));
      expect(order().slice(0, 2)).toEqual(["Data Analyst", "BSc Sociology"]);
      await act(async () => moved({ status: "real", data: { count: 3 } }));
      expect(order().slice(0, 2)).toEqual(["Data Analyst", "BSc Sociology"]);
      // The change that list was asked for still has to be shown.
      expect(lists).toHaveLength(2);
      await act(async () => lists[1]({ ...before, data: [before.data[1], before.data[0]] }));
      expect(order()).toEqual(["Data Analyst", "BSc Sociology"]);
    });
  });
});
