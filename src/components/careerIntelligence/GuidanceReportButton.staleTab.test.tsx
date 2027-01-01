/**
 * Two tabs, one stored token. The button is open for u1; another tab signed in
 * as u2 and replaced the stored token. Adding a guidance item must send NOTHING
 * under u2's token and must show the session-changed alert. The REAL request()
 * and careerData / provisioningData run; only fetch and the token store are
 * faked, so the Authorization header that reaches fetch is what is asserted.
 */
import React from "react";
import { act, fireEvent, render, screen } from "@testing-library/react-native";

jest.mock("expo-secure-store", () => require("@/lib/testing/staleTabHarness").secureStoreMock);
jest.mock("@/lib/deviceId", () => ({ getOrCreateDeviceId: jest.fn().mockResolvedValue("device-1") }));
jest.mock("@/lib/config", () => ({ API_BASE: "https://example.invalid" }));
const mockStore = new Map<string, string>();
jest.mock("@react-native-async-storage/async-storage", () => ({
  __esModule: true,
  default: {
    getItem: async (k: string) => (mockStore.has(k) ? mockStore.get(k)! : null),
    setItem: async (k: string, v: string) => void mockStore.set(k, v),
    removeItem: async (k: string) => void mockStore.delete(k),
  },
}));
jest.mock("@/hooks/useAuth", () => ({ useAuth: () => ({ user: { id: "u1" } }) }));

import { ThemeProvider } from "@/theme";
import { GuidanceReportButton, invalidateGuidancePathCache } from "./GuidanceReportButton";
import { FINISH_ERROR_SESSION_CHANGED, cancelPendingOnboardingDraft } from "@/lib/onboardingDraft";
import { harness, jwt, resetHarness, wrote } from "@/lib/testing/staleTabHarness";

const flush = () => act(async () => { await new Promise((r) => setTimeout(r, 0)); await new Promise((r) => setTimeout(r, 0)); });

const selection = {
  kind: "learningFocus" as const,
  id: "domain:D078:tool:spss",
  name: "SPSS",
  contextLevel: "domain" as const,
  contextKey: "D078",
  itemType: "tool",
  itemKey: "spss",
  domainId: "D078",
  domainName: "Social Sciences",
};

const open = async (targetStudentId?: string) => {
  render(
    <ThemeProvider>
      <GuidanceReportButton selection={selection} targetStudentId={targetStudentId} />
    </ThemeProvider>,
  );
  await flush();
};
const press = async () => {
  fireEvent.press(screen.getByRole("button", { name: /^(Save|Select)$/ }));
  await flush();
};

beforeEach(() => {
  mockStore.clear();
  invalidateGuidancePathCache();
  cancelPendingOnboardingDraft();
  resetHarness(jwt("u1"));
});

describe.each([
  ["own guidance path", undefined, "/api/student/guidance-path"],
  ["an admin-guided student's path", "stu-1", "/api/provisioning/students/stu-1/guidance-path"],
])("GuidanceReportButton writing %s", (_label, targetStudentId, path) => {
  it("control: the same user's token is the one sent", async () => {
    await open(targetStudentId);
    harness.seen.length = 0;
    await press();
    const sent = wrote(path);
    expect(sent).toHaveLength(1);
    expect(sent[0].auth).toBe(`Bearer ${jwt("u1")}`);
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("another account's token stored: no write is sent and the alert shows", async () => {
    await open(targetStudentId);
    harness.token = jwt("u2");
    harness.seen.length = 0;
    await press();
    expect(wrote(path)).toHaveLength(0);
    expect(JSON.stringify(harness.seen)).not.toContain(jwt("u2"));
    const alert = screen.getByRole("alert");
    expect(alert.props.children).toBe(FINISH_ERROR_SESSION_CHANGED);
    expect(alert.props.accessibilityLiveRegion).toBe("assertive");
  });

  it("sends nothing when the stored token changes right after the first check", async () => {
    await open(targetStudentId);
    harness.seen.length = 0;
    harness.swapAfterRead = jwt("u2");
    await press();
    expect(wrote(path)).toHaveLength(0);
    expect(harness.seen.every((r) => r.auth === `Bearer ${jwt("u1")}`)).toBe(true); // the read
    expect(screen.getByRole("alert").props.children).toBe(FINISH_ERROR_SESSION_CHANGED);
  });

  it("sends exactly the token that was checked before the save", async () => {
    await open(targetStudentId);
    harness.seen.length = 0;
    // The read before the save is over; the next token read is the save's own check.
    harness.onRequest = () => { harness.onRequest = null; harness.swapAfterRead = jwt("u2"); };
    await press();
    const sent = wrote(path);
    expect(sent).toHaveLength(1);
    expect(sent[0].auth).toBe(`Bearer ${jwt("u1")}`);
  });
});
