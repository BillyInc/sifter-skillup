/**
 * The admission browser for a graduate: a university or programme lookup with
 * no admission framing, no Subjects tab and no UTME / O-level prompts. Other
 * user types keep the existing tabs.
 */
import React from "react";
import { act, render, screen } from "@testing-library/react-native";

const mockRouter = { push: jest.fn(), replace: jest.fn(), back: jest.fn() };
let mockParams: Record<string, string> = {};
jest.mock("expo-router", () => ({ useFocusEffect: (run: () => void) => require("react").useEffect(run, [run]), useLocalSearchParams: () => mockParams, useRouter: () => mockRouter }));
jest.mock("@react-native-async-storage/async-storage", () => ({
  __esModule: true,
  default: { getItem: async () => null, setItem: async () => undefined, removeItem: async () => undefined },
}));
jest.mock("@/hooks/useAuth", () => ({ useAuth: () => ({ user: { id: "u1" } }) }));
jest.mock("@/lib/startingPoint", () => ({ getStartingPoint: jest.fn(async () => null), readStartingPoint: jest.fn(async () => ({ profile: null, answered: true })) }));
jest.mock("@/lib/careerData", () => ({
  careerData: {
    searchAdmissionSchools: jest.fn(async () => ({ status: "real", data: [], meta: {} })),
    searchJambProgrammes: jest.fn(async () => ({ status: "real", data: [], meta: {} })),
    getSchoolProgrammes: jest.fn(async () => ({ status: "real", data: [], meta: {} })),
  },
}));
jest.mock("@/lib/provisioningData", () => ({ provisioningData: {} }));
jest.mock("@/components/careerIntelligence/CareerDisclaimer", () => ({ CareerDisclaimer: () => null }));
jest.mock("@/components/careerIntelligence/GradeCheckNote", () => ({ GradeCheckNote: () => null }));
jest.mock("@/components/onboarding/LiveSubjectMultiSelect", () => ({ LiveSubjectMultiSelect: () => null, MAX_OLEVEL_SUBJECTS: 6 }));
jest.mock("@/components/onboarding/OlevelGradePicker", () => ({ OlevelGradePicker: () => null }));
jest.mock("@/hooks/useBrowseScroll", () => ({ useBrowseScroll: () => ({ ref: { current: null }, onScroll: () => {}, onContentSizeChange: () => {}, onLayout: () => {} }) }));
jest.mock("@/lib/exploreNav", () => ({ useExploreNav: () => ({ programme: jest.fn() }) }));
jest.mock("@/lib/adminLearnerAudience", () => ({ adminLearnerAudienceForOrg: () => null, learnerStageLabel: () => "" }));
jest.mock("@expo/vector-icons", () => ({ Feather: () => null }));

import AdmissionBrowseScreen from "./AdmissionBrowseScreen";
import { careerData } from "@/lib/careerData";

const flush = () => act(async () => { await new Promise((r) => setTimeout(r, 0)); });
const open = async (params: Record<string, string>) => {
  mockParams = params;
  const view = render(<AdmissionBrowseScreen />);
  await flush();
  await flush();
  return view;
};

describe("graduate in the admission browser", () => {
  it("lands in school mode for a university link, with graduate wording and no Subjects tab", async () => {
    await open({ mode: "school", school_id: "U1", user_type: "graduate" });
    expect(screen.getByText("Programmes at your university")).toBeTruthy();
    expect(screen.getByRole("header", { name: "Programmes at your university" })).toBeTruthy();
    expect(screen.getByText(/choose the programme you completed/)).toBeTruthy();
    expect(screen.getByText(/This is not an admission step/)).toBeTruthy();
    expect(screen.queryByText("Subjects")).toBeNull();
    expect(screen.queryByText(/UTME|O-level|subject plan/i)).toBeNull();
    // The linked university's own programme list is what is requested.
    expect((careerData.getSchoolProgrammes as jest.Mock).mock.calls.map((c) => c[0])).toContain("U1");
  });

  const offer = (schoolId: string, more: object) => ({ schoolId, schoolName: "Short", jambProgrammeId: "j1", jambName: "Law", ...more });
  it.each([
    ["the link's name", "Test University", [offer("U1", { officialName: "Another" })], "Test University"],
    ["the approved name in its own list", undefined, [offer("U2", { officialName: "Wrong" }), offer("U1", { officialName: "The University" })], "The University"],
    ["the stored name when there is no approved one", undefined, [offer("U1", {})], "Short"],
    ["that there is none", undefined, [], "Name not available"],
  ])("names the university of the link: %s", async (_name, school_name, data, shown) => {
    (careerData.getSchoolProgrammes as jest.Mock).mockResolvedValueOnce({ status: "real", data, meta: {} });
    await open({ mode: "school", school_id: "U1", user_type: "graduate", ...(school_name ? { school_name } : {}) });
    expect(screen.getByText(shown)).toBeTruthy();
    expect(screen.queryByText("Selected university")).toBeNull();
  });

  it("ignores mode=subjects for a graduate and shows the programme lookup", async () => {
    await open({ mode: "subjects", user_type: "graduate" });
    expect(screen.getByText("Find the programme you completed")).toBeTruthy();
    expect(screen.queryByText("Subjects")).toBeNull();
    expect(screen.queryByText(/UTME|O-level/i)).toBeNull();
  });

  it("the programme lookup for a graduate without a saved programme has no Subjects tab or subject prompts", async () => {
    await open({ mode: "programme", user_type: "graduate" });
    expect(screen.getByText("Find the programme you completed")).toBeTruthy();
    expect(screen.getByText("Find the programme you completed")).toBeTruthy();
    expect(screen.queryByText("Subjects")).toBeNull();
    expect(screen.queryByText(/UTME|O-level|subject plan|admission/i)).toBeNull();
  });

  it("keeps the existing tabs and copy for a user with no type", async () => {
    await open({ mode: "school" });
    expect(screen.getByText("Subjects")).toBeTruthy();
    expect(screen.getByText("My university")).toBeTruthy();
    expect(screen.getByText("Find a programme, university or subject plan")).toBeTruthy();
    expect(screen.queryByText("Programmes at your university")).toBeNull();
  });

  it("keeps the undergraduate wording for a student", async () => {
    await open({ mode: "school", user_type: "student", journey: "undergraduate_programmes" });
    expect(screen.getByText("Explore your university programmes")).toBeTruthy();
    expect(screen.getByText("Explore your university programmes")).toBeTruthy();
    expect(screen.queryByText("Programmes at your university")).toBeNull();
  });
});
