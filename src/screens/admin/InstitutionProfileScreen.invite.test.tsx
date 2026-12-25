/** What an owner is told after inviting a colleague is what the colleague will really see. */
import React from "react";
import { fireEvent, render, screen } from "@testing-library/react-native";
import { ThemeProvider } from "@/theme";
import { adminData } from "@/lib/adminData";
import { CANNOT_REACH } from "@/lib/networkFailure";
import { InstitutionProfileScreen } from "./InstitutionProfileScreen";

const mockRequest = jest.fn();
jest.mock("expo-router", () => ({ usePathname: () => "/workspace-profile", useRouter: () => ({ push: jest.fn(), replace: jest.fn() }) }));
jest.mock("@/hooks/useAuth", () => ({ useAuth: () => ({ user: { id: "a1" } }) }));
jest.mock("@/lib/api", () => ({ API: {}, request: (...args: unknown[]) => mockRequest(...args) }));
jest.mock("@/lib/educatorProfile", () => ({ ...jest.requireActual("@/lib/educatorProfile"), getEducatorProfile: async () => null }));
jest.mock("./AdminShell", () => ({ AdminShell: ({ children }: { children: React.ReactNode }) => <>{children}</> }));
jest.mock("@/components/admin/DeleteAccountSection", () => ({ DeleteAccountSection: () => null }));

const organization = { id: "o1", type: "secondary_school", name: "Testville", verificationStatus: "verified" };
let answer: () => unknown;

async function invite() {
  mockRequest.mockImplementation(async (path: string) =>
    path.endsWith("/invites") ? answer() : { organization, members: [], invites: [], canInvite: true });
  render(<ThemeProvider><InstitutionProfileScreen /></ThemeProvider>);
  fireEvent.changeText(await screen.findByPlaceholderText(/@/), " Ngozi@School.test ");
  fireEvent.press(screen.getByText(/^Invite as/));
}

it("covers a new colleague and one already using LevelUp, in the words those pages use", async () => {
  answer = () => ({ id: "i1", invitedEmail: "ngozi@school.test", role: "counsellor", status: "pending" });
  await invite();
  const told = await screen.findByText(/^Invitation saved for ngozi@school\.test/);
  expect(told).toHaveTextContent(/We do not email it/);
  expect(told).toHaveTextContent(/New to LevelUp: sign up with this address and choose "Educator \/ Institution"/);
  expect(told).toHaveTextContent(/sign in, open Profile, press "Update your starting point" and choose "Educator \/ Institution"/);
  expect(told).toHaveTextContent(/No access code is needed/);
});

it.each([
  ["the server's reason", new Error("This address already has an invitation to a role above your own."), /role above your own/],
  ["a plain sentence when offline", new TypeError("Failed to fetch"), CANNOT_REACH],
])("shows %s when the invitation was not saved", async (_name, failure, shown) => {
  answer = () => { throw failure; };
  await invite();
  expect(await screen.findByText(shown)).toBeTruthy();
  expect(screen.queryByText(/Invitation saved/)).toBeNull();
});

it("creating a workspace or checking an access code offline says the same", async () => {
  mockRequest.mockRejectedValue(new TypeError("Failed to fetch"));
  expect((await adminData.submitVerification({})).meta?.notice).toBe(CANNOT_REACH);
  await expect(adminData.validateAdminAccessCode({ code: "A" } as never)).rejects.toThrow(CANNOT_REACH);
});

const openForm = async () => {
  mockRequest.mockResolvedValue({ organization, members: [], invites: [], canInvite: true });
  render(<ThemeProvider><InstitutionProfileScreen /></ThemeProvider>);
  await screen.findByRole("header", { name: "Testville" });
};

it.each(["not-an-email", "bad address", "name@school"])("asks for a full address instead of saving %s", async (typed) => {
  await openForm();
  mockRequest.mockClear();
  fireEvent.changeText(screen.getByLabelText("Email address of the official"), typed);
  fireEvent.press(screen.getByRole("button", { name: /^Invite as/ }));
  expect(screen.getByText(/^Enter a full email address/).props.accessibilityRole).toBe("alert");
  expect(mockRequest).not.toHaveBeenCalled();
});

it("offers the roles as one choice", async () => {
  await openForm();
  const checked = () => screen.getAllByRole("radio").filter((radio) => radio.props.accessibilityState.checked).map((radio) => radio.props.accessibilityLabel.split(".")[0]);
  expect(checked()).toEqual(["Counsellor"]);
  fireEvent.press(screen.getByRole("radio", { name: /^Viewer/ }));
  expect(checked()).toEqual(["Viewer"]);
  expect(screen.getByRole("button", { name: "Invite as Viewer" })).toBeTruthy();
});

it("lists as pending only the invitations that wait for an answer", async () => {
  const row = (status: string) => ({ id: status, invitedEmail: `${status}@school.test`, role: "counsellor", status });
  mockRequest.mockResolvedValue({ organization, members: [], invites: ["pending", "accepted", "expired"].map(row), canInvite: true });
  render(<ThemeProvider><InstitutionProfileScreen /></ThemeProvider>);
  expect(await screen.findByText("pending@school.test")).toBeTruthy();
  expect(screen.queryByText("accepted@school.test")).toBeNull();
  const page = JSON.stringify(screen.toJSON());
  expect(page.indexOf("expired@school.test")).toBeGreaterThan(page.indexOf("Closed invitations"));
});

it("feedback sent offline says the same", async () => {
  mockRequest.mockRejectedValue(new TypeError("Failed to fetch"));
  expect(await adminData.submitFeedback({ category: "bug", message: "x" })).toEqual({ ok: false, message: CANNOT_REACH });
});
