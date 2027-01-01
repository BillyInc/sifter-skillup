import React from "react";
import { StyleSheet } from "react-native";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react-native";
import { DarkColors, LightColors, ThemeProvider } from "@/theme";
import { contrastRatio } from "@/theme/contrast";

const mockPush = jest.fn();
jest.mock("expo-router", () => ({ useRouter: () => ({ push: mockPush }) }));
const mockUseAuth = jest.fn();
jest.mock("@/hooks/useAuth", () => ({ useAuth: () => mockUseAuth() }));
jest.mock("./Toast", () => ({ showToast: jest.fn(), clearToast: jest.fn() }));

const mockGetSavedItems = jest.fn();
const mockSaveItem = jest.fn();
const mockRemoveSavedItem = jest.fn();
jest.mock("../../lib/careerData", () => ({
  careerData: {
    getSavedItems: (...a: unknown[]) => mockGetSavedItems(...a),
    saveItem: (...a: unknown[]) => mockSaveItem(...a),
    removeSavedItem: (...a: unknown[]) => mockRemoveSavedItem(...a),
  },
}));

import { takeGuestSave } from "@/lib/guestSave";
import { showToast } from "./Toast";
import { SaveButton } from "./SaveButton";

const SOURCE = "save:programme:p-1";
const signedIn = { user: { id: "u1", auth_provider: "email" } };

function setup(props: Partial<React.ComponentProps<typeof SaveButton>> = {}) {
  return render(
    <ThemeProvider>
      <SaveButton entityType="programme" entityId="p-1" label="Sociology" compact {...props} />
    </ThemeProvider>,
  );
}

function deferred<T>() {
  let resolve!: (v: T) => void;
  const promise = new Promise<T>((r) => { resolve = r; });
  return { promise, resolve };
}

beforeEach(() => {
  jest.clearAllMocks();
  mockUseAuth.mockReturnValue(signedIn);
  mockGetSavedItems.mockResolvedValue({ status: "real", data: [] });
});

describe("SaveButton: where the result is said", () => {
  const save = async (props = {}) => {
    mockSaveItem.mockResolvedValue({ status: "real", data: { id: "s1" } });
    setup(props);
    await act(async () => { fireEvent.press(await screen.findByRole("button", { name: "Sociology, save" })); });
  };

  it.each([true, false])("uses the app-wide toast, with Undo and See it (compact: %s)", async (compact) => {
    await save({ compact });
    expect(showToast).toHaveBeenCalledTimes(1);
    expect(showToast).toHaveBeenCalledWith("Saved to My World.", "info", 6000, SOURCE, [{ label: "Undo", onPress: expect.any(Function) }, { label: "See it", onPress: expect.any(Function) }]);
    expect(screen.queryByText("Saved to My World.")).toBeNull();
  });

  it("Undo in the toast takes it out again", async () => {
    await save();
    mockRemoveSavedItem.mockResolvedValue({ status: "real", data: null });
    const [undo, see] = (showToast as jest.Mock).mock.calls[0][4];
    see.onPress();
    expect(mockPush).toHaveBeenCalledWith("/(tabs)/myworld");
    await act(async () => { undo.onPress(); });
    expect(mockRemoveSavedItem).toHaveBeenCalledWith("s1");
    expect(screen.getByRole("button", { name: "Sociology, save" })).toBeTruthy();
  });
});

describe("SaveButton: a server rejection is not shown as saved", () => {
  it("rolls back and shows the failure when the server rejects the save", async () => {
    mockSaveItem.mockResolvedValue({ status: "error", data: null, meta: { notice: "Couldn't save that. Try again." } });
    setup();
    const button = await screen.findByRole("button", { name: "Sociology, save" });
    await act(async () => { fireEvent.press(button); });
    await waitFor(() => expect(showToast).toHaveBeenCalledWith("Couldn't save that. Try again.", "error", undefined, SOURCE));
    const after = await screen.findByRole("button", { name: "Sociology, save" });
    expect(after.props.accessibilityState.selected).toBe(false);
    expect(showToast).toHaveBeenCalledTimes(1);
  });

  it("rolls back with a sign-in message on a locked (401) result", async () => {
    mockSaveItem.mockResolvedValue({ status: "locked", data: null, meta: { notice: "Sign in again to save this." } });
    setup();
    const button = await screen.findByRole("button", { name: "Sociology, save" });
    await act(async () => { fireEvent.press(button); });
    await waitFor(() => expect(showToast).toHaveBeenCalledWith("Sign in again to save this.", "warning", undefined, SOURCE));
    const after = await screen.findByRole("button", { name: "Sociology, save" });
    expect(after.props.accessibilityState.selected).toBe(false);
  });

  it("keeps the saved state and says so when it is queued on this device (offline)", async () => {
    mockSaveItem.mockResolvedValue({ status: "pending", data: null, meta: { notice: "Saved on this device only. We'll keep trying to send it to your account." } });
    setup();
    const button = await screen.findByRole("button", { name: "Sociology, save" });
    await act(async () => { fireEvent.press(button); });
    await waitFor(() => expect(showToast).toHaveBeenCalledWith(expect.stringMatching(/saved on this device/i), "info", undefined, SOURCE));
    expect((await screen.findByRole("button", { name: "Sociology, only on this device" })).props.accessibilityState.selected).toBe(true);
  });
});

describe("SaveButton quick-save", () => {
  it("is a named, pressable toggle with a 44px target", async () => {
    setup();
    const button = await screen.findByRole("button", { name: "Sociology, save" });
    expect(button.props.accessibilityState.selected).toBe(false);
    const flat = Array.isArray(button.props.style) ? Object.assign({}, ...button.props.style.flat(3).filter(Boolean)) : button.props.style;
    expect(flat.minHeight).toBeGreaterThanOrEqual(44);
    // The word is always there, so the icon is never alone.
    expect(screen.getByText("Save")).toBeTruthy();
  });

  it("reflects an item that is already saved", async () => {
    mockGetSavedItems.mockResolvedValue({
      status: "real",
      data: [{ id: "s1", entityType: "programme", entityId: "p-1" }],
    });
    setup();
    const button = await screen.findByRole("button", { name: "Sociology, saved" });
    expect(button.props.accessibilityState.selected).toBe(true);
  });

  it("saves optimistically, then keeps the saved state once the request succeeds", async () => {
    const gate = deferred<unknown>();
    mockSaveItem.mockReturnValue(gate.promise);
    setup();
    fireEvent.press(await screen.findByRole("button", { name: "Sociology, save" }));
    // Optimistic: selected at once, and "saved" only when the request resolves.
    expect(screen.getByRole("button", { name: "Sociology, saving…" }).props.accessibilityState.selected).toBe(true);
    await act(async () => { gate.resolve({ status: "real", data: { id: "s9" } }); });
    expect(screen.getByRole("button", { name: "Sociology, saved" })).toBeTruthy();
    expect(mockSaveItem).toHaveBeenCalledWith("programme", "p-1", "Sociology");
  });

  it("rolls back and shows a message when the request fails", async () => {
    mockSaveItem.mockRejectedValue(new Error("offline"));
    setup();
    fireEvent.press(await screen.findByRole("button", { name: "Sociology, save" }));
    await waitFor(() => expect(screen.getByRole("button", { name: "Sociology, save" })).toBeTruthy());
    expect(showToast).toHaveBeenCalledWith(expect.stringMatching(/Couldn't save/), "error", undefined, SOURCE);
  });

  it("rolls back when the service is not available yet", async () => {
    mockSaveItem.mockResolvedValue({ status: "coming_soon", data: null });
    setup();
    fireEvent.press(await screen.findByRole("button", { name: "Sociology, save" }));
    await waitFor(() => expect(screen.getByRole("button", { name: "Sociology, save" })).toBeTruthy());
    expect(showToast).toHaveBeenCalledWith(expect.stringMatching(/comes online soon/), "warning", undefined, SOURCE);
  });

  it("removes a saved item and restores it if the removal fails", async () => {
    mockGetSavedItems.mockResolvedValue({
      status: "real",
      data: [{ id: "s1", entityType: "programme", entityId: "p-1" }],
    });
    mockRemoveSavedItem.mockRejectedValue(new Error("offline"));
    setup();
    fireEvent.press(await screen.findByRole("button", { name: "Sociology, saved" }));
    await waitFor(() => expect(screen.getByRole("button", { name: "Sociology, saved" })).toBeTruthy());
    expect(mockRemoveSavedItem).toHaveBeenCalledWith("s1");
  });

  it("ignores a second press while the first request is still running", async () => {
    const gate = deferred<unknown>();
    mockSaveItem.mockReturnValue(gate.promise);
    setup();
    const button = await screen.findByRole("button", { name: "Sociology, save" });
    fireEvent.press(button);
    fireEvent.press(screen.getByRole("button", { name: "Sociology, saving…" }));
    fireEvent.press(screen.getByRole("button", { name: "Sociology, saving…" }));
    await act(async () => { gate.resolve({ status: "real", data: { id: "s9" } }); });
    expect(mockSaveItem).toHaveBeenCalledTimes(1);
    expect(mockRemoveSavedItem).not.toHaveBeenCalled();
  });

  it("sends a guest to create an account and keeps the item for it", async () => {
    mockUseAuth.mockReturnValue({ user: { id: "g", auth_provider: "guest" } });
    setup();
    fireEvent.press(await screen.findByRole("button", { name: "Sociology, save" }));
    expect(mockSaveItem).not.toHaveBeenCalled();
    expect(mockPush).toHaveBeenCalledWith("/(auth)/signup");
    expect(takeGuestSave()).toEqual({ entityType: "programme", entityId: "p-1", label: "Sociology" });
  });
});

it("corrects the mark when a slow account answers after this device's copy was used", async () => {
  mockGetSavedItems.mockResolvedValue({ status: "real", data: [], meta: { fromDevice: true } });
  setup();
  await screen.findByRole("button", { name: "Sociology, save" });
  const { onLate } = mockGetSavedItems.mock.calls[0][0];
  await act(async () => onLate({ status: "real", data: [{ id: "s1", entityType: "programme", entityId: "p-1" }] }));
  expect(screen.getByRole("button", { name: "Sociology, saved" })).toBeTruthy();
});

describe("SaveButton: what it looks like", () => {
  const row = { entityType: "programme", entityId: "p-1" };
  const look = async (data: object[], name: string, compact = true) => {
    mockGetSavedItems.mockResolvedValue({ status: "real", data });
    const view = setup({ compact });
    const button = await screen.findByRole("button", { name });
    const icon = button.findAll((node: { props: Record<string, unknown> }) => typeof node.props.name === "string" && node.props.size !== undefined)[0].props;
    const { width, height, minHeight, borderWidth, backgroundColor, borderColor } = StyleSheet.flatten(button.props.style);
    view.unmount();
    return { width, height, minHeight, borderWidth, backgroundColor, borderColor, icon: icon.name, tint: icon.color };
  };
  const { action } = LightColors.accentRole;

  it.each([true, false])("tells saved, only on this device and not saved apart without colour alone (compact: %s)", async (compact) => {
    const none = await look([], "Sociology, save", compact);
    const here = await look([{ id: "local_programme_p-1", ...row }], "Sociology, only on this device", compact);
    const saved = await look([{ id: "s1", ...row }], "Sociology, saved", compact);
    const outline = LightColors.surface.raised;
    expect(none).toMatchObject({ backgroundColor: outline, borderColor: LightColors.borderRole.control, icon: "bookmark" });
    expect(here).toMatchObject({ backgroundColor: outline, borderColor: action, icon: "smartphone", tint: action });
    expect(saved).toMatchObject({ backgroundColor: action, borderColor: action, icon: "bookmark", tint: LightColors.textRole.inverse });
    // The same size and border in every state, so nothing moves when it changes.
    for (const state of [none, here, saved]) {
      expect(state.borderWidth).toBe(1);
      expect(state.minHeight).toBeGreaterThanOrEqual(44);
    }
  });

  it.each([["light", LightColors], ["dark", DarkColors]])("keeps every icon readable on its fill in the %s theme", (_name, colors) => {
    expect(contrastRatio(colors.textRole.inverse, colors.accentRole.action)).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio(colors.accentRole.action, colors.surface.raised)).toBeGreaterThanOrEqual(3);
    expect(contrastRatio(colors.textRole.secondary, colors.surface.raised)).toBeGreaterThanOrEqual(3);
  });
});
