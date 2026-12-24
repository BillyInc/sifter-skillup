/**
 * An account that cannot set up another organisation yet is told why before
 * the form, or on sending it, with what was typed kept.
 */
import React from "react";
import { Linking, Platform, Text } from "react-native";
import { act, fireEvent, render, screen } from "@testing-library/react-native";

import EducatorOnboarding from "./EducatorOnboarding";
import { cancelPendingOnboardingDraft } from "@/lib/onboardingDraft";

jest.mock("@react-native-async-storage/async-storage", () => {
  const store = new Map<string, string>();
  return {
    __esModule: true,
    default: {
      getItem: async (k: string) => store.get(k) ?? null,
      setItem: async (k: string, v: string) => void store.set(k, v),
      removeItem: async (k: string) => void store.delete(k),
    },
  };
});

const REASON = "The verification of First School was not accepted, so this account cannot set up another organisation yet.";
type Answer = { allowed: boolean; reason: string | null; canSendDocument: boolean };
const OPEN: Answer = { allowed: true, reason: null, canSendDocument: false };
const HELD: Answer = { allowed: false, reason: REASON, canSendDocument: true };
const jwt = (sub: string) => {
  const part = (o: object) => Buffer.from(JSON.stringify(o)).toString("base64url");
  return `${part({ alg: "HS256" })}.${part({ sub })}.sig`;
};
const mockReplace = jest.fn();
const ADMIN = { account_type: "institution_admin", onboarding_completed: true };
let mockAccount: object = ADMIN;
let mockToken = "";
let mockStep = 1;
let mockAnswer: Answer | null = null;
let mockVerify: () => object;
let mockRefusal = "";
let mockCodeRefusal = "";
let mockWait: Promise<void> | null = null;
const mockSeen: { path: string; auth?: string }[] = [];
jest.mock("@/lib/api", () => {
  const request = jest.fn(async (path: string, opts: { method?: string; headers?: Record<string, string> } = {}) => {
    mockSeen.push({ path, auth: opts.headers?.Authorization });
    if (path.endsWith("/me/registration")) {
      await mockWait;
      if (!mockAnswer) throw new Error("offline");
      return mockAnswer;
    }
    if (path.endsWith("/institutions/verify")) return mockVerify();
    if (path.endsWith("/invitations/open")) {
      if (mockCodeRefusal) throw new Error(mockCodeRefusal);
      return { emailProof: "proof", invitations: [{ id: "i1", organizationName: "Hope College", organizationType: "secondary_school", role: "counsellor", expiresAt: null }] };
    }
    if (path.endsWith("/accept")) throw new Error(mockRefusal);
    if (path.includes("onboarding-draft") && (opts.method ?? "GET") === "GET") {
      return {
        mode: "educator", choice: "educator", step: mockStep, updatedAt: "2026-01-01T00:00:00.000Z",
        educatorProfile: {
          organizationType: "secondary_school", organizationName: "Second School", organizationId: "s2",
          organizationAddress: "1 Main Street, Lagos", role: "owner", accessCode: "CODE-1", accessGranted: true,
        },
      };
    }
    return null;
  });
  return { __esModule: true, request, API: { getToken: async () => mockToken, completeOnboarding: async () => null } };
});
jest.mock("expo-router", () => ({ useRouter: () => ({ push: jest.fn(), replace: mockReplace, back: jest.fn() }) }));
jest.mock("@/hooks/useAuth", () => ({ useAuth: () => ({ user: { id: "u1", email: "me@example.test", ...mockAccount }, refreshUser: jest.fn() }) }));
jest.mock("@/components/onboarding/LiveAdmissionSearchField", () => ({ LiveAdmissionSearchField: () => null }));
jest.mock("@/components/onboarding/OnboardingBackGuard", () => ({ OnboardingBackGuard: () => null }));
jest.mock("@/components/LocalLegalNotice", () => () => null);

const settle = () => act(async () => { for (let i = 0; i < 20; i += 1) await Promise.resolve(); });
const open = async (step: number, answer: Answer | null) => {
  mockStep = step;
  mockAnswer = answer;
  render(<EducatorOnboarding />);
  await settle();
};
const press = async (name: string) => {
  fireEvent.press(screen.getByRole("button", { name }));
  await settle();
};
const button = (name: string) => screen.queryByRole("button", { name });

beforeEach(async () => {
  await cancelPendingOnboardingDraft("u1");
  mockReplace.mockClear();
  mockAccount = ADMIN;
  mockWait = null;
  mockCodeRefusal = "";
  mockSeen.length = 0;
  mockToken = jwt("u1");
  mockVerify = () => { mockAnswer = HELD; throw new Error(REASON); };
});

it.each([1, 2, 3])("says why before the form, whatever step was saved (%i)", async (step) => {
  await open(step, HELD);
  expect(screen.getByText(REASON)).toBeTruthy();
  expect(screen.queryByText("Your organisation")).toBeNull();
  expect(screen.queryByLabelText("Admin access code")).toBeNull();
  expect(screen.queryByText("Verify your institution")).toBeNull();
  expect(screen.getByText("Invited by your organisation?")).toBeTruthy(); // joining as staff stays open
  await press("Open Verification");
  await press("Message the Sifter team");
  expect(mockReplace.mock.calls).toEqual([["/(admin)/verify"], ["/(admin)/feedback"]]);
});

it.each([[HELD, 0], [OPEN, 1]])("points from an invitation to the form below only when the form is there (%#)", async (answer, lines) => {
  await open(1, answer);
  await press("Email me a code");
  fireEvent.changeText(screen.getByLabelText("Code from the email"), "123456");
  await press("Show my invitations");
  expect(button("Join Hope College")).toBeTruthy();
  expect(screen.queryAllByText(/Set up a different organisation below/)).toHaveLength(lines);
});

it.each([[HELD, REASON, 1], [HELD, "Something else.", 0], [OPEN, REASON, 0]])(
  "shows the reason an invitation was refused once (%#)",
  async (answer, said, pointers) => {
    mockRefusal = said;
    await open(1, answer);
    await press("Email me a code");
    fireEvent.changeText(screen.getByLabelText("Code from the email"), "123456");
    await press("Show my invitations");
    expect(screen.queryByText(/The reason is below/)).toBeNull();
    await press("Join Hope College");
    expect(screen.getAllByText(said)).toHaveLength(1);
    expect(screen.queryAllByText("This invitation cannot be accepted yet. The reason is below.")).toHaveLength(pointers);
  },
);

const showInvitations = async () => {
  await press("Email me a code");
  fireEvent.changeText(screen.getByLabelText("Code from the email"), "123456");
  await press("Show my invitations");
};
const POINTER = "This invitation cannot be accepted yet. The reason is below.";
const LATER = "The last document from First School was not accepted.";

it.each([REASON, LATER])("takes an earlier refusal away when the form is back (%s)", async (said) => {
  mockRefusal = said;
  await open(1, HELD);
  await showInvitations();
  await press("Join Hope College");
  expect(screen.getByText(said === REASON ? POINTER : said)).toBeTruthy();
  mockAnswer = OPEN;
  await press("Check again");
  expect(screen.queryByTestId("registration-hold")).toBeNull();
  expect(screen.getByText("Your organisation")).toBeTruthy();
  expect(screen.queryAllByRole("alert")).toHaveLength(0);
  mockRefusal = "Something else.";
  await press("Join Hope College");
  expect(screen.getByText("Something else.")).toBeTruthy();
});

it("keeps a refusal while the reason stays, and drops it for a new one", async () => {
  mockRefusal = REASON;
  await open(1, HELD);
  await showInvitations();
  await press("Join Hope College");
  await press("Check again");
  expect(screen.getByText(POINTER)).toBeTruthy();
  mockAnswer = { ...HELD, reason: LATER };
  await press("Check again");
  expect(screen.getAllByText(LATER)).toHaveLength(1);
  expect(screen.queryByText(REASON)).toBeNull();
  expect(screen.queryByText(POINTER)).toBeNull();
});

it("points below once the notice gives the reason the server gave", async () => {
  mockRefusal = LATER;
  await open(1, HELD);
  await showInvitations();
  await press("Join Hope College");
  mockAnswer = { ...HELD, reason: LATER };
  await press("Check again");
  expect(screen.getByText(POINTER)).toBeTruthy();
  expect(screen.getAllByText(LATER)).toHaveLength(1);
});

it("keeps a message about the code when the form is back", async () => {
  mockCodeRefusal = "That code is not right.";
  await open(1, HELD);
  await showInvitations();
  mockAnswer = OPEN;
  await press("Check again");
  expect(screen.getByText("That code is not right.")).toBeTruthy();
});

it("offers Verification only where a document helps", async () => {
  await open(1, { ...HELD, canSendDocument: false });
  expect(button("Open Verification")).toBeNull();
  expect(button("Message the Sifter team")).toBeTruthy();
});

it.each([{ ...ADMIN, onboarding_completed: false }, { ...ADMIN, account_type: "student" }])(
  "gives the address where the admin pages do not open (%o)",
  async (account) => {
    const openURL = jest.spyOn(Linking, "openURL").mockResolvedValue(true);
    mockAccount = account;
    await open(1, HELD);
    expect(button("Open Verification")).toBeNull();
    expect(button("Message the Sifter team")).toBeNull();
    await press("Email learn@sifter.app");
    expect(openURL).toHaveBeenCalledWith("mailto:learn@sifter.app");
    expect(mockReplace).not.toHaveBeenCalled();
  },
);

it("opens the form again with what was typed once the account is cleared", async () => {
  await open(4, HELD);
  expect(screen.getByText("Second School")).toBeTruthy();
  expect(button("Send my claim")).toBeNull();
  mockAnswer = OPEN;
  await press("Check again");
  expect(screen.queryByText(REASON)).toBeNull();
  expect(screen.getByText("Second School")).toBeTruthy();
  expect(button("Send my claim")).toBeTruthy();
});

it("keeps what was typed when the answer comes on sending", async () => {
  await open(4, OPEN);
  await press("Send my claim");
  expect(screen.getAllByText(REASON)).toHaveLength(1);
  expect(screen.getByText("Second School")).toBeTruthy();
  expect(button("Send my claim")).toBeNull();
  mockAnswer = OPEN;
  await press("Check again");
  expect(screen.queryByText(REASON)).toBeNull();
  expect(button("Send my claim")).toBeTruthy();
});

it.each([REASON, "Could not reach the server. Please try again."])(
  "shows what the server said at once, and the notice when the status has been read (%s)",
  async (said) => {
    await open(4, OPEN);
    let arrive = () => {};
    mockWait = new Promise((resolve) => { arrive = resolve; });
    mockVerify = () => { throw new Error(said); };
    await press("Send my claim");
    expect(screen.getByText(said)).toBeTruthy();
    expect(screen.queryByTestId("registration-hold")).toBeNull();
    expect(button("Send my claim")).toBeEnabled();
    mockAnswer = HELD;
    arrive();
    await settle();
    expect(screen.getByTestId("registration-hold")).toBeTruthy();
    expect(screen.getAllByText(REASON)).toHaveLength(1);
    expect(screen.getByText("Second School")).toBeTruthy();
    expect(button("Send my claim")).toBeNull();
  },
);

it("moves focus to the message, and to the notice that takes its place", async () => {
  const os = Platform.OS;
  Platform.OS = "web";
  try {
    const focused: string[] = [];
    const focus = jest.spyOn(Text.prototype as unknown as { focus: () => void }, "focus")
      .mockImplementation(function (this: { props: { children: string } }) { focused.push(this.props.children); });
    await open(4, OPEN);
    let arrive = () => {};
    mockWait = new Promise((resolve) => { arrive = resolve; });
    await press("Send my claim");
    expect(focused).toEqual([REASON]);
    arrive();
    await settle();
    expect(focused[focused.length - 1]).toBe("You cannot set up another organisation yet");
    focus.mockRestore();
  } finally {
    Platform.OS = os;
  }
});

it("leaves the form open when the answer cannot be read, and shows what the server said", async () => {
  mockVerify = () => { throw new Error("We could not check your organisations, so nothing was saved. Please try again."); };
  await open(4, null);
  await press("Send my claim");
  expect(screen.getByText(/nothing was saved/)).toBeTruthy();
  expect(button("Send my claim")).toBeTruthy();
});

it("keeps the notice when checking again fails", async () => {
  await open(1, HELD);
  mockAnswer = null;
  await press("Check again");
  expect(screen.getByText(REASON)).toBeTruthy();
});

it("asks with this account's session and never another's", async () => {
  await open(1, OPEN);
  const asked = () => mockSeen.filter((r) => r.path.endsWith("/me/registration"));
  expect(asked()).toEqual([{ path: "/api/institutions/me/registration", auth: `Bearer ${mockToken}` }]);
  screen.unmount();
  mockToken = jwt("u2");
  await open(1, HELD);
  expect(asked()).toHaveLength(1);
  expect(screen.queryByText(REASON)).toBeNull();
});

it("ignores an earlier answer that arrives after a later one", async () => {
  let arrive = () => {};
  mockWait = new Promise((resolve) => { arrive = resolve; });
  await open(4, OPEN);
  mockWait = null;
  await press("Send my claim");
  expect(screen.getByTestId("registration-hold")).toBeTruthy();
  mockAnswer = OPEN;
  arrive();
  await settle();
  expect(screen.getByTestId("registration-hold")).toBeTruthy();
});

it("drops the answer when another account signs in", async () => {
  await open(1, HELD);
  expect(screen.getByText(REASON)).toBeTruthy();
  mockAccount = { ...ADMIN, id: "u2" };
  mockToken = jwt("u2");
  mockAnswer = null;
  screen.rerender(<EducatorOnboarding />);
  await settle();
  expect(screen.queryByText(REASON)).toBeNull();
});

it("does not use an answer that does not say whether it is allowed", async () => {
  await open(1, { reason: REASON, canSendDocument: true } as Answer);
  expect(screen.queryByText(REASON)).toBeNull();
  expect(screen.getByText("Your organisation")).toBeTruthy();
});
