import React from "react";
import { act, fireEvent, render, screen } from "@testing-library/react-native";
import { ThemeProvider } from "@/theme";

const mockSave = jest.fn();
let mockAccountPath: unknown;
let mockRead: jest.Mock | undefined;
jest.mock("@/lib/careerData", () => ({ careerData: {
  saveGuidancePath: (...a: unknown[]) => mockSave(...a),
  getGuidancePath: async () => mockRead ? mockRead() : ({ status: "real", data: mockAccountPath ? { path: mockAccountPath, updatedAt: "2026-12-01T10:00:00.000100+00:00" } : null }),
} }));
const mockHeld = jest.fn();
const mockDrop = jest.fn();
/** A newer path that waits here, and what the account last said. */
let mockNewer: { waiting: unknown; known: unknown } = { waiting: null, known: null };
let mockChanged: (() => void) | undefined;
jest.mock("@/lib/careerCache", () => ({
  heldGuidancePath: () => mockHeld(),
  waitingGuidancePath: async () => mockNewer.waiting,
  lastKnownGuidance: async () => mockNewer.known,
  dropRefusedWrite: (id: string) => mockDrop(id),
  onWaitingChanged: (_endpoint: string, listener: () => void) => { mockChanged = listener; return () => undefined; },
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
  mockRead = undefined;
  mockNewer = { waiting: null, known: null };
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
    await act(async () => { mockChanged?.(); });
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
    expect(mockSave).toHaveBeenLastCalledWith({ ...HELD.input, expectedUpdatedAt: "2026-12-01T10:00:00.000100+00:00" });
    expect(mockDrop).toHaveBeenCalledWith("w1");
    expect(mockInvalidate).toHaveBeenCalled();
    expect(onChanged).toHaveBeenCalled();
    expect(screen.queryByText("Choose which path to keep")).toBeNull();
  });

  it("replaces nothing when the account's path changed since it was shown", async () => {
    await show();
    mockSave.mockResolvedValueOnce({ status: "error", data: null, outOfDate: true });
    mockAccountPath = named("Newer");
    await press("Use the one on this device");
    expect(screen.getByText(/has just changed/)).toBeTruthy();
    expect(screen.getByText(/Newer · Newer role/)).toBeTruthy();
    expect(mockDrop).not.toHaveBeenCalled();
  });

  it("keeps the one on the account when the learner says so", async () => {
    await show();
    await press("Keep the one on my account");
    expect(mockSave).not.toHaveBeenCalled();
    expect(mockDrop).toHaveBeenCalledWith("w1");
  });

  it("does not call a newer path that still waits here the account's", async () => {
    mockNewer = { waiting: { input: {} }, known: { data: { path: named("Known") } } };
    await show(named("Waiting"));
    mockNewer = { waiting: null, known: null };
    expect(screen.getByText(/Known · Known role/)).toBeTruthy();
    expect(screen.queryByText(/Waiting/)).toBeNull();
  });

  it("replaces only the version of the path it shows", async () => {
    mockNewer = { waiting: { input: {} }, known: { status: "real", data: { path: named("Known"), updatedAt: "2026-11-30T08:00:00+00:00" } } };
    await show(named("Waiting"));
    mockSave.mockResolvedValueOnce({ status: "real", data: null });
    await press("Use the one on this device");
    expect(mockSave).toHaveBeenCalledWith({ ...HELD.input, expectedUpdatedAt: "2026-11-30T08:00:00+00:00" });
  });

  it("looks again before it replaces a path whose version is not known", async () => {
    mockNewer = { waiting: { input: {} }, known: { status: "real", data: { path: named("Known") } } };
    await show();
    await press("Use the one on this device");
    expect(mockSave).not.toHaveBeenCalled();
    expect(screen.getByText(/could not check the path on your account/)).toBeTruthy();
  });

  it("replaces nothing while the account's path could not be read", async () => {
    mockRead = jest.fn().mockResolvedValue({ status: "error", data: null });
    await show();
    await press("Use the one on this device");
    expect(mockSave).not.toHaveBeenCalled();
    expect(screen.getByText(/could not check the path on your account/)).toBeTruthy();
  });

  it("keeps the newest answer when two looks overlap", async () => {
    let answerFirst!: (value: unknown) => void;
    mockRead = jest.fn().mockReturnValueOnce(new Promise((resolve) => { answerFirst = resolve; }));
    await show();
    mockRead.mockResolvedValueOnce({ status: "real", data: { path: named("Second"), updatedAt: "2026-12-02T00:00:00+00:00" } });
    await act(async () => { mockChanged?.(); });
    expect(screen.getByText(/Second · Second role/)).toBeTruthy();
    await act(async () => { answerFirst({ status: "real", data: { path: named("First"), updatedAt: "2026-12-01T00:00:00+00:00" } }); });
    expect(screen.getByText(/Second · Second role/)).toBeTruthy();
    expect(screen.queryByText(/First/)).toBeNull();
  });

  it("does not claim a second path when the account has none", async () => {
    await show(null);
    expect(screen.queryByText(/On your account/)).toBeNull();
    expect(screen.getByRole("button", { name: "Discard it" })).toBeTruthy();
  });
});
