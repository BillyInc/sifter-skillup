/**
 * @jest-environment jsdom
 */
/** The owner's Class subjects page on the web, over a small stateful server. */
import React, { act } from "react";

jest.mock("react-native", () => jest.requireActual("react-native-web"));
jest.mock("@expo/vector-icons", () => ({ Feather: () => null }));
jest.mock("./AdminShell", () => ({
  AdminShell: ({ title, children }: { title: string; children: React.ReactNode }) => {
    const ReactActual = jest.requireActual("react");
    return ReactActual.createElement("main", { "data-title": title }, children);
  },
}));
jest.mock("@/components/admin/AdminOrganizationGate", () => ({
  OrganizationProblem: ({ onRetry }: { onRetry: () => void }) => {
    const ReactActual = jest.requireActual("react");
    return ReactActual.createElement("button", { onClick: onRetry }, "Enter your security code");
  },
}));
const mockPush = jest.fn();
const mockRouter = { push: (...a: unknown[]) => mockPush(...a) };
jest.mock("expo-router", () => ({ useRouter: () => mockRouter }));
const mockDispatch = jest.fn();
let mockBeforeRemove: ((event: unknown) => void) | undefined;
const mockNavigation = {
  dispatch: (...a: unknown[]) => mockDispatch(...a),
  addListener: (_name: string, listener: (event: unknown) => void) => {
    mockBeforeRemove = listener;
    return () => {
      mockBeforeRemove = undefined;
    };
  },
};
jest.mock("@react-navigation/native", () => ({ ...jest.requireActual("@react-navigation/native"), useNavigation: () => mockNavigation }));
jest.mock("@/lib/featureFlags", () => ({ featureFlags: { jsUserTypes: false } }));
jest.mock("@/hooks/useAuth", () => ({ useAuth: () => ({ user: { id: "u1" } }) }));
const mockRequest = jest.fn();
jest.mock("@/lib/api", () => ({ API: { getToken: async () => null }, request: (...a: unknown[]) => mockRequest(...a) }));
const mockGetSubjects = jest.fn();
jest.mock("@/lib/careerData", () => ({ careerData: { getSubjects: (...a: unknown[]) => mockGetSubjects(...a) } }));

import { AdminOrganizationContext } from "@/hooks/useAdminOrganization";
import { featureFlags } from "@/lib/featureFlags";
import { ApiError } from "@/lib/errors";
import { click, flush, key, mount, q, qa, type, type Mounted } from "../../components/onboarding/domTestHarness";
import { ClassSubjectsScreen, NOT_FOR_THIS_ACCOUNT } from "./ClassSubjectsScreen";

const NAMES: Record<string, string> = { BIO: "Biology", GOV: "Government", PHY: "Physics" };
const catalogue = Object.entries(NAMES).map(([code, name]) => ({ id: code, code, name, aliases: [] }));
const empty = (classKey: string) => ({
  classKey, state: "not_filled", listComplete: false, subjects: [], unavailableCount: 0, confirmedByRole: null, confirmedAt: null, version: 0,
});
const stored = (classKey: string, codes: string[], over: object = {}) => ({
  ...empty(classKey), state: codes.length ? "listed" : "not_filled", subjects: codes.map((code) => ({ code, name: NAMES[code] })),
  confirmedByRole: "owner", confirmedAt: "2026-12-23T10:00:00Z", version: 1, ...over,
});

let server: { schoolVerified: boolean; classes: any[]; catalogue: typeof catalogue };
let putAnswer: (() => unknown) | null;
const puts = () => mockRequest.mock.calls.filter(([, options]) => options?.method === "PUT").map(([path, options]) => ({ path, body: JSON.parse(options.body) }));
const reads = () => mockRequest.mock.calls.filter(([, options]) => options?.method !== "PUT").length;

let ui: Mounted | null;
const text = () => ui!.container.textContent ?? "";
const button = (name: string, root: ParentNode = document) => {
  const found = qa(root, 'button, [role="button"], [role="link"]').find((el) => (el.getAttribute("aria-label") ?? el.textContent) === name);
  if (!found) throw new Error(`no button ${name}`);
  return found;
};
const has = (name: string) => qa(document, 'button, [role="button"]').some((el) => (el.getAttribute("aria-label") ?? el.textContent) === name);
const box = (name: string) => q(document, `[role="checkbox"][aria-label="${name}"]`)!;
const radio = (name: string) => q(document, `[role="radio"][aria-label="${name}"]`)!;
const alertText = () => qa(document, '[role="alert"]').map((el) => el.textContent).join(" ");
const live = () => qa(document, '[role="status"]').map((el) => el.textContent).join("|");
const dialog = () => q(document, '[role="dialog"]');

async function show(profile: object | null = {}) {
  const value = profile === null ? null : { organizationId: "sec", organizationType: "secondary_school", role: "owner", ...profile };
  ui = mount(
    <AdminOrganizationContext.Provider value={value as never}>
      <ClassSubjectsScreen />
    </AdminOrganizationContext.Provider>,
  );
  await flush(50);
}

beforeEach(async () => {
  (featureFlags as { jsUserTypes: boolean }).jsUserTypes = false;
  jest.clearAllMocks();
  putAnswer = null;
  server = { schoolVerified: true, classes: ["science", "art", "commercial"].map(empty), catalogue };
  mockRequest.mockImplementation(async (path: string, options?: { method?: string; body?: string }) => {
    if (options?.method !== "PUT") return { status: "real", data: JSON.parse(JSON.stringify(server)), meta: null };
    if (putAnswer) return putAnswer();
    const classKey = path.split("/").pop()!;
    const body = JSON.parse(options.body!);
    const saved = stored(classKey, body.subjectCodes, {
      state: !body.offered ? "not_offered" : body.subjectCodes.length ? "listed" : "not_filled",
      listComplete: body.listComplete,
      version: body.expectedVersion + 1,
    });
    server.classes = server.classes.map((row) => (row.classKey === classKey ? saved : row));
    return { status: "real", data: saved, meta: null };
  });
  // Opening the page as another school drops picks an earlier test left.
  await show({ organizationId: "nobody" });
  ui!.unmount();
  mockRequest.mockClear();
});

afterEach(() => {
  ui?.unmount();
  ui = null;
});

describe("who gets the page", () => {
  it.each([
    ["tutorial centre", { organizationType: "tutorial_centre" }],
    ["JAMB café", { organizationType: "jamb_cafe" }],
    ["university", { organizationType: "university" }],
    ["unknown type", { organizationType: undefined }],
    ["view-only seat", { role: "data_viewer" }],
    ["session-only provider", { providerSessionOnly: true }],
    ["no organisation", null],
  ])("%s: a plain message, and nothing is asked of the server", async (_name, profile) => {
    await show(profile);
    expect(text()).toBe(NOT_FOR_THIS_ACCOUNT);
    expect(mockRequest).not.toHaveBeenCalled();
  });
});

describe("states", () => {
  it("shows three classes, none ticked or suggested, and says students cannot see them yet", async () => {
    await show();
    expect(qa(document, "h2").map((el) => el.textContent)).toEqual(["Science", "Art", "Commercial"]);
    expect(text().match(/Not filled in yet/g)).toHaveLength(3);
    expect(text()).toContain("Students cannot see these lists yet.");
    expect(text()).not.toContain("not verified");
    click(button("Edit Science"));
    await flush();
    expect(qa(document, '[aria-checked="true"]')).toHaveLength(0);
    expect(has("Save Science")).toBe(false);
    expect(text()).toContain("Answer Yes or No first.");
    expect(mockGetSubjects).not.toHaveBeenCalled();
  });

  it("with the JS pages on, says who can see a saved list and when", async () => {
    (featureFlags as { jsUserTypes: boolean }).jsUserTypes = true;
    await show();
    expect(text()).toContain("Your JS2 and JS3 students can see each list you save here once your school is verified.");
    expect(text()).not.toContain("cannot see");
  });

  it.each([true, false])("not switched on yet (JS pages on: %s): says so, with no form, nothing to save and nothing about students", async (on) => {
    (featureFlags as { jsUserTypes: boolean }).jsUserTypes = on;
    mockRequest.mockResolvedValue({ status: "coming_soon", data: null, meta: { notice: "x" } });
    await show();
    expect(text()).toContain("Class subjects are not available yet.");
    expect(text()).not.toMatch(/students/i);
    expect(qa(document, 'button, [role="button"]')).toHaveLength(0);
  });

  it("a failed read offers Try again, never empty classes", async () => {
    mockRequest.mockRejectedValueOnce(new ApiError("down", 503));
    await show();
    expect(alertText()).toBe("Could not load your class subjects.");
    expect(has("Edit Science")).toBe(false);
    click(button("Try again"));
    await flush(50);
    expect(has("Edit Science")).toBe(true);
  });

  it("the server's refusal is shown in its own words", async () => {
    mockRequest.mockRejectedValueOnce(new ApiError("Not for this seat.", 403));
    await show();
    expect(alertText()).toBe("Not for this seat.");
  });

  it("an unverified school can fill the lists in, and is told where to verify", async () => {
    server.schoolVerified = false;
    await show();
    expect(text()).toContain("Students will not see them until your school is verified.");
    click(button("Open Verification"));
    expect(mockPush).toHaveBeenCalledWith("/(admin)/verify");
    expect(has("Edit Science")).toBe(true);
  });
});

describe("entering a class", () => {
  it("saves a partly filled class, says so once the row is back, and leaves the others alone", async () => {
    await show();
    click(button("Edit Science"));
    await flush();
    expect(document.activeElement?.textContent).toBe("Edit Science");
    click(radio("Yes"));
    await flush();
    click(box("Physics"));
    click(box("Biology"));
    expect(live()).toContain("2 subjects picked");
    expect(box("This is our full list for Science").getAttribute("aria-checked")).toBe("false");
    let release: (value: unknown) => void = () => undefined;
    putAnswer = () => new Promise((resolve) => { release = resolve; });
    // A double press, before the page can redraw.
    const save = button("Save Science");
    act(() => {
      save.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true }));
      save.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true }));
    });
    await flush();
    expect(live()).not.toContain("saved");
    click(button("Saving…"));
    await flush();
    release({ status: "real", data: stored("science", ["BIO", "PHY"]), meta: null });
    await flush(100);
    expect(puts()).toEqual([{
      path: "/api/institutions/me/class-subjects/science",
      body: { offered: true, subjectCodes: ["BIO", "PHY"], listComplete: false, expectedVersion: 0 },
    }]);
    expect(live()).toContain("Science saved.");
    expect(text()).toContain("2 subjects · still adding");
    expect(text()).toContain("Biology, Physics");
    expect(text()).toContain("Last updated 23 Dec 2026 by an owner");
    expect(text().match(/Not filled in yet/g)).toHaveLength(2);
    expect(document.activeElement).toBe(button("Edit Science"));
  });

  it("the full-list box is the school's own tick, and goes with the last subject", async () => {
    server.classes[1] = stored("art", ["GOV"]);
    await show();
    click(button("Edit Art"));
    await flush();
    click(box("This is our full list for Art"));
    click(box("Government"));
    expect(q(document, '[aria-label="This is our full list for Art"]')).toBeNull();
    click(box("Government"));
    expect(box("This is our full list for Art").getAttribute("aria-checked")).toBe("false");
    key(box("This is our full list for Art"), " ");
    click(button("Save Art"));
    await flush(100);
    expect(puts()[0].body).toEqual({ offered: true, subjectCodes: ["GOV"], listComplete: true, expectedVersion: 1 });
    expect(text()).toContain("1 subject · full list");
  });

  it("not offered: warns that the list goes, then sends no subjects", async () => {
    server.classes[2] = stored("commercial", ["GOV"], { listComplete: true });
    await show();
    click(button("Edit Commercial"));
    await flush();
    key(radio("Yes"), "ArrowRight");
    await flush();
    expect(radio("No").getAttribute("aria-checked")).toBe("true");
    expect(text()).toContain("Saving this removes the 1 subject on this list.");
    click(button("Save Commercial"));
    await flush(100);
    expect(puts()[0].body).toEqual({ offered: false, subjectCodes: [], listComplete: false, expectedVersion: 1 });
    expect(text()).toContain("Not offered at your school");
  });

  it("search finds a subject by name and keeps what was picked", async () => {
    await show();
    click(button("Edit Science"));
    await flush();
    click(radio("Yes"));
    await flush();
    click(box("Physics"));
    type(q(document, "input") as HTMLInputElement, "gov");
    await flush();
    expect(qa(document, '[aria-label="Science subjects options"] [role="checkbox"]').map((el) => el.getAttribute("aria-label"))).toEqual(["Government"]);
    expect(has("Remove Physics")).toBe(true);
  });
});

describe("when a save does not go through", () => {
  const pick = async () => {
    await show();
    click(button("Edit Science"));
    await flush();
    click(radio("Yes"));
    await flush();
    click(box("Physics"));
  };

  it("keeps the picks and can send them again", async () => {
    await pick();
    putAnswer = () => Promise.reject(new ApiError("Could not confirm the save. Try again.", 503));
    click(button("Save Science"));
    await flush(50);
    expect(alertText()).toBe("Could not confirm the save. Try again. Your picks are still here.");
    expect(live()).not.toContain("saved");
    expect(box("Physics").getAttribute("aria-checked")).toBe("true");
    putAnswer = null;
    click(button("Save Science"));
    await flush(100);
    expect(live()).toContain("Science saved.");
  });

  it("a class changed elsewhere is never overwritten: the latest loads only when asked", async () => {
    await pick();
    server.classes[0] = stored("science", ["BIO"], { version: 4 });
    putAnswer = () => Promise.reject(new ApiError("This class has changed since you opened it. Load the latest before saving.", 409));
    click(button("Save Science"));
    await flush(50);
    expect(alertText()).toContain("This class has changed since you opened it.");
    expect(box("Physics").getAttribute("aria-checked")).toBe("true");
    expect(reads()).toBe(1);

    const good = mockRequest.getMockImplementation()!;
    mockRequest.mockImplementationOnce(() => Promise.reject(new ApiError("down", 503)));
    click(button("Load the latest and drop my picks"));
    await flush(50);
    expect(alertText()).toContain("Could not load the latest list. Your picks are still here.");
    expect(box("Physics").getAttribute("aria-checked")).toBe("true");
    mockRequest.mockImplementation(good);

    click(button("Load the latest and drop my picks"));
    await flush(50);
    expect(box("Physics").getAttribute("aria-checked")).toBe("false");
    expect(box("Biology").getAttribute("aria-checked")).toBe("true");
    putAnswer = null;
    click(button("Save Science"));
    await flush(100);
    expect(puts()[1].body.expectedVersion).toBe(4);
  });
});

describe("leaving with unsaved picks", () => {
  const pick = async () => {
    server.classes[0] = stored("science", ["PHY"]);
    await show();
    click(button("Edit Science"));
    await flush();
    click(box("Biology"));
    await flush();
  };

  it("asks before Cancel or another class drops them, and Keep editing keeps them", async () => {
    await pick();
    click(button("Cancel"));
    await flush();
    expect(dialog()!.textContent).toContain("Your changes to Science are not saved.");
    expect(document.activeElement).toBe(button("Keep editing"));
    click(button("Keep editing"));
    await flush();
    expect(box("Biology").getAttribute("aria-checked")).toBe("true");
    click(button("Edit Art"));
    await flush();
    click(button("Leave without saving"));
    await flush(50);
    expect(text()).toContain("Edit Art");
    expect(puts()).toEqual([]);
  });

  it("asks nothing when nothing changed", async () => {
    await pick();
    click(box("Biology"));
    await flush();
    expect(mockBeforeRemove).toBeUndefined();
    click(button("Cancel"));
    await flush();
    expect(dialog()).toBeNull();
    expect(has("Save Science")).toBe(false);
  });

  it("holds a page change and a reload until the person agrees", async () => {
    await pick();
    const unload = new Event("beforeunload", { cancelable: true });
    window.dispatchEvent(unload);
    expect(unload.defaultPrevented).toBe(true);
    const preventDefault = jest.fn();
    act(() => mockBeforeRemove!({ preventDefault, data: { action: { type: "GO_BACK" } } }));
    await flush();
    expect(preventDefault).toHaveBeenCalled();
    expect(mockDispatch).not.toHaveBeenCalled();
    click(button("Leave without saving"));
    await flush();
    expect(mockDispatch).toHaveBeenCalledWith({ type: "GO_BACK" });
    // Dropped on purpose, so not put back.
    ui!.unmount();
    await show();
    expect(text()).not.toContain("Edit Science");
  });

  it("puts the picks back after the browser closed the page, for the same person and an unchanged class only", async () => {
    await pick();
    ui!.unmount();
    await show({ organizationId: "other" });
    expect(text()).not.toContain("Edit Science");
    ui!.unmount();

    await pick();
    ui!.unmount();
    await show();
    expect(live()).toContain("Your unsaved Science changes are still here.");
    expect(box("Biology").getAttribute("aria-checked")).toBe("true");
    ui!.unmount();

    server.classes[0] = stored("science", ["GOV"], { version: 2 });
    await show();
    expect(text()).not.toContain("Edit Science");
    expect(text()).toContain("Government");
    const dropped = "Science was saved again while you were away, so your unsaved changes to it were dropped. This is the saved list.";
    expect(live()).toContain(dropped);
    expect(text()).toContain(dropped);
    // Said once, and only because there were changes to lose.
    ui!.unmount();
    await show();
    expect(text()).not.toContain("dropped");
    ui!.unmount();

    // The unsaved changes did reach the server: nothing was dropped.
    await pick();
    ui!.unmount();
    server.classes[0] = stored("science", ["BIO", "PHY"], { version: 2 });
    await show();
    expect(text()).not.toMatch(/dropped|Edit Science/);
  });
});
