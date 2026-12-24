/** Create accounts: what is ticked is what is created, once, and what went wrong is said beside the button. */
import React from "react";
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
jest.mock("@/lib/adminResume", () => ({ getAdminProvisioningDrafts: async () => [], saveAdminProvisioningDrafts: jest.fn(), saveAdminTask: jest.fn() }));
jest.mock("./AdminShell", () => ({ AdminShell: ({ children }: { children: React.ReactNode }) => <>{children}</> }));
jest.mock("@/components/LocalLegalNotice", () => () => null);
jest.mock("@/lib/onboardingDraft", () => ({ ...jest.requireActual("@/lib/onboardingDraft"), checkedWriteHeaders: async () => ({}) }));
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
