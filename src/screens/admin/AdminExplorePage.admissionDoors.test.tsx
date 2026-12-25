/** The two admission doors of the Knowledge library open a page that shows something, for every organisation. */
import React from "react";
import { fireEvent, render, screen } from "@testing-library/react-native";
import { ThemeProvider } from "@/theme";
import { UNCONFIRMED_AUDIENCE, adminLearnerAudienceForOrg } from "@/lib/adminLearnerAudience";
import type { EducatorProfile, OrganizationType } from "@/types/institution";

let mockParams: Record<string, string> = {};
const mockRouter = { push: jest.fn(), replace: jest.fn(), back: jest.fn() };
jest.mock("expo-router", () => ({ useLocalSearchParams: () => mockParams, useRouter: () => mockRouter, useFocusEffect: () => undefined }));
jest.mock("@react-native-async-storage/async-storage", () => ({ __esModule: true, default: { getItem: async () => null, setItem: async () => undefined, removeItem: async () => undefined } }));
jest.mock("@/hooks/useAuth", () => ({ useAuth: () => ({ user: null, refreshUser: jest.fn() }) }));
jest.mock("@/lib/api", () => ({ request: jest.fn(() => new Promise(() => undefined)), API: { getToken: async () => null } }));
jest.mock("@/components/careerIntelligence/SkillDiscoveryPanel", () => ({ SkillDiscoveryPanel: () => null }));

/* eslint-disable import/first */
import { openGuidedSessions, setGuidedSession } from "@/lib/guidedSession";
import AdminExplorePage from "./AdminExplorePage";
import AdmissionBrowseScreen from "@/screens/careerIntelligence/AdmissionBrowseScreen";
/* eslint-enable import/first */

const stageCount = (type: OrganizationType | null) =>
  (type ? adminLearnerAudienceForOrg(type)! : UNCONFIRMED_AUDIENCE).learnerTypes.length;

describe.each<[OrganizationType | null]>([["secondary_school"], ["tutorial_centre"], ["jamb_cafe"], ["university"], [null]])("organisation type %s", (type) => {
  it.each([["JAMB programmes", "programme", "Programme name"], ["Universities", "school", "Your university"]])("%s opens", (door, mode, field) => {
    mockRouter.push.mockClear();
    const profile = type ? ({ organizationType: type } as EducatorProfile) : null;
    const library = render(<ThemeProvider><AdminExplorePage profile={profile} /></ThemeProvider>);
    // The first match is the search filter of the same name; the door comes after it.
    fireEvent.press(screen.getAllByRole("button", { name: new RegExp(`^${door}`) }).at(-1)!);
    const [path, query] = String(mockRouter.push.mock.calls[0][0]).split("?");
    expect(path).toBe("/(admin)/workspace-explore/admission");
    library.unmount();

    mockParams = Object.fromEntries(new URLSearchParams(query));
    expect(mockParams.mode).toBe(mode);
    render(<ThemeProvider><AdmissionBrowseScreen /></ThemeProvider>);
    expect(screen.queryByText("Organisation context unavailable")).toBeNull();
    expect(screen.getByText("Who are you guiding?")).toBeTruthy();
    const stages = screen.getAllByText(/^(SS[123]|JAMB|O-level|UTME \(JAMB\)|Undergraduate)$/);
    expect(stages).toHaveLength(stageCount(type));
    expect(screen.queryByText(/JS ?[123]/)).toBeNull();
    fireEvent.press(stages[0]);
    const stream = screen.queryByText("Science");
    if (stream) fireEvent.press(stream);
    expect(screen.getByText(field)).toBeTruthy();
  });
});

it("a door opened while a student is being guided stays with that student", () => {
  const close = openGuidedSessions();
  setGuidedSession({ studentId: "stu-1", params: { guidance_student_id: "stu-1", guidance_target: "authorised_student" } });
  mockRouter.push.mockClear();
  render(<ThemeProvider><AdminExplorePage profile={{ organizationType: "secondary_school" } as EducatorProfile} /></ThemeProvider>);
  fireEvent.press(screen.getAllByText("JAMB programmes").at(-1)!);
  const query = Object.fromEntries(new URLSearchParams(String(mockRouter.push.mock.calls[0][0]).split("?")[1]));
  expect(query).toMatchObject({ mode: "programme", guidance_student_id: "stu-1", guidance_target: "authorised_student", focus: "guidance" });
  close();
});
