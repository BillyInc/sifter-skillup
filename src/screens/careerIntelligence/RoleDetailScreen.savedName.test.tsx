/** Role page: Save carries the real role name, and a line with nothing to say is left out. */
import React from "react";
import { fireEvent, render, screen, waitFor } from "@testing-library/react-native";
import { ThemeProvider } from "@/theme";

const mockSaveProps = jest.fn();
let mockRole: Record<string, unknown> = {};
let mockParams: Record<string, string> = {};
const mockRoleRoute = jest.fn();
const mockPush = jest.fn();
let mockHasHistory = false;
let mockUser: unknown = null;
jest.mock("expo-router", () => {
  const router = { push: (...a: unknown[]) => mockPush(...a), replace: jest.fn(), back: jest.fn(), canGoBack: () => mockHasHistory };
  return { useRouter: () => router, useLocalSearchParams: () => mockParams, usePathname: () => "/explore/role", useFocusEffect: jest.fn() };
});
jest.mock("@/hooks/useAuth", () => ({ useAuth: () => ({ user: mockUser }) }));
jest.mock("@/lib/careerData", () => ({
  careerData: new Proxy({}, { get: (_t, name) => async () => (name === "getRoleV2ForStudent" ? { status: "real", data: mockRole } : { status: "empty", data: null }) }),
}));
jest.mock("@/components/careerIntelligence/SaveButton", () => ({ SaveButton: (props: unknown) => { mockSaveProps(props); return null; } }));

jest.mock("@/screens/careerIntelligence/D078MethodAwareJourney", () => ({
  D078RoleRoute: (props: unknown) => { mockRoleRoute(props); return null; },
  parseD078Selection: () => ({}), parseD078RouteStacks: () => undefined, resolveD078AreaId: (id: string) => id,
}));

import RoleDetailScreen from "./RoleDetailScreen";

beforeEach(() => { mockParams = { id: "D001|securities trader" }; mockUser = { id: "u1", auth_provider: "email" }; });

const role = (workProfile: unknown) => ({
  key: "D001|securities trader", name: "securities trader", tier: "entry", description: "Buys and sells securities.",
  appearsIn: [{ domainId: "D001", domainName: "Finance", roleKey: "D001|securities trader" }],
  essentialSkills: [], optionalSkills: [], tools: [], certifications: [], resources: [], contextItems: [], workProfile,
});
const show = async () => {
  render(<ThemeProvider><RoleDetailScreen /></ThemeProvider>);
  await waitFor(() => expect(screen.getAllByText("Securities Trader").length).toBeGreaterThan(0));
};

it("saves under the real name and says nothing about work that is not recorded", async () => {
  mockRole = role(null);
  await show();
  expect(mockSaveProps).toHaveBeenLastCalledWith(expect.objectContaining({ entityType: "role", label: "Securities Trader" }));
  expect(screen.queryByRole("button", { name: "More about this job" })).toBeNull();
  expect(screen.queryByText("What people do")).toBeNull();
});

it("shows three of the recorded activities, says where they come from, and opens the rest", async () => {
  mockRole = role({
    sourceRecordStatus: "source_backed", onetOccupationCodes: ["1"], activities: ["One.", "Two.", "Three.", "Four."], workActivities: [], jobZones: [], workContext: [],
    educationSignals: [{ label: "A Diploma", share: 20 }, { label: "Bachelor's Degree", share: 60 }], relatedOccupations: [], wefSignals: [], sourceLinks: [], limitations: [],
  });
  await show();
  expect(screen.getByText("• Three.")).toBeTruthy();
  expect(screen.queryByText("• Four.")).toBeNull();
  expect(screen.getByText("From United States job records. The work can differ in Nigeria.")).toBeTruthy();
  expect(screen.getByText(/people in this job most often have: Bachelor's Degree\. Nigeria may ask/)).toBeTruthy();
  fireEvent.press(screen.getByRole("button", { name: "See all 4" }));
  expect(screen.getByText("• Four.")).toBeTruthy();
});

it("keeps general activities that are not in the recorded list", async () => {
  mockRole = role({
    sourceRecordStatus: "source_backed", activities: ["One."], workActivities: [{ name: "One." }, { name: "Getting Information" }], jobZones: [], workContext: [],
    educationSignals: [], relatedOccupations: [], wefSignals: [], sourceLinks: [], limitations: [],
  });
  await show();
  fireEvent.press(screen.getByRole("button", { name: "More about this job" }));
  expect(screen.getByText("General activities in this job: Getting Information.")).toBeTruthy();
});

it("gives the Social Sciences role page the programme's name, so its saves carry it", async () => {
  mockParams = { id: "D078|sociologist", area_id: "D078:sociology-social-anthropology", programme_id: "prog-soc" };
  mockRole = { ...role(null), key: "D078|sociologist", name: "sociologist", appearsIn: [{ domainId: "D078", domainName: "Social Sciences", roleKey: "D078|sociologist" }], programmeConnection: { programmeId: "prog-soc", programmeName: "Sociology" } };
  render(<ThemeProvider><RoleDetailScreen /></ThemeProvider>);
  await waitFor(() => expect(mockRoleRoute).toHaveBeenLastCalledWith(expect.objectContaining({ programmeName: "Sociology" })));
});

it("links to its field and has a learning line only when it lists something", async () => {
  mockRole = role(null);
  await show();
  fireEvent.press(screen.getByRole("button", { name: "Other jobs in Finance" }));
  expect(mockPush).toHaveBeenLastCalledWith(expect.stringMatching(/explore\/domain\/D001/));
  for (const heading of ["How this path builds", "Job learning sequence for relevant work", "Options for particular tasks in this job"]) expect(screen.queryByText(heading)).toBeNull();
  expect(screen.queryByText("What you may need to add")).toBeNull();
  expect(screen.queryByText(/No reviewed/)).toBeNull();
});

it.each([
  [true, {}, "Back"], [false, {}, "Back to field"], [false, { area_id: "a1" }, "Back to specialisation"],
])("names where Back goes (history %s, %j)", async (history, params, label) => {
  mockHasHistory = history;
  mockParams = { id: "D001|securities trader", ...params } as Record<string, string>;
  mockRole = role(null);
  await show();
  expect(screen.getByText(label)).toBeTruthy();
  mockHasHistory = false;
});

it.each(["a learner", "a guest"])("ends a description that was cut in mid-sentence at its last full sentence, for %s", async (who) => {
  if (who === "a guest") mockUser = null;
  const full = "Buys and sells securities for clients. Follows the markets through the day, keeps a record of every order and tells clients about the risks of what they want to buy, so that they can decide with the right facts in front of them.";
  mockRole = { ...role(null), description: `${full} Traders also prepare reports, talk with analysts and look after the ac` };
  await show();
  expect(screen.getByText(full)).toBeTruthy();
  expect(screen.queryByText(/look after the ac/)).toBeNull();
});
