/** My World: the current route is listed and opens; a professional is offered their role; a failed removal keeps the row. */
import React from "react";
import { act, fireEvent, render, screen, within } from "@testing-library/react-native";
import { ThemeProvider } from "@/theme";

const mockPush = jest.fn();
let mockSaved: Record<string, unknown>[] = [];
let mockPath: Record<string, unknown> | null = null;
let mockType: string | null | undefined = null;
let mockReady = false;
let mockOnDevice = false;
const mockNotes = jest.fn();
const mockRemove = jest.fn();

jest.mock("expo-router", () => {
  const router = { push: (...a: unknown[]) => mockPush(...a), replace: jest.fn(), back: jest.fn() };
  return { useRouter: () => router, useFocusEffect: (effect: () => void) => jest.requireActual("react").useEffect(effect, [effect]) };
});
jest.mock("@/hooks/useAuth", () => ({ useAuth: () => ({ user: { id: "u1", auth_provider: "email" } }) }));
jest.mock("@/screens/myworld/CollectionsSection", () => ({ CollectionsSection: () => null }));
jest.mock("@/lib/startingPoint", () => ({
  getStartingPoint: () => (mockType === undefined ? new Promise(() => undefined) : Promise.resolve(mockType ? { userType: mockType } : null)),
}));
jest.mock("@/lib/careerCache", () => {
  const listeners = new Set<any>();
  return {
    ...jest.requireActual("@/lib/careerCache"),
    onQueueFlushed: (listener: any) => { listeners.add(listener); return () => { listeners.delete(listener); }; },
    mockFlush: (sent: string[], refused: string[]) => [...listeners].forEach((listener) => listener(new Set(sent), new Set(refused))),
  };
});
jest.mock("@/lib/careerData", () => ({
  careerData: new Proxy({}, {
    get: (_target, name) => ({
      getSavedItems: async () => ({ status: "real", data: mockSaved }),
      getAllNotes: () => mockNotes(),
      removeSavedItem: (...a: unknown[]) => mockRemove(...a),
      getGuidancePath: async () => ({ status: "real", data: mockPath ? { path: mockPath } : null, ...(mockOnDevice ? { meta: { verification: "pending" } } : {}) }),
      getDomainClusters: async () => ({ status: "real", data: [{ domains: [{ id: "D001", name: "Software" }] }] }),
      getReportStatus: async () => ({ status: "real", data: mockReady
        ? { ready: true, institutionName: "University of Lagos", institutionTypeLabel: "University" }
        : { ready: false, reason: "Choose a programme before printing your report." } }),
    } as Record<string, unknown>)[String(name)] ?? (async () => ({ status: "real", data: [] })),
  }),
}));

import MyWorldScreen from "./MyWorldScreen";

const settle = async () => { for (let i = 0; i < 6; i += 1) await act(async () => { await new Promise((r) => setTimeout(r, 0)); }); };
const show = async () => {
  render(<ThemeProvider><MyWorldScreen /></ThemeProvider>);
  await settle();
};
const PROMPT = /Choose a programme before printing/;
const role = { id: "D001|dev", name: "Developer", domainId: "D001" };

beforeEach(() => {
  jest.clearAllMocks();
  mockSaved = []; mockPath = null; mockType = null; mockReady = false; mockOnDevice = false;
  mockNotes.mockResolvedValue({ status: "real", data: [] });
});

it.each([[true], [false]])("lists the route chosen so far and opens it (report ready: %s)", async (ready) => {
  mockReady = ready;
  mockPath = {
    programme: { id: "p-cs", name: "Computer Science" }, university: { id: "u-1", name: "University of Lagos" },
    domains: [{ id: "D001", name: "Software" }], roles: [role],
  };
  await show();
  const route = within(screen.getByLabelText("Current route"));
  for (const line of ["Programme: Computer Science", "University: University of Lagos", "Field: Software", "Role: Developer"]) expect(route.getByText(line)).toBeTruthy();
  fireEvent.press(route.getByRole("button", { name: "Open this route" }));
  expect(mockPush).toHaveBeenCalledWith(expect.stringMatching(/explore\/role\/D001%7Cdev\?programme_id=p-cs&/));
  expect(screen.getByText("No bookmarks yet")).toBeTruthy();
});

it("offers a professional their role, without asking for a programme", async () => {
  mockType = "professional";
  mockPath = { roles: [role], resume: { status: "in_progress" } };
  await show();
  expect(screen.queryByText(PROMPT)).toBeNull();
  expect(screen.queryByRole("button", { name: "Continue" })).toBeNull();
  fireEvent.press(screen.getByRole("button", { name: "Open your role" }));
  expect(mockPush).toHaveBeenCalledWith(expect.stringContaining("/explore/role/D001%7Cdev"));
});

it.each([[true], [false]])("says where a professional's choices are kept (only on this device: %s)", async (onDevice) => {
  mockType = "professional";
  mockOnDevice = onDevice;
  mockPath = { roles: [role], resume: { status: "in_progress" } };
  await show();
  const here = screen.queryByText("These choices are only on this device. They will be sent to your account when you reconnect.");
  const saved = screen.queryByText(/Your choices are saved/);
  expect([Boolean(here), Boolean(saved)]).toEqual([onDevice, !onDevice]);
  expect(screen.queryByText(/print/i)).toBeNull();
  expect(screen.getByRole("button", { name: "Open your role" })).toBeTruthy();
});

it("says that choices are only on this device before it knows who is reading", async () => {
  mockType = undefined;
  mockOnDevice = true;
  mockPath = { roles: [role] };
  await show();
  expect(screen.getByText(/only on this device/)).toBeTruthy();
});

it("offers a professional the report when the server can print it", async () => {
  mockType = "professional";
  mockReady = true;
  mockPath = { roles: [role] };
  await show();
  expect(screen.getByText("Download editable copy")).toBeTruthy();
  expect(screen.queryByText("Open your role")).toBeNull();
  expect(screen.getByText(/Open the report when you are ready to print, save or share it/)).toBeTruthy();
  expect(screen.queryByText(/Open them to keep reading/)).toBeNull();
  expect(screen.getByRole("button", { name: "Open this route" })).toBeTruthy();
});

it("looks up a field's name when only the word for its kind was stored", async () => {
  mockType = "ss3_secondary";
  mockPath = { domains: [{ id: "D001", name: "Domain" }] };
  await show();
  expect(screen.getByText("Field: Software")).toBeTruthy();
  expect(screen.queryByText("Field: Domain")).toBeNull();
});

it("offers a professional with no choices the fields and roles", async () => {
  mockType = "professional";
  mockPath = { resume: { status: "in_progress" } };
  await show();
  fireEvent.press(screen.getByRole("button", { name: "Explore fields and roles" }));
  expect(mockPush).toHaveBeenCalledWith("/(tabs)/explore");
});

it("asks a student without a programme to choose one", async () => {
  mockType = "jamb";
  mockPath = { roles: [role] };
  await show();
  expect(screen.getByText(PROMPT)).toBeTruthy();
  expect(screen.queryByText("Open your role")).toBeNull();
  fireEvent.press(screen.getByText("Continue"));
  expect(mockPush).toHaveBeenCalledWith("/(tabs)/explore/admission");
});

it("asks nobody for a programme before it knows who is reading", async () => {
  mockType = undefined;
  mockPath = { roles: [role] };
  await show();
  expect(screen.queryByText(PROMPT)).toBeNull();
  expect(screen.queryByText("Continue")).toBeNull();
});

it("keeps the row's name and says below it that a removal did not work", async () => {
  mockSaved = [{ id: "s1", entityType: "role", entityId: "D001|dev", label: "Developer", createdAt: "2026-12-01T00:00:00Z" }];
  mockRemove.mockResolvedValue({ status: "error", data: null, meta: { notice: "Could not remove this. Try again." } });
  await show();
  await act(async () => { fireEvent.press(screen.getByRole("button", { name: "Remove Developer" })); });
  expect(screen.getByText("Saved in My World")).toBeTruthy();
  const notice = screen.getByText("Could not remove this. Try again.");
  // Not inside the horizontal row: its siblings there are the name and the remove button.
  const parent = (node: typeof notice) => { let up = node.parent; while (up && typeof up.type !== "string") up = up.parent; return up!; };
  const holder = parent(notice);
  expect(JSON.stringify(holder.props.style ?? null)).not.toContain('"row"');
  expect(within(holder).getByRole("button", { name: "Open Developer" })).toBeTruthy();
});

it("does not call an item saved once it is removed on this device", async () => {
  mockSaved = [{ id: "s1", entityType: "role", entityId: "D001|dev", label: "Developer", createdAt: "2026-12-01T00:00:00Z" }];
  mockRemove.mockResolvedValue({ status: "pending", data: null, meta: { notice: "Removed on this device." } });
  await show();
  await act(async () => { fireEvent.press(screen.getByRole("button", { name: "Remove Developer" })); });
  expect(screen.getByText("Removed on this device.")).toBeTruthy();
  expect(screen.queryByText("Saved in My World")).toBeNull();
});

it("shows the account's list once what waited on this device was sent", async () => {
  mockSaved = [{ id: "s1", entityType: "role", entityId: "D001|dev", label: "Developer", createdAt: "2026-12-01T00:00:00Z" }];
  mockRemove.mockResolvedValue({ status: "pending", data: null, meta: { notice: "Removed on this device." } });
  await show();
  await act(async () => { fireEvent.press(screen.getByRole("button", { name: "Remove Developer" })); });
  const flushed = async (sent: string[], refused: string[] = []) => { act(() => jest.requireMock("@/lib/careerCache").mockFlush(sent, refused)); await settle(); };
  await flushed([]); // Nothing was sent.
  expect(screen.getByText("Removed on this device.")).toBeTruthy();
  mockSaved = [{ ...mockSaved[0] }]; // The account did not accept it, and still has the item.
  await flushed([], ["w1"]);
  expect(screen.queryByText("Removed on this device.")).toBeNull();
  expect(screen.getByText("Saved in My World")).toBeTruthy();
  mockSaved = [];
  await flushed(["w1"]);
  expect(screen.queryByText("Developer")).toBeNull();
  expect(screen.getByText("No bookmarks yet")).toBeTruthy();
});

it("offers to load the notes again after a failed read", async () => {
  mockNotes.mockResolvedValue({ status: "error", data: null, meta: { notice: "We could not load your notes." } });
  await show();
  expect(screen.getByText("We could not load your notes.")).toBeTruthy();
  mockNotes.mockResolvedValue({ status: "real", data: [] });
  await act(async () => { fireEvent.press(screen.getByRole("button", { name: "Retry loading this content" })); });
  await settle();
  expect(screen.getByText("No notes yet")).toBeTruthy();
});
