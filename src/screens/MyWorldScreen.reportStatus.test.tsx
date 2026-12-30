/** My World offers the report when the server would print it, not by a rule of its own. */
import React from "react";
import { act, render, screen } from "@testing-library/react-native";
import { ThemeProvider } from "@/theme";

let mockPath: unknown = null;
let mockStatus: unknown = null;
const mockGetStatus = jest.fn();

jest.mock("expo-router", () => {
  const router = { push: jest.fn(), replace: jest.fn(), back: jest.fn() };
  return { useRouter: () => router, useFocusEffect: (effect: () => void) => jest.requireActual("react").useEffect(effect, [effect]) };
});
jest.mock("@/hooks/useAuth", () => ({ useAuth: () => ({ user: { id: "u1", auth_provider: "email" } }) }));
jest.mock("@/screens/myworld/CollectionsSection", () => ({ CollectionsSection: () => null }));
jest.mock("@/lib/careerData", () => ({
  careerData: new Proxy({}, {
    get: (_target, name) => ({
      getGuidancePath: async () => mockPath,
      getReportStatus: async (id: unknown) => { mockGetStatus(id); return mockStatus; },
    } as Record<string, unknown>)[String(name)] ?? (async () => ({ status: "real", data: [] })),
  }),
}));

import MyWorldScreen from "./MyWorldScreen";

const show = async () => {
  render(<ThemeProvider><MyWorldScreen /></ThemeProvider>);
  for (let i = 0; i < 8; i += 1) await act(async () => { await new Promise((r) => setTimeout(r, 0)); });
};
const programme = { id: "soc", name: "Sociology" };
const university = { id: "u", name: "Path University" };
const real = (data: unknown, meta?: unknown) => ({ status: "real", data, meta });
const canPrint = () => screen.queryByLabelText("Print / save report") !== null;

beforeEach(() => { mockGetStatus.mockClear(); mockPath = real({ path: { programme } }); });

it("prints when the university is only on the profile", async () => {
  mockPath = real({ path: { programme, learningPlanSnapshots: [{ snapshotId: "v1", stacks: [] }] } });
  mockStatus = real({ ready: true, institutionTypeLabel: "University", institutionName: "Profile University" });
  await show();
  expect(canPrint()).toBe(true);
  expect(screen.getByText(/University: Profile University/)).toBeTruthy();
  expect(screen.queryByText(/unavailable until/)).toBeNull();
  expect(mockGetStatus).toHaveBeenLastCalledWith(null);
});

it("gives the server's reason when it would refuse", async () => {
  mockPath = real({ path: { programme, university } });
  mockStatus = real({ ready: false, reason: "Add a student name or username before printing your report." });
  await show();
  expect(canPrint()).toBe(false);
  expect(screen.getByText("Add a student name or username before printing your report.")).toBeTruthy();
});

it.each([[{ programme, university }, true], [{ programme }, false]])("uses the saved path when the server cannot be asked", async (path, expected) => {
  mockPath = real({ path });
  mockStatus = { status: "coming_soon", data: null };
  await show();
  expect(canPrint()).toBe(expected);
});

it("does not offer to print a path that is only on this device", async () => {
  mockPath = real({ path: { programme, university } }, { verification: "pending" });
  await show();
  expect(canPrint()).toBe(false);
  expect(mockGetStatus).not.toHaveBeenCalled();
  expect(screen.getByText(/only on this device/)).toBeTruthy();
});

it.each([true, false])("says the choices are only on this device, and claims no save, for a learner with a programme (in progress: %s)", async (inProgress) => {
  mockPath = real({ path: { programme, university, ...(inProgress ? { resume: { status: "in_progress" } } : {}) } }, { verification: "pending" });
  await show();
  expect(screen.getByText("Your choices are kept here so you can read or change them.")).toBeTruthy();
  expect(screen.getByText(/This path is only on this device/)).toBeTruthy();
  expect(screen.queryByText(/choices are saved|saved guidance|saved route|reconnect/i)).toBeNull();
});
