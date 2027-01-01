/** The programme page: staff stay in their session, the tick says what the plan has, a failed read says so, and universities are found by short name. */
import { guidanceRow } from "@/lib/testing/guidanceServer";
let mockParams: Record<string, string> = {};
let mockBase = "/explore";
let mockRow = guidanceRow();
let mockStudentRow = guidanceRow();
let mockOffline = false;
/** What a read of a plan answers, when a test decides that. */
let mockRead: (() => Promise<unknown>) | null = null;
/** A role that may look at the student's plan and not change it. */
let mockReadOnly = false;
let mockSearch: () => Promise<unknown> = async () => ({ status: "real", data: [], meta: {} });
const mockRouter = { push: jest.fn(), replace: jest.fn(), back: jest.fn(), dismissTo: jest.fn(), canGoBack: () => true };
const mockFocus = new Set<() => void>();
jest.mock("@/components/careerIntelligence/SaveButton", () => jest.requireActual("@/components/careerIntelligence/planSaveDouble"));
jest.mock("expo-router", () => ({
  useFocusEffect: (run: () => void) => jest.requireActual("react").useEffect(() => { mockFocus.add(run); run(); return () => { mockFocus.delete(run); }; }, [run]),
  useLocalSearchParams: () => mockParams,
  usePathname: () => "/explore/programme/jamb-1",
  useRouter: () => mockRouter,
}));
jest.mock("expo-secure-store", () => require("@/lib/testing/staleTabHarness").secureStoreMock);
jest.mock("@/lib/deviceId", () => ({ getOrCreateDeviceId: jest.fn().mockResolvedValue("device-1") }));
jest.mock("@/lib/config", () => ({ API_BASE: "https://example.invalid" }));
jest.mock("@react-native-async-storage/async-storage", () => ({ __esModule: true, default: { getItem: async () => null, setItem: async () => undefined, removeItem: async () => undefined } }));
jest.mock("@/hooks/useAuth", () => ({ useAuth: () => ({ user: { id: "u1", auth_provider: "email" } }) }));
jest.mock("@/lib/exploreNav", () => ({
  ADMIN_EXPLORE_BASE: "/(admin)/workspace-explore",
  useExploreNav: () => ({ base: mockBase, domain: jest.fn(), programme: jest.fn() }),
}));
jest.mock("@expo/vector-icons", () => ({ Feather: () => null }));
jest.mock("@/lib/careerData", () => {
  const actual = jest.requireActual("@/lib/careerData");
  const real = (data: unknown) => ({ status: "real", data, meta: {} });
  const school = (schoolId: string, officialName: string) => ({ schoolId, officialName, schoolName: officialName, jambName: "Sociology", studentName: "Sociology" });
  const read = (data: unknown) => async () => (mockOffline ? { status: "coming_soon", data: null, meta: { notice: "Programme requirements are unavailable." } } : real(data));
  return {
    ...actual,
    careerData: {
      ...actual.careerData,
      getGuidancePath: async () => (mockRead ? mockRead() : real(mockRow.read())),
      saveGuidancePath: async ({ path, ...save }: { path: Record<string, any> }) => { mockRow.save(path, save); return real(mockRow.read()); },
      getJambProgramme: read({ jambName: "Sociology", studentName: "Sociology", requirements: null }),
      getJambProgrammeDomains: read({ domains: [] }),
      getJambProgrammeSchools: read([school("sch-1", "University of Lagos"), school("sch-2", "University of Ibadan")]),
      searchAdmissionSchools: () => mockSearch(),
    },
  };
});
jest.mock("@/lib/provisioningData", () => ({
  provisioningData: {
    getGuidancePath: async () => mockStudentRow.read(),
    saveGuidancePath: async (_id: string, path: Record<string, any>, _headers: unknown, save: object) => { if (mockReadOnly) throw new (jest.requireActual("@/lib/errors").ApiError)("Your role in this organisation cannot do this.", 403); mockStudentRow.save(path, save); return mockStudentRow.read(); },
  },
}));

import React from "react";
import { ScrollView } from "react-native";
import { act, fireEvent, render, screen } from "@testing-library/react-native";
import { ThemeProvider } from "@/theme";
import ProgrammeDetailRefinedScreen from "./ProgrammeDetailRefinedScreen";
import { NOT_THIS_STUDENTS_PAGE, openGuidedSessions, setGuidedSession } from "@/lib/guidedSession";
import { SEAT_REFUSED } from "@/lib/guidanceSave";
import { cancelPendingOnboardingDraft } from "@/lib/onboardingDraft";
import { jwt, resetHarness } from "@/lib/testing/staleTabHarness";

const flush = async (ms = 0) => { for (let i = 0; i < 4; i += 1) await act(async () => { await new Promise((r) => setTimeout(r, i ? 0 : ms)); }); };
const show = async (props: Partial<React.ComponentProps<typeof ProgrammeDetailRefinedScreen>> = {}) => {
  render(<ThemeProvider><ProgrammeDetailRefinedScreen programmeId="jamb-1" jambProgrammeId="jamb-1" userType="jamb" {...props} /></ThemeProvider>);
  await flush();
};
const press = async (target: Parameters<typeof fireEvent.press>[0]) => { fireEvent.press(target); await flush(); };
const tick = () => screen.getByRole("checkbox", { name: /^(Save Sociology|Select Sociology programme)$/ });
const ticked = () => tick().props.accessibilityState.checked;
const chosen = { programme: { id: "jamb-1", name: "Sociology" }, programmes: [{ programme: { id: "jamb-1", name: "Sociology" } }] };

beforeEach(() => {
  mockParams = { user_type: "jamb" };
  mockBase = "/explore";
  mockOffline = false;
  mockRead = null;
  mockReadOnly = false;
  mockRow = guidanceRow({});
  mockStudentRow = guidanceRow({});
  mockSearch = async () => ({ status: "real", data: [], meta: {} });
  jest.clearAllMocks();
  cancelPendingOnboardingDraft();
  resetHarness(jwt("u1"));
});

describe("staff guiding someone", () => {
  let close: () => void;
  beforeEach(() => { mockBase = "/(admin)/workspace-explore"; close = openGuidedSessions(); });
  afterEach(() => close());
  const guide = (studentId?: string) => {
    const params = { guidance_target: studentId ? "authorised_student" : "provider_session", guidance_entry: "/(admin)/session", class_name: "SS2", ...(studentId ? { guidance_student_id: studentId } : {}) };
    mockParams = { user_type: "jamb", focus: "guidance", ...params };
    setGuidedSession({ studentId, params: { ...params, admin_type: "secondary_school" } });
  };

  it.each([["a student", "stu-1", "authorised_student"], ["a walk-in", undefined, "provider_session"]])("go back to the programme search with %s still named", async (_name, studentId, target) => {
    guide(studentId);
    await show({ guidanceStudentId: studentId });
    expect(screen.queryByText("Back to home")).toBeNull();
    await press(screen.getByText("Back to programme search"));
    expect(mockRouter.dismissTo).toHaveBeenCalledTimes(1);
    const [path, query] = String(mockRouter.dismissTo.mock.calls[0][0]).split("?");
    expect(path).toBe("/(admin)/workspace-explore/admission");
    const at = Object.fromEntries(new URLSearchParams(query));
    expect(at).toMatchObject({ mode: "programme", focus: "guidance", guidance_target: target, class_name: "SS2", admin_type: "secondary_school" });
    expect(at.guidance_student_id).toBe(studentId);
  });

  it("see and change what that student's plan has", async () => {
    mockStudentRow = guidanceRow(chosen);
    guide("stu-1");
    await show({ guidanceStudentId: "stu-1" });
    expect(ticked()).toBe(true);
    await press(tick());
    expect(mockStudentRow.stored.programme).toBeUndefined();
    expect(mockRow.writes).toBe(0);
  });

  it.each([["out of", chosen, true], ["into", {}, false]])("without the right to change it: a programme that was not taken %s the plan has its tick as before", async (_name, plan, before) => {
    mockStudentRow = guidanceRow(plan);
    mockReadOnly = true;
    guide("stu-1");
    await show({ guidanceStudentId: "stu-1" });
    expect(ticked()).toBe(before);
    await press(tick());
    expect(screen.getByText(SEAT_REFUSED)).toBeTruthy();
    expect(ticked()).toBe(before);
    expect(mockStudentRow.writes).toBe(0);
  });

  it("are told that nothing is saved, without a retry, when the address names no student", async () => {
    guide("stu-1");
    setGuidedSession({ params: { guidance_target: "authorised_student" } });
    await show();
    await press(tick());
    expect(screen.getByText("Nothing is saved in this guidance session.")).toBeTruthy();
    expect(screen.queryByText("Your last choice is not saved yet.")).toBeNull();
    expect(mockRow.writes + mockStudentRow.writes).toBe(0);
  });

  it("change nobody's plan from a page that lost the student, or in a walk-in", async () => {
    mockRow = guidanceRow(chosen);
    guide("stu-1");
    await show();
    await press(tick());
    expect(screen.getByText(NOT_THIS_STUDENTS_PAGE)).toBeTruthy();
    expect(screen.queryByText("Your last choice is not saved yet.")).toBeNull();
    screen.unmount();
    guide();
    await show();
    expect(ticked()).toBe(false);
    await press(tick());
    await press(screen.getByRole("button", { name: /^Open learning plan tray/ }));
    expect(screen.getByText("Sociology is chosen on this page. Nothing is saved in this guidance session.")).toBeTruthy();
    expect(screen.queryByText("Added to your learning plan.")).toBeNull();
    expect(mockRow.writes + mockStudentRow.writes).toBe(0);
  });
});

describe("the tick", () => {
  it("is on for a programme that is in the plan, and pressing it takes it out", async () => {
    mockRow = guidanceRow(chosen);
    await show();
    expect(ticked()).toBe(true);
    await press(tick());
    expect(ticked()).toBe(false);
    expect(mockRow.stored.programme).toBeUndefined();
    screen.unmount();
    await show();
    expect(ticked()).toBe(false);
  });

  it("stays as chosen when an answer asked for before the choice comes late", async () => {
    let answer: () => void = () => undefined;
    const before = { status: "real", data: mockRow.read(), meta: {} };
    mockRead = () => new Promise((resolve) => { const last = answer; answer = () => { last(); resolve(before); }; });
    await show();
    mockRead = null;
    await press(tick());
    expect(mockRow.stored.programme).toBeTruthy();
    answer();
    await flush();
    expect(ticked()).toBe(true);
  });

  it("is on once a university is saved, because the programme is saved with it", async () => {
    mockParams = { user_type: "jamb", resume: "university_offerings" };
    await show();
    expect(ticked()).toBe(false);
    await press(screen.getAllByText("See this university's requirements")[0]);
    expect(mockRow.stored.university).toMatchObject({ id: "sch-1" });
    expect(ticked()).toBe(true);
  });

  it("follows the plan when the page is shown again", async () => {
    await show();
    expect(ticked()).toBe(false);
    mockRow = guidanceRow(chosen);
    mockFocus.forEach((run) => run());
    await flush();
    expect(ticked()).toBe(true);
  });
});

it("a page that did not load says so, cannot be ticked, and Try again loads it", async () => {
  mockOffline = true;
  await show();
  expect(screen.getByText("We could not load this programme. Check your connection and try again.")).toBeTruthy();
  expect(screen.queryAllByRole("checkbox")).toHaveLength(0);
  mockOffline = false;
  await press(screen.getByRole("button", { name: /Try again/ }));
  expect(ticked()).toBe(false);
});

describe("the university box", () => {
  const search = async (text: string) => {
    mockParams = { user_type: "jamb", resume: "university_offerings" };
    await show();
    fireEvent.changeText(screen.getByPlaceholderText(/university name/i), text);
    await flush(320);
  };
  const found = () => screen.queryAllByText(/^University of (Lagos|Ibadan)$/).map((row) => row.props.children);

  it("finds what the app's own search finds, only among this programme's universities", async () => {
    mockSearch = async () => ({ status: "real", data: [{ id: "sch-1" }, { id: "elsewhere" }], meta: {} });
    await search("unilag");
    expect(found()).toEqual(["University of Lagos"]);
  });

  it("still finds by the name on the row", async () => {
    await search("ibadan");
    expect(found()).toEqual(["University of Ibadan"]);
  });

  it("says that a search failed, and Try again asks once more", async () => {
    mockSearch = async () => { throw new Error("offline"); };
    await search("unilag");
    expect(screen.getByText("The search did not work. Check your connection and try again.")).toBeTruthy();
    expect(screen.queryByText(/No recorded university/)).toBeNull();
    mockSearch = async () => ({ status: "real", data: [{ id: "sch-1" }], meta: {} });
    fireEvent.press(screen.getByRole("button", { name: "Try the university search again" }));
    await flush(320);
    expect(found()).toEqual(["University of Lagos"]);
  });

  it("says that the wider search failed also when some names match here", async () => {
    mockSearch = async () => { throw new Error("offline"); };
    await search("lagos");
    expect(found()).toEqual(["University of Lagos"]);
    expect(screen.getByText("The wider search did not work, so some universities may be missing below. Check your connection and try again.")).toBeTruthy();
    mockSearch = async () => ({ status: "real", data: [{ id: "sch-1" }, { id: "sch-2" }], meta: {} });
    fireEvent.press(screen.getByRole("button", { name: "Try the university search again" }));
    await flush(320);
    expect(found()).toEqual(["University of Lagos", "University of Ibadan"]);
    expect(screen.queryByText(/wider search/)).toBeNull();
  });

  it("says that there is none only once the answer is in", async () => {
    let answer: (value: unknown) => void = () => undefined;
    mockSearch = () => new Promise((resolve) => { answer = resolve; });
    await search("zzz");
    expect(screen.getByText("Searching…")).toBeTruthy();
    answer({ status: "real", data: [], meta: {} });
    await flush();
    expect(screen.getByText(/No recorded university matches/)).toBeTruthy();
  });
});

it("the universities being compared can be scrolled, so that every one can be reached", async () => {
  mockParams = { user_type: "jamb", resume: "university_offerings" };
  await show();
  for (const box of screen.getAllByRole("checkbox", { name: /comparison/ })) await press(box);
  await press(screen.getByRole("button", { name: /^Compare/ }));
  const panel = screen.UNSAFE_getAllByType(ScrollView).find((view) => view.props.accessibilityLabel === "Universities being compared");
  expect(panel!.findAll((node: { props: { children?: unknown }; type: unknown }) => node.props.children === "Select this university" && typeof node.type === "string")).toHaveLength(2);
});
