/**
 * JS1-JS3 are offered, created and listed for secondary-school accounts only.
 * Matrix: organisation type x (stage picker, creation payload, stale-session
 * guard, roster). The server enforces the same rule; see
 * backend/tests/test_js_stage_school_owner_only.py.
 */
import React from "react";
import { StyleSheet } from "react-native";
import { fireEvent, render, screen, waitFor } from "@testing-library/react-native";
import { ThemeProvider } from "@/theme";
import { resetRememberedRosterFilters } from "@/lib/rosterFilters";
import { FINISH_ERROR_SESSION_CHANGED, SessionChangedError } from "@/lib/onboardingDraft";

const mockProfile = jest.fn();
const mockGetRoster = jest.fn();
const mockCreateDrafts = jest.fn();
const mockUpdateDraft = jest.fn();
const mockGenerate = jest.fn();
const mockChecked = jest.fn();
const mockPush = jest.fn();

// JS stages are offered only with the JS user types flag on; off is covered in StudentProvisioningScreen.cards.test.tsx.
jest.mock("@/lib/featureFlags", () => ({ featureFlags: { jsUserTypes: true } }));
jest.mock("expo-router", () => ({ useRouter: () => ({ push: mockPush }) }));
jest.mock("expo-image-picker", () => ({}));
jest.mock("expo-clipboard", () => ({}));
jest.mock("@/hooks/useAuth", () => ({ useAuth: () => ({ user: { id: "admin-1" } }) }));
jest.mock("@/lib/educatorProfile", () => ({ getEducatorProfile: (...a: unknown[]) => mockProfile(...a) }));
jest.mock("@/lib/adminResume", () => ({
  getAdminProvisioningDrafts: jest.fn().mockResolvedValue([]),
  saveAdminProvisioningDrafts: jest.fn(),
  saveAdminTask: jest.fn(),
}));
jest.mock("./AdminShell", () => ({ AdminShell: ({ children }: { children: React.ReactNode }) => <>{children}</> }));
jest.mock("@/components/LocalLegalNotice", () => () => null);
jest.mock("@/lib/provisioningData", () => ({
  provisioningData: {
    getRoster: (...a: unknown[]) => mockGetRoster(...a),
    listMergeCandidates: jest.fn().mockResolvedValue([]),
    listDrafts: jest.fn().mockResolvedValue([]),
    clearDrafts: jest.fn().mockResolvedValue(0),
    createDrafts: (...a: unknown[]) => mockCreateDrafts(...a),
    updateDraft: (...a: unknown[]) => mockUpdateDraft(...a),
    generate: (...a: unknown[]) => mockGenerate(...a),
  },
}));
jest.mock("@/lib/onboardingDraft", () => {
  const actual = jest.requireActual("@/lib/onboardingDraft");
  return { ...actual, checkedWriteHeaders: (...a: unknown[]) => mockChecked(...a) };
});

// eslint-disable-next-line import/first
import { StudentProvisioningScreen } from "./StudentProvisioningScreen";

const JS = ["JS1", "JS2", "JS3"];

const renderScreen = (initialTab: "add" | "roster") =>
  render(
    <ThemeProvider>
      <StudentProvisioningScreen initialTab={initialTab} />
    </ThemeProvider>,
  );

const useOrg = (organizationType: string) =>
  mockProfile.mockResolvedValue({ organizationType, organizationId: "org-1", role: "owner" });

const openReviewGrid = async () => {
  renderScreen("add");
  await waitFor(() => expect(screen.getByText("Create student account")).toBeTruthy());
  fireEvent.press(screen.getByText("Create student account"));
  await waitFor(() => expect(screen.getByPlaceholderText("Student name")).toBeTruthy());
};

const rosterRow = (id: string, studentClass: string | null, studentType: string | null) => ({
  userId: id,
  fullName: `Student ${id}`,
  provenance: "provisioned",
  claimState: "unclaimed",
  visible: true,
  hasConsent: false,
  guidanceComplete: false,
  studentClass,
  studentType,
});

beforeEach(() => {
  resetRememberedRosterFilters();
  mockPush.mockReset();
  mockProfile.mockReset();
  mockGetRoster.mockReset();
  mockCreateDrafts.mockReset().mockImplementation(async ({ manualRows }) =>
    manualRows.map((r: Record<string, unknown>, i: number) => ({
      id: `server-${i}`,
      fullName: r.fullName,
      studentClass: r.studentClass,
      stream: r.stream ?? null,
      studentType: r.studentType,
      needsReview: false,
      guardianConsent: false,
      status: "draft",
    })),
  );
  mockUpdateDraft.mockReset().mockImplementation(async (_id, patch) => ({ id: "server-0", needsReview: false, guardianConsent: false, status: "draft", ...patch }));
  mockGenerate.mockReset().mockResolvedValue([
    { userId: "u1", fullName: "Ada", claimCode: "ABCD2345", studentClass: "JS2", studentType: "js2" },
  ]);
  mockChecked.mockReset().mockResolvedValue({ Authorization: "Bearer checked" });
});

describe("stage picker by organisation type", () => {
  it("secondary school: JS1-JS3 then SS1-SS3", async () => {
    useOrg("secondary_school");
    await openReviewGrid();
    for (const label of [...JS, "SS1", "SS2", "SS3"]) expect(screen.getByText(label)).toBeTruthy();
    expect(screen.queryByText("O-level")).toBeNull();
    expect(screen.queryByText("UTME (JAMB)")).toBeNull();
  });

  it.each(["tutorial_centre", "jamb_cafe"] as const)("%s: only O-level and UTME", async (org) => {
    useOrg(org);
    await openReviewGrid();
    expect(screen.getByText("O-level")).toBeTruthy();
    expect(screen.getByText("UTME (JAMB)")).toBeTruthy();
    for (const label of [...JS, "SS1", "SS2"]) expect(screen.queryByText(label)).toBeNull();
  });

  it("a secondary school seat whose role is not known is offered SS1-SS3 only", async () => {
    mockProfile.mockResolvedValue({ organizationType: "secondary_school", organizationId: "org-1" });
    await openReviewGrid();
    expect(screen.getByText("SS1")).toBeTruthy();
    for (const label of JS) expect(screen.queryByText(label)).toBeNull();
  });

  it("university: no account creation and no stage control at all", async () => {
    useOrg("university");
    renderScreen("add");
    await waitFor(() => expect(screen.getByText("Student accounts are not created here")).toBeTruthy());
    expect(screen.queryByText("Create student account")).toBeNull();
    for (const label of JS) expect(screen.queryByText(label)).toBeNull();
  });

  it("an unknown organisation type never gets a JS option, even on the school route", async () => {
    mockProfile.mockRejectedValueOnce(new Error("offline")).mockResolvedValue({ organizationType: "tutorial_centre", organizationId: "org-1", role: "owner" });
    render(<ThemeProvider><StudentProvisioningScreen /></ThemeProvider>);
    fireEvent.press(await screen.findByText("Try again"));
    expect(screen.queryByText("Create student account")).toBeNull();
    // The answer, once it comes, decides the stages.
    fireEvent.press(await screen.findByText("Create student account"));
    await screen.findByPlaceholderText("Student name");
    for (const label of [...JS, "SS1"]) expect(screen.queryByText(label)).toBeNull();
  });
});

describe("creating JS students (secondary school)", () => {
  it("sends the JS stage and class, no stream, and pins both writes to the checked session", async () => {
    useOrg("secondary_school");
    await openReviewGrid();
    fireEvent.changeText(screen.getByPlaceholderText("Student name"), "Ada");
    fireEvent.press(screen.getByText("JS2"));
    // Streams belong to the SS stages: a JS row has no stream picker to complete.
    expect(screen.queryByText("Science")).toBeNull();
    fireEvent.press(screen.getByText("Create 1 account"));
    await waitFor(() => expect(mockGenerate).toHaveBeenCalledTimes(1));
    const staged = mockCreateDrafts.mock.calls[0][0];
    expect(staged.headers).toEqual({ Authorization: "Bearer checked" });
    expect(staged.manualRows[0]).toMatchObject({ studentType: "js2", studentClass: "JS2" });
    expect(staged.manualRows[0].stream).toBeUndefined();
    const [items, orgId, headers] = mockGenerate.mock.calls[0];
    expect(items[0]).toMatchObject({ studentType: "js2" });
    expect(items[0].stream).toBeUndefined();
    expect(orgId).toBe("org-1");
    expect(headers).toEqual({ Authorization: "Bearer checked" });
  });

  it("says that rows added by hand are only on this device and when they are removed, in readable type", async () => {
    useOrg("secondary_school");
    await openReviewGrid();
    const line = screen.getByTestId("local-rows-note");
    expect(String(line.props.children)).toMatch(/only on this device.*removed if you sign out\. If your session ends while you are away, they are removed the next time Sifter opens online on this device\./);
    expect(StyleSheet.flatten(line.props.style).fontSize).toBeGreaterThanOrEqual(12);
  });

  it("still requires a stream for an SS stage", async () => {
    useOrg("secondary_school");
    await openReviewGrid();
    fireEvent.changeText(screen.getByPlaceholderText("Student name"), "Ada");
    fireEvent.press(screen.getByText("SS1"));
    fireEvent.press(screen.getByText("Create 1 account"));
    await waitFor(() => expect(screen.getByText(/Choose a stream for every selected student/)).toBeTruthy());
    expect(mockGenerate).not.toHaveBeenCalled();
  });

  it("sends nothing when the stored session now belongs to someone else", async () => {
    useOrg("secondary_school");
    mockChecked.mockRejectedValue(new SessionChangedError());
    await openReviewGrid();
    fireEvent.changeText(screen.getByPlaceholderText("Student name"), "Ada");
    fireEvent.press(screen.getByText("JS1"));
    fireEvent.press(screen.getByText("Create 1 account"));
    await waitFor(() => expect(screen.getByText(FINISH_ERROR_SESSION_CHANGED)).toBeTruthy());
    expect(mockCreateDrafts).not.toHaveBeenCalled();
    expect(mockGenerate).not.toHaveBeenCalled();
  });
});

describe("the class is asked for and kept, never assumed", () => {
  const addNamed = async (stage?: string) => {
    mockProfile.mockResolvedValue({ organizationType: "secondary_school", organizationId: "org-1", role: "owner" });
    await openReviewGrid();
    fireEvent.changeText(screen.getByPlaceholderText("Student name"), "Ada");
    if (stage) fireEvent.press(screen.getByText(stage));
    if (stage?.startsWith("SS")) fireEvent.press(screen.getByText("Science"));
    fireEvent.press(screen.getByText(/^Create 1 account/));
  };

  it("a new row has no class chosen and no stream yet, and nothing is sent without one", async () => {
    await addNamed();
    await waitFor(() => expect(screen.getByText("Choose a class for each selected student.")).toBeTruthy());
    expect(screen.getByText("Choose a class")).toBeTruthy();
    expect(screen.queryByText("Science")).toBeNull();
    expect(mockCreateDrafts).not.toHaveBeenCalled();
    expect(mockGenerate).not.toHaveBeenCalled();
  });

  it.each([["SS2", "ss2"], ["JS1", "js1"]])("%s stays %s when the server's reply has no stage", async (label, stage) => {
    mockCreateDrafts.mockImplementation(async ({ manualRows }) =>
      manualRows.map((r: Record<string, unknown>, i: number) => ({
        id: `server-${i}`, fullName: r.fullName, studentClass: r.studentClass, stream: r.stream ?? null,
        studentType: null, needsReview: false, guardianConsent: false, status: "draft",
      })),
    );
    await addNamed(label);
    await waitFor(() => expect(mockGenerate).toHaveBeenCalled());
    expect(mockCreateDrafts.mock.calls[0][0].manualRows[0].studentType).toBe(stage);
    expect(mockGenerate.mock.calls[0][0][0].studentType).toBe(stage);
    for (const call of mockUpdateDraft.mock.calls) expect(call[1].studentType).toBe(stage);
  });
});

describe("roster by organisation type", () => {
  const rows = [rosterRow("a", "JS1", "js1"), rosterRow("b", "SS2", "ss2"), rosterRow("c", null, "js3")];

  it("secondary school lists JS students under their own stage and offers no guidance for them", async () => {
    useOrg("secondary_school");
    mockGetRoster.mockResolvedValue({ students: rows, totalAffiliated: 3, aggregateOnly: 0, sharedWithYou: 3 });
    renderScreen("roster");
    await waitFor(() => expect(screen.getByText("Student a")).toBeTruthy());
    expect(screen.getByText("Student c")).toBeTruthy();
    expect(screen.getByLabelText(/^Stage: JS1,/)).toBeTruthy();
    expect(screen.getByLabelText(/^Stage: JS3,/)).toBeTruthy();
    expect(screen.queryByLabelText("Guide student: Student a")).toBeNull();
    expect(screen.queryByLabelText("Guide student: Student c")).toBeNull();
    expect(screen.getByLabelText("Guide student: Student b")).toBeTruthy();
  });

  it.each(["tutorial_centre", "jamb_cafe"] as const)("%s never shows a JS row, even if one is delivered", async (org) => {
    useOrg(org);
    mockGetRoster.mockResolvedValue({ students: rows, totalAffiliated: 3, aggregateOnly: 0, sharedWithYou: 3 });
    renderScreen("roster");
    await waitFor(() => expect(screen.getByText("Student b")).toBeTruthy());
    expect(screen.queryByText("Student a")).toBeNull();
    expect(screen.queryByText("Student c")).toBeNull();
    expect(screen.queryByLabelText(/Stage: JS/)).toBeNull();
  });
});
