/** Print / download in the Social Sciences plan prints the route on screen, saved first if it is not yet, for the right person. */
const mockSaves: any[] = [];
const mockStudentSaves: any[] = [];
let mockSaveError: Error | null = null;
let mockSaveResult: any = null;
let mockMeta: object | undefined;
const mockOpenDocument = jest.fn();
jest.mock("react-native/Libraries/Utilities/useWindowDimensions", () => ({ __esModule: true, default: () => ({ width: 1280, height: 900, scale: 1, fontScale: 1 }) }));
jest.mock("expo-router", () => ({ useLocalSearchParams: () => ({}), useRouter: () => ({ push: jest.fn(), back: jest.fn(), canGoBack: () => false, replace: jest.fn() }), usePathname: () => "/explore", useSegments: () => [] }));
jest.mock("@/theme/motion", () => ({ useReducedMotion: () => true }));
jest.mock("@/hooks/useAuth", () => ({ useAuth: () => ({ user: { id: "u1" } }) }));
jest.mock("@/lib/onboardingDraft", () => ({ ...jest.requireActual("@/lib/onboardingDraft"), checkedWriteHeaders: async () => undefined }));
jest.mock("react-native-safe-area-context", () => ({ ...jest.requireActual("react-native-safe-area-context"), useSafeAreaInsets: () => ({ top: 0, right: 0, bottom: 0, left: 0 }) }));
jest.mock("@/lib/provisioningData", () => {
  const actual = jest.requireActual("@/lib/provisioningData");
  return {
    ...actual,
    openStudentDocument: (...a: unknown[]) => mockOpenDocument(...a),
    provisioningData: {
      ...actual.provisioningData,
      getGuidancePath: async () => ({ path: mockStudentSaves.at(-1)?.path ?? {}, updatedAt: null }),
      saveGuidancePath: async (id: string, path: any) => {
        if (mockSaveError) throw mockSaveError;
        mockStudentSaves.push({ id, path });
        return { path, updatedAt: null };
      },
    },
  };
});
jest.mock("@/lib/careerData", () => {
  const actual = jest.requireActual("@/lib/careerData");
  return { ...actual, careerData: { ...actual.careerData,
    getGuidancePath: async () => ({ status: "real", data: { path: mockSaves.at(-1)?.path ?? {} }, meta: mockMeta }),
    saveGuidancePath: async (body: any) => {
      if (mockSaveError) throw mockSaveError;
      if (mockSaveResult) return mockSaveResult;
      mockSaves.push(body);
      return { status: "real", data: body };
    } } };
});
import React from "react";
import { act, fireEvent, render, screen } from "@testing-library/react-native";
import { openDetailLines } from "@/lib/testing/openDetailLines";
import { ThemeProvider } from "@/theme";
import { ApiError } from "@/lib/errors";
import { PersistentLearningPlanDockProvider } from "@/components/careerIntelligence/PersistentLearningPlanDock";
import { D078MethodAwareJourney } from "./D078MethodAwareJourney";

const PRINT = "Print / download";
const flush = async () => { for (let i = 0; i < 6; i += 1) await act(async () => { await new Promise((r) => setTimeout(r, 0)); }); };
const press = async (name: string) => { openDetailLines(); fireEvent.press(screen.getAllByRole("button", { name })[0]); await flush(); };
const open = async (guidanceStudentId?: string) => {
  render(<ThemeProvider><PersistentLearningPlanDockProvider><D078MethodAwareJourney domainKey="D078" programmeName="Sociology" guidanceContext={{ domainId: "D078", programmeId: "prog-soc", guidanceStudentId }} /></PersistentLearningPlanDockProvider></ThemeProvider>);
  await flush();
  await press("Select Interviews");
};
const savedId = (body: any) => body.path.learningPlanSnapshot.snapshotId as string;

beforeEach(() => {
  mockSaves.length = 0; mockStudentSaves.length = 0; mockSaveError = null; mockSaveResult = null; mockMeta = undefined;
  mockOpenDocument.mockReset().mockResolvedValue(true);
});

it("prints the route that is already saved without saving it again", async () => {
  await open();
  await press(PRINT);
  await press(PRINT);
  expect(mockSaves).toHaveLength(1);
  // Not a version, so asking for it by its id would not find it.
  expect(mockOpenDocument.mock.calls.map(([path]) => path)).toEqual(["/api/student/report.docx", "/api/student/report.docx"]);
});

it("saves a route that is not saved yet as the current one, then asks for that one", async () => {
  await open();
  const first = savedId(mockSaves[0]);
  mockSaveResult = { status: "error", data: null, meta: { notice: "No." } };
  await press("Add Jupyter to your learning");
  mockSaveResult = null;
  await press(PRINT);
  expect(mockSaves).toHaveLength(2);
  expect(savedId(mockSaves[1])).not.toBe(first);
  expect(mockSaves.at(-1).path.learningPlanSnapshots).toBeUndefined();
  expect(mockOpenDocument.mock.calls.map(([path]) => path)).toEqual(["/api/student/report.docx"]);
});

it("prints the student's report, not the admin's, while guiding a student", async () => {
  await open("stu/1");
  await press(PRINT);
  expect(mockSaves).toHaveLength(0);
  expect(mockOpenDocument.mock.calls.map(([path]) => path)).toEqual(["/api/provisioning/students/stu%2F1/report.docx"]);
  expect(screen.getByText("The student's Social Sciences learning-route report was downloaded.")).toBeTruthy();
});

it("takes the button away from a seat that may not change the student's guidance", async () => {
  mockSaveError = new ApiError("Your role cannot change guidance.", 403);
  await open("stu1");
  expect(screen.queryAllByRole("button", { name: PRINT })).toHaveLength(0);
  expect(screen.getByText("Not saved. Your role cannot change this student's guidance.")).toBeTruthy();
  expect(mockOpenDocument).not.toHaveBeenCalled();
});

it.each([
  ["throws", () => { mockSaveError = new ApiError("Down", 500); }],
  ["is only kept on this device", () => { mockSaveResult = { status: "pending", data: {} }; }],
  ["is refused", () => { mockSaveResult = { status: "error", data: null, meta: { notice: "No." } }; }],
])("prints nothing when the save %s", async (_name, fail) => {
  await open();
  fail();
  await press("Add Jupyter to your learning");
  await press(PRINT);
  expect(mockOpenDocument).not.toHaveBeenCalled();
});

it("prints nothing without a connection, even when this device last read the same route", async () => {
  await open();
  mockMeta = { verification: "pending" };
  mockSaveResult = { status: "pending", data: {} };
  await press(PRINT);
  expect(mockOpenDocument).not.toHaveBeenCalled();
  expect(screen.getByText("The report needs a connection. Try again when you are online.")).toBeTruthy();
});

it("gives the server's reason when it refuses the report", async () => {
  mockOpenDocument.mockImplementation(async (_path, opts) => { opts.onRefused("Add your university first."); return false; });
  await open();
  await press(PRINT);
  expect(screen.getByText("The route was saved, but it cannot be printed yet. Add your university first.")).toBeTruthy();
});
