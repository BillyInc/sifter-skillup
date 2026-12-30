/**
 * @jest-environment jsdom
 *
 * "Show more" moves the focus to the first programme it added, each time.
 */
import React, { act } from "react";

jest.mock("react-native", () => {
  (globalThis as any).matchMedia = (() => ({ matches: false, addEventListener: () => undefined, removeEventListener: () => undefined, addListener: () => undefined, removeListener: () => undefined }));
  return jest.requireActual("react-native-web");
});
const mockParams = {
  mode: "subjects", exam_type: "olevel", user_type: "senior_secondary", class_name: "ss1", stream: "science",
  journey_mode: "guided_subject_discovery", olevel_subjects: "English Language,Mathematics,Biology,Chemistry,Physics",
};
const mockFound = Array.from({ length: 65 }, (_, i) => {
  const name = `Programme ${String(i + 1).padStart(3, "0")}`;
  return { id: name, jambProgrammeId: name, jambName: name, matchedSubjectCount: 5, matchedSubjects: [], matchBasis: "olevel" };
});
jest.mock("@/components/careerIntelligence/Toast", () => ({ showToast: jest.fn(), clearToast: jest.fn() }));
jest.mock("expo-router", () => ({ useFocusEffect: (run: () => void) => require("react").useEffect(run, [run]), useLocalSearchParams: () => mockParams, useRouter: () => ({ push: jest.fn(), replace: jest.fn(), back: jest.fn() }) }));
jest.mock("@/lib/careerData", () => ({ careerData: { getProgrammesBySubjects: async () => ({ status: "real", data: mockFound, meta: {} }) } }));
jest.mock("@/lib/api", () => ({ API: {} }));
jest.mock("@/lib/startingPoint", () => ({ getStartingPoint: jest.fn(), readStartingPoint: jest.fn(), saveStartingPoint: jest.fn() }));
jest.mock("@/lib/onboardingDraft", () => ({ clearOnboardingDraft: jest.fn() }));
jest.mock("@/hooks/useAuth", () => ({ useAuth: () => ({ user: null, refreshUser: jest.fn() }) }));
jest.mock("@/components/careerIntelligence", () => ({ invalidateGuidancePathCache: jest.fn() }));
jest.mock("@/components/careerIntelligence/CareerDisclaimer", () => ({ CareerDisclaimer: () => null }));
jest.mock("@/components/onboarding/LiveSubjectMultiSelect", () => ({ LiveSubjectMultiSelect: () => null, MAX_OLEVEL_SUBJECTS: 6 }));
jest.mock("@/lib/exploreNav", () => ({ useExploreNav: () => ({ programme: jest.fn() }) }));
jest.mock("@/lib/adminLearnerAudience", () => ({ adminLearnerAudienceForOrg: () => null }));
jest.mock("@/lib/provisioningData", () => ({ provisioningData: {} }));
jest.mock("@expo/vector-icons", () => ({ Feather: () => null }));

import { click, mount, q, type } from "@/components/onboarding/domTestHarness";
import { ThemeProvider } from "@/theme";
import AdmissionBrowseScreen from "./AdmissionBrowseScreen";

it("also after a search was typed and cleared, which starts the list again", async () => {
  const { container: c, unmount } = mount(<ThemeProvider><AdmissionBrowseScreen /></ThemeProvider>);
  await act(async () => { await new Promise((resolve) => setTimeout(resolve, 20)); });
  const more = () => click(q(c, '[aria-label^="Show 20 more programmes"]')!);
  const focused = () => document.activeElement?.getAttribute("aria-label");
  more();
  expect(focused()).toBe("See this programme Programme 021");
  more();
  expect(focused()).toBe("See this programme Programme 041");
  type(q(c, '[aria-label="Search these programmes"]') as HTMLInputElement, "programme");
  more();
  expect(focused()).toBe("See this programme Programme 021");
  click(q(c, '[aria-label="Clear programme search"]')!);
  expect(focused()).toBe("Search these programmes");
  more();
  expect(focused()).toBe("See this programme Programme 021");
  unmount();
});
