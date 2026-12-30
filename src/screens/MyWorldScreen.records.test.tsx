/**
 * My World states and prints one record at a time. The states come from generated
 * orders of claims, choices, saves, deletes and changes by an older app, with the
 * server's own answers: backend/tests/test_my_world_one_record.py writes them.
 */
import React from "react";
import { act, fireEvent, render, screen } from "@testing-library/react-native";
import { ThemeProvider } from "@/theme";
import states from "./__fixtures__/myWorldRecords.json";

type Says = [string | null, string | null, string[]];
interface State { after: string; path: Record<string, unknown>; records: Record<string, { says: Says; ready: boolean }> }
const all = states as unknown as State[];

let mockState: State;
let mockOnline = true;
const mockPush = jest.fn();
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
      getGuidancePath: async () => ({ status: "real", data: { path: mockState.path } }),
      getReportStatus: async (id: string | null) => {
        if (!mockOnline) return { status: "coming_soon", data: null };
        const { says, ready } = mockState.records[id ?? ""];
        return { status: "real", data: ready ? { ready, programmeName: says[0], institutionTypeLabel: "University", institutionName: says[1] } : { ready, reason: "Not yet." } };
      },
    } as Record<string, unknown>)[String(name)] ?? (async () => ({ status: "real", data: [] })),
  }),
}));

import MyWorldScreen from "./MyWorldScreen";

const IDS: Record<string, string> = { Law: "law", Sociology: "soc", "Computer Science": "cs" };

const settle = async (turns = 4) => { for (let i = 0; i < turns; i += 1) await act(async () => { await new Promise((r) => setTimeout(r, 0)); }); };
const press = async (target: Parameters<typeof fireEvent.press>[0]) => { fireEvent.press(target); await settle(); };

/** What the card says and prints now must be this record, and no other. */
async function expectRecord(id: string) {
  const { says: [programme, university], ready } = mockState.records[id];
  const edit = screen.queryByLabelText("Edit saved learning plan");
  if (edit) {
    await press(edit);
    const link = new URLSearchParams(String(mockPush.mock.lastCall![0]).split("?")[1]);
    expect([link.get("programme_id"), link.get("school_id")]).toEqual([IDS[programme ?? ""] ?? null, university?.replace("University ", "") ?? null]);
  }
  if (!ready) {
    // Continue goes on with the current choices, so it is not offered beside an older route.
    expect(screen.queryByText("Continue") !== null).toBe(id === expected(mockState).shown);
    expect(screen.queryByText(/route connects/)).toBeNull();
    expect(screen.queryByText("Download editable copy")).toBeNull();
    return;
  }
  expect(screen.getByText(new RegExp(`^Your saved route connects ${programme} with University: ${university}\\.`))).toBeTruthy();
  await press(screen.getByText("Download editable copy"));
  expect(mockOpenDocument.mock.lastCall![0]).toBe(`/api/student/report.docx${id ? `?snapshot_id=${id}` : ""}`);
}

const ids = (list: unknown) => ((list ?? []) as { snapshotId: string }[]).map((entry) => entry.snapshotId);

/** What is current, and every row in the order it is listed. "" is the row of the current choices. */
function expected({ path, records }: State): { shown: string; rows: string[] } {
  const current = path.learningPlanSnapshot as { snapshotId: string } | undefined;
  const kept = [...ids(path.learningPlanSnapshots), ...ids(path.automaticLearningPlanSnapshots)];
  const chosen = records[""].says;
  const same = (id: string) => JSON.stringify(records[id].says.slice(0, 2)) === JSON.stringify(chosen.slice(0, 2));
  // The current route is also a version: one row stands for both.
  const merged = current && kept.includes(current.snapshotId) && same(current.snapshotId) ? current.snapshotId : "";
  const leftBehind = current && !kept.includes(current.snapshotId) && records[current.snapshotId] ? [current.snapshotId] : [];
  // Choices without any saved route need no list to select from.
  if (!current && !kept.length) return { shown: "", rows: [] };
  return { shown: merged, rows: [...(merged || (!chosen[0] && !chosen[2].length) ? [] : [""]), ...leftBehind, ...kept] };
}

// Social Sciences routes need their own data to be drawn; the server's test covers them.
const plain = all.filter(({ path }) => !JSON.stringify(path).includes("d078SelectionsByRoute"));

it("has states with and without a claim, a version, and a route an older app left behind", () => {
  expect(plain.length).toBeGreaterThan(50);
  expect(plain.some(({ after }) => !after.includes("claim"))).toBe(true);
  expect(plain.some((state) => expected(state).shown)).toBe(true);
  expect(plain.some(({ records }) => Object.values(records).some(({ says }) => says[0] !== records[""].says[0]))).toBe(true);
});

describe.each([["online", true], ["when the server cannot be asked", false]])("states and prints each record as itself, %s", (_name, online) => {
  it.each(plain.map((state) => [state.after, state] as const))("after %s", async (_after, state) => {
    mockOnline = online;
    mockState = state;
    render(<ThemeProvider><MyWorldScreen /></ThemeProvider>);
    await settle(6);
    const { shown, rows } = expected(state);
    await expectRecord(shown);
    expect(screen.queryAllByText(/(Tap to preview and export|Selected for preview and export)$/)).toHaveLength(rows.length);
    for (const [index, id] of rows.entries()) {
      await press(screen.getAllByText(/(Tap to preview and export|Selected for preview and export)$/)[index]);
      await expectRecord(id);
      expect(screen.getAllByText(/Selected for preview and export$/)).toHaveLength(1);
    }
  });
});
