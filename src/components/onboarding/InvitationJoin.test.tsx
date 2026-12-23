/** An invited colleague proves their address, is told what changes, and joins without an access code. */
import React from "react";
import { act, fireEvent, render, screen } from "@testing-library/react-native";

import { FINISH_ERROR_SESSION_CHANGED } from "@/lib/onboardingDraft";
import { harness, jwt, resetHarness, writes } from "@/lib/testing/staleTabHarness";
import { InvitationJoin } from "./InvitationJoin";

jest.mock("expo-secure-store", () => jest.requireActual("@/lib/testing/staleTabHarness").secureStoreMock);
jest.mock("@/lib/deviceId", () => ({ getOrCreateDeviceId: jest.fn().mockResolvedValue("device-1") }));
jest.mock("@/lib/config", () => ({ API_BASE: "https://example.invalid" }));

const INVITATION = {
  id: "inv-1", organizationName: "Hope College", organizationType: "secondary_school", role: "counsellor", expiresAt: null,
};
const JOINED = { id: "org-1", type: "secondary_school", name: "Hope College", accountType: "educator", role: "counsellor" };
const onJoined = jest.fn(async () => {});
const flush = () => act(async () => { for (let i = 0; i < 20; i++) await Promise.resolve(); });

/** Later entries win, so a test can change an answer after the first read. */
const answer = (path: string, data: unknown) => harness.responses.unshift([path, data]);

async function show(user: object = {}) {
  render(<InvitationJoin user={{ id: "u1", email: "ngozi@school.test", account_type: "pending", ...user }} onJoined={onJoined} />);
  await flush();
}
/** Ask for the emailed code and enter it. */
async function openMailbox() {
  await press("Email me a code");
  fireEvent.changeText(screen.getByLabelText("Code from the email"), "123456");
  await press("Show my invitations");
}
const accepts = () => writes().filter((r) => r.path.endsWith("/accept"));
const press = async (label: string) => { fireEvent.press(screen.getByText(label)); await flush(); };

beforeEach(() => {
  resetHarness(jwt("u1"));
  onJoined.mockClear();
  answer("/invitations/code", { sent: true });
  answer("/invitations/open", { emailProof: "proof-1", invitations: [INVITATION] });
  answer("/accept", JOINED);
});

it("shows the organisation and role, and joins with one press under this account's token", async () => {
  await show();
  expect(screen.queryByText("Hope College")).toBeNull();
  await openMailbox();
  expect(writes().map((r) => [r.path, r.body])).toEqual([
    ["/api/institutions/me/invitations/code", ""],
    ["/api/institutions/me/invitations/open", JSON.stringify({ code: "123456" })]]);
  expect(screen.getByText("Hope College")).toBeTruthy();
  expect(screen.getByText(/Secondary school\. Your role: counsellor\./)).toBeTruthy();
  await press("Join Hope College");
  expect(accepts()).toEqual([expect.objectContaining({
    path: "/api/institutions/me/invitations/inv-1/accept", auth: `Bearer ${jwt("u1")}`, body: JSON.stringify({ emailProof: "proof-1" }) })]);
  expect(onJoined).toHaveBeenCalledWith(JOINED);
});

it.each([{ onboarding_completed: true }, { account_type_selected_at: "2026-01-01" }])(
  "tells an existing student what changes before anything is accepted (%j)", async (used) => {
    await show({ account_type: "student", ...used });
    await openMailbox();
    await press("Join Hope College");
    expect(accepts()).toHaveLength(0);
    expect(screen.getByText(/becomes a staff account/)).toBeTruthy();
    expect(screen.getByText(/cannot switch it back yourself/)).toBeTruthy();
    await press("Stay a student");
    expect(screen.queryByText(/becomes a staff account/)).toBeNull();
    expect(accepts()).toHaveLength(0);
    await press("Join Hope College");
    await press("Change to a staff account and join");
    expect(onJoined).toHaveBeenCalledTimes(1);
  });

it("before the code is entered nothing says whether an invitation exists", async () => {
  await show();
  expect(harness.seen).toHaveLength(0);
  await press("Email me a code");
  expect(screen.queryByText(/You have an invitation|no open invitation/)).toBeNull();
});

it("a proved address without an invitation is told so", async () => {
  answer("/invitations/open", { emailProof: "proof-1", invitations: [] });
  await show();
  await openMailbox();
  expect(screen.getByText(/no open invitation for ngozi@school\.test/)).toBeTruthy();
});

it("a guest or wallet account without an address asks the server nothing", async () => {
  await show({ email: "" });
  expect(screen.getByText(/This account has no email address/)).toBeTruthy();
  expect(screen.queryByText("Email me a code")).toBeNull();
});

it("a wrong code says so and can be entered again", async () => {
  await show();
  await press("Email me a code");
  harness.onRequest = () => { throw new Error("Invalid verification code."); };
  fireEvent.changeText(screen.getByLabelText("Code from the email"), "111111");
  await press("Show my invitations");
  expect(screen.getByRole("alert")).toBeTruthy();
  harness.onRequest = null;
  fireEvent.changeText(screen.getByLabelText("Code from the email"), "123456");
  await press("Show my invitations");
  expect(screen.getByText("Join Hope College")).toBeTruthy();
});

it("a refused invitation says why, does not join, and starts again from a new code", async () => {
  await show();
  await openMailbox();
  harness.onRequest = () => { throw Object.assign(new Error("Confirm your email address first."), { status: 403 }); };
  await press("Join Hope College");
  expect(screen.getByRole("alert")).toBeTruthy();
  expect(screen.getByText("Email me a code")).toBeTruthy();
  expect(onJoined).not.toHaveBeenCalled();
});

it("another account's stored token accepts nothing", async () => {
  await show();
  await openMailbox();
  harness.token = jwt("u2");
  await press("Join Hope College");
  expect(accepts()).toHaveLength(0);
  expect(screen.getByText(FINISH_ERROR_SESSION_CHANGED)).toBeTruthy();
});
