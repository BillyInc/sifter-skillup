/** My World: quick notes can be read, edited and deleted, and one bad row never takes the page down. */
import React from "react";
import { act, fireEvent, render, screen } from "@testing-library/react-native";
import { ThemeProvider } from "@/theme";

const mockRequest = jest.fn();
let mockNotes: unknown[] = [];
let mockSaved: unknown[] = [];

jest.mock("expo-router", () => {
  const router = { push: jest.fn(), replace: jest.fn(), back: jest.fn() };
  return { useRouter: () => router, useFocusEffect: (effect: () => void) => jest.requireActual("react").useEffect(effect, [effect]) };
});
jest.mock("@/hooks/useAuth", () => ({ useAuth: () => ({ user: { id: "u1", auth_provider: "email" } }) }));
// The real data layer, so rows arrive the way the server sends them.
jest.mock("@/lib/api", () => ({ ...jest.requireActual("@/lib/api"), request: (...a: unknown[]) => mockRequest(...a) }));

import MyWorldScreen from "./MyWorldScreen";

const settle = async () => { for (let i = 0; i < 12; i += 1) await act(async () => { await new Promise((r) => setTimeout(r, 0)); }); };
const show = async () => { render(<ThemeProvider><MyWorldScreen /></ThemeProvider>); await settle(); };
const note = (id: string, extra: Record<string, unknown> = {}) => ({ id, entityType: "global", entityId: null, body: `body ${id}`, category: null, entityLabel: null, createdAt: "2026-12-01T00:00:00Z", updatedAt: "2026-12-01T00:00:00Z", ...extra });
const writes = () => mockRequest.mock.calls.filter(([, init]) => init?.method && init.method !== "GET").map(([path, init]) => [init.method, path, init.body && JSON.parse(init.body)]);

let errors: jest.SpyInstance;
beforeEach(() => {
  errors = jest.spyOn(console, "error").mockImplementation(() => undefined);
  mockNotes = []; mockSaved = [];
  mockRequest.mockReset().mockImplementation(async (path: string) => ({
    status: "real",
    data: path.startsWith("/api/career/notes") ? mockNotes : path === "/api/career/saved" ? mockSaved : path.includes("collections") ? [] : null,
  }));
});
afterEach(() => errors.mockRestore());

describe("a quick note", () => {
  beforeEach(() => { mockNotes = [note("n1", { body: "Ask my teacher", category: "To ask" })]; });

  it("is shown with its words", async () => {
    await show();
    expect(screen.getByText("Ask my teacher")).toBeTruthy();
    expect(screen.getByText("Quick note")).toBeTruthy();
    expect(screen.queryByText("global")).toBeNull();
  });

  it("can be edited and taken out of its folder", async () => {
    await show();
    fireEvent.press(screen.getByRole("button", { name: "Edit quick note: Ask my teacher" }));
    fireEvent.changeText(screen.getByDisplayValue("Ask my teacher"), "Ask on Monday");
    fireEvent.changeText(screen.getByDisplayValue("To ask"), "");
    fireEvent.press(screen.getByRole("button", { name: "Save note" }));
    await settle();
    expect(writes()).toEqual([["POST", "/api/career/notes", { id: "n1", body: "Ask on Monday", category: "" }]]);
  });

  it("can be closed with a button, and nothing is written", async () => {
    await show();
    fireEvent.press(screen.getByRole("button", { name: "Edit quick note: Ask my teacher" }));
    fireEvent.changeText(screen.getByDisplayValue("Ask my teacher"), "Changed");
    fireEvent.press(screen.getByRole("button", { name: "Close note" }));
    await settle();
    expect(screen.queryByText("Edit note")).toBeNull();
    expect(writes()).toEqual([]);
    expect(screen.getByText("Ask my teacher")).toBeTruthy();
  });

  it("can be deleted", async () => {
    await show();
    fireEvent.press(screen.getByRole("button", { name: "Edit quick note: Ask my teacher" }));
    fireEvent.press(screen.getByRole("button", { name: "Delete note" }));
    await settle();
    expect(writes()).toEqual([["DELETE", "/api/career/notes/n1", undefined]]);
  });
});

it.each([
  ["no type", { entityType: null }],
  ["a type this app does not know", { entityType: "gadget" }],
  ["a type named like an object member", { entityType: "constructor" }],
  ["no type key", { entityType: undefined }],
])("shows and opens a note with %s", async (_name, extra) => {
  mockNotes = [note("n1", extra)];
  await show();
  fireEvent.press(screen.getByRole("button", { name: "Edit note: body n1" }));
  expect(screen.getByDisplayValue("body n1")).toBeTruthy();
});

it("keeps the page when rows are incomplete", async () => {
  mockNotes = [null, "text", { entityType: "role" }, note("n1", { body: null, category: 7, updatedAt: null }), note("n2")];
  mockSaved = [
    null,
    { id: "s1", entityType: null, entityId: null, label: null },
    { id: "s2", entityType: "gadget", entityId: "g", label: "From a newer app" },
    { id: "s3", entityType: "domain", entityId: "D001", label: { bad: true } },
    { id: "s4", entityType: "domain", entityId: "D002", label: "Law" },
  ];
  await show();
  expect(screen.getByText("body n2")).toBeTruthy();
  expect(screen.getByText("Law")).toBeTruthy();
  expect(screen.getByText("Other items · 2")).toBeTruthy();
  // Nothing to open, but still the learner's to remove.
  expect(screen.queryByRole("button", { name: "Open From a newer app" })).toBeNull();
  expect(screen.getByRole("button", { name: "Remove From a newer app" })).toBeTruthy();
});
