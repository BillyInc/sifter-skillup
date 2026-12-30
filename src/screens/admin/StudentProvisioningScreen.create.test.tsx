/** Create accounts: what is ticked is what is created, once, and what went wrong is said beside the button. */
import React from "react";
import { Platform } from "react-native";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react-native";
import { ThemeProvider } from "@/theme";
import { CANNOT_REACH } from "@/lib/networkFailure";
import { StudentProvisioningScreen } from "./StudentProvisioningScreen";

type Row = Record<string, unknown> & { id: string };
const mockCreate = jest.fn();
const mockUpdate = jest.fn();
const mockGenerate = jest.fn();
const mockList = jest.fn();
const mockPush = jest.fn();
jest.mock("expo-router", () => ({ useRouter: () => ({ push: mockPush }) }));
jest.mock("expo-image-picker", () => ({}));
jest.mock("expo-clipboard", () => ({}));
jest.mock("@/hooks/useAuth", () => ({ useAuth: () => ({ user: { id: "admin-1" } }) }));
jest.mock("@/lib/educatorProfile", () => ({ getEducatorProfile: async () => ({ organizationType: "tutorial_centre", organizationId: "org-1", role: "owner" }) }));
/** What another tab left typed on this device. */
let mockTyped: Record<string, unknown>[] = [];
const mockStore = new Map<string, string>();
jest.mock("@react-native-async-storage/async-storage", () => ({ __esModule: true, default: {
  getItem: async (key: string) => mockStore.get(key) ?? null,
  setItem: async (key: string, value: string) => { mockStore.set(key, value); },
  removeItem: async (key: string) => { mockStore.delete(key); },
} }));
jest.mock("@/lib/adminResume", () => ({ getAdminProvisioningDrafts: async () => mockTyped, saveAdminProvisioningDrafts: jest.fn(), saveAdminTask: jest.fn() }));
jest.mock("./AdminShell", () => ({ AdminShell: ({ children }: { children: React.ReactNode }) => <>{children}</> }));
jest.mock("@/components/LocalLegalNotice", () => () => null);
/** The stored session: none after a sign-out, and an error when it is someone else's. */
let mockSession: () => Record<string, string> | undefined = () => ({});
jest.mock("@/lib/onboardingDraft", () => ({ ...jest.requireActual("@/lib/onboardingDraft"), checkedWriteHeaders: async () => mockSession() }));
jest.mock("@/lib/provisioningData", () => ({
  provisioningData: {
    getRoster: async () => ({ students: [] }),
    listMergeCandidates: async () => [],
    clearDrafts: async () => 0,
    listDrafts: (...a: unknown[]) => mockList(...a),
    createDrafts: (...a: unknown[]) => mockCreate(...a),
    updateDraft: (...a: unknown[]) => mockUpdate(...a),
    generate: (...a: unknown[]) => mockGenerate(...a),
  },
}));

/** The server's drafts, and the accounts made from them: each draft gives one. */
let drafts: Row[] = [];
let accounts: string[] = [];
const stage = async ({ manualRows }: { manualRows: Record<string, unknown>[] }) => {
  const made = manualRows.map((row, i) => ({ needsReview: false, guardianConsent: false, status: "draft", ...row, id: `s${drafts.length + accounts.length + i}` }));
  drafts.push(...made);
  return made;
};
const mint = async (items: { draftId: string }[]) => items.flatMap(({ draftId }) => {
  const draft = drafts.find((row) => row.id === draftId);
  if (!draft) return [];
  drafts = drafts.filter((row) => row !== draft);
  accounts.push(String(draft.fullName));
  return [{ userId: `u-${draftId}`, fullName: String(draft.fullName), claimCode: `C-${draftId}`, studentType: "jamb" }];
});

beforeEach(() => {
  mockTyped = [];
  mockSession = () => ({});
  mockStore.clear();
  drafts = [];
  accounts = [];
  mockPush.mockReset();
  mockCreate.mockReset().mockImplementation(stage);
  mockGenerate.mockReset().mockImplementation(mint);
  mockUpdate.mockReset().mockResolvedValue({});
  mockList.mockReset().mockImplementation(async () => drafts.map((row) => ({ ...row })));
});

const box = (name: string) => screen.getByRole("checkbox", { name: `Create an account for ${name}` });
const type = (index: number, name: string) => fireEvent.changeText(screen.getAllByPlaceholderText("Student name")[index], name);
const press = async (name: string | RegExp) => { await act(async () => { fireEvent.press(screen.getByRole("button", { name })); }); };
async function typeRows(...names: string[]) {
  render(<ThemeProvider><StudentProvisioningScreen initialTab="add" initialMode="jamb" /></ThemeProvider>);
  fireEvent.press(await screen.findByText("Create student account"));
  await screen.findByPlaceholderText("Student name");
  for (const [index, name] of names.entries()) {
    if (index) await press("+ Add another");
    type(index, name);
  }
}

it("ticks a typed row once it has a name, and leaves out an unnamed or unticked one", async () => {
  await typeRows("Ada", "Bola", "Chidi", "");
  expect(box("Ada")).toBeChecked();
  expect(box("student 4")).not.toBeChecked();
  fireEvent.press(box("Bola"));
  await press("+ Add another");
  expect(box("Bola")).not.toBeChecked();
  await press("Create 2 accounts");
  expect(accounts).toEqual(["Ada", "Chidi"]);
  expect(screen.getByText("2 accounts created")).toBeTruthy();
  await press("Done");
  expect(screen.getAllByPlaceholderText("Student name").map((input) => input.props.value)).toEqual(["Bola"]);
});

it("keeps ticks, count and rows after a failed attempt, and the next press creates each account once", async () => {
  mockGenerate.mockRejectedValueOnce(Object.assign(new Error("Service unavailable"), { status: 503 }));
  await typeRows("Ada", "Bola");
  await press("Create 2 accounts");
  expect(screen.getByRole("alert")).toHaveTextContent("Service unavailable");
  expect(box("Ada")).toBeChecked();
  expect(box("Bola")).toBeChecked();
  expect(screen.getByText("Clear selected (2)")).toBeTruthy();
  await press("Create 2 accounts");
  expect(accounts).toEqual(["Ada", "Bola"]);
  expect(mockCreate).toHaveBeenCalledTimes(1);
});

it("uses the rows the server already holds when the first answer was lost", async () => {
  mockCreate.mockImplementationOnce(async (input) => { await stage(input); throw new TypeError("Failed to fetch"); });
  await typeRows("Ada", "Bola");
  await press("Create 2 accounts");
  expect(screen.getByRole("alert")).toHaveTextContent(CANNOT_REACH);
  type(1, "Bola Ade"); // corrected before the second try
  await press("Create 2 accounts");
  expect(mockCreate).toHaveBeenCalledTimes(1);
  expect(accounts).toHaveLength(2);
  expect(mockUpdate).toHaveBeenCalledWith("s1", expect.objectContaining({ fullName: "Bola Ade" }), "org-1");
  expect(drafts).toEqual([]);
});

it("sends nothing while it cannot tell whether an earlier try arrived", async () => {
  mockCreate.mockRejectedValueOnce(new TypeError("Failed to fetch"));
  await typeRows("Ada");
  await press("Create 1 account");
  mockList.mockRejectedValueOnce(new TypeError("Failed to fetch"));
  await press("Create 1 account");
  expect(mockCreate).toHaveBeenCalledTimes(1);
  expect(mockGenerate).not.toHaveBeenCalled();
});

it("does not offer an account again when it was made but the answer was lost", async () => {
  mockGenerate.mockImplementationOnce(async (items) => { await mint(items.slice(0, 1)); throw new TypeError("Failed to fetch"); });
  await typeRows("Ada", "Bola");
  await press("Create 2 accounts");
  await press("Create 2 accounts");
  expect(accounts).toEqual(["Ada", "Bola"]);
  expect(screen.getByText("1 account created")).toBeTruthy();
  expect(screen.getByRole("alert")).toHaveTextContent(/^1 of these students was not created now\. They may already have an account/);
});

it("keeps a row the server left as a draft, still ticked", async () => {
  mockGenerate.mockImplementationOnce(async (items) => mint(items.slice(0, 1)));
  await typeRows("Ada", "Bola", "Chidi");
  await press("Create 3 accounts");
  expect(screen.getByRole("alert")).toHaveTextContent(/^2 of these students were not created\./);
  await press("Done");
  await press("Create 2 accounts");
  expect(accounts).toEqual(["Ada", "Bola", "Chidi"]);
});

it("makes no account when a correction could not be saved", async () => {
  await typeRows("Ada");
  mockUpdate.mockRejectedValue(Object.assign(new Error("Could not update draft."), { status: 500 }));
  await press("Create 1 account");
  expect(mockGenerate).not.toHaveBeenCalled();
  expect(screen.getByRole("alert")).toHaveTextContent("Could not update draft.");
});

it("ignores a second press in the same moment", async () => {
  await typeRows("Ada");
  const button = screen.getByRole("button", { name: "Create 1 account" });
  await act(async () => { fireEvent.press(button); fireEvent.press(button); });
  expect(mockCreate).toHaveBeenCalledTimes(1);
  expect(accounts).toEqual(["Ada"]);
});

it("puts the message after the button", async () => {
  await typeRows("Ada", "Bola");
  fireEvent.press(box("Ada"));
  fireEvent.press(box("Bola"));
  await press("Create selected accounts");
  const page = JSON.stringify(screen.toJSON());
  expect(page.indexOf("Select at least one named student")).toBeGreaterThan(page.indexOf("Create selected accounts"));
});

it("names each row's controls and gives the student's starting point to guidance", async () => {
  await typeRows("Ada", "Bola");
  expect(screen.getByLabelText("Name of student 2").props.value).toBe("Bola");
  expect(screen.getByLabelText("Starting point for Ada")).toBeTruthy();
  const chosen = () => screen.getAllByRole("radio").map((radio) => radio.props.accessibilityState.checked);
  const before = chosen();
  expect(before.filter(Boolean)).toHaveLength(2);
  fireEvent.press(screen.getAllByRole("radio")[before.indexOf(false)]);
  expect(chosen()).not.toEqual(before);
  await press("Create 2 accounts");
  await waitFor(() => screen.getByText("2 accounts created"));
  fireEvent.press(screen.getAllByRole("button", { name: "Guide student" })[0]);
  expect(mockPush).toHaveBeenCalledWith(expect.stringContaining("student_type=jamb"));
});

describe("two tabs with the same typed students", () => {
  const names = ["Ada", "Bola"];
  const openTab = async () => {
    mockTyped = names.map((fullName, i) => ({ id: `local-draft-${i}`, fullName, studentType: "jamb", guardianConsent: false, needsReview: false, status: "draft" }));
    const view = render(<ThemeProvider><StudentProvisioningScreen initialTab="add" initialMode="jamb" /></ThemeProvider>);
    await act(async () => undefined);
    fireEvent.press(await view.findByText("Resume review"));
    await view.findByRole("button", { name: "Create 2 accounts" });
    return view;
  };
  /** fireEvent only reaches the last screen rendered, so the button's own handler is called. */
  const create = async (view: ReturnType<typeof render>) => {
    let button = view.getByRole("button", { name: "Create 2 accounts" });
    while (!button.props.onPress && button.parent) button = button.parent;
    await act(async () => { button.props.onPress(); });
  };

  it("creates each student once, and the second tab says to look in Students", async () => {
    const first = await openTab();
    const second = await openTab();
    await create(first);
    expect(accounts).toEqual(names);
    await create(second);
    expect(accounts).toEqual(names);
    expect(mockCreate).toHaveBeenCalledTimes(1);
    expect(second.getByRole("alert")).toHaveTextContent(/They may already have an account from an earlier try: check the Students tab/);
  });

  it("finishes in the second tab what the first one only staged", async () => {
    const first = await openTab();
    const second = await openTab();
    mockGenerate.mockRejectedValueOnce(Object.assign(new Error("Service unavailable"), { status: 503 }));
    await create(first);
    await create(second);
    expect(mockCreate).toHaveBeenCalledTimes(1);
    expect(accounts).toEqual(names);
    expect(drafts).toEqual([]);
  });

  it("looks for the rows on the server when the first tab had no answer", async () => {
    const first = await openTab();
    const second = await openTab();
    mockCreate.mockImplementationOnce(async (input) => { await stage(input); throw new TypeError("Failed to fetch"); });
    await create(first);
    await create(second);
    expect(mockCreate).toHaveBeenCalledTimes(1);
    expect(accounts).toEqual(names);
  });

  it("sends rows the server refused in the first tab", async () => {
    const first = await openTab();
    const second = await openTab();
    mockCreate.mockRejectedValueOnce(Object.assign(new Error("Not allowed."), { status: 403 }));
    await create(first);
    expect([...mockStore].join()).not.toMatch(/local-draft/); // a refusal is an answer
    await create(second);
    expect(mockCreate).toHaveBeenCalledTimes(2);
    expect(accounts).toEqual(names);
  });

  it("keeps only ids on the device", async () => {
    await create(await openTab());
    expect([...mockStore].join()).toMatch(/admin_provisioning_sent_v1:admin-1.*local-draft-0/);
    expect([...mockStore].join()).not.toMatch(/Ada|Bola/);
  });

  it.each([["signed out", () => undefined], ["someone else signed in", () => { throw new Error("session_changed"); }]])("writes no ids back when the answer comes after: %s", async (_name, session) => {
    mockCreate.mockImplementationOnce(async (input) => {
      const made = await stage(input);
      mockStore.clear(); // sign-out clears the list
      mockSession = session;
      return made;
    });
    await create(await openTab());
    expect(mockCreate).toHaveBeenCalledTimes(1);
    expect([...mockStore]).toEqual([]);
  });

  it("clears a removed row's id in turn with a tab that is sending", async () => {
    const waiting: (() => unknown)[] = [];
    const request = jest.fn((_name: string, work: () => unknown) => new Promise((resolve) => { waiting.push(() => resolve(work())); }));
    const nav = Object.getOwnPropertyDescriptor(globalThis, "navigator");
    const os = jest.replaceProperty(Platform, "OS", "web");
    try {
      drafts = [{ id: "s9", fullName: "Ada", studentType: "jamb", status: "draft" }];
      mockStore.set("@levelup_admin_provisioning_sent_v1:admin-1", JSON.stringify({ "local-old": "s9" }));
      render(<ThemeProvider><StudentProvisioningScreen initialTab="add" initialMode="jamb" /></ThemeProvider>);
      await act(async () => undefined);
      fireEvent.press(await screen.findByText("Resume review"));
      Object.defineProperty(globalThis, "navigator", { configurable: true, value: { locks: { request } } });
      await press(/^Remove/);
      expect(screen.queryByDisplayValue("Ada")).toBeNull(); // nobody waits for the other tab
      expect([...mockStore].join()).toMatch(/s9/);
      await act(async () => { waiting.forEach((run) => run()); });
      expect([...mockStore]).toEqual([]);
    } finally {
      os.restore();
      if (nav) Object.defineProperty(globalThis, "navigator", nav);
    }
  });
});

it("does not stage the rows again after a server failure that may have kept them", async () => {
  mockCreate.mockImplementationOnce(async (input) => { await stage(input); throw Object.assign(new Error("Service unavailable"), { status: 503 }); });
  await typeRows("Ada", "Bola");
  await press("Create 2 accounts");
  await press("Create 2 accounts");
  expect(mockCreate).toHaveBeenCalledTimes(1);
  expect(accounts).toEqual(["Ada", "Bola"]);
});

it("goes on when a corrected row already has its account", async () => {
  await typeRows("Ada", "Bola");
  mockGenerate.mockImplementationOnce(async (items) => { await mint(items.slice(0, 1)); throw new TypeError("Failed to fetch"); });
  await press("Create 2 accounts");
  mockUpdate.mockImplementation(async (id: string) => {
    if (!drafts.some((row) => row.id === id)) throw Object.assign(new Error("Draft not found."), { status: 404 });
    return {};
  });
  await press("Create 2 accounts");
  expect(accounts).toEqual(["Ada", "Bola"]);
  expect(screen.getByText("1 account created")).toBeTruthy();
});

it("says it could not check when the server's list cannot be read afterwards", async () => {
  mockGenerate.mockImplementationOnce(async (items) => mint(items.slice(0, 1)));
  await typeRows("Ada", "Bola");
  mockList.mockRejectedValue(new TypeError("Failed to fetch"));
  await press("Create 2 accounts");
  expect(screen.getByRole("alert")).toHaveTextContent("1 of these students was not created now, and we could not check why. Look in the Students tab before you try again.");
});

describe("when the organisation can no longer add students", () => {
  const form = (closed?: "suspended" | "rejected", onRefused?: () => void) => (
    <ThemeProvider><StudentProvisioningScreen initialTab="add" initialMode="jamb" closed={closed} role="owner" onRefused={onRefused} /></ThemeProvider>
  );

  it("keeps the rows, the ticks and a name that is being typed, and offers the buttons again later", async () => {
    await typeRows("Ada", "Bola");
    fireEvent.press(box("Bola"));
    fireEvent.changeText(screen.getAllByPlaceholderText("Student name")[0], "Ada O"); // still in the field
    screen.rerender(form("suspended"));
    expect(screen.getByText("Your organisation is suspended")).toBeTruthy();
    expect(screen.getByText(/^Your rows are kept/)).toBeTruthy();
    expect(screen.getAllByPlaceholderText("Student name").map((input) => input.props.value)).toEqual(["Ada O", "Bola"]);
    expect(box("Bola")).not.toBeChecked();
    for (const label of [/^Create 1 account/, "+ Add another", /Upload/]) expect(screen.queryByRole("button", { name: label })).toBeNull();
    type(0, "Ada Obi");
    screen.rerender(form());
    expect(screen.queryByTestId("closed-organization")).toBeNull();
    await press("Create 1 account");
    expect(accounts).toEqual(["Ada Obi"]);
  });

  it("puts away an open question about replacing the rows", async () => {
    mockTyped = [{ id: "local-draft-1", fullName: "Ada", studentType: "jamb", status: "draft" }];
    render(form());
    fireEvent.press(await screen.findByText("Create student account"));
    expect(screen.getByText("Discard and continue")).toBeTruthy();
    screen.rerender(form("suspended"));
    expect(screen.queryByText("Discard and continue")).toBeNull();
    screen.rerender(form());
    expect(screen.queryByText("Discard and continue")).toBeNull();
  });

  it("offers no way to start a list", async () => {
    render(form("rejected"));
    expect(await screen.findByText("Your organisation’s verification was not accepted")).toBeTruthy();
    expect(screen.queryByText("Create student account")).toBeNull();
    expect(screen.queryByText("Upload a class list or result")).toBeNull();
  });

  it.each([[409, 1], [503, 0]])("asks for the status again after a refusal (%s)", async (status, times) => {
    const onRefused = jest.fn();
    await typeRows("Ada");
    screen.rerender(form(undefined, onRefused));
    mockCreate.mockRejectedValueOnce(Object.assign(new Error("Not now."), { status }));
    await press("Create 1 account");
    expect(onRefused).toHaveBeenCalledTimes(times);
    expect(screen.getAllByPlaceholderText("Student name")[0].props.value).toBe("Ada");
    expect(screen.getByRole("alert")).toHaveTextContent("Not now.");
    // The refusal stays where the button was, and goes once accounts can be made again.
    screen.rerender(form("suspended", onRefused));
    expect(screen.getByText("Not now.")).toBeTruthy();
    screen.rerender(form(undefined, onRefused));
    expect(screen.queryAllByText("Not now.")).toHaveLength(1 - times);
  });
});
