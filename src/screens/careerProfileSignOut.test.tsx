/**
 * CareerProfileScreen offers sign-out only (account deletion lives on Settings and Profile),
 * lets a guest end the guest session, and does not ask a finished user to start onboarding.
 */
import React from "react";
import { act, fireEvent, render, screen } from "@testing-library/react-native";
import { ThemeProvider } from "@/theme";

const mockReplace = jest.fn();
const mockPush = jest.fn();
const mockSignOut = jest.fn();
jest.mock("expo-router", () => ({
  useRouter: () => ({ replace: mockReplace, push: mockPush, back: jest.fn(), canGoBack: () => false }),
  useFocusEffect: (effect: () => void) => jest.requireActual("react").useEffect(effect, [effect]),
  Link: ({ children }: { children: React.ReactNode }) => children,
}));
const account = { id: "u1", email: "a@b.c", auth_provider: "email", account_type: "student", username: "a", onboarding_completed: true };
let mockUser: Record<string, unknown> = account;
jest.mock("@/hooks/useAuth", () => ({
  useAuth: () => ({
    user: mockUser,
    signOut: mockSignOut,
    refreshUser: jest.fn(),
  }),
}));
jest.mock("@/lib/api", () => ({ API: { getAdminMfa: jest.fn().mockResolvedValue({ status: "recommended" }) } }));
jest.mock("@/lib/startingPoint", () => ({ getStartingPoint: jest.fn().mockResolvedValue(null) }));
jest.mock("@/lib/educatorProfile", () => ({ getEducatorProfile: jest.fn().mockResolvedValue(null) }));
jest.mock("@/lib/careerData", () => ({
  careerData: {
    getSavedItems: jest.fn().mockResolvedValue({ status: "ready", data: [] }),
    savedItemsHere: jest.fn(),
    getAllNotes: jest.fn().mockResolvedValue({ status: "ready", data: [] }),
  },
}));
let mockChanged: () => void = () => undefined;
let mockNotesSent: (left: boolean) => void = () => undefined;
jest.mock("@/lib/careerCache", () => ({
  ...jest.requireActual("@/lib/careerCache"),
  onWaitingChanged: (endpoint: string, listener: typeof mockNotesSent) => {
    if (endpoint === "/api/career/notes") mockNotesSent = listener;
    return () => undefined;
  },
  onSavesChanged: (listener: typeof mockChanged) => { mockChanged = listener; return () => undefined; },
}));
jest.mock("@/components/account/AvatarPicker", () => () => null);
jest.mock("@/components/account/NameToShowField", () => () => null);
jest.mock("@/screens/TermsScreen", () => () => null);
jest.mock("@/screens/PrivacyScreen", () => () => null);

import CareerProfileScreen, { STARTING_POINT_SLOW_MS } from "./CareerProfileScreen";
import { getStartingPoint } from "@/lib/startingPoint";
import { getEducatorProfile } from "@/lib/educatorProfile";
import { careerData } from "@/lib/careerData";

beforeEach(() => { mockUser = account; mockReplace.mockClear(); mockSignOut.mockReset().mockResolvedValue(undefined); });

it("signs out through the dialog and goes to sign-in, with no delete option", async () => {
  render(<ThemeProvider><CareerProfileScreen /></ThemeProvider>);
  await act(async () => { await Promise.resolve(); });
  expect(screen.queryByText(/Delete/)).toBeNull();
  fireEvent.press(screen.getAllByText("Sign out")[0]);
  await screen.findByText("Sign out?");
  const buttons = screen.getAllByText("Sign out");
  await act(async () => { fireEvent.press(buttons[buttons.length - 1]); });
  expect(mockSignOut).toHaveBeenCalledTimes(1);
  expect(mockReplace).toHaveBeenCalledWith("/(auth)/sign-in");
});

const show = () => render(<ThemeProvider><CareerProfileScreen /></ThemeProvider>);
const flush = () => act(async () => { await Promise.resolve(); });

it("says it is loading, not \"Start onboarding\", until the starting point is read", async () => {
  let finish: (value: unknown) => void = () => undefined;
  (getStartingPoint as jest.Mock).mockReturnValueOnce(new Promise((resolve) => { finish = resolve; }));
  show();
  await flush();
  expect(screen.getByText("Loading your starting point\u2026")).toBeTruthy();
  expect(screen.queryByText("Start onboarding")).toBeNull();
  await act(async () => { finish({ userType: "graduate" }); });
  expect(screen.getByText("Update your starting point")).toBeTruthy();
  expect(screen.queryByText("Loading your starting point\u2026")).toBeNull();
});

it("keeps the newest notes when an earlier answer arrives last", async () => {
  const note = (id: string) => ({ status: "real", data: [{ id, entityType: "general", entityId: "g", body: `${id} note`, createdAt: "2026-12-01", updatedAt: "2026-12-01" }] });
  const answers: ((value: unknown) => void)[] = [];
  (careerData.getAllNotes as jest.Mock)
    .mockImplementationOnce(() => new Promise((resolve) => answers.push(resolve)))
    .mockImplementationOnce(() => new Promise((resolve) => answers.push(resolve)));
  show();
  await flush();
  await act(async () => { mockNotesSent(true); });
  expect(answers).toHaveLength(2);
  await act(async () => { answers[1](note("second")); });
  expect(screen.getByText(/second note/)).toBeTruthy();
  await act(async () => { answers[0](note("first")); });
  expect(screen.getByText(/second note/)).toBeTruthy();
  expect(screen.queryByText(/first note/)).toBeNull();
});

describe("a starting point request that hangs", () => {
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => jest.useRealTimers());

  it.each([
    [true, "Your starting point is taking a long time to load. You can keep waiting, or set it again.", "Set your starting point"],
    [false, "This is taking a long time to load. You can keep waiting, or start onboarding.", "Start onboarding"],
  ])("offers the link after a while (onboarding finished: %s), and a late answer still replaces it", async (finished, text, link) => {
    mockUser = { ...account, onboarding_completed: finished };
    let finish: (value: unknown) => void = () => undefined;
    (getStartingPoint as jest.Mock).mockReturnValueOnce(new Promise((resolve) => { finish = resolve; }));
    show();
    await act(async () => { jest.advanceTimersByTime(STARTING_POINT_SLOW_MS - 1); });
    expect(screen.queryByText(link)).toBeNull();
    await act(async () => { jest.advanceTimersByTime(1); });
    expect(screen.getByText(text)).toBeTruthy();
    expect(screen.getByRole("button", { name: link })).toBeTruthy();
    await act(async () => { finish({ userType: "graduate" }); });
    expect(screen.queryByText(text)).toBeNull();
    expect(screen.getByRole("button", { name: "Update your starting point" })).toBeTruthy();
  });
});

it("tells screen readers that the account rows are buttons", async () => {
  show();
  await flush();
  expect(screen.getByRole("button", { name: /Settings/ })).toBeTruthy();
  expect(screen.getByRole("button", { name: /Sign out/ })).toBeTruthy();
});

it("does not ask a finished user to start again when nothing could be read", async () => {
  (getStartingPoint as jest.Mock).mockRejectedValueOnce(new Error("offline"));
  show();
  await flush();
  expect(screen.getByText("Set your starting point")).toBeTruthy();
  expect(screen.queryByText("Start onboarding")).toBeNull();
});

it("still offers onboarding to someone who has not finished it", async () => {
  mockUser = { ...account, onboarding_completed: false };
  show();
  await flush();
  expect(screen.getByText("Start onboarding")).toBeTruthy();
});

it("lets a guest end the guest session", async () => {
  mockUser = { id: "g1", auth_provider: "guest", onboarding_completed: true };
  show();
  await act(async () => { fireEvent.press(screen.getByRole("button", { name: /End guest session/ })); });
  expect(mockSignOut).toHaveBeenCalledTimes(1);
  expect(mockReplace).toHaveBeenCalledWith("/(auth)/sign-in");
});

describe("an administrator's profile", () => {
  const link = () => screen.getByRole("button", { name: "Join or set up an organisation" });
  const seat = getEducatorProfile as jest.Mock;
  beforeEach(() => seat.mockResolvedValue({ organizationId: "o1" }));
  afterEach(() => seat.mockResolvedValue(null));

  it.each(["educator", "institution_admin"])("offers %s no starting point, and keeps the way to add an organisation", async (account_type) => {
    mockUser = { ...account, account_type };
    show();
    expect(link()).toBeTruthy(); // it does not wait for a starting point
    await flush();
    expect(screen.getByText("This is an organisation account. Starting points are for student accounts.")).toBeTruthy();
    expect(screen.queryByText(/your starting point|Start onboarding/i)).toBeNull();
    mockPush.mockClear();
    fireEvent.press(link());
    expect(mockPush).toHaveBeenCalledWith("/(auth)/onboarding"); // continues a form that was started
  });

  it("does not show answers left from before the account became an organisation's", async () => {
    (getStartingPoint as jest.Mock).mockResolvedValueOnce({ userType: "senior_secondary", ssClass: "ss2" });
    mockUser = { ...account, account_type: "educator" };
    show();
    await flush();
    expect(screen.queryByText("Update your starting point")).toBeNull();
    expect(link()).toBeTruthy();
  });

  it("someone with no place in an organisation is told they can choose a starting point", async () => {
    seat.mockResolvedValue(null);
    mockUser = { ...account, account_type: "institution_admin" };
    show();
    await flush();
    expect(screen.getByText("You have no active place in an organisation at the moment. You can choose a student starting point, or join or set up an organisation.")).toBeTruthy();
    expect(screen.queryByText(/Starting points are for student accounts|organisation account/)).toBeNull();
    mockPush.mockClear();
    fireEvent.press(screen.getByRole("button", { name: "Choose a starting point or an organisation" }));
    expect(mockPush).toHaveBeenCalledWith("/(auth)/onboarding");
  });

  it("claims neither while it is not known, and asks for the next account itself", async () => {
    seat.mockRejectedValue(new Error("offline"));
    mockUser = { ...account, account_type: "educator" };
    const view = show();
    await flush();
    expect(screen.getByText("This is an organisation account.")).toBeTruthy();
    expect(link()).toBeTruthy();
    seat.mockResolvedValue(null);
    mockUser = { ...account, id: "u2", account_type: "educator" };
    view.rerender(<ThemeProvider><CareerProfileScreen /></ThemeProvider>);
    await flush();
    expect(screen.getByText(/^You have no active place/)).toBeTruthy();
    seat.mockReturnValue(new Promise(() => undefined));
    mockUser = { ...account, id: "u3", account_type: "educator" };
    view.rerender(<ThemeProvider><CareerProfileScreen /></ThemeProvider>);
    await flush();
    expect(screen.getByText("This is an organisation account.")).toBeTruthy();
  });

  it("does not ask a student account about an organisation", async () => {
    seat.mockClear();
    show();
    await flush();
    expect(seat).not.toHaveBeenCalled();
  });

  it("an organisation account that has not finished setup is still asked to", async () => {
    mockUser = { ...account, account_type: "educator", onboarding_completed: false };
    show();
    await flush();
    expect(screen.getByText("Start onboarding")).toBeTruthy();
  });
});

it("marks a saved item that is only on this device until it was sent, with the page open", async () => {
  const row = { entityType: "role", entityId: "D001|dev", label: "Developer", createdAt: "2026-12-01T00:00:00Z" };
  const read = careerData.getSavedItems as jest.Mock;
  read.mockResolvedValueOnce({ status: "real", data: [{ ...row, id: "local_role_D001|dev" }] });
  show();
  expect(await screen.findByText("Role \u00b7 Only on this device")).toBeTruthy();
  (careerData.savedItemsHere as jest.Mock).mockResolvedValueOnce({ status: "real", data: [{ ...row, id: "row-1" }] });
  await act(async () => { mockChanged(); });
  expect(await screen.findByText("Role")).toBeTruthy();
  expect(screen.queryByText(/Only on this device/)).toBeNull();
});

it("says plainly that learning tracks are not open, and its links are buttons", async () => {
  show();
  await flush();
  expect(screen.queryByText(/gamified|verifiable|learning layer/)).toBeNull();
  expect(screen.getByRole("button", { name: /Learning tracks and your portfolio are not open yet/ })).toBeTruthy();
  expect(screen.getByRole("button", { name: /Explore & save domains/ })).toBeTruthy();
});
