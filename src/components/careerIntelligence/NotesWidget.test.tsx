import React from "react";
import { View } from "react-native";
import { act, fireEvent, render, screen, within } from "@testing-library/react-native";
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

const mockQueuedNote = jest.fn();
let mockFlushed: ((sentIds: ReadonlySet<string>) => void) | null = null;
jest.mock("../../lib/careerCache", () => ({
  queuedNote: (...a: unknown[]) => mockQueuedNote(...a),
  onQueueFlushed: (listener: (sentIds: ReadonlySet<string>) => void) => {
    mockFlushed = listener;
    return () => { mockFlushed = null; };
  },
  queueNote: async () => ({ id: "w0" }),
  careerAccount: () => ({ namespace: "u1" }),
  isCurrentAccount: () => true,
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
  mockQueuedNote.mockResolvedValue(null);
});

const finishFlush = (...ids: string[]) => act(async () => { mockFlushed?.(new Set(ids)); });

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
    expect(screen.getByText("Note saved to your account.")).toBeTruthy();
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

  describe("a note saved offline", () => {
    async function saveOffline(text = "Offline") {
      await setup();
      mockUpsertNote.mockResolvedValue({ status: "pending", data: null });
      mockQueuedNote.mockResolvedValue({ id: "w1", body: text });
      fireEvent.changeText(input(), text);
      await save();
    }

    it("is not called saved until it has been sent", async () => {
      await saveOffline();
      expect(screen.getByText(/^Not sent yet.*Stay signed in until then, or it could be lost\.$/)).toBeTruthy();
      await finishFlush(); // a pass that could not send it
      expect(screen.getByText(/^Not sent yet/)).toBeTruthy();
      mockQueuedNote.mockResolvedValue(null);
      await finishFlush("w1");
      expect(screen.getByText("Note saved to your account.")).toBeTruthy();
      expect(screen.queryByText(/^Not sent yet/)).toBeNull();
      expect(isDisabled(saveButton())).toBe(true);
    });

    it("can be sent again by hand", async () => {
      await saveOffline();
      mockUpsertNote.mockResolvedValue({ status: "real", data: null });
      await save(/Send now/);
      expect(mockUpsertNote).toHaveBeenLastCalledWith("opportunity", "o1", "Offline");
      expect(screen.getByText("Note saved to your account.")).toBeTruthy();
    });

    it("is shown again on return, ahead of an older note on the server", async () => {
      mockQueuedNote.mockResolvedValue({ id: "w1", body: "Waiting" });
      mockGetNotes.mockResolvedValue({ status: "real", data: [{ id: "n1", body: "Older" }] });
      await setup();
      expect(mockQueuedNote).toHaveBeenCalledWith("opportunity", "o1");
      expect(input().props.value).toBe("Waiting");
      expect(screen.getByText(/^Not sent yet/)).toBeTruthy();
      await finishFlush("w1");
      expect(screen.getByText("Note saved to your account.")).toBeTruthy();
    });

    it("asks the server when another tab may have sent it", async () => {
      await saveOffline();
      mockQueuedNote.mockResolvedValue(null);
      mockGetNotes.mockResolvedValue({ status: "real", data: [{ id: "n1", body: "Offline" }] });
      await finishFlush();
      expect(screen.getByText("Note saved to your account.")).toBeTruthy();
    });

    it("says it was not saved when it left the queue without reaching the server", async () => {
      await saveOffline();
      mockQueuedNote.mockResolvedValue(null);
      await finishFlush();
      expect(screen.getByText(/Your note was not saved\./)).toBeTruthy();
      expect(input().props.value).toBe("Offline");
      expect(isDisabled(saveButton(/Try again/))).toBe(false);
    });

    it("keeps newer text marked unsaved after the older text is sent", async () => {
      await saveOffline();
      fireEvent.changeText(input(), "Offline and more");
      await finishFlush("w1");
      expect(input().props.value).toBe("Offline and more");
      expect(screen.getByText("Not saved yet. Press Save note to keep it.")).toBeTruthy();
      expect(isDisabled(saveButton())).toBe(false);
    });

    it("ignores another item's note being sent", async () => {
      await saveOffline();
      await finishFlush("w-other");
      expect(screen.getByText(/^Not sent yet/)).toBeTruthy();
    });

    it("says that clearing the box does not cancel it", async () => {
      await saveOffline();
      fireEvent.changeText(input(), "");
      expect(screen.getByText(/doesn't cancel your note\. It is still waiting/)).toBeTruthy();
      expect(isDisabled(saveButton())).toBe(true);
    });
  });

  describe("a note the server did not accept", () => {
    const REFUSED = { id: "w1", body: "Offline", refused: true };
    const LINE = /^Your note wasn't accepted, so it isn't saved to your account\. Your text is still in the box/;

    it("stops saying it is waiting for a connection, and keeps the text for another try", async () => {
      await setup();
      mockUpsertNote.mockResolvedValue({ status: "pending", data: null });
      mockQueuedNote.mockResolvedValue({ id: "w1", body: "Offline" });
      fireEvent.changeText(input(), "Offline");
      await save();
      mockQueuedNote.mockResolvedValue(REFUSED);
      await finishFlush();
      expect(screen.getByText(LINE)).toBeTruthy();
      expect(screen.queryByText(/Not sent yet|keep trying/)).toBeNull();
      expect(input().props.value).toBe("Offline");
      mockQueuedNote.mockResolvedValue(null);
      mockUpsertNote.mockResolvedValue({ status: "real", data: null });
      await save(/Try again/);
      expect(screen.getByText("Note saved to your account.")).toBeTruthy();
    });

    it("says so on return, and after a refused retry", async () => {
      mockQueuedNote.mockResolvedValue(REFUSED);
      mockUpsertNote.mockResolvedValue({ status: "error", data: null });
      await setup();
      expect(input().props.value).toBe("Offline");
      expect(screen.getByText(LINE)).toBeTruthy();
      await save(/Try again/);
      expect(screen.getByText(LINE)).toBeTruthy();
      fireEvent.changeText(input(), "Offline, changed");
      expect(screen.getByText("Not saved yet. Press Save note to keep it.")).toBeTruthy();
      fireEvent.changeText(input(), "");
      expect(screen.getByText(/isn't in your account\.$/)).toBeTruthy();
    });
  });

  it("says that clearing the box does not delete the saved note", async () => {
    mockGetNotes.mockResolvedValue({ status: "real", data: [{ id: "n1", body: "Saved earlier" }] });
    await setup();
    fireEvent.changeText(input(), "");
    expect(screen.getByText("Clearing the box doesn't delete your saved note. You can delete it in My World.")).toBeTruthy();
    expect(isDisabled(saveButton())).toBe(true);
  });

  it("drops the failure line once the unsaved text is cleared", async () => {
    mockUpsertNote.mockResolvedValue({ status: "error", data: null });
    await setup();
    fireEvent.changeText(input(), "Gone");
    await save();
    fireEvent.changeText(input(), " ");
    expect(screen.queryByText(/still in the box/)).toBeNull();
  });

  it("does not replace text typed while the saved note is loading", async () => {
    const gate = deferred<unknown>();
    mockGetNotes.mockReturnValue(gate.promise);
    render(tree());
    fireEvent.changeText(input(), "Typed early");
    await act(async () => { gate.resolve({ status: "real", data: [{ id: "n1", body: "Older note" }] }); });
    expect(input().props.value).toBe("Typed early");
  });

  it.each([
    ["a waiting note is read", { id: "w1", body: "Waiting" }, /^Not saved yet/],
    ["a refused note is read", { id: "w1", body: "Refused", refused: true }, /^Not saved yet/],
  ])("does not replace text typed while %s", async (_name, queued, line) => {
    const gate = deferred<unknown>();
    mockQueuedNote.mockReturnValue(gate.promise);
    render(tree());
    fireEvent.changeText(input(), "Typed early");
    await act(async () => { gate.resolve(queued); });
    expect(input().props.value).toBe("Typed early");
    expect(screen.getByText(line)).toBeTruthy();
    // Clearing the box must still say what happens to the note underneath.
    fireEvent.changeText(input(), "");
    expect(screen.getByText(/^Clearing the box doesn't/)).toBeTruthy();
  });

  it("does not call text typed meanwhile a loading problem", async () => {
    const gate = deferred<unknown>();
    mockGetNotes.mockReturnValue(gate.promise);
    render(tree());
    await act(async () => {});
    fireEvent.changeText(input(), "Typed early");
    await act(async () => { gate.resolve({ status: "coming_soon", data: null }); });
    expect(screen.getByText(/^Not saved yet/)).toBeTruthy();
    fireEvent.changeText(input(), "");
    expect(screen.queryByText(/couldn't load/)).toBeNull();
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

  describe("two saves of the same note", () => {
    const answers = () => {
      const gates = [deferred<unknown>(), deferred<unknown>()];
      let next = 0;
      mockUpsertNote.mockImplementation(() => gates[next++].promise);
      return gates.map((gate) => (value: unknown) => act(async () => { gate.resolve(value); }));
    };
    const real = { status: "real", data: null };

    it("shows the text on its way when the learner comes back, and saves a newer one after it", async () => {
      const [first, second] = answers();
      const view = await setup();
      fireEvent.changeText(input(), "older");
      await save();
      view.unmount();
      await setup();
      expect(input().props.value).toBe("older");
      expect(isDisabled(saveButton(/./))).toBe(true); // it is being saved

      fireEvent.changeText(input(), "newest");
      await save();
      expect(mockUpsertNote).toHaveBeenCalledTimes(1);
      await first({ status: "error", data: null });
      expect(mockUpsertNote).toHaveBeenLastCalledWith("opportunity", "o1", "newest");
      expect(screen.queryByText(/was not saved/)).toBeNull();
      await second(real);
      expect(input().props.value).toBe("newest");
      expect(screen.getByText("Note saved to your account.")).toBeTruthy();
    });

    it("offers the newest text again when that is the one that failed", async () => {
      const [first, second] = answers();
      await setup();
      fireEvent.changeText(input(), "older");
      await save();
      fireEvent.changeText(input(), "newest");
      await save();
      await first(real);
      await second({ status: "error", data: null });
      expect(input().props.value).toBe("newest");
      mockUpsertNote.mockReset().mockResolvedValue(real);
      await save(/Try again/);
      expect(mockUpsertNote).toHaveBeenCalledWith("opportunity", "o1", "newest");
    });

    it("shows the newest text on another open page of the note, but not over text being written there", async () => {
      const box = (id: string) => within(screen.getByTestId(id)).getByLabelText("My notes");
      render(<ThemeProvider>{["a", "b", "c"].map((id) => <View key={id} testID={id}><NotesWidget entityType="opportunity" entityId="o1" /></View>)}</ThemeProvider>);
      await act(async () => {});
      mockUpsertNote.mockResolvedValue(real);
      fireEvent.changeText(box("c"), "still writing");
      fireEvent.changeText(box("a"), "newest");
      await act(async () => { fireEvent.press(within(screen.getByTestId("a")).getByRole("button", { name: /Save note/ })); });
      expect(["a", "b", "c"].map((id) => box(id).props.value)).toEqual(["newest", "newest", "still writing"]);
      expect(mockUpsertNote).toHaveBeenCalledTimes(1);
    });

    it("does not let a note that was still loading replace one saved on another page", async () => {
      const load = deferred<unknown>();
      mockGetNotes.mockResolvedValueOnce({ status: "real", data: [] }).mockReturnValueOnce(load.promise);
      const box = (id: string) => within(screen.getByTestId(id)).getByLabelText("My notes");
      render(<ThemeProvider>{["a", "b"].map((id) => <View key={id} testID={id}><NotesWidget entityType="opportunity" entityId="o1" /></View>)}</ThemeProvider>);
      await act(async () => {});
      mockUpsertNote.mockResolvedValue(real);
      fireEvent.changeText(box("a"), "newest");
      await act(async () => { fireEvent.press(within(screen.getByTestId("a")).getByRole("button", { name: /Save note/ })); });
      await act(async () => load.resolve({ status: "real", data: [{ body: "older" }] }));
      expect(box("b").props.value).toBe("newest");
    });

    it("does not let a check on the older note answer for the newer one", async () => {
      await setup();
      mockUpsertNote.mockResolvedValueOnce({ status: "pending", data: null });
      const check = deferred<unknown>();
      mockGetNotes.mockReturnValueOnce(check.promise); // it left the queue unseen
      fireEvent.changeText(input(), "older");
      await save();
      mockUpsertNote.mockResolvedValueOnce({ status: "error", data: null });
      fireEvent.changeText(input(), "newest");
      await save();
      await act(async () => check.resolve({ status: "real", data: [{ body: "older" }] }));
      expect(screen.queryByText("Note saved to your account.")).toBeNull();
      expect(saveButton(/Try again/)).toBeTruthy();
    });
  });
});
