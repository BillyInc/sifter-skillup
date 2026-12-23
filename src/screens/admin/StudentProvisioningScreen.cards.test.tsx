/**
 * Claim cards and the add-students screen while JS accounts are switched off:
 * JS stages are not offered and the import says so, existing JS students keep
 * their claim card, a card that fails says why, and typed rows are discarded
 * only after asking.
 */
import React from "react";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react-native";
import { ThemeProvider } from "@/theme";
import { resetRememberedRosterFilters } from "@/lib/rosterFilters";

const mockFlags = { jsUserTypes: false };
const mockProfile = jest.fn();
const mockGetRoster = jest.fn();
const mockListDrafts = jest.fn();
const mockLocalDrafts = jest.fn();
const mockClearDrafts = jest.fn();
const mockCreateDrafts = jest.fn();
const mockGenerate = jest.fn();
const mockOpenCard = jest.fn();
const mockDownloadCard = jest.fn();
const mockShareCard = jest.fn();
const mockPickImages = jest.fn();

jest.mock("@/lib/featureFlags", () => ({ featureFlags: { get jsUserTypes() { return mockFlags.jsUserTypes; } } }));
jest.mock("expo-router", () => ({ useRouter: () => ({ push: jest.fn() }) }));
jest.mock("expo-image-picker", () => ({
  requestMediaLibraryPermissionsAsync: jest.fn().mockResolvedValue({ granted: true }),
  launchImageLibraryAsync: (...a: unknown[]) => mockPickImages(...a),
  MediaTypeOptions: { Images: "Images" },
}));
jest.mock("expo-clipboard", () => ({}));
jest.mock("@/hooks/useAuth", () => ({ useAuth: () => ({ user: { id: "admin-1" } }) }));
jest.mock("@/lib/educatorProfile", () => ({ getEducatorProfile: (...a: unknown[]) => mockProfile(...a) }));
jest.mock("@/lib/adminResume", () => ({
  getAdminProvisioningDrafts: (...a: unknown[]) => mockLocalDrafts(...a),
  saveAdminProvisioningDrafts: jest.fn(),
  saveAdminTask: jest.fn(),
}));
jest.mock("./AdminShell", () => ({ AdminShell: ({ children }: { children: React.ReactNode }) => <>{children}</> }));
jest.mock("@/components/LocalLegalNotice", () => () => null);
jest.mock("@/lib/provisioningData", () => ({
  provisioningData: {
    getRoster: (...a: unknown[]) => mockGetRoster(...a),
    listMergeCandidates: jest.fn().mockResolvedValue([]),
    listDrafts: (...a: unknown[]) => mockListDrafts(...a),
    clearDrafts: (...a: unknown[]) => mockClearDrafts(...a),
    createDrafts: (...a: unknown[]) => mockCreateDrafts(...a),
    updateDraft: jest.fn().mockResolvedValue({}),
    generate: (...a: unknown[]) => mockGenerate(...a),
    openLoginCard: (...a: unknown[]) => mockOpenCard(...a),
    downloadLoginCard: (...a: unknown[]) => mockDownloadCard(...a),
    shareLoginCard: (...a: unknown[]) => mockShareCard(...a),
  },
}));
jest.mock("@/lib/onboardingDraft", () => ({
  ...jest.requireActual("@/lib/onboardingDraft"),
  checkedWriteHeaders: jest.fn().mockResolvedValue({}),
}));

// eslint-disable-next-line import/first
import { StudentProvisioningScreen } from "./StudentProvisioningScreen";

const draft = (id: string, over: Record<string, unknown> = {}) => ({
  id, fullName: `Name ${id}`, studentClass: "SS1", stream: "science", studentType: "ss1",
  needsReview: false, guardianConsent: false, guardianName: null, status: "draft", ...over,
});
const names = () => screen.queryAllByPlaceholderText("Student name").map((input) => input.props.value);
const open = async (initialTab: "add" | "roster" = "add") => {
  render(<ThemeProvider><StudentProvisioningScreen initialTab={initialTab} /></ThemeProvider>);
  await screen.findByText(initialTab === "add" ? "Create student account" : "Student js");
  await act(async () => {});
};

beforeEach(() => {
  resetRememberedRosterFilters();
  mockFlags.jsUserTypes = false;
  mockProfile.mockReset().mockResolvedValue({ organizationType: "secondary_school", organizationId: "org-1", role: "owner" });
  mockListDrafts.mockReset().mockResolvedValue([]);
  mockLocalDrafts.mockReset().mockResolvedValue([]);
  mockClearDrafts.mockReset().mockResolvedValue(0);
  mockCreateDrafts.mockReset().mockImplementation(async ({ manualRows }) => manualRows.map((r: object, i: number) => draft(`server-${i}`, r as Record<string, unknown>)));
  mockGenerate.mockReset();
  mockPickImages.mockReset().mockResolvedValue({ canceled: true });
  for (const card of [mockOpenCard, mockDownloadCard, mockShareCard]) card.mockReset().mockResolvedValue(true);
  mockGetRoster.mockReset().mockResolvedValue({
    students: [{
      userId: "js", fullName: "Student js", provenance: "provisioned", claimState: "unclaimed", visible: true,
      hasConsent: false, guidanceComplete: false, studentClass: "JS1", studentType: "js1",
    }],
    totalAffiliated: 1, aggregateOnly: 0, sharedWithYou: 1,
  });
});

describe("JS accounts switched off", () => {
  it("explains it on the import screen and offers SS1 to SS3 only", async () => {
    await open();
    expect(screen.getByTestId("js-paused-note")).toBeTruthy();
    fireEvent.press(screen.getByText("Create student account"));
    await screen.findByPlaceholderText("Student name");
    for (const label of ["SS1", "SS2", "SS3"]) expect(screen.getByText(label)).toBeTruthy();
    for (const label of ["JS1", "JS2", "JS3"]) expect(screen.queryByText(label)).toBeNull();
  });

  it("switched on, JS stages are offered and nothing is explained", async () => {
    mockFlags.jsUserTypes = true;
    await open();
    expect(screen.queryByTestId("js-paused-note")).toBeNull();
    fireEvent.press(screen.getByText("Create student account"));
    expect(await screen.findByText("JS1")).toBeTruthy();
  });

  it("a tutorial centre is never told about JS", async () => {
    mockProfile.mockResolvedValue({ organizationType: "tutorial_centre", organizationId: "org-1", role: "owner" });
    await open();
    expect(screen.queryByText(/JS1/)).toBeNull();
  });

  it.each([
    ["stage saved with the row", { studentType: "js1", studentClass: "JS1", stream: null }],
    ["class read from the list", { studentType: null, studentClass: "JSS 1A", stream: null }],
  ])("a JS row (%s) says why it cannot be created and nothing is sent", async (_what, over) => {
    mockListDrafts.mockResolvedValue([draft("j", over)]);
    await open();
    fireEvent.press(await screen.findByText("Resume review"));
    expect(screen.getByText(new RegExp(`This row is for ${over.studentClass}`))).toBeTruthy();
    fireEvent.press(screen.getByText("Create 1 account"));
    expect(await screen.findByText(/Untick or remove those students/)).toBeTruthy();
    expect(mockGenerate).not.toHaveBeenCalled();
  });

  it("an existing JS student stays listed and its claim card opens", async () => {
    await open("roster");
    fireEvent.press(screen.getByLabelText("Claim card: Student js"));
    await waitFor(() => expect(mockOpenCard).toHaveBeenCalledWith("js", expect.any(Function)));
    await act(async () => {});
    expect(screen.queryByTestId("roster-removal-notice")).toBeNull();
  });
});

describe("a claim card that fails says so", () => {
  it("in the list: the server's reason, else a plain message", async () => {
    await open("roster");
    mockOpenCard.mockImplementationOnce(async (_id, onRefused) => { onRefused("No active claim code."); return false; });
    fireEvent.press(screen.getByLabelText("Claim card: Student js"));
    expect(await screen.findByText("No active claim code.")).toBeTruthy();
    mockOpenCard.mockRejectedValueOnce(new Error("boom"));
    fireEvent.press(screen.getByLabelText("Claim card: Student js"));
    expect(await screen.findByText("The claim card could not be opened. Check your connection and try again.")).toBeTruthy();
  });

  it.each([
    ["⎙ Print card", mockOpenCard],
    ["⇩ Download card", mockDownloadCard],
    ["↗ Share card", mockShareCard],
  ])("after creating: %s", async (label, call) => {
    mockFlags.jsUserTypes = true;
    mockGenerate.mockResolvedValue([{ userId: "u1", fullName: "Ada", claimCode: "SCHOOL-JS1-ABCDEF123456", studentClass: "JS1", studentType: "js1" }]);
    await open();
    fireEvent.press(screen.getByText("Create student account"));
    fireEvent.changeText(await screen.findByPlaceholderText("Student name"), "Ada");
    fireEvent.press(screen.getByText("JS1"));
    fireEvent.press(screen.getByText("Create 1 account"));
    await screen.findByText("SCHOOL-JS1-ABCDEF123456");
    // Guidance has no JS stage, so the new card does not lead there.
    expect(screen.queryByText("Guide student")).toBeNull();
    expect(screen.queryByText(/Guide this student before/)).toBeNull();
    call.mockResolvedValueOnce(false);
    fireEvent.press(screen.getByText(label));
    expect(await screen.findByText(/The claim card could not be opened/)).toBeTruthy();
    fireEvent.press(screen.getByText(label));
    await waitFor(() => expect(screen.queryByText(/The claim card could not be opened/)).toBeNull());
  });

  it("an SS student's new card still leads to guidance", async () => {
    mockGenerate.mockResolvedValue([{ userId: "u1", fullName: "Ada", claimCode: "SCHOOL-SS1-ABCDEF123456", studentClass: "SS1", studentType: "ss1" }]);
    mockListDrafts.mockResolvedValue([draft("s")]);
    await open();
    fireEvent.press(await screen.findByText("Resume review"));
    fireEvent.press(screen.getByText("Create 1 account"));
    expect(await screen.findByText("Guide student")).toBeTruthy();
    expect(screen.queryByText(/reissue/)).toBeNull();
  });
});

describe("unfinished rows", () => {
  const typed = draft("local-draft-1", { fullName: "Typed Name" });

  it("are kept unless the person says to discard them", async () => {
    mockLocalDrafts.mockResolvedValue([typed]);
    mockListDrafts.mockResolvedValue([draft("srv")]);
    await open();
    fireEvent.press(screen.getByText("Create student account"));
    expect(screen.getByText("Discard 2 unfinished rows?")).toBeTruthy();
    expect(mockClearDrafts).not.toHaveBeenCalled();
    fireEvent.press(screen.getByText("Keep these rows"));
    expect(names()).toEqual(["Typed Name", "Name srv"]);
    expect(mockClearDrafts).not.toHaveBeenCalled();
  });

  it("are discarded once confirmed, and a new row opens", async () => {
    mockListDrafts.mockResolvedValue([draft("srv")]);
    await open();
    fireEvent.press(screen.getByText("Create student account"));
    fireEvent.press(screen.getByText("Discard and continue"));
    await waitFor(() => expect(names()).toEqual([""]));
    expect(mockClearDrafts).toHaveBeenCalledWith(["srv"], "org-1");
  });

  it("an upload, which replaces them, asks as well", async () => {
    mockLocalDrafts.mockResolvedValue([typed]);
    await open();
    fireEvent.press(screen.getByText("Upload a class list or result"));
    fireEvent.press(screen.getByText("Choose photo or image"));
    expect(screen.getByText("Discard 1 unfinished row?")).toBeTruthy();
    expect(mockPickImages).not.toHaveBeenCalled();
    fireEvent.press(screen.getByText("Discard and continue"));
    await waitFor(() => expect(mockPickImages).toHaveBeenCalledTimes(1));
  });

  it("an empty row is replaced without asking", async () => {
    mockLocalDrafts.mockResolvedValue([draft("local-draft-1", { fullName: "", studentClass: null, studentType: null })]);
    await open();
    fireEvent.press(screen.getByText("Create student account"));
    expect(screen.queryByText(/unfinished row/)).toBeNull();
    await waitFor(() => expect(names()).toEqual([""]));
  });
});
