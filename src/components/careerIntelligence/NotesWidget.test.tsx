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

const mockQueuedNote = jest.fn();
const mockBeingSaved = jest.fn();
let mockSettled: ((id: string, outcome: { sent: boolean; refused: boolean }) => void) | null = null;
let mockSavesChanged: (() => void) | null = null;
let mockFlushed: ((sentIds: ReadonlySet<string>) => void) | null = null;
jest.mock("../../lib/careerCache", () => ({
  queuedNote: (...a: unknown[]) => mockQueuedNote(...a),
  noteBeingSaved: (...a: unknown[]) => mockBeingSaved(...a),
  onQueueFlushed: (listener: (sentIds: ReadonlySet<string>) => void) => {
    mockFlushed = listener;
    return () => { mockFlushed = null; };
  },
  onWriteSettled: (listener: typeof mockSettled) => { mockSettled = listener; return () => { mockSettled = null; }; },
  onSavesChanged: (listener: () => void) => { mockSavesChanged = listener; return () => { mockSavesChanged = null; }; },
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
  mockBeingSaved.mockReturnValue(undefined);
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

    it("is called saved as soon as it is confirmed, not when the rest of the queue has ended", async () => {
      await saveOffline();
      await act(async () => { mockSettled?.("w-other", { sent: true, refused: false }); });
      expect(saveButton(/Send now/)).toBeTruthy();
      mockQueuedNote.mockResolvedValue(null);
      await act(async () => { mockSettled?.("w1", { sent: true, refused: false }); });
      expect(screen.getByText("Note saved to your account.")).toBeTruthy();
      expect(isDisabled(saveButton())).toBe(true);
      expect(mockGetNotes).toHaveBeenCalledTimes(1); // only when the page opened
    });

    it("a look that began before it was confirmed does not turn that back", async () => {
      await saveOffline();
      const look = deferred<unknown>();
      mockQueuedNote.mockReturnValueOnce(look.promise);
      await finishFlush();
      await act(async () => { mockSettled?.("w1", { sent: true, refused: false }); });
      await act(async () => { look.resolve({ id: "w1", body: "Offline" }); });
      expect(screen.getByText("Note saved to your account.")).toBeTruthy();
    });

    it("neither does one that began before the learner sent it by hand", async () => {
      await saveOffline();
      const look = deferred<unknown>();
      mockQueuedNote.mockReturnValueOnce(look.promise);
      await finishFlush();
      mockUpsertNote.mockResolvedValue({ status: "real", data: null });
      await save(/Send now/);
      await act(async () => { look.resolve({ id: "w1", body: "Offline" }); });
      expect(screen.getByText("Note saved to your account.")).toBeTruthy();
    });

    it("hears at once that another tab looked for it, or sent it", async () => {
      await saveOffline();
      mockQueuedNote.mockResolvedValue({ id: "w1", body: "Offline", unclear: "long" });
      await act(async () => { mockSavesChanged?.(); });
      expect(screen.getByText(/^We still can't tell/)).toBeTruthy();
      mockQueuedNote.mockResolvedValue(null);
      mockGetNotes.mockResolvedValue({ status: "real", data: [{ id: "n1", body: "Offline" }] });
      await act(async () => { mockSavesChanged?.(); });
      expect(screen.getByText("Note saved to your account.")).toBeTruthy();
    });

    it("says that it may have arrived when the server does not say, and after a while that it takes long", async () => {
      await saveOffline();
      const colour = () => [screen.getByText(/note reached your account|whether it reached your account/).props.style].flat().find((style) => style.color).color;
      mockQueuedNote.mockResolvedValue({ id: "w1", body: "Offline", unclear: "yes" });
      await act(async () => { mockSettled?.("w1", { sent: false, refused: false }); });
      expect(screen.getByText(/^We can't tell yet whether your note reached your account\. We'll check again, and send it if it didn't\./)).toBeTruthy();
      expect(screen.queryByText(/Not sent yet/)).toBeNull();
      const plain = colour();
      mockQueuedNote.mockResolvedValue({ id: "w1", body: "Offline", unclear: "long" });
      await finishFlush();
      expect(screen.getByText(/^We still can't tell whether .*copy your text somewhere safe/)).toBeTruthy();
      expect(colour()).not.toBe(plain);
      expect(isDisabled(saveButton(/Check now/))).toBe(false);
      fireEvent.changeText(input(), "");
      expect(screen.getByText(/^Clearing the box doesn't cancel or delete your note\. We are still checking/)).toBeTruthy();
      expect(colour()).toBe(plain);
    });

    describe("another tab sent it, and the list cannot be read at first", () => {
      const unread = { status: "coming_soon", data: null };
      const onAccount = { status: "real", data: [{ id: "n1", body: "Offline" }] };
      const saved = () => screen.queryByText("Note saved to your account.");
      beforeEach(() => jest.useFakeTimers());
      afterEach(() => jest.useRealTimers());
      const wait = (ms: number) => act(async () => { jest.advanceTimersByTime(ms); });

      it.each([
        ["the save itself found it gone", false],
        ["it was gone some time later", true],
      ])("looks again at the next change: %s", async (_name, later) => {
        await setup();
        mockUpsertNote.mockResolvedValue({ status: "pending", data: null });
        if (later) mockQueuedNote.mockResolvedValue({ id: "w1", body: "Offline" });
        mockGetNotes.mockResolvedValue(unread);
        fireEvent.changeText(input(), "Offline");
        await save();
        mockQueuedNote.mockResolvedValue(null);
        await finishFlush();
        expect(screen.getByText(/^Not sent yet/)).toBeTruthy();
        mockGetNotes.mockResolvedValue(onAccount);
        await finishFlush();
        expect(saved()).toBeTruthy();
        expect(isDisabled(saveButton())).toBe(true);
      });

      it("looks again by itself, less and less often, and stops when it knows", async () => {
        await saveOffline();
        mockQueuedNote.mockResolvedValue(null);
        mockGetNotes.mockClear();
        mockGetNotes.mockResolvedValue(unread);
        await finishFlush();
        await wait(9_999);
        expect(mockGetNotes).toHaveBeenCalledTimes(1);
        await wait(1);
        expect(mockGetNotes).toHaveBeenCalledTimes(2);
        await wait(19_999);
        expect(mockGetNotes).toHaveBeenCalledTimes(2);
        mockGetNotes.mockResolvedValue(onAccount);
        await wait(1);
        expect(saved()).toBeTruthy();
        await wait(3_600_000);
        expect(mockGetNotes).toHaveBeenCalledTimes(3);
      });

      it("a look at a change takes the place of the one that was planned", async () => {
        await saveOffline();
        mockQueuedNote.mockResolvedValue(null);
        mockGetNotes.mockClear();
        mockGetNotes.mockResolvedValue(unread);
        await finishFlush();
        await wait(5_000);
        await finishFlush();
        expect(mockGetNotes).toHaveBeenCalledTimes(2);
        await wait(9_999);
        expect(mockGetNotes).toHaveBeenCalledTimes(2);
        await wait(1);
        expect(mockGetNotes).toHaveBeenCalledTimes(3);
      });

      it("asks no more about it after a newer text was saved, or once the page is left", async () => {
        await saveOffline();
        mockQueuedNote.mockResolvedValue(null);
        mockGetNotes.mockResolvedValue(unread);
        await finishFlush();
        mockUpsertNote.mockResolvedValue({ status: "real", data: null });
        fireEvent.changeText(input(), "Newer");
        await save();
        mockGetNotes.mockClear();
        mockGetNotes.mockResolvedValue(onAccount);
        await wait(3_600_000);
        expect(mockGetNotes).not.toHaveBeenCalled();
        expect(saved()).toBeTruthy();
        mockUpsertNote.mockResolvedValue({ status: "pending", data: null });
        mockGetNotes.mockResolvedValue(unread);
        fireEvent.changeText(input(), "Newest");
        await save();
        screen.unmount();
        mockGetNotes.mockClear();
        await wait(3_600_000);
        expect(mockGetNotes).not.toHaveBeenCalled();
      });
    });

    it("the end of a save does not touch the box after the learner went to another item and came back", async () => {
      const view = await setup();
      const look = deferred<unknown>();
      mockUpsertNote.mockResolvedValue({ status: "error", data: null });
      mockQueuedNote.mockReturnValueOnce(look.promise);
      fireEvent.changeText(input(), "Older");
      await save();
      mockGetNotes.mockResolvedValue({ status: "real", data: [{ id: "n1", body: "On the account" }] });
      for (const item of ["o2", "o1"]) {
        view.rerender(tree(item));
        await act(async () => {});
      }
      expect(input().props.value).toBe("On the account");
      await act(async () => { look.resolve(null); });
      expect(screen.getByText("Note saved to your account.")).toBeTruthy();
      expect(isDisabled(saveButton())).toBe(true);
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

    it.each(["on return", "after a press here"])("stops saying so once another tab has saved the same words, %s", async (when) => {
      if (when === "on return") mockQueuedNote.mockResolvedValue(REFUSED);
      await setup();
      if (when !== "on return") {
        mockQueuedNote.mockResolvedValue(REFUSED);
        mockUpsertNote.mockResolvedValue({ status: "error", data: null });
        fireEvent.changeText(input(), "Offline");
        await save();
      }
      const read = mockGetNotes.mock.calls.length;
      await act(async () => { mockSavesChanged?.(); });
      expect(screen.getByText(LINE)).toBeTruthy();
      expect(mockGetNotes).toHaveBeenCalledTimes(read); // it is still on this device
      mockQueuedNote.mockResolvedValue({ id: "w2", body: "Offline" });
      await act(async () => { mockSavesChanged?.(); });
      expect(screen.getByText(/^Not sent yet/)).toBeTruthy();
      mockQueuedNote.mockResolvedValue(null);
      mockGetNotes.mockResolvedValue({ status: "real", data: [{ id: "n1", body: "Offline" }] });
      await act(async () => { mockSavesChanged?.(); });
      expect(screen.getByText("Note saved to your account.")).toBeTruthy();
      expect(isDisabled(saveButton())).toBe(true);
    });

    it("stops saying so also when that other save was over before this tab looked, but not when the words are nowhere", async () => {
      mockQueuedNote.mockResolvedValue(REFUSED);
      await setup();
      mockQueuedNote.mockResolvedValue(null);
      await act(async () => { mockSavesChanged?.(); });
      expect(screen.getByText(LINE)).toBeTruthy();
      expect(isDisabled(saveButton(/Try again/))).toBe(false);
      screen.unmount();
      mockQueuedNote.mockResolvedValue(REFUSED);
      await setup();
      mockQueuedNote.mockResolvedValue(null);
      mockGetNotes.mockResolvedValue({ status: "real", data: [{ id: "n1", body: "Offline" }] });
      await act(async () => { mockSavesChanged?.(); });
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
    await act(async () => {});
    expect(screen.getByText(/^Notes are saved to your account when/)).toBeTruthy();
    mockUpsertNote.mockReturnValue(deferred<unknown>().promise);
    fireEvent.changeText(input(), "About o2");
    expect(isDisabled(saveButton())).toBe(false);
    await save();
    await act(async () => { gate.resolve({ status: "real", data: { id: "n1", body: "About o1" } }); });
    expect(input().props.value).toBe("About o2");
    expect(screen.getByText("Saving…")).toBeTruthy(); // its own save still runs
    expect(isDisabled(saveButton(/./))).toBe(true);
  });

  it("a look for one item's waiting note that ends late does not turn Save on for another", async () => {
    const look = deferred<unknown>();
    const view = await setup();
    mockUpsertNote.mockResolvedValueOnce({ status: "pending", data: null });
    mockQueuedNote.mockReturnValueOnce(look.promise);
    fireEvent.changeText(input(), "About o1");
    await save();
    view.rerender(tree("o2"));
    await act(async () => {});
    mockUpsertNote.mockReturnValue(deferred<unknown>().promise);
    fireEvent.changeText(input(), "About o2");
    await save();
    await act(async () => { look.resolve(null); });
    expect(screen.getByText("Saving…")).toBeTruthy();
    expect(isDisabled(saveButton(/./))).toBe(true);
  });

  it("a save of an earlier visit whose look ends late does not turn Save on during a new one", async () => {
    const look = deferred<unknown>();
    const view = await setup();
    mockUpsertNote.mockResolvedValueOnce({ status: "pending", data: null });
    mockQueuedNote.mockReturnValueOnce(look.promise);
    fireEvent.changeText(input(), "First");
    await save();
    view.rerender(tree("o2"));
    await act(async () => {});
    view.rerender(tree());
    await act(async () => {});
    mockUpsertNote.mockReturnValue(deferred<unknown>().promise);
    fireEvent.changeText(input(), "Second");
    await save();
    await act(async () => { look.resolve(null); });
    expect(screen.getByText("Saving…")).toBeTruthy();
    expect(isDisabled(saveButton(/./))).toBe(true);
  });

  it("says nothing about an item's note once another item is shown", async () => {
    const gate = deferred<unknown>();
    mockUpsertNote.mockReturnValue(gate.promise);
    const view = await setup();
    fireEvent.changeText(input(), "About o1");
    fireEvent.press(saveButton());
    view.rerender(tree("o2"));
    await act(async () => { gate.resolve({ status: "real", data: null }); });
    expect(input().props.value).toBe("");
    expect(screen.getByText(/^Notes are saved to your account when/)).toBeTruthy();
  });

  it("asks guests to create an account and makes no request", async () => {
    mockUseAuth.mockReturnValue({ user: { id: "g", auth_provider: "guest" } });
    await setup();
    expect(screen.getByText("Create an account to keep private notes.")).toBeTruthy();
    expect(input().props.editable).toBe(false);
    expect(mockGetNotes).not.toHaveBeenCalled();
  });

  describe("while a save runs", () => {
    const REAL = { status: "real", data: null };

    it("says Saving and keeps Save off, whatever is typed or pressed, until the answer", async () => {
      const gate = deferred<unknown>();
      mockUpsertNote.mockReturnValueOnce(gate.promise);
      await setup();
      fireEvent.changeText(input(), "First");
      await save();
      expect(screen.getByText("Saving…")).toBeTruthy();
      expect(isDisabled(saveButton(/./))).toBe(true);
      fireEvent.changeText(input(), "First and more");
      expect(screen.getByText("Saving your note. What you changed since you pressed Save is not saved yet.")).toBeTruthy();
      expect(isDisabled(saveButton(/./))).toBe(true);
      await save(/./);
      await save(/./);
      expect(mockUpsertNote).toHaveBeenCalledTimes(1);
      await act(async () => { gate.resolve(REAL); });
      expect(screen.getByText("Not saved yet. Press Save note to keep it.")).toBeTruthy();
      expect(isDisabled(saveButton())).toBe(false);
      mockUpsertNote.mockResolvedValue(REAL);
      await save();
      expect(mockUpsertNote).toHaveBeenLastCalledWith("opportunity", "o1", "First and more");
      expect(screen.getByText("Note saved to your account.")).toBeTruthy();
    });

    it("does not say Saving in the colour of a failure when trying again", async () => {
      mockUpsertNote.mockResolvedValueOnce({ status: "error", data: null });
      await setup();
      fireEvent.changeText(input(), "Text");
      const colour = () => [screen.getByText(/saved yet|not saved|Saving/).props.style].flat().find((style) => style.color).color;
      const plain = colour();
      await save();
      expect(colour()).not.toBe(plain);
      mockUpsertNote.mockReturnValueOnce(deferred<unknown>().promise);
      await save(/Try again/);
      expect(screen.getByText("Saving…")).toBeTruthy();
      expect(colour()).toBe(plain);
    });

    it("goes on from there when the learner left and came back", async () => {
      const gate = deferred<unknown>();
      mockBeingSaved.mockReturnValue({ body: "On its way", done: gate.promise });
      mockGetNotes.mockResolvedValue({ status: "real", data: [{ id: "n1", body: "Older" }] });
      await setup();
      expect(mockBeingSaved).toHaveBeenCalledWith("opportunity", "o1");
      expect(input().props.value).toBe("On its way");
      expect(screen.getByText("Saving…")).toBeTruthy();
      expect(isDisabled(saveButton(/./))).toBe(true);
      await act(async () => { gate.resolve(REAL); });
      expect(input().props.value).toBe("On its way");
      expect(screen.getByText("Note saved to your account.")).toBeTruthy();
      expect(isDisabled(saveButton())).toBe(true);
    });

    it("keeps what was typed after coming back, and lets it be saved after the answer", async () => {
      const gate = deferred<unknown>();
      mockBeingSaved.mockReturnValue({ body: "On its way", done: gate.promise });
      await setup();
      fireEvent.changeText(input(), "Newer");
      expect(isDisabled(saveButton(/./))).toBe(true);
      await act(async () => { gate.resolve(REAL); });
      expect(input().props.value).toBe("Newer");
      expect(isDisabled(saveButton())).toBe(false);
    });

    it("keeps the text of a save that failed while the learner was away", async () => {
      mockBeingSaved.mockReturnValue({ body: "On its way", done: Promise.resolve({ status: "error", data: null }) });
      mockGetNotes.mockResolvedValue({ status: "real", data: [{ id: "n1", body: "Older" }] });
      await setup();
      expect(input().props.value).toBe("On its way");
      expect(isDisabled(saveButton(/Try again/))).toBe(false);
    });
  });

  it("does not call its own text saved when a newer one from another tab took its place", async () => {
    await setup();
    mockUpsertNote.mockResolvedValue({ status: "pending", data: null });
    mockQueuedNote.mockResolvedValue({ id: "w2", body: "From the other tab" });
    fireEvent.changeText(input(), "Mine");
    await save();
    expect(screen.getByText("Not saved yet. Press Save note to keep it.")).toBeTruthy();
    await finishFlush("w2");
    expect(input().props.value).toBe("Mine");
    expect(screen.getByText("Not saved yet. Press Save note to keep it.")).toBeTruthy();
    expect(isDisabled(saveButton())).toBe(false);
  });

  it("knows when a note kept through an ended session was sent after all, so it is not saved twice", async () => {
    await setup();
    mockUpsertNote.mockResolvedValue({ status: "locked", data: null });
    mockQueuedNote.mockResolvedValue({ id: "w1", body: "Keep" });
    fireEvent.changeText(input(), "Keep");
    await save();
    expect(screen.getByText(/then sign in again/)).toBeTruthy();
    await finishFlush("w1");
    expect(screen.getByText("Note saved to your account.")).toBeTruthy();
    expect(isDisabled(saveButton())).toBe(true);
  });
});
