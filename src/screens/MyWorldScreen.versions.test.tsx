/** My World lists the current route, the saved versions and the routes kept automatically, and prints exactly the one chosen. */
import React from "react";
import { act, fireEvent, render, screen } from "@testing-library/react-native";
import { ThemeProvider } from "@/theme";

let mockPath: unknown = null;
let mockStatus: unknown = null;
const mockGetStatus = jest.fn();
const mockPush = jest.fn();
const mockDelete = jest.fn();
const mockOpenDocument = jest.fn(async (..._a: unknown[]) => true);
jest.mock("@/lib/provisioningData", () => ({ ...jest.requireActual("@/lib/provisioningData"), openStudentDocument: (...a: unknown[]) => mockOpenDocument(...a) }));

jest.mock("expo-router", () => {
  const router = { push: (...a: unknown[]) => mockPush(...a), replace: jest.fn(), back: jest.fn() };
  return { useRouter: () => router, useFocusEffect: (effect: () => void) => jest.requireActual("react").useEffect(effect, [effect]) };
});
jest.mock("@/hooks/useAuth", () => ({ useAuth: () => ({ user: { id: "u1", auth_provider: "email" } }) }));
jest.mock("@/screens/myworld/CollectionsSection", () => ({ CollectionsSection: () => null }));
jest.mock("@/lib/careerData", () => ({
  careerData: new Proxy({}, {
    get: (_target, name) => ({
      getGuidancePath: async () => mockPath,
      deleteGuidanceSnapshot: async (id: string) => mockDelete(id),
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
const version = (snapshotId: string, day: number) => ({ snapshotId, createdAt: `2026-12-0${day}T10:00:00Z`, stacks: [], reportPathContext: { programme } });
const path = {
  programme, university: { id: "u", name: "Test University" },
  learningPlanSnapshot: version("now", 5), learningPlanSnapshots: [version("v1", 1), version("v2", 2)], automaticLearningPlanSnapshots: [version("auto", 3)],
};
const at = (day: number) => new Date(`2026-12-0${day}T10:00:00Z`).toLocaleString();
const press = async (target: Parameters<typeof fireEvent.press>[0]) => { fireEvent.press(target); for (let i = 0; i < 4; i += 1) await act(async () => { await new Promise((r) => setTimeout(r, 0)); }); };
const download = async () => { await press(screen.getByRole("button", { name: "Download editable copy" })); return mockOpenDocument.mock.lastCall![0]; };

beforeEach(() => {
  jest.clearAllMocks();
  mockPath = { status: "real", data: { path } };
  mockStatus = { status: "real", data: { ready: true, institutionTypeLabel: "University", institutionName: "Test University" } };
});

it("starts on the current route, and prints it without a version id", async () => {
  await show();
  expect(screen.getByText("Current route")).toBeTruthy();
  expect(screen.getByText("Kept automatically")).toBeTruthy();
  expect(screen.getByText(/Some may have come from a school that gave you a card/)).toBeTruthy();
  expect(screen.getByRole("button", { selected: true, name: new RegExp(at(5)) })).toBeTruthy();
  expect(mockGetStatus).toHaveBeenLastCalledWith(null);
  expect(await download()).toBe("/api/student/report.docx");
  await press(screen.getByLabelText("Edit saved learning plan"));
  expect(mockPush.mock.lastCall![0]).toContain("snapshot_id=now");
});

it.each([["a saved version", 1, "v1"], ["a route kept automatically", 3, "auto"]])("prints and reopens %s by its id", async (_name, day, id) => {
  await show();
  await press(screen.getByText(at(day)));
  expect(mockGetStatus).toHaveBeenLastCalledWith(id);
  expect(await download()).toBe(`/api/student/report.docx?snapshot_id=${id}`);
  await press(screen.getByLabelText("Edit saved learning plan"));
  expect(mockPush.mock.lastCall![0]).toContain(`snapshot_id=${id}`);
});

it("marks a version that is also the current route instead of listing it twice", async () => {
  mockPath = { status: "real", data: { path: { ...path, learningPlanSnapshot: path.learningPlanSnapshots[1] } } };
  await show();
  expect(screen.queryByText("Current route")).toBeNull();
  expect(screen.getAllByText(at(2))).toHaveLength(1);
  expect(screen.getByText("Current route · Selected for preview and export")).toBeTruthy();
  expect(await download()).toBe("/api/student/report.docx?snapshot_id=v2");
});

const changedElsewhere = (extra: object) => { mockPath = { status: "real", data: { path: { ...path, learningPlanSnapshot: version("theirs", 6), ...extra } } }; };

it("still prints the route on screen when another device replaced it meanwhile", async () => {
  await show();
  changedElsewhere({ automaticLearningPlanSnapshots: [version("auto", 3), version("now", 5)] });
  expect(await download()).toBe("/api/student/report.docx?snapshot_id=now");
});

it("prints nothing when that route is gone: it shows the new one and says so", async () => {
  await show();
  changedElsewhere({});
  await press(screen.getByLabelText("Print / save report"));
  expect(mockOpenDocument).not.toHaveBeenCalled();
  expect(screen.getByText(/was changed somewhere else/)).toBeTruthy();
  expect(screen.getByRole("button", { selected: true, name: new RegExp(at(6)) })).toBeTruthy();
});

it.each([{ status: "error", data: null }, { status: "real", data: { path }, meta: { verification: "pending" } }])("prints nothing when the current route cannot be checked", async (answer) => {
  await show();
  mockPath = answer;
  await press(screen.getByText("Download editable copy"));
  expect(mockOpenDocument).not.toHaveBeenCalled();
  expect(screen.getByText(/could not be checked/)).toBeTruthy();
});

it("deletes one kept automatically, and goes back to the current route", async () => {
  mockDelete.mockResolvedValue({ status: "real", data: { path: { ...path, automaticLearningPlanSnapshots: undefined } } });
  await show();
  await press(screen.getByText(at(3)));
  await press(screen.getByLabelText(`Delete saved version ${at(3)}`));
  await press(screen.getByText("Delete version"));
  expect(mockDelete).toHaveBeenCalledWith("auto");
  expect(screen.queryByText("Kept automatically")).toBeNull();
  expect(await download()).toBe("/api/student/report.docx");
});

describe("after a change of programme", () => {
  const computing = { programme: { id: "cs", name: "Computer Science" }, domains: [{ id: "D001", name: "Software" }], learningPlanSnapshot: undefined };
  const show2 = async (extra: object) => { mockPath = { status: "real", data: { path: { ...path, ...computing, ...extra } } }; await show(); };
  const current = () => screen.getByRole("button", { name: /^Computer Science · Software/ });

  it.each([["saved versions", {}], ["only a route kept automatically", { learningPlanSnapshots: undefined }]])("shows the new programme's choices as the current route, beside %s", async (_name, extra) => {
    await show2(extra);
    expect(screen.getByText("Current route")).toBeTruthy();
    expect(current().props.accessibilityState).toEqual({ selected: true });
    expect(screen.getByText("No learning plan for this route yet")).toBeTruthy();
    expect(mockGetStatus).toHaveBeenLastCalledWith(null);
    expect(await download()).toBe("/api/student/report.docx");
    await press(screen.getByText("Open this route to keep editing"));
    expect(mockPush.mock.lastCall![0]).toMatch(/programme_id=cs/);
    expect(mockPush.mock.lastCall![0]).not.toContain("snapshot_id");
  });

  it("lists the older routes with their programme, and comes back from one to the current route", async () => {
    await show2({});
    expect(screen.getAllByText("Sociology · Tap to preview and export")).toHaveLength(3);
    await press(screen.getByText(at(2)));
    expect(current().props.accessibilityState).toEqual({ selected: false });
    expect(screen.getByText("Open this version as an editable copy")).toBeTruthy();
    expect(await download()).toBe("/api/student/report.docx?snapshot_id=v2");
    await press(current());
    expect(await download()).toBe("/api/student/report.docx");
  });

  it("states the current choices, not the last version, also when both are of one programme", async () => {
    await show2({ programme, university: { id: "u2", name: "Chosen University" }, domains: undefined });
    expect(screen.getByText("Current route")).toBeTruthy();
    expect(screen.getByRole("button", { name: /^Sociology/ }).props.accessibilityState).toEqual({ selected: true });
    expect(await download()).toBe("/api/student/report.docx");
    await press(screen.getByLabelText("Edit saved learning plan"));
    expect(mockPush.mock.lastCall![0]).toContain("school_id=u2");
    // The version did not record a university, so none is passed on with it.
    await press(screen.getByText(at(2)));
    await press(screen.getByLabelText("Edit saved learning plan"));
    expect(mockPush.mock.lastCall![0]).not.toContain("school_id");
  });

  it("does not take the same programme under another id for another programme", async () => {
    await show2({ programme: { id: "soc-university", jambProgrammeId: "soc-jamb", name: "Sociology" } });
    expect(screen.queryByText(/Sociology · Tap/)).toBeNull();
  });

  it("asks for a selection when nothing is chosen now", async () => {
    await show2({ programme: undefined, university: undefined, domains: undefined });
    expect(screen.getByText("No current route. Select a saved one below.")).toBeTruthy();
    expect(screen.queryByLabelText("Edit saved learning plan")).toBeNull();
    expect(screen.queryByText(/Selected for preview/)).toBeNull();
    await press(screen.getByText(at(2)));
    expect(await download()).toBe("/api/student/report.docx?snapshot_id=v2");
  });

  it("prints nothing when other choices were made elsewhere meanwhile", async () => {
    await show2({});
    mockPath = { status: "real", data: { path: { ...path, ...computing, university: { id: "u3", name: "Elsewhere University" } } } };
    await press(screen.getByText("Download editable copy"));
    expect(mockOpenDocument).not.toHaveBeenCalled();
    expect(screen.getByText(/was changed somewhere else/)).toBeTruthy();
  });
});

it("never words a record with the answer about another one", async () => {
  let answer: (value: unknown) => void = () => {};
  await show();
  expect(screen.getByText(/connects .* with University: Test University/)).toBeTruthy();
  mockStatus = new Promise((resolve) => { answer = resolve; });
  await press(screen.getByText(at(1)));
  // Still being checked: the buttons stay, and print this version.
  expect(screen.queryByText(/Test University/)).toBeNull();
  expect(screen.getByText("Your saved route for Sociology. Checking whether it can be printed.")).toBeTruthy();
  expect(await download()).toBe("/api/student/report.docx?snapshot_id=v1");
  await act(async () => { answer({ status: "real", data: { ready: true, programmeName: "Sociology", institutionTypeLabel: "University", institutionName: "Its Own University" } }); });
  expect(screen.getByText(/connects Sociology with University: Its Own University/)).toBeTruthy();
});

it("keeps a version apart from the current choices when the university changed around it", async () => {
  const saved = { ...version("v2", 2), reportPathContext: { programme, university: { id: "old", name: "Old University" } } };
  mockPath = { status: "real", data: { path: { ...path, learningPlanSnapshot: saved, learningPlanSnapshots: [saved] } } };
  await show();
  expect(screen.getByText("Current route")).toBeTruthy();
  expect(await download()).toBe("/api/student/report.docx");
  await press(screen.getAllByText(at(2))[1]);
  expect(await download()).toBe("/api/student/report.docx?snapshot_id=v2");
  await press(screen.getByLabelText("Edit saved learning plan"));
  expect(mockPush.mock.lastCall![0]).toContain("school_id=old");
});

it("reads the current route from itself when the path names no programme", async () => {
  mockPath = { status: "real", data: { path: { learningPlanSnapshot: path.learningPlanSnapshots[1], learningPlanSnapshots: path.learningPlanSnapshots } } };
  mockStatus = { status: "coming_soon", data: null };
  await show();
  await press(screen.getByLabelText("Edit saved learning plan"));
  expect(mockPush.mock.lastCall![0]).toContain("programme_id=soc");
});

it("says that a selected version, not the current choices, cannot be printed", async () => {
  await show();
  mockStatus = { status: "real", data: { ready: false, reason: "Not yet." } };
  await press(screen.getByText(at(1)));
  expect(screen.getByText("This saved route is not complete enough to create a report.")).toBeTruthy();
  expect(screen.queryByText("Continue")).toBeNull();
});
