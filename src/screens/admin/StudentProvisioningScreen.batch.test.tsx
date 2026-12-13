/**
 * Student batch workspace (roster tab) in the real screen: multi-select, the one
 * supported bulk action (batch removal), its confirmation with counts, the
 * stale-session guard, double-submit, partial/failed outcomes, and that nothing
 * outside the rows in view can be acted on.
 */
import React from "react";
import { Platform } from "react-native";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react-native";
import { ThemeProvider } from "@/theme";
import { resetRememberedRosterFilters } from "@/lib/rosterFilters";
import { ApiError } from "@/lib/errors";
import { FINISH_ERROR_SESSION_CHANGED, SessionChangedError } from "@/lib/onboardingDraft";

const mockGetRoster = jest.fn();
const mockDeleteStudents = jest.fn();
const mockChecked = jest.fn();

jest.mock("expo-router", () => ({ useRouter: () => ({ push: jest.fn() }) }));
jest.mock("expo-image-picker", () => ({}));
jest.mock("expo-clipboard", () => ({}));
jest.mock("@/hooks/useAuth", () => ({ useAuth: () => ({ user: { id: "admin-1" } }) }));
jest.mock("@/lib/educatorProfile", () => ({
  getEducatorProfile: jest.fn().mockResolvedValue({ organizationType: "secondary_school", organizationId: "org-1" }),
}));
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
    deleteStudents: (...a: unknown[]) => mockDeleteStudents(...a),
  },
}));
jest.mock("@/lib/onboardingDraft", () => {
  const actual = jest.requireActual("@/lib/onboardingDraft");
  return { ...actual, checkedWriteHeaders: (...a: unknown[]) => mockChecked(...a) };
});

// eslint-disable-next-line import/first
import { StudentProvisioningScreen } from "./StudentProvisioningScreen";

const student = (id: string, over: Record<string, unknown> = {}) => ({
  userId: id,
  fullName: `Student ${id}`,
  provenance: "provisioned",
  claimState: "unclaimed",
  visible: true,
  hasConsent: false,
  studentClass: "SS3",
  guidanceComplete: false,
  ...over,
});

// a, b removable (SS3); c claimed (SS3); d guided (SS2); e self-signed-up shared (SS2)
const students = [
  student("a"),
  student("b"),
  student("c", { claimState: "claimed" }),
  student("d", { studentClass: "SS2", guidanceComplete: true }),
  student("e", { provenance: "self", claimState: null, hasConsent: true, studentClass: "SS2" }),
];
const roster = { students, totalAffiliated: 5, aggregateOnly: 0, sharedWithYou: 5 };

const renderScreen = () =>
  render(
    <ThemeProvider>
      <StudentProvisioningScreen initialTab="roster" />
    </ThemeProvider>,
  );

const pick = (id: string) => fireEvent.press(screen.getByLabelText(`Select Student ${id}`));
const txt = (node: { props: { children?: unknown } }) => [node.props.children].flat(5).join("");
const countText = () => txt(screen.getByTestId("roster-selected-count"));

beforeEach(() => {
  resetRememberedRosterFilters();
  mockGetRoster.mockReset().mockResolvedValue(roster);
  mockDeleteStudents.mockReset().mockResolvedValue(2);
  mockChecked.mockReset().mockResolvedValue({ Authorization: "Bearer checked" });
});

const loaded = async () => {
  renderScreen();
  await waitFor(() => expect(screen.getByText("Student a")).toBeTruthy());
};

describe("batch workspace: selection", () => {
  it("shows real counts for the rows in view and a definition", async () => {
    await loaded();
    expect(screen.getByLabelText("Shown: 5")).toBeTruthy();
    expect(screen.getByLabelText("Not claimed yet: 3")).toBeTruthy();
    expect(screen.getByLabelText("Claimed: 2")).toBeTruthy();
    expect(screen.getByLabelText("Guidance saved: 1")).toBeTruthy();
    expect(screen.getByLabelText("What “Students in this view” means")).toBeTruthy();
  });

  it("selects, counts, selects all in view, and clears", async () => {
    await loaded();
    expect(countText()).toBe("No students selected");
    pick("a");
    expect(countText()).toBe("1 of 5 students selected");
    expect(screen.getByTestId("roster-select-all").props.accessibilityState.checked).toBe("mixed");
    fireEvent.press(screen.getByTestId("roster-select-all"));
    expect(countText()).toBe("5 of 5 students selected");
    expect(screen.getByTestId("roster-select-all").props.accessibilityState.checked).toBe(true);
    fireEvent.press(screen.getByLabelText("Clear selection"));
    expect(countText()).toBe("No students selected");
    expect(screen.queryByTestId("roster-bulk-remove")).toBeNull();
  });

  it("a filter change drops hidden rows from the selection, so they can never be acted on", async () => {
    await loaded();
    fireEvent.press(screen.getByTestId("roster-select-all"));
    fireEvent.press(screen.getByLabelText("Stage: SS2, 2 students"));
    expect(countText()).toBe("2 of 2 students selected");
    fireEvent.press(screen.getByLabelText("Stage: SS3, 3 students"));
    // SS2 rows are hidden again; only the SS3 rows that were never re-selected remain unselected
    expect(countText()).toBe("No students selected");
  });

  it("group checkbox selects only its stage", async () => {
    await loaded();
    fireEvent.press(screen.getByLabelText("Select all 3 students in SS3"));
    expect(countText()).toBe("3 of 5 students selected");
    fireEvent.press(screen.getByLabelText("Clear all 3 students in SS3"));
    expect(countText()).toBe("No students selected");
  });

  it("on web, Space toggles a checkbox (react-native-web only handles Enter)", async () => {
    const original = Platform.OS;
    (Platform as { OS: string }).OS = "web";
    try {
      await loaded();
      const preventDefault = jest.fn();
      fireEvent(screen.getByLabelText("Select Student a"), "keyDown", { key: " ", preventDefault });
      expect(preventDefault).toHaveBeenCalled();
      expect(countText()).toBe("1 of 5 students selected");
      fireEvent(screen.getByLabelText("Select Student a"), "keyDown", { key: "x", preventDefault });
      expect(countText()).toBe("1 of 5 students selected");
    } finally {
      (Platform as { OS: string }).OS = original;
    }
  });
});

describe("batch workspace: removal", () => {
  it("offers removal only for removable rows, says why others are left, and disables unsupported bulk actions", async () => {
    await loaded();
    pick("a");
    pick("c");
    pick("d");
    expect(screen.getByLabelText("Remove 1 account")).toBeTruthy();
    expect(txt(screen.getByTestId("roster-removal-reason"))).toMatch(/2 selected accounts will be left untouched/);
    expect(screen.getByTestId("roster-bulk-cards").props.accessibilityState.disabled).toBe(true);
    expect(txt(screen.getByTestId("roster-bulk-unsupported"))).toMatch(/one student at a time.*Nothing is exported/);
  });

  it("disables removal with an explanation when no selected row can be removed", async () => {
    await loaded();
    pick("c");
    expect(screen.getByTestId("roster-bulk-remove").props.accessibilityState.disabled).toBe(true);
    expect(txt(screen.getByTestId("roster-removal-reason"))).toMatch(/None of the selected accounts can be removed/);
    fireEvent.press(screen.getByTestId("roster-bulk-remove"));
    expect(screen.queryByText(/Remove 0 student account/)).toBeNull();
    expect(mockDeleteStudents).not.toHaveBeenCalled();
  });

  it("confirms with counts, then sends only the removable ids with the checked session headers", async () => {
    await loaded();
    fireEvent.press(screen.getByTestId("roster-select-all"));
    fireEvent.press(screen.getByTestId("roster-bulk-remove"));
    expect(screen.getByText("Remove 2 student accounts?")).toBeTruthy();
    expect(screen.getByText(/3 other selected accounts are claimed, shared or guided and will not be touched/)).toBeTruthy();
    expect(mockDeleteStudents).not.toHaveBeenCalled();

    fireEvent.press(screen.getByText("Remove 2 accounts"));
    await waitFor(() => expect(mockDeleteStudents).toHaveBeenCalledTimes(1));
    expect(mockDeleteStudents).toHaveBeenCalledWith(["a", "b"], { Authorization: "Bearer checked" });
    expect(mockChecked).toHaveBeenCalledWith("admin-1");
    await waitFor(() => expect(txt(screen.getByTestId("roster-removal-notice"))).toBe("Removed 2 student accounts."));
    // the list is re-read from the server rather than trusted locally
    expect(mockGetRoster.mock.calls.length).toBeGreaterThanOrEqual(2);
  });

  it("Cancel closes the confirmation without sending anything", async () => {
    await loaded();
    pick("a");
    fireEvent.press(screen.getByTestId("roster-bulk-remove"));
    fireEvent.press(screen.getByText("Cancel"));
    expect(screen.queryByText("Remove 1 student account?")).toBeNull();
    expect(mockDeleteStudents).not.toHaveBeenCalled();
    expect(countText()).toBe("1 of 5 students selected");
  });

  it("two quick taps send one request", async () => {
    let release: (n: number) => void = () => {};
    mockDeleteStudents.mockReturnValue(new Promise<number>((r) => { release = r; }));
    await loaded();
    pick("a");
    pick("b");
    fireEvent.press(screen.getByTestId("roster-bulk-remove"));
    const confirm = screen.getByText("Remove 2 accounts");
    // One act() batch: React has not re-rendered the button as busy between the
    // taps, so only the in-flight ref stands between them and two requests.
    act(() => {
      fireEvent.press(confirm);
      fireEvent.press(confirm);
    });
    await waitFor(() => expect(mockDeleteStudents).toHaveBeenCalledTimes(1));
    await act(async () => { release(2); });
    expect(mockDeleteStudents).toHaveBeenCalledTimes(1);
  });

  it("a stale session sends nothing and shows the session-changed alert", async () => {
    mockChecked.mockRejectedValue(new SessionChangedError());
    await loaded();
    pick("a");
    fireEvent.press(screen.getByTestId("roster-bulk-remove"));
    fireEvent.press(screen.getByText("Remove 1 account"));
    await waitFor(() => expect(screen.getByText(FINISH_ERROR_SESSION_CHANGED)).toBeTruthy());
    expect(mockDeleteStudents).not.toHaveBeenCalled();
  });

  it("a 404 (already removed elsewhere) says nothing was removed, refreshes and keeps the list", async () => {
    mockDeleteStudents.mockRejectedValue(new ApiError("Student not found", 404));
    await loaded();
    pick("a");
    fireEvent.press(screen.getByTestId("roster-bulk-remove"));
    const before = mockGetRoster.mock.calls.length;
    fireEvent.press(screen.getByText("Remove 1 account"));
    await waitFor(() => expect(txt(screen.getByTestId("roster-removal-notice"))).toMatch(/nothing was removed/i));
    await waitFor(() => expect(mockGetRoster.mock.calls.length).toBeGreaterThan(before));
    await waitFor(() => expect(screen.getByText("Student a")).toBeTruthy());
  });

  it("an unknown failure does not claim an outcome and does not echo server text", async () => {
    mockDeleteStudents.mockRejectedValue(new Error("boom: internal detail"));
    await loaded();
    pick("a");
    fireEvent.press(screen.getByTestId("roster-bulk-remove"));
    fireEvent.press(screen.getByText("Remove 1 account"));
    await waitFor(() => expect(txt(screen.getByTestId("roster-removal-notice"))).toMatch(/cannot confirm/i));
    expect(screen.queryByText(/internal detail/)).toBeNull();
  });
});
