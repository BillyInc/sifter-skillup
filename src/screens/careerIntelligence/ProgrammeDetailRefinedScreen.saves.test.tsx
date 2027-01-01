/** Choosing a programme or a university: never two programmes in one path, and nothing saved over a path that could not be read. */
import { guidanceRow } from "@/lib/testing/guidanceServer";
let mockParams: Record<string, string> = {};
let mockRow = guidanceRow();
let mockUnread = false;
/** The server refuses this admin's seat. */
let mockRefused = false;
const mockOpenProgramme = jest.fn();
let mockUserId = "u1";
jest.mock("@/components/careerIntelligence/SaveButton", () => jest.requireActual("@/components/careerIntelligence/planSaveDouble"));
jest.mock("expo-router", () => ({
  useFocusEffect: (run: () => void) => jest.requireActual("react").useEffect(run, [run]),
  useLocalSearchParams: () => mockParams,
  usePathname: () => "/explore/programme/jamb-1",
  useRouter: () => ({ push: jest.fn(), replace: jest.fn(), back: jest.fn(), canGoBack: () => false }),
}));
jest.mock("expo-secure-store", () => require("@/lib/testing/staleTabHarness").secureStoreMock);
jest.mock("@/lib/deviceId", () => ({ getOrCreateDeviceId: jest.fn().mockResolvedValue("device-1") }));
jest.mock("@/lib/config", () => ({ API_BASE: "https://example.invalid" }));
const mockStore = new Map<string, string>();
jest.mock("@react-native-async-storage/async-storage", () => ({
  __esModule: true,
  default: {
    getItem: async (k: string) => (mockStore.has(k) ? mockStore.get(k)! : null),
    setItem: async (k: string, v: string) => void mockStore.set(k, v),
    removeItem: async (k: string) => void mockStore.delete(k),
  },
}));
jest.mock("@/hooks/useAuth", () => ({ useAuth: () => ({ user: { id: mockUserId, auth_provider: "email" } }) }));
jest.mock("@/hooks/useResponsive", () => ({ useResponsive: () => ({ isMobile: true, isDesktop: false }) }));
jest.mock("@/lib/exploreNav", () => ({
  ADMIN_EXPLORE_BASE: "/(admin)/workspace-explore",
  useExploreNav: () => ({ base: "/explore", domain: jest.fn(), programme: (...a: unknown[]) => mockOpenProgramme(...a) }),
}));
let mockWidth = 390;
jest.mock("react-native/Libraries/Utilities/useWindowDimensions", () => ({ __esModule: true, default: () => ({ width: mockWidth, height: 844, scale: 1, fontScale: 1 }) }));
jest.mock("@expo/vector-icons", () => ({ Feather: () => null }));
jest.mock("@/lib/careerData", () => {
  const actual = jest.requireActual("@/lib/careerData");
  const school = { schoolId: "sch-1", officialName: "Test University", schoolName: "Test University", jambName: "Sociology", studentName: "Sociology" };
  const real = (data: unknown) => ({ status: "real", data, meta: {} });
  return {
    ...actual,
    careerData: {
      ...actual.careerData,
      getGuidancePath: async () => (mockUnread ? { status: "error", data: null, meta: { notice: "Could not read your saved path." } } : real(mockRow.read())),
      saveGuidancePath: async ({ path, ...save }: { path: Record<string, any> }) => (mockRow.save(path, save) ? real(mockRow.read()) : { status: "error", data: null, outOfDate: true }),
      getJambProgramme: jest.fn(async () => real({ jambName: "Sociology", studentName: "Sociology", requirements: null })),
      getJambProgrammeDomains: jest.fn(async () => real({ domains: [] })),
      getJambProgrammeSchools: jest.fn(async () => real([school])),
    },
  };
});
jest.mock("@/lib/provisioningData", () => {
  const actual = jest.requireActual("@/lib/provisioningData");
  return {
    ...actual,
    provisioningData: {
      ...actual.provisioningData,
      getGuidancePath: async () => { if (mockUnread) throw new Error("offline"); return mockRow.read(); },
      saveGuidancePath: async (_id: string, path: Record<string, any>, _headers: unknown, save: object) => {
        if (mockRefused) throw new (jest.requireActual("@/lib/errors").ApiError)("Your role cannot do this", 403);
        mockRow.save(path, save); return mockRow.read(); },
    },
  };
});

import React from "react";
import { act, fireEvent, render, screen } from "@testing-library/react-native";
import { ThemeProvider } from "@/theme";
import ProgrammeDetailRefinedScreen from "./ProgrammeDetailRefinedScreen";
import { cancelPendingOnboardingDraft } from "@/lib/onboardingDraft";
import { jwt, resetHarness } from "@/lib/testing/staleTabHarness";

const flush = async () => { for (let i = 0; i < 4; i += 1) await act(async () => { await new Promise((r) => setTimeout(r, 0)); }); };


const law = { id: "law", name: "Law" };
const withLaw = {
  programme: law, university: { id: "u9", name: "Old University" }, requirements: { utme: ["Literature"] }, universityRequirements: { note: "x" },
  domains: [{ id: "D001", name: "Legal" }], roles: [{ id: "r1", name: "Lawyer" }], notes: ["mine"],
  learningPlanSnapshot: { snapshotId: "law-route", stacks: [] },
};
const show = async (guidanceStudentId?: string) => {
  render(<ThemeProvider><ProgrammeDetailRefinedScreen programmeId="jamb-1" jambProgrammeId="jamb-1" userType="jamb" guidanceStudentId={guidanceStudentId} /></ThemeProvider>);
  await flush();
};
const press = async (target: Parameters<typeof fireEvent.press>[0]) => { fireEvent.press(target); await flush(); };
const select = () => screen.getByRole("checkbox", { name: /^(Save Sociology|Select Sociology programme)$/ });
/** A second programme takes the plan only when asked to. */
const replace = (studentId?: string) => studentId ? select() : screen.getByRole("button", { name: "Plan for Sociology instead" });
const CLEARED = "Cleared, because they were chosen for Law: Old University, the entry requirements, 1 field and 1 job. The route for Law is still in My World.";

const REFUSED = "Not saved. Your role cannot change this student's guidance.";

beforeEach(() => {
  mockStore.clear();
  mockParams = { user_type: "jamb" };
  mockWidth = 390;
  mockUnread = false;
  mockRefused = false;
  mockOpenProgramme.mockClear();
  mockUserId = "u1";
  mockRow = guidanceRow(withLaw);
  cancelPendingOnboardingDraft();
  resetHarness(jwt("u1"));
});

describe.each([["the learner", undefined], ["an admin guiding a student", "stu-1"]])("%s", (_name, studentId) => {
  it("a new programme does not keep the old one's university, requirements, fields and roles", async () => {
    await show(studentId);
    await press(replace(studentId));
    const { stored } = mockRow;
    expect(stored.programme.name).toBe("Sociology");
    for (const key of ["university", "requirements", "universityRequirements", "domains", "roles", "learningPlanSnapshot"]) expect(stored[key]).toBeUndefined();
    expect(stored.notes).toEqual(["mine"]);
    expect(mockRow.read().path.automaticLearningPlanSnapshots).toMatchObject([{ snapshotId: "law-route" }]);
    expect(screen.getByText(CLEARED)).toBeTruthy();
  });

  it("the same with a university of the new programme", async () => {
    mockParams = { resume: "university_offerings", user_type: "jamb" };
    await show(studentId);
    await press(screen.getByText("See this university's requirements"));
    expect(mockRow.stored.university.name).toBe("Test University");
    expect(mockRow.stored.domains).toBeUndefined();
  });

  it("saves nothing when the path cannot be read, keeps the choice, and Try again saves it", async () => {
    await show(studentId);
    mockUnread = true;
    await press(replace(studentId));
    expect(mockRow.writes).toBe(0);
    expect(select().props.accessibilityState.checked).toBe(true);
    expect(screen.getByText("Your last choice is not saved yet.")).toBeTruthy();
    mockUnread = false;
    await press(screen.getByRole("button", { name: "Try saving your choice again" }));
    expect(mockRow.stored.programme.name).toBe("Sociology");
    expect(mockRow.stored.notes).toEqual(["mine"]);
    expect(screen.queryByText("Your last choice is not saved yet.")).toBeNull();
  });
});

describe("a university that could not be saved", () => {
  const offerings = { resume: "university_offerings", user_type: "jamb" };
  const NOT_SAVED = "Your last choice is not saved yet.";
  const openUniversity = async (programmeId = "jamb-1", studentId?: string) => {
    mockParams = { resume: "university_context", user_type: "jamb" };
    render(<ThemeProvider><ProgrammeDetailRefinedScreen programmeId={programmeId} jambProgrammeId={programmeId} userType="jamb" initialSchoolId="sch-1" guidanceStudentId={studentId} /></ThemeProvider>);
    await flush();
  };
  const choose = async (studentId?: string) => {
    mockRow = guidanceRow({});
    mockParams = offerings;
    await show(studentId);
    await press(screen.getByText("See this university's requirements"));
    expect(mockOpenProgramme).toHaveBeenCalledTimes(1);
  };

  it("is said on the page that opens next, where Try again saves it", async () => {
    mockUnread = true;
    await choose();
    expect(mockRow.writes).toBe(0);
    await openUniversity();
    expect(screen.getByText(NOT_SAVED)).toBeTruthy();
    const retry = () => press(screen.getByRole("button", { name: "Try saving your choice again" }));
    await retry();
    expect(screen.getByText(NOT_SAVED)).toBeTruthy();
    mockUnread = false;
    await retry();
    expect(mockRow.stored.university.name).toBe("Test University");
    expect(screen.queryByText(NOT_SAVED)).toBeNull();
    expect(screen.getByText("Test University is saved in your guidance path.")).toBeTruthy();
    expect(mockOpenProgramme).toHaveBeenCalledTimes(1);
  });

  it("is said once, and only for that choice", async () => {
    mockUnread = true;
    await choose();
    await openUniversity("jamb-2");
    expect(screen.queryByText(NOT_SAVED)).toBeNull();
    mockUserId = "u2";
    await openUniversity();
    expect(screen.queryByText(NOT_SAVED)).toBeNull();
    mockUserId = "u1";
    await openUniversity();
    expect(screen.getByText(NOT_SAVED)).toBeTruthy();
    await openUniversity();
    expect(screen.queryByText(NOT_SAVED)).toBeNull();
  });

  it("is said only for the student it was chosen for", async () => {
    mockUnread = true;
    await choose("stu-1");
    await openUniversity("jamb-1", "stu-2");
    expect(screen.queryByText(NOT_SAVED)).toBeNull();
    await openUniversity();
    expect(screen.queryByText(NOT_SAVED)).toBeNull();
    await openUniversity("jamb-1", "stu-1");
    expect(screen.getByText(NOT_SAVED)).toBeTruthy();
  });

  it("says that a refused seat cannot save it, and offers no retry", async () => {
    mockRefused = true;
    await choose("stu-1");
    await openUniversity("jamb-1", "stu-1");
    expect(screen.getByText(REFUSED)).toBeTruthy();
    expect(screen.queryByText(NOT_SAVED)).toBeNull();
    expect(mockRow.writes).toBe(0);
  });

  it("says nothing when it was saved", async () => {
    await choose();
    await openUniversity();
    expect(screen.queryByText(NOT_SAVED)).toBeNull();
  });
});

describe("unticking a programme", () => {
  const NOT_SAVED = "Your last choice is not saved yet.";
  beforeEach(() => { mockRow = guidanceRow({}); });
  it("that is known not to be saved does not say that something is unsaved", async () => {
    await show();
    await press(select());
    await press(select());
    expect(mockRow.stored.programme).toBeUndefined();
    mockUnread = true;
    await press(select());
    expect(screen.getByText(NOT_SAVED)).toBeTruthy();
    await press(select());
    expect(select().props.accessibilityState.checked).toBe(false);
    expect(screen.queryByText(NOT_SAVED)).toBeNull();
  });

  it("that may be saved from an earlier visit offers to try again", async () => {
    mockRow = guidanceRow({ ...withLaw, programme: { id: "jamb-1", name: "Sociology" } });
    await show();
    expect(select().props.accessibilityState.checked).toBe(true);
    mockUnread = true;
    await press(select());
    expect(screen.getByText(NOT_SAVED)).toBeTruthy();
    mockUnread = false;
    await press(screen.getByRole("button", { name: "Try saving your choice again" }));
    expect(mockRow.stored.programme).toBeUndefined();
    expect(screen.queryByText(NOT_SAVED)).toBeNull();
  });

  it("that was saved says so while the account still has it", async () => {
    await show();
    await press(select());
    mockUnread = true;
    await press(select());
    expect(screen.getByText(NOT_SAVED)).toBeTruthy();
    mockUnread = false;
    await press(screen.getByRole("button", { name: "Try saving your choice again" }));
    expect(mockRow.stored.programme).toBeUndefined();
  });

  it("says that a refused seat cannot change it, and offers no retry", async () => {
    mockRefused = true;
    await show("stu-1");
    await press(select());
    expect(screen.getByText(REFUSED)).toBeTruthy();
    expect(screen.queryByText(NOT_SAVED)).toBeNull();
    expect(mockRow.writes).toBe(0);
  });
});

it("removing the programme removes what was chosen for it", async () => {
  mockRow = guidanceRow({ ...withLaw, programme: { id: "jamb-1", name: "Sociology" } });
  await show();
  if (!select().props.accessibilityState.checked) await press(select());
  await press(select());
  expect(mockRow.stored.programme).toBeUndefined();
  expect(mockRow.stored.university).toBeUndefined();
  expect(mockRow.stored.notes).toEqual(["mine"]);
});

describe("Undo", () => {
  const field = { id: "D001", name: "Legal" };
  const cleared = () => screen.queryByText(/^Cleared, because/);

  it("of a save keeps the field that was saved before the programme", async () => {
    mockRow = guidanceRow({ domains: [field] });
    await show();
    await press(select());
    expect(mockRow.stored.programme.name).toBe("Sociology");
    await press(select());
    expect([mockRow.stored.programme, mockRow.stored.domains, cleared()]).toEqual([undefined, [field], null]);
  });

  it("of a removal brings back what went with the programme", async () => {
    const plan = { ...withLaw, programme: { id: "jamb-1", name: "Sociology" }, programmes: [{ programme: { id: "jamb-1", name: "Sociology" } }] };
    mockRow = guidanceRow(plan);
    await show();
    await press(select());
    expect([mockRow.stored.domains, Boolean(cleared())]).toEqual([undefined, true]);
    await press(select());
    expect(mockRow.stored).toMatchObject(plan);
    expect(cleared()).toBeNull();
  });

  it("does not put back an old plan over one that changed meanwhile", async () => {
    mockRow = guidanceRow({ domains: [field] });
    await show();
    await press(select());
    mockRow.stored = { ...mockRow.stored, domains: [field, { id: "D002", name: "Health" }] };
    await press(select());
    expect([mockRow.stored.programme, mockRow.stored.domains]).toEqual([undefined, undefined]);
  });

  it("of a switch does not bring the other programme back", async () => {
    await show();
    await press(replace());
    await press(select());
    expect(mockRow.stored.programme).toBeUndefined();
  });
});

it.each([[390, false], [1280, true]])("at %s wide, choosing the programme opens the plan: %s", async (width, opens) => {
  mockWidth = width;
  mockRow = guidanceRow({});
  await show();
  await press(select());
  expect(screen.queryAllByTestId("guided-learning-tray").length > 0).toBe(opens);
});

it("Save keeps a plan for another programme as it is, also when that is only found out while saving", async () => {
  await show();
  await press(select());
  expect([mockRow.writes, mockRow.stored.programme.name]).toEqual([0, "Law"]);
  expect(screen.getByText("Your learning plan is for Law.")).toBeTruthy();
  screen.unmount();
  mockRow = guidanceRow({});
  await show();
  mockRow = guidanceRow(withLaw);
  await press(select());
  expect([mockRow.writes, mockRow.stored.programme.name, select().props.accessibilityState.checked]).toEqual([0, "Law", false]);
  expect(screen.getByText("Your learning plan is for Law.")).toBeTruthy();
});
