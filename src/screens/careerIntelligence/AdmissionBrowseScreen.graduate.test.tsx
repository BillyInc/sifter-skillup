/**
 * The admission browser for a graduate: a university or programme lookup with
 * no admission framing, no Subjects tab and no UTME / O-level prompts. Other
 * user types keep the existing tabs.
 */
import React from "react";
import { act, render, screen } from "@testing-library/react-native";

const mockRouter = { push: jest.fn(), replace: jest.fn(), back: jest.fn() };
let mockParams: Record<string, string> = {};
jest.mock("expo-router", () => ({ useLocalSearchParams: () => mockParams, useRouter: () => mockRouter }));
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
    expect(screen.getByText("UNIVERSITY PROGRAMMES")).toBeTruthy();
    expect(screen.getByRole("header", { name: "Programmes at your university" })).toBeTruthy();
    expect(screen.getByText(/choose the programme you completed/)).toBeTruthy();
    expect(screen.getByText(/This is not an admission step/)).toBeTruthy();
    expect(screen.queryByText("Subjects")).toBeNull();
    expect(screen.queryByText(/UTME|O-level|subject plan|PROGRAMME DISCOVERY/i)).toBeNull();
    // The linked university's own programme list is what is requested.
    expect((careerData.getSchoolProgrammes as jest.Mock).mock.calls.map((c) => c[0])).toContain("U1");
  });

  it.each([["Test University", "Test University"], [undefined, "Selected university"]])("names the university the link was for (%s)", async (school_name, shown) => {
    await open({ mode: "school", school_id: "U1", user_type: "graduate", ...(school_name ? { school_name } : {}) });
    expect(screen.getByText(shown)).toBeTruthy();
  });

  it("ignores mode=subjects for a graduate and shows the programme lookup", async () => {
    await open({ mode: "subjects", user_type: "graduate" });
    expect(screen.getByText("PROGRAMME LOOKUP")).toBeTruthy();
    expect(screen.queryByText("Subjects")).toBeNull();
    expect(screen.queryByText(/UTME|O-level/i)).toBeNull();
  });

  it("the programme lookup for a graduate without a saved programme has no Subjects tab or subject prompts", async () => {
    await open({ mode: "programme", user_type: "graduate" });
    expect(screen.getByText("PROGRAMME LOOKUP")).toBeTruthy();
    expect(screen.getByText("Find the programme you completed")).toBeTruthy();
    expect(screen.queryByText("Subjects")).toBeNull();
    expect(screen.queryByText(/UTME|O-level|subject plan|admission/i)).toBeNull();
  });

  it("keeps the existing tabs and copy for a user with no type", async () => {
    await open({ mode: "school" });
    expect(screen.getByText("Subjects")).toBeTruthy();
    expect(screen.getByText("My university")).toBeTruthy();
    expect(screen.getByText("PROGRAMME DISCOVERY")).toBeTruthy();
    expect(screen.queryByText("UNIVERSITY PROGRAMMES")).toBeNull();
  });

  it("keeps the undergraduate wording for a student", async () => {
    await open({ mode: "school", user_type: "student", journey: "undergraduate_programmes" });
    expect(screen.getByText("MY UNIVERSITY")).toBeTruthy();
    expect(screen.getByText("Explore your university programmes")).toBeTruthy();
    expect(screen.queryByText("Programmes at your university")).toBeNull();
  });
});
