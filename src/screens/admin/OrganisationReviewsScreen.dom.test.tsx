/**
 * @jest-environment jsdom
 */
/** Organisation reviews on the web, over a scripted server. */
import React from "react";

jest.mock("react-native", () => jest.requireActual("react-native-web"));
jest.mock("@expo/vector-icons", () => ({ Feather: () => null }));
jest.mock("./AdminShell", () => ({
  AdminShell: ({ title, children }: { title: string; children: React.ReactNode }) =>
    jest.requireActual("react").createElement("main", { "data-title": title }, children),
}));
jest.mock("@/screens/NotFoundScreen", () => ({ __esModule: true, default: () => "Page not found" }));
jest.mock("@/components/admin/AdminOrganizationGate", () => ({
  OrganizationProblem: ({ onRetry }: { onRetry: () => void }) =>
    jest.requireActual("react").createElement("button", { onClick: onRetry }, "Enter your security code"),
}));
const mockPush = jest.fn();
const mockReplace = jest.fn();
const mockRouter = { push: (...a: unknown[]) => mockPush(...a), replace: (...a: unknown[]) => mockReplace(...a) };
jest.mock("expo-router", () => ({
  useRouter: () => mockRouter,
  useFocusEffect: (run: () => void) => jest.requireActual("react").useEffect(run, [run]),
}));
let mockUser: object | null;
jest.mock("@/hooks/useAuth", () => ({ useAuth: () => ({ user: mockUser }) }));
const mockRequest = jest.fn();
jest.mock("@/lib/api", () => ({ API: { getToken: async () => null }, request: (...a: unknown[]) => mockRequest(...a) }));

import { ApiError } from "@/lib/errors";
import { click, flush, key, mount, q, qa, type, type Mounted } from "../../components/onboarding/domTestHarness";
import { OrganisationReviewsScreen } from "./OrganisationReviewsScreen";

const PATH = "/api/staff/organisation-reviews";
const row = (id: string, name: string, over = {}) => ({ id, name, type: "secondary_school", place: "Ikeja, Lagos", status: "pending", waitingSince: "2026-12-01T10:00:00Z", ...over });
const document_ = (over = {}) => ({
  id: "d1", fileName: "letter.pdf", contentType: "application/pdf", fileSize: 20480, method: "document_upload", mark: "pending",
  sentAt: "2026-12-01T10:00:00Z", decidedAt: null, decidedBy: null, reason: null, documentOnly: false, ...over,
});
const case_ = (over = {}) => ({
  sender: "Ada Obi", role: "owner", seat: "active", documents: [document_()], waits: true, last: false, decideOn: "d1", deciding: 1,
  canApprove: true, canReject: true, afterApprove: "verified", afterReject: "rejected", documentOnly: false, ...over,
});
const review = (over = {}) => ({
  id: "o1", name: "Acme College", type: "secondary_school", address: "1 Road, Ikeja", status: "pending", version: "v1", ownSeat: false,
  cases: [case_()], canSuspend: true, canLift: false, afterLift: "pending", canRecord: true, ...over,
});

let list: (path: string) => unknown;
let detail: () => unknown;
let decide: (body: any) => unknown;
let link: () => unknown;
let ui: Mounted | null;
const page = () => document.body.textContent ?? "";
const named = (name: string, root: ParentNode = document) =>
  qa(root, 'button, [role="button"], [role="link"], [role="radio"]').find((el) => (el.getAttribute("aria-label") ?? el.textContent) === name);
const press = async (name: string, root?: ParentNode) => {
  const found = named(name, root);
  if (!found) throw new Error(`no control ${name} in ${page()}`);
  click(found);
  await flush();
};
const alerts = () => qa(document, '[role="alert"]').map((el) => el.textContent).join(" ");
const live = () => qa(document, '[role="status"]').map((el) => el.textContent).join("|");
const dialog = () => q(document, '[role="dialog"]');
const asked = () => mockRequest.mock.calls.filter(([path]) => path.startsWith(`${PATH}?`)).map(([path]) => path.slice(PATH.length));
const sent = () => mockRequest.mock.calls.filter(([, options]) => options?.method === "POST").map(([path, options]) => ({ path: path.slice(PATH.length), ...JSON.parse(options.body) }));
const write = (text: string) => {
  const field = q(document, 'textarea[aria-label="Reason (required)"]') as HTMLTextAreaElement;
  jest.requireActual("react").act(() => {
    Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value")!.set!.call(field, text);
    field.dispatchEvent(new Event("input", { bubbles: true }));
  });
};
async function show(organisationId?: string) {
  ui = mount(<OrganisationReviewsScreen organisationId={organisationId} />);
  await flush(25);
}

beforeEach(() => {
  jest.clearAllMocks();
  mockUser = { id: "s1", is_internal_staff: true };
  list = () => ({ organisations: [row("o1", "Acme College"), row("o2", "Beta School", { status: "rejected", waitingSince: null, place: null })], more: false });
  detail = () => review();
  decide = () => ({ message: "Saved.", organisation: review({ status: "verified", version: "v2", cases: [case_({ canApprove: false, canReject: false })] }) });
  link = () => ({ url: "https://files.test/x" });
  mockRequest.mockImplementation(async (path: string, options?: { body?: string }) => {
    if (path.endsWith("/link")) return link();
    if (path.endsWith("/decision")) return decide(JSON.parse(options!.body!));
    return path.startsWith(`${PATH}?`) ? list(path) : detail();
  });
});
afterEach(() => {
  ui?.unmount();
  ui = null;
});

describe("who gets the page", () => {
  it.each([null, { id: "u" }, { id: "u", is_internal_staff: false }, { id: "u", account_type: "institution_admin", is_internal_staff: "true" }])("%j: page not found, and nothing is asked", async (user) => {
    mockUser = user;
    for (const id of [undefined, "o1"]) {
      await show(id);
      expect(page()).toBe("Page not found");
      ui!.unmount();
    }
    expect(mockRequest).not.toHaveBeenCalled();
  });

  it("is page not found when the server says so", async () => {
    list = () => { throw new ApiError("Not Found", 404); };
    await show();
    expect(page()).toBe("Page not found");
  });

  it("asks for a security code, for the list and for one organisation", async () => {
    list = detail = () => { throw new ApiError("Admin MFA verification required.", 428); };
    for (const id of [undefined, "o1"]) {
      await show(id);
      expect(page()).toContain("Enter your security code");
      ui!.unmount();
    }
  });
});

describe("the list", () => {
  it("opens on what waits, says how many and links to each organisation", async () => {
    await show();
    expect(asked()).toEqual(["?status=waiting&q=&page=0"]);
    expect(q(document, '[role="radio"][aria-checked="true"]')!.textContent).toBe("Waiting for review");
    expect(live()).toBe("2 organisations");
    const first = qa(document, '[role="link"]')[0];
    expect(first.getAttribute("aria-label")).toMatch(/^Acme College, Under review, Secondary school · Ikeja, Lagos, Document waiting since 1 Dec 2026/);
    click(first);
    expect(mockPush).toHaveBeenCalledWith("/(admin)/organisation-reviews/o1");
  });

  it("filters by status, with arrow keys too, and searches by name after a pause", async () => {
    await show();
    await press("Suspended");
    key(named("Suspended")!, "ArrowLeft");
    await flush();
    type(q(document, 'input[aria-label="Search by name"]') as HTMLInputElement, "  a&b ");
    await flush(400);
    expect(asked().slice(1)).toEqual(["?status=suspended&q=&page=0", "?status=rejected&q=&page=0", "?status=rejected&q=a%26b&page=0"]);
  });

  it("adds a page at the end", async () => {
    list = (path) => (path.endsWith("page=0") ? { organisations: [row("o1", "First")], more: true } : { organisations: [row("o2", "Second")], more: false });
    await show();
    expect(live()).toBe("1 organisation shown. There are more.");
    await press("Show more");
    expect(qa(document, '[role="link"]')).toHaveLength(2);
    expect(named("Show more")).toBeUndefined();
  });

  it("says when nothing waits, when a status is empty and when a search finds nothing", async () => {
    list = () => ({ organisations: [], more: false });
    await show();
    expect(page()).toContain("Nothing is waiting for review.");
    await press("Suspended");
    expect(page()).toContain("There is no organisation with this status.");
    type(q(document, "input") as HTMLInputElement, "zz");
    await flush(400);
    expect(page()).toContain("No organisation here matches “zz”.");
  });

  it("a failed load is not an empty list, and can be repeated", async () => {
    list = () => ({ organisations: [], more: false });
    await show();
    list = () => { throw new Error("offline"); };
    type(q(document, "input") as HTMLInputElement, "acme");
    await flush(400);
    expect(alerts()).toBe("We could not load this. Check your connection and try again.");
    expect(page()).not.toContain("No organisation here");
    list = () => ({ organisations: [row("o1", "Acme College")], more: false });
    await press("Try again");
    expect(alerts()).toBe("");
    expect(page()).toContain("Acme College");
  });

  it("only the last filter's answer is shown", async () => {
    const waits: Record<string, (value: unknown) => void> = {};
    list = (path) => new Promise((done) => { waits[path.match(/status=(\w+)/)![1]] = done; });
    await show();
    expect(page()).toContain("Loading organisations");
    await press("Verified");
    waits.verified({ organisations: [row("o2", "Verified one")], more: false });
    await flush();
    waits.waiting({ organisations: [row("o1", "Late answer")], more: false });
    await flush();
    expect(page()).toContain("Verified one");
    expect(page()).not.toContain("Late answer");
  });
});

describe("one organisation", () => {
  it("shows its details, who sent what and earlier decisions", async () => {
    detail = () => review({ cases: [case_({ documents: [document_(), document_({ id: "d0", fileName: "old.pdf", mark: "rejected", decidedAt: "2026-11-02T10:00:00Z", decidedBy: "Tolu Ade", reason: "Not readable" })] })] });
    await show("o1");
    for (const text of ["Acme College", "Status: Under review", "Secondary school", "1 Road, Ikeja", "Ada Obi", "Owner", "letter.pdf", "Waiting for a decision · sent 1 Dec 2026", "Decided 2 Nov 2026", "Last saved by Tolu Ade", "Reason: Not readable"]) expect(page()).toContain(text);
    expect(page().match(/Last saved by/g)).toHaveLength(1);
    expect(page()).not.toContain("not about the organisation");
    expect(named("Lift suspension")).toBeUndefined();
  });

  it("approves after a confirmation that names it, and starts on Cancel", async () => {
    await show("o1");
    await press("Approve from Ada Obi");
    expect(dialog()!.textContent).toContain("Approve Acme College?");
    expect(dialog()!.textContent).toContain("This marks this document from Ada Obi as approved.The organisation becomes Verified.");
    expect(document.activeElement!.textContent).toBe("Cancel");
    expect(sent()).toEqual([]);
    await press("Approve", dialog()!);
    expect(sent()).toEqual([{ path: "/o1/decision", version: "v1", action: "approve", documentId: "d1" }]);
    expect(live()).toBe("Saved.");
    expect(page()).toContain("Status: Verified");
    await flush(100);
    expect(document.activeElement!.textContent).toBe("Acme College");
  });

  it("rejects only with a reason", async () => {
    await show("o1");
    await press("Reject from Ada Obi");
    expect(dialog()!.textContent).toContain("Reject Acme College?");
    expect(dialog()!.textContent).toContain("The organisation may see it, so do not write internal notes here.");
    write("   ");
    await press("Reject", dialog()!);
    expect(alerts()).toBe("Write a reason first.");
    expect(sent()).toEqual([]);
    write(" Wrong name ");
    await press("Reject", dialog()!);
    expect(sent()).toEqual([{ path: "/o1/decision", version: "v1", action: "reject", documentId: "d1", reason: "Wrong name" }]);
  });

  it("suspends with a reason, and says when it cannot be stored", async () => {
    detail = () => review({ cases: [], canRecord: false });
    await show("o1");
    expect(page()).toContain("has not sent a document, so there is nothing to approve or reject");
    await press("Suspend organisation");
    expect(dialog()!.textContent).toContain("Suspend Acme College?");
    expect(dialog()!.textContent).toContain("Only the Sifter team can lift the suspension.");
    expect(dialog()!.textContent).toContain("your name and reason cannot be stored");
    expect(dialog()!.textContent).not.toContain("Your name is saved");
    write("Complaint");
    await press("Suspend", dialog()!);
    expect(sent()).toEqual([{ path: "/o1/decision", version: "v1", action: "suspend", reason: "Complaint" }]);
  });

  it("lifts a suspension and says what the organisation becomes", async () => {
    detail = () => review({ status: "suspended", canLift: true, afterLift: "verified", cases: [case_({ canApprove: false, canReject: false })] });
    await show("o1");
    expect(named("Approve from Ada Obi")).toBeUndefined();
    await press("Save a new reason");
    expect(dialog()!.textContent).toContain("Your name is saved with the document, but not the date and time.");
    expect(dialog()!.textContent).toContain("Save a new reason for Acme College?The organisation stays Suspended.");
    await press("Cancel");
    await press("Lift suspension");
    expect(dialog()!.textContent).toContain("Lift the suspension of Acme College?The organisation becomes Verified.");
    expect(dialog()!.textContent).toContain("Your name is saved with the document, but not the date and time.");
    await press("Lift suspension", dialog()!);
    expect(sent()).toEqual([{ path: "/o1/decision", version: "v1", action: "lift" }]);
  });

  it("says that a claim stays without access and that the status stays", async () => {
    detail = () => review({ status: "verified", cases: [case_({ seat: "invited", role: "educator", afterApprove: "verified", afterReject: "verified", deciding: 2, documentOnly: true })] });
    await show("o1");
    expect(page()).toContain("Claimed this organisation, no access yet");
    await press("Approve 2 documents from Ada Obi");
    expect(dialog()!.textContent).toContain("This marks these 2 documents from Ada Obi as approved.The organisation stays Verified.This decision is about the document only, not about the organisation.");
    expect(dialog()!.textContent).toContain("Approving the document does not open their access.");
  });

  const decided = (mark: string, over = {}) =>
    case_({ waits: false, last: true, documents: [document_({ id: "d9", fileName: "newer.pdf", mark: "rejected" }), document_({ mark })], ...over });

  it.each([
    ["approved", "Approve again", "Reject instead", "Approved", "Verified"],
    ["rejected", "Reject again", "Approve instead", "Rejected", "Rejected"],
  ])("a last decision the status does not follow can be made again: %s", async (mark, again, instead, words, becomes) => {
    detail = () => review({ cases: [case_({ sender: "Bisi Eze", decideOn: "d2", documents: [document_({ id: "d2" })] }), decided(mark)] });
    await show("o1");
    expect(page()).toContain("The organisation's status follows the last decision, whoever sent the document.");
    const box = q(document, '[aria-label="Decided documents from Ada Obi"]')!;
    expect(box.textContent).toContain(`The last decision was ${words} and the organisation is Under review. Choose ${again} to make it ${becomes}.`);
    expect(named(`${instead} letter.pdf from Ada Obi`)).toBeDefined();
    await press(`${again} letter.pdf from Ada Obi`);
    expect(dialog()!.textContent).toContain(`This marks letter.pdf from Ada Obi as ${mark}.The organisation becomes ${becomes}.`);
    expect(dialog()!.textContent).not.toContain("but not the date and time");
    if (mark === "rejected") {
      expect(dialog()!.textContent).toContain("Another document still waits. It changes nothing until someone decides on it.");
      write("Wrong name");
    }
    await press(mark === "approved" ? "Approve" : "Reject", dialog()!);
    expect(sent()[0]).toMatchObject({ action: mark === "approved" ? "approve" : "reject", documentId: "d1" });
  });

  it("a last approval that can only be made again is explained too", async () => {
    detail = () => review({ status: "rejected", cases: [decided("approved", { canReject: false })] });
    await show("o1");
    expect(page()).toContain("The last decision was Approved and the organisation is Rejected. Choose Approve again to make it Verified.");
  });

  it("marks a decision about a document only, and who saved something on one that waits", async () => {
    detail = () => review({ cases: [
      decided("approved", { last: false, documents: [document_({ mark: "approved", decidedAt: "2026-11-02T10:00:00Z", documentOnly: true })] }),
      case_({ documents: [document_({ id: "d2", decidedBy: "Tolu Ade" })], decideOn: "d2" }),
    ] });
    await show("o1");
    expect(page()).toContain("Last saved by someone who is no longer listedAbout this document only, not about the organisation");
    expect(page()).toContain("Last saved by Tolu Ade");
    expect(page().match(/Decided /g)).toHaveLength(1);
  });

  it("a decision about a document only is made again for the organisation once its sender has a seat", async () => {
    detail = () => review({ status: "rejected", cases: [
      decided("approved", { role: "counsellor", last: false, canReject: false, documents: [document_({ mark: "approved", decidedAt: "2026-11-02T10:00:00Z", documentOnly: true })] }),
    ] });
    await show("o1");
    expect(page()).toContain("About this document only, not about the organisation");
    expect(page()).not.toContain("The last decision was");
    await press("Approve again letter.pdf from Ada Obi");
    expect(dialog()!.textContent).toContain("This marks letter.pdf from Ada Obi as approved.The organisation becomes Verified.");
    expect(dialog()!.textContent).not.toContain("not about the organisation");
  });

  it("an earlier decision that still stands has no notice", async () => {
    detail = () => review({ status: "rejected", cases: [decided("rejected", { canReject: false })] });
    await show("o1");
    expect(page()).not.toContain("The last decision was");
    expect(page()).not.toContain("follows the last decision");
    expect(named("Approve instead letter.pdf from Ada Obi")).toBeDefined();
  });

  it.each([true, false])("says before a suspension is lifted whether it can be recorded: %s", async (canRecord) => {
    detail = () => review({ status: "suspended", canLift: true, canRecord, afterLift: "unverified", cases: canRecord ? [decided("approved")] : [] });
    await show("o1");
    await press("Lift suspension");
    expect(dialog()!.textContent!.includes("There is no document to save this with, so your name and the time cannot be stored.")).toBe(!canRecord);
    expect(dialog()!.textContent).not.toContain("Another document still waits");
  });

  it("shows the reviewer's own organisation without decisions", async () => {
    detail = () => review({ ownSeat: true, canSuspend: false, cases: [case_({ canApprove: false, canReject: false })] });
    await show("o1");
    expect(page()).toContain("another member of the Sifter team has to decide");
    for (const name of ["Approve from Ada Obi", "Reject from Ada Obi", "Suspend organisation", "Lift suspension"]) expect(named(name)).toBeUndefined();
  });

  it.each([
    [new ApiError("Someone else changed this organisation.", 409), "Someone else changed this organisation."],
    [new Error("offline"), "We could not confirm that your decision was saved."],
  ])("after a decision that is not confirmed it reads the latest details and keeps the reason", async (error, words) => {
    decide = () => { detail = () => review({ status: "rejected", version: "v9" }); throw error; };
    await show("o1");
    await press("Reject from Ada Obi");
    write("Wrong name");
    await press("Reject", dialog()!);
    expect(dialog()).toBeNull();
    expect(alerts()).toContain(words);
    expect(alerts()).toContain("The reason you wrote is still here.");
    expect(page()).toContain("Status: Rejected");
    await press("Reject from Ada Obi");
    expect((q(document, "textarea") as HTMLTextAreaElement).value).toBe("Wrong name");
    decide = () => ({ message: "Saved.", organisation: null });
    await press("Reject", dialog()!);
    expect(sent()[1].version).toBe("v9");
  });

  it("reads the organisation again when the answer to a decision has no details", async () => {
    decide = () => {
      detail = () => review({ status: "verified", version: "v2", cases: [decided("approved", { canApprove: false, canReject: false })] });
      return { message: "The organisation is now verified.", organisation: null };
    };
    await show("o1");
    await press("Approve from Ada Obi");
    await press("Approve", dialog()!);
    expect(page()).toContain("Status: Verified");
    expect(live()).toBe("The organisation is now verified.");
    expect(named("Approve from Ada Obi")).toBeUndefined();
  });

  it("two presses send one decision", async () => {
    decide = () => new Promise(() => undefined);
    await show("o1");
    await press("Approve from Ada Obi");
    const button = named("Approve", dialog()!)!;
    React.act(() => {
      button.click();
      button.click();
    });
    await flush();
    expect(sent()).toHaveLength(1);
    expect(named("Saving…")!.getAttribute("aria-busy")).toBe("true");
    await press("Cancel");
    key(button, "Escape");
    window.dispatchEvent(new KeyboardEvent("keyup", { key: "Escape" }));
    document.dispatchEvent(new KeyboardEvent("keyup", { key: "Escape", bubbles: true }));
    await flush();
    expect(dialog()).not.toBeNull();
  });

  it("an organisation that is not there, and a load that fails", async () => {
    detail = () => { throw new ApiError("We could not find this organisation.", 404); };
    await show("o1");
    expect(alerts()).toBe("We could not find this organisation.");
    await press("All organisations");
    expect(mockReplace).toHaveBeenCalledWith("/(admin)/organisation-reviews");
    ui!.unmount();
    detail = () => { throw new Error("offline"); };
    await show("o1");
    expect(alerts()).toContain("We could not load this.");
    detail = () => review();
    await press("Try again");
    expect(page()).toContain("Acme College");
  });
});

describe("opening a document", () => {
  const openTab = jest.fn();
  beforeEach(() => { window.open = openTab as never; });

  it("opens the private link in a tab that opened with the press", async () => {
    const tab = { opener: {}, close: jest.fn(), location: { replace: jest.fn() } };
    openTab.mockReturnValue(tab);
    await show("o1");
    await press("Open document letter.pdf");
    expect(openTab).toHaveBeenCalledWith("", "_blank");
    expect(tab.opener).toBeNull();
    expect(tab.location.replace).toHaveBeenCalledWith("https://files.test/x");
    link = () => { throw new ApiError("We could not open this document. Please try again.", 503); };
    await press("Open document letter.pdf");
    expect(tab.close).toHaveBeenCalled();
    expect(alerts()).toContain("We could not open this document. Please try again.");
  });

  it("says when the browser blocked the tab", async () => {
    openTab.mockReturnValue(null);
    await show("o1");
    await press("Open document letter.pdf");
    expect(alerts()).toContain("Allow pop-ups for this site");
  });
});
