import React from "react";
import { act, fireEvent, render, screen } from "@testing-library/react-native";
import { ThemeProvider } from "@/theme";

const mockSave = jest.fn();
let mockAccountPath: unknown;
jest.mock("@/lib/careerData", () => ({ careerData: {
  saveGuidancePath: (...a: unknown[]) => mockSave(...a),
  getGuidancePath: async () => ({ status: "real", data: mockAccountPath ? { path: mockAccountPath } : null }),
} }));
const mockHeld = jest.fn();
const mockDrop = jest.fn();
let mockFlushed: ((sent: Set<string>, refused: Set<string>) => void) | undefined;
jest.mock("@/lib/careerCache", () => ({
  heldGuidancePath: () => mockHeld(),
  dropRefusedWrite: (id: string) => mockDrop(id),
  onQueueFlushed: (listener: typeof mockFlushed) => { mockFlushed = listener; return () => undefined; },
}));
const mockInvalidate = jest.fn();
jest.mock("@/components/careerIntelligence/GuidanceReportButton", () => ({ invalidateGuidancePathCache: () => mockInvalidate() }));

import { HeldPathNotice } from "./HeldPathNotice";

const named = (name: string) => ({ programme: { id: name, name }, roles: [{ id: "r", name: `${name} role` }] });
const HELD = { id: "w1", savedAt: Date.UTC(2026, 11, 22), input: { source: "explore", path: named("Device") } };
const onChanged = jest.fn();
async function show(accountPath: unknown = named("Account")) {
  mockAccountPath = accountPath;
  render(<ThemeProvider><HeldPathNotice onChanged={onChanged} /></ThemeProvider>);
  await act(async () => {});
}
const press = (name: string) => act(async () => { fireEvent.press(screen.getByRole("button", { name })); });

beforeEach(() => {
  jest.clearAllMocks();
  mockHeld.mockResolvedValue(HELD);
  // Dropping it is what makes the notice go away.
  mockDrop.mockImplementation(async () => { mockHeld.mockResolvedValue(null); });
});

describe("HeldPathNotice", () => {
  it("shows nothing when no path is set aside, and appears when one is", async () => {
    mockHeld.mockResolvedValue(null);
    await show();
    expect(screen.toJSON()).toBeNull();
    mockHeld.mockResolvedValue(HELD);
    await act(async () => { mockFlushed?.(new Set(), new Set(["w1"])); });
    expect(screen.getByText("Choose which path to keep")).toBeTruthy();
    expect(onChanged).toHaveBeenCalled();
  });

  it("says what each path holds", async () => {
    await show();
    expect(screen.getByText(/Device · Device role/)).toBeTruthy();
    expect(screen.getByText(/Account · Account role/)).toBeTruthy();
  });

  it("saves the one on this device, and only then lets go of it", async () => {
    await show();
    mockSave.mockResolvedValueOnce({ status: "error", data: null, meta: { notice: "Could not save. Try again." } });
    await press("Use the one on this device");
    expect(screen.getByText("Could not save. Try again.")).toBeTruthy();
    expect(mockDrop).not.toHaveBeenCalled();
    mockSave.mockResolvedValueOnce({ status: "real", data: null });
    await press("Use the one on this device");
    expect(mockSave).toHaveBeenLastCalledWith(HELD.input);
    expect(mockDrop).toHaveBeenCalledWith("w1");
    expect(mockInvalidate).toHaveBeenCalled();
    expect(onChanged).toHaveBeenCalled();
    expect(screen.queryByText("Choose which path to keep")).toBeNull();
  });

  it("keeps the one on the account when the learner says so", async () => {
    await show();
    await press("Keep the one on my account");
    expect(mockSave).not.toHaveBeenCalled();
    expect(mockDrop).toHaveBeenCalledWith("w1");
  });

  it("does not claim a second path when the account has none", async () => {
    await show(null);
    expect(screen.queryByText(/On your account/)).toBeNull();
    expect(screen.getByRole("button", { name: "Discard it" })).toBeTruthy();
  });
});
