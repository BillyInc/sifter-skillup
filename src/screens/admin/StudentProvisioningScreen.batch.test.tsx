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
// eslint-disable-next-line @typescript-eslint/no-require-imports
const MockNativeMethods = require("react-native/jest/MockNativeMethods");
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
    expect(screen.getByLabelText("Claimed or self-signed: 2")).toBeTruthy();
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

    fireEvent.press(screen.getByTestId("roster-remove-confirm"));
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
    fireEvent.press(screen.getByTestId("roster-remove-cancel"));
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
    const confirm = screen.getByTestId("roster-remove-confirm");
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
    fireEvent.press(screen.getByTestId("roster-remove-confirm"));
    await waitFor(() => expect(screen.getByText(FINISH_ERROR_SESSION_CHANGED)).toBeTruthy());
    expect(mockDeleteStudents).not.toHaveBeenCalled();
  });

  it("a 404 (already removed elsewhere) says nothing was removed, refreshes and keeps the list", async () => {
    mockDeleteStudents.mockRejectedValue(new ApiError("Student not found", 404));
    await loaded();
    pick("a");
    fireEvent.press(screen.getByTestId("roster-bulk-remove"));
    const before = mockGetRoster.mock.calls.length;
    fireEvent.press(screen.getByTestId("roster-remove-confirm"));
    await waitFor(() => expect(txt(screen.getByTestId("roster-removal-notice"))).toMatch(/nothing was removed/i));
    await waitFor(() => expect(mockGetRoster.mock.calls.length).toBeGreaterThan(before));
    await waitFor(() => expect(screen.getByText("Student a")).toBeTruthy());
  });

  it("an unknown failure does not claim an outcome and does not echo server text", async () => {
    mockDeleteStudents.mockRejectedValue(new Error("boom: internal detail"));
    await loaded();
    pick("a");
    fireEvent.press(screen.getByTestId("roster-bulk-remove"));
    fireEvent.press(screen.getByTestId("roster-remove-confirm"));
    await waitFor(() => expect(txt(screen.getByTestId("roster-removal-notice"))).toMatch(/cannot confirm/i));
    expect(screen.queryByText(/internal detail/)).toBeNull();
  });
});

const flat = (style: unknown) => Object.assign({}, ...[style].flat(5).filter(Boolean));

describe("batch workspace: request cap", () => {
  const many = Array.from({ length: 60 }, (_, i) => student(`m${String(i).padStart(2, "0")}`));
  const bigRoster = { students: many, totalAffiliated: 60, aggregateOnly: 0, sharedWithYou: 60 };

  it("sends at most 50 ids in view order, says so, and keeps the rest selected", async () => {
    mockGetRoster.mockReset().mockResolvedValueOnce(bigRoster).mockResolvedValue({ ...bigRoster, students: many.slice(50) });
    mockDeleteStudents.mockResolvedValue(50);
    renderScreen();
    await waitFor(() => expect(screen.getByText("Student m00")).toBeTruthy());
    fireEvent.press(screen.getByTestId("roster-select-all"));
    expect(countText()).toBe("60 of 60 students selected");
    expect(screen.getByLabelText("Remove the first 50 of 60 accounts")).toBeTruthy();
    expect(txt(screen.getByTestId("roster-removal-reason"))).toMatch(/at most 50 accounts.*other 10 stay selected/);
    fireEvent.press(screen.getByTestId("roster-bulk-remove"));
    expect(screen.getByText("Remove the first 50 of 60 accounts?")).toBeTruthy();
    expect(screen.getByText(/Removing the first 50 of 60, in the order shown; the other 10 stay selected for the next run/)).toBeTruthy();
    fireEvent.press(screen.getByTestId("roster-remove-confirm"));
    await waitFor(() => expect(mockDeleteStudents).toHaveBeenCalledTimes(1));
    const sent = mockDeleteStudents.mock.calls[0][0] as string[];
    expect(sent).toHaveLength(50);
    expect(sent[0]).toBe("m00");
    expect(sent[49]).toBe("m49");
    await waitFor(() => expect(countText()).toBe("10 of 10 students selected"));
    expect(screen.getByLabelText("Remove 10 accounts")).toBeTruthy();
  });
});

describe("batch workspace: dialog", () => {
  it("styles the destructive confirm with the danger token, distinct from Cancel", async () => {
    await loaded();
    pick("a");
    fireEvent.press(screen.getByTestId("roster-bulk-remove"));
    const confirm = flat(screen.getByTestId("roster-remove-confirm").props.style);
    const cancel = flat(screen.getByTestId("roster-remove-cancel").props.style);
    expect(confirm.backgroundColor).toBeTruthy();
    expect(confirm.backgroundColor).toBe(confirm.borderColor);
    expect(cancel.backgroundColor).toBeUndefined();
    expect(cancel.borderColor).not.toBe(confirm.borderColor);
  });
});

describe("batch workspace: notice and selection hygiene", () => {
  const failOnce = async () => {
    mockDeleteStudents.mockRejectedValue(new ApiError("nope", 404));
    await loaded();
    pick("a");
    fireEvent.press(screen.getByTestId("roster-bulk-remove"));
    fireEvent.press(screen.getByTestId("roster-remove-confirm"));
    await waitFor(() => expect(screen.getByTestId("roster-removal-notice")).toBeTruthy());
  };

  it("clears the notice when the selection changes", async () => {
    await failOnce();
    pick("b");
    expect(screen.queryByTestId("roster-removal-notice")).toBeNull();
  });
  it("clears the notice when a filter changes", async () => {
    await failOnce();
    fireEvent.press(screen.getByLabelText("Stage: SS2, 2 students"));
    expect(screen.queryByTestId("roster-removal-notice")).toBeNull();
  });
  it("clears the notice on Dismiss", async () => {
    await failOnce();
    fireEvent.press(screen.getByLabelText("Dismiss message"));
    expect(screen.queryByTestId("roster-removal-notice")).toBeNull();
  });
  it("a reload that no longer contains a selected row drops it from the selection and the removable count", async () => {
    mockDeleteStudents.mockRejectedValue(new ApiError("nope", 404));
    mockGetRoster.mockReset().mockResolvedValueOnce(roster).mockResolvedValue({ ...roster, students: students.filter((x) => x.userId !== "b") });
    renderScreen();
    await waitFor(() => expect(screen.getByText("Student b")).toBeTruthy());
    pick("a");
    pick("b");
    pick("c");
    expect(countText()).toBe("3 of 5 students selected");
    fireEvent.press(screen.getByTestId("roster-bulk-remove"));
    fireEvent.press(screen.getByTestId("roster-remove-confirm"));
    await waitFor(() => expect(mockGetRoster.mock.calls.length).toBe(2));
    await waitFor(() => expect(screen.getByTestId("roster-removal-notice")).toBeTruthy());
    await waitFor(() => expect(screen.queryByText("Student b")).toBeNull());
    await waitFor(() => expect(screen.getByText("Student a")).toBeTruthy());
    expect(countText()).toBe("2 of 4 students selected");
    expect(screen.getByLabelText("Remove 1 account")).toBeTruthy();
  });

  it("a row that left the roster does not come back selected if it reappears later", async () => {
    mockDeleteStudents.mockRejectedValue(new ApiError("nope", 404));
    const without = { ...roster, students: students.filter((x) => x.userId !== "b") };
    mockGetRoster.mockReset().mockResolvedValueOnce(roster).mockResolvedValueOnce(without).mockResolvedValue(roster);
    renderScreen();
    await waitFor(() => expect(screen.getByText("Student b")).toBeTruthy());
    pick("a");
    pick("b");
    fireEvent.press(screen.getByTestId("roster-bulk-remove"));
    fireEvent.press(screen.getByTestId("roster-remove-confirm"));
    await waitFor(() => expect(mockGetRoster.mock.calls.length).toBe(2));
    await waitFor(() => expect(screen.getByTestId("roster-removal-notice")).toBeTruthy());
    expect(screen.queryByText("Student b")).toBeNull();
    await waitFor(() => expect(countText()).toBe("1 of 4 students selected"));
    // b returns on the next reload (a second failed removal of a)
    fireEvent.press(screen.getByTestId("roster-bulk-remove"));
    fireEvent.press(screen.getByTestId("roster-remove-confirm"));
    await waitFor(() => expect(mockGetRoster.mock.calls.length).toBe(3));
    await waitFor(() => expect(screen.getByTestId("roster-removal-notice")).toBeTruthy());
    await waitFor(() => expect(countText()).toBe("1 of 5 students selected"));
  });
});

describe("batch workspace: displayed order, load failures, unknown results", () => {
  it("with several stage groups the cap takes the first 50 in the DISPLAYED order", async () => {
    // Roster order alternates SS3 / SS2; the workspace shows SS2 first.
    const alt = Array.from({ length: 60 }, (_, i) => student(`m${String(i).padStart(2, "0")}`, { studentClass: i % 2 === 0 ? "SS3" : "SS2" }));
    mockGetRoster.mockReset().mockResolvedValue({ students: alt, totalAffiliated: 60, aggregateOnly: 0, sharedWithYou: 60 });
    mockDeleteStudents.mockResolvedValue(50);
    renderScreen();
    await waitFor(() => expect(screen.getByText("Student m00")).toBeTruthy());
    fireEvent.press(screen.getByTestId("roster-select-all"));
    fireEvent.press(screen.getByTestId("roster-bulk-remove"));
    fireEvent.press(screen.getByTestId("roster-remove-confirm"));
    await waitFor(() => expect(mockDeleteStudents).toHaveBeenCalledTimes(1));
    const sent = mockDeleteStudents.mock.calls[0][0] as string[];
    expect(sent).toHaveLength(50);
    expect(sent.slice(0, 3)).toEqual(["m01", "m03", "m05"]);
    // all 30 SS2 rows (shown first) and the first 20 SS3 rows
    expect(sent.filter((id) => Number(id.slice(1)) % 2 === 1)).toHaveLength(30);
    expect(sent[30]).toBe("m00");
    expect(sent[49]).toBe("m38");
  });

  it("the removal notice survives a failed refresh, with a way to try again", async () => {
    mockDeleteStudents.mockRejectedValue(new Error("network"));
    mockGetRoster.mockReset().mockResolvedValueOnce(roster).mockRejectedValueOnce(new Error("refresh failed")).mockResolvedValue(roster);
    renderScreen();
    await waitFor(() => expect(screen.getByText("Student a")).toBeTruthy());
    pick("a");
    fireEvent.press(screen.getByTestId("roster-bulk-remove"));
    fireEvent.press(screen.getByTestId("roster-remove-confirm"));
    await waitFor(() => expect(screen.getByText("refresh failed")).toBeTruthy());
    expect(txt(screen.getByTestId("roster-removal-notice"))).toMatch(/cannot confirm/i);
    fireEvent.press(screen.getByLabelText("Try again"));
    await waitFor(() => expect(screen.getByText("Student a")).toBeTruthy());
  });

  it("a missing count is an unknown outcome, not 'Removed 0', and keeps the selection until the reload says otherwise", async () => {
    mockDeleteStudents.mockResolvedValue(null);
    await loaded();
    pick("a");
    fireEvent.press(screen.getByTestId("roster-bulk-remove"));
    fireEvent.press(screen.getByTestId("roster-remove-confirm"));
    await waitFor(() => expect(screen.getByTestId("roster-removal-notice")).toBeTruthy());
    expect(txt(screen.getByTestId("roster-removal-notice"))).toMatch(/did not say how many/);
    expect(screen.queryByText(/Removed 0/)).toBeNull();
  });
});

describe("batch workspace: partial count", () => {
  it("30 of 50 reported: says so, keeps the selection, then prunes after reload so the next run sends exactly the remaining 30", async () => {
    const rows = Array.from({ length: 50 }, (_, i) => student(`p${String(i).padStart(2, "0")}`));
    const after = rows.slice(30); // the server removed p00..p29 although it reported only 30 of 50
    mockGetRoster.mockReset().mockResolvedValueOnce({ students: rows, totalAffiliated: 50, aggregateOnly: 0, sharedWithYou: 50 })
      .mockResolvedValue({ students: after, totalAffiliated: 20, aggregateOnly: 0, sharedWithYou: 20 });
    mockDeleteStudents.mockReset().mockResolvedValueOnce(30).mockResolvedValue(20);
    renderScreen();
    await waitFor(() => expect(screen.getByText("Student p00")).toBeTruthy());
    fireEvent.press(screen.getByTestId("roster-select-all"));
    fireEvent.press(screen.getByTestId("roster-bulk-remove"));
    fireEvent.press(screen.getByTestId("roster-remove-confirm"));
    await waitFor(() => expect(mockGetRoster.mock.calls.length).toBe(2));
    await waitFor(() => expect(screen.getByTestId("roster-removal-notice")).toBeTruthy());
    expect(txt(screen.getByTestId("roster-removal-notice"))).toMatch(/30 student accounts removed of 50 requested/);
    // The selection was not stripped: only the reload pruned it, to the rows still present.
    await waitFor(() => expect(countText()).toBe("20 of 20 students selected"));
    fireEvent.press(screen.getByTestId("roster-bulk-remove"));
    fireEvent.press(screen.getByTestId("roster-remove-confirm"));
    await waitFor(() => expect(mockDeleteStudents).toHaveBeenCalledTimes(2));
    expect(mockDeleteStudents.mock.calls[1][0]).toEqual(after.map((r) => r.userId));
  });
});

describe("batch workspace: notice focus timing (web)", () => {
  const original = Platform.OS;
  beforeEach(() => {
    (Platform as { OS: string }).OS = "web";
    jest.useFakeTimers();
    MockNativeMethods.focus.mockClear();
  });
  afterEach(() => {
    jest.useRealTimers();
    (Platform as { OS: string }).OS = original;
  });
  const flush = async (ms: number) => { await act(async () => { await jest.advanceTimersByTimeAsync(ms); }); };

  const openAndFail = async () => {
    mockDeleteStudents.mockRejectedValue(new ApiError("forbidden", 403));
    const view = renderScreen();
    await flush(10);
    await waitFor(() => expect(screen.getByText("Student a")).toBeTruthy());
    pick("a");
    fireEvent.press(screen.getByTestId("roster-bulk-remove"));
    await flush(100); // Cancel takes initial focus
    const before = MockNativeMethods.focus.mock.calls.length;
    fireEvent.press(screen.getByTestId("roster-remove-confirm"));
    await flush(0);
    return { view, before };
  };

  it("focuses the notice only after the modal fade-out (400ms), not at 50ms or 300ms", async () => {
    const { before } = await openAndFail();
    expect(screen.getByTestId("roster-removal-notice")).toBeTruthy();
    await flush(50);
    expect(MockNativeMethods.focus.mock.calls.length).toBe(before);
    await flush(250);
    expect(MockNativeMethods.focus.mock.calls.length).toBe(before);
    await flush(150);
    expect(MockNativeMethods.focus.mock.calls.length).toBe(before + 1);
  });

  it("does not focus anything after the screen unmounts", async () => {
    const noticeTimers: unknown[] = [];
    const realSet = global.setTimeout;
    const setSpy = jest.spyOn(global, "setTimeout").mockImplementation(((fn: () => void, ms?: number, ...rest: unknown[]) => {
      const id = (realSet as unknown as (...a: unknown[]) => unknown)(fn, ms, ...rest);
      if (ms === 400) noticeTimers.push(id);
      return id;
    }) as never);
    const clearSpy = jest.spyOn(global, "clearTimeout");
    const { view, before } = await openAndFail();
    expect(noticeTimers).toHaveLength(1); // the pending notice-focus timer
    view.unmount();
    // The unmount cleanup cleared exactly that timer: none outlives the screen.
    expect(clearSpy).toHaveBeenCalledWith(noticeTimers[0]);
    setSpy.mockRestore();
    clearSpy.mockRestore();
    await flush(1000);
    expect(MockNativeMethods.focus.mock.calls.length).toBe(before);
  });
});
