/** Subjects a student already saved are filled in, and subjects entered here are kept in the account. */
import React from "react";
import { act, fireEvent, render, screen } from "@testing-library/react-native";
import { ThemeProvider } from "@/theme";

let mockParams: Record<string, string> = {};
let mockUser: { id: string; auth_provider?: string } | null = { id: "u1" };
let mockSaved: any = null;
const mockSaveSubjects = jest.fn();
const mockProgramme = jest.fn();
const mockRouter = { push: jest.fn(), replace: jest.fn(), back: jest.fn() };
jest.mock("expo-router", () => ({ useFocusEffect: (run: () => void) => require("react").useEffect(run, [run]), useLocalSearchParams: () => mockParams, useRouter: () => mockRouter }));
jest.mock("@/lib/careerData", () => ({
  careerData: {
    getProgrammesBySubjects: jest.fn(async () => ({ status: "real", data: [], meta: {} })),
    getSubjectGrades: jest.fn(async () => ({ status: "empty", data: null })),
    searchAdmissionSchools: jest.fn(async () => ({ status: "real", data: [{ id: "uni-1", name: "Test University", institutionType: "university" }] })),
    getSchoolProgrammes: jest.fn(async () => ({ status: "real", data: [{ jambProgrammeId: "jamb-1", jambName: "Sociology", studentName: "Sociology" }] })),
  },
}));
jest.mock("@/lib/api", () => ({ API: {} }));
jest.mock("@/lib/startingPoint", () => ({ getStartingPoint: jest.fn(async () => mockSaved), readStartingPoint: jest.fn(async () => ({ profile: mockSaved, answered: true })), saveStartingPoint: jest.fn() }));
jest.mock("@/lib/onboardingDraft", () => ({
  clearOnboardingDraft: jest.fn(),
  checkedWriteHeaders: jest.fn(async () => undefined),
  SessionChangedError: class extends Error {},
  FINISH_ERROR_SESSION_CHANGED: "session changed",
}));
jest.mock("@/lib/subjectEdit", () => ({ ...jest.requireActual("@/lib/subjectEdit"), saveSubjects: (...a: unknown[]) => mockSaveSubjects(...a) }));
jest.mock("@/hooks/useAuth", () => ({ useAuth: () => ({ user: mockUser, refreshUser: jest.fn() }) }));
jest.mock("@/components/careerIntelligence", () => ({ invalidateGuidancePathCache: jest.fn() }));
jest.mock("@/components/careerIntelligence/CareerDisclaimer", () => ({ CareerDisclaimer: () => null }));
// Like the real picker, this one puts the fixed English subject into an empty UTME list by itself.
jest.mock("@/components/onboarding/LiveSubjectMultiSelect", () => ({
  LiveSubjectMultiSelect: ({ examType, value, onChange }: { examType: string; value: string[]; onChange: (next: string[]) => void }) => {
    const { Text } = jest.requireActual("react-native");
    const R = jest.requireActual("react");
    R.useEffect(() => { if (examType === "utme" && !value.includes("English Language")) onChange(["English Language", ...value]); });
    return R.createElement(Text, { testID: `picker-${examType}`, onPress: () => onChange([...value, "Geography"]) }, value.join(","));
  },
  MAX_OLEVEL_SUBJECTS: 9,
}));
jest.mock("@/lib/exploreNav", () => ({ useExploreNav: () => ({ base: "/explore", programme: (...a: unknown[]) => mockProgramme(...a) }) }));
jest.mock("@/lib/adminLearnerAudience", () => ({ adminLearnerAudienceForOrg: () => null }));
jest.mock("@/lib/provisioningData", () => ({ provisioningData: { getGuidancePath: jest.fn(async () => ({ path: {} })) } }));

import AdmissionBrowseScreen from "./AdmissionBrowseScreen";

const FIVE = ["English Language", "Mathematics", "Biology", "Chemistry", "Physics"];
const UTME = ["English Language", "Biology", "Chemistry", "Physics"];
const flush = async () => { for (let i = 0; i < 4; i += 1) await act(async () => { await new Promise((r) => setTimeout(r, 0)); }); };
const show = async () => { render(<ThemeProvider><AdmissionBrowseScreen /></ThemeProvider>); await flush(); };
const picker = (exam: string) => screen.getByTestId(`picker-${exam}`).props.children;
const press = async (label: string) => { fireEvent.press(screen.getByRole("button", { name: label })); await flush(); };

beforeEach(() => {
  mockParams = { mode: "subjects", user_type: "jamb", class_name: "ss3" };
  mockUser = { id: "u1" };
  mockSaved = { userType: "jamb", ssDoor: "unsure", stream: "science", olevelSubjects: FIVE, jambSubjects: UTME };
  mockSaveSubjects.mockReset().mockResolvedValue("saved");
  mockProgramme.mockClear();
});

describe("saved subjects", () => {
  it.each([
    ["jamb", "unsure"], ["jamb", "know_what"], ["ss3_secondary", "unsure"], ["ss3_secondary", "know_where"],
  ])("are filled in for %s who chose %s, although the picker adds English itself", async (userType, ssDoor) => {
    mockParams.user_type = userType;
    mockSaved = { ...mockSaved, userType, ssDoor, intendedJambProgrammeId: "jamb-1" };
    await show();
    expect(picker("olevel")).toBe(FIVE.join(","));
    expect(picker("utme")).toBe(UTME.join(","));
  });

  it("are filled in when the student switches to Subjects", async () => {
    mockParams.mode = "programme";
    await show();
    fireEvent.press(screen.getByText("Subjects"));
    await flush();
    expect(picker("olevel")).toBe(FIVE.join(","));
    expect(picker("utme")).toBe(UTME.join(","));
  });

  it("never replace a list from the link, and are not mixed with it", async () => {
    mockParams.subjects = "Government,Economics";
    await show();
    expect(picker("utme")).toBe("English Language,Government,Economics");
    expect(picker("olevel")).toBe("");
  });

  it("nothing saved leaves the pickers empty", async () => {
    mockSaved = { userType: "jamb", ssDoor: "unsure", olevelSubjects: [], jambSubjects: [] };
    await show();
    expect(picker("olevel")).toBe("");
    expect(picker("utme")).toBe("English Language");
  });
});

describe("a link that asks for the answer", () => {
  const { careerData } = jest.requireMock("@/lib/careerData");
  const nursing = { id: "n", jambProgrammeId: "n", jambName: "Nursing", matchBasis: "combined", matchedSubjectCount: 4, matchedSubjects: UTME, eligibilityStatus: "eligible", jambFaculty: "HEALTH SCIENCES" };
  beforeEach(() => {
    mockParams = { mode: "subjects", entry: "subject_match", user_type: "jamb", exam_type: "combined", results: "1" };
    careerData.getProgrammesBySubjects.mockClear();
  });

  it("opens on the programmes, with the subjects in one line that can be changed", async () => {
    careerData.getProgrammesBySubjects.mockResolvedValueOnce({ status: "real", data: [nursing], meta: {} });
    await show();
    expect(screen.getByText("Programmes that fit your subjects")).toBeTruthy();
    expect(screen.getByText("Nursing")).toBeTruthy();
    expect(screen.getByText("O-level grades: not checked yet")).toBeTruthy();
    expect(screen.queryByTestId("picker-utme")).toBeNull();
    expect(careerData.getProgrammesBySubjects).toHaveBeenCalledTimes(1);
    expect(mockSaveSubjects).not.toHaveBeenCalled();
    fireEvent.press(screen.getByText("Change"));
    expect(picker("utme")).toBe(UTME.join(","));
    await press("Continue");
    expect(screen.queryByTestId("picker-utme")).toBeNull();
  });

  it("asks for the grades when the student wants them checked", async () => {
    careerData.getProgrammesBySubjects.mockResolvedValueOnce({ status: "real", data: [nursing], meta: {} });
    await show();
    await press("Check my O-level grades too");
    expect(picker("olevel")).toBe(FIVE.join(","));
  });

  it("shows the subject choice when too few are saved", async () => {
    mockSaved = { ...mockSaved, olevelSubjects: FIVE.slice(0, 2) };
    await show();
    expect(picker("olevel")).toBe(FIVE.slice(0, 2).join(","));
    expect(careerData.getProgrammesBySubjects).not.toHaveBeenCalled();
  });
});

describe("Continue", () => {
  const SAVED_TEXT = "These subjects are saved to your account.";
  it("keeps the subjects on screen in the account and says so", async () => {
    await show();
    expect(mockSaveSubjects).not.toHaveBeenCalled();
    await press("Continue");
    expect(mockSaveSubjects).toHaveBeenCalledWith("u1", { olevelSubjects: FIVE, jambSubjects: UTME }, false);
    expect(screen.getByText(SAVED_TEXT)).toBeTruthy();
    // A later change is not saved yet.
    fireEvent.press(screen.getByTestId("picker-olevel"));
    await flush();
    expect(screen.queryByText(SAVED_TEXT)).toBeNull();
  });

  it("asks before it takes a saved subject away", async () => {
    mockSaveSubjects.mockResolvedValueOnce("replaces");
    await show();
    await press("Continue");
    expect(screen.getByText("These subjects are not the ones saved in your account. Your account has not changed.")).toBeTruthy();
    await press("Save these subjects to my account");
    expect(mockSaveSubjects).toHaveBeenLastCalledWith("u1", expect.anything(), true);
    expect(screen.getByText(SAVED_TEXT)).toBeTruthy();
  });

  it("says when it could not save, and tries again without replacing", async () => {
    mockSaveSubjects.mockResolvedValueOnce("failed");
    await show();
    await press("Continue");
    expect(screen.getByText(/could not save these subjects/)).toBeTruthy();
    await press("Try saving these subjects again");
    expect(mockSaveSubjects).toHaveBeenLastCalledWith("u1", expect.anything(), false);
    expect(screen.getByText(SAVED_TEXT)).toBeTruthy();
  });

  it.each([
    ["a guest", { user: { id: "g1", auth_provider: "guest" } }],
    ["nobody signed in", { user: null }],
    ["a student guided by an administrator", { params: { guidance_student_id: "stu-1" } }],
  ] as [string, { user?: any; params?: Record<string, string> }][])("saves nothing for %s", async (_who, { user, params }) => {
    if (user !== undefined) mockUser = user;
    mockParams = { ...mockParams, ...params, olevel_subjects: FIVE.join(","), subjects: UTME.join(",") };
    await show();
    await press("Continue");
    expect(mockSaveSubjects).not.toHaveBeenCalled();
  });
});

it("says what the stream and the subjects do, and promises no admission", async () => {
  mockParams.stream = "science";
  await show();
  expect(screen.getByText(/Your stream only sorts the suggestions\. Your subjects decide which programmes match\. Neither decides admission\./)).toBeTruthy();
  expect(screen.queryByText(/decide eligibility/)).toBeNull();
});

it("the university a student chose first is still chosen on the programme page", async () => {
  mockParams = { mode: "school" };
  await show();
  fireEvent.changeText(screen.getByPlaceholderText("e.g. University of Lagos, Covenant"), "test");
  expect(await screen.findByText("Test University")).toBeTruthy();
  fireEvent.press(screen.getByRole("radio", { name: "Choose Test University" }));
  await flush();
  fireEvent.press(screen.getByRole("radio", { name: "Select Sociology" }));
  await flush();
  expect(mockProgramme).toHaveBeenCalledTimes(1);
  expect(mockProgramme.mock.calls[0][2]).toMatchObject({ jambProgrammeId: "jamb-1", schoolId: "uni-1" });
});
