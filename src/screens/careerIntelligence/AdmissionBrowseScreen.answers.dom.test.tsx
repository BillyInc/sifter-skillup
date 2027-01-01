/**
 * @jest-environment jsdom
 *
 * A pressed "Continue" leads to its answer; a JS1 student is not asked for exam subjects.
 */
import React, { act } from "react";

jest.mock("react-native", () => {
  (globalThis as any).matchMedia = (() => ({ matches: false, addEventListener: () => undefined, removeEventListener: () => undefined, addListener: () => undefined, removeListener: () => undefined }));
  return jest.requireActual("react-native-web");
});
const SUBJECTS = "English Language,Mathematics,Biology,Chemistry,Physics";
const SS1 = { mode: "subjects", exam_type: "olevel", user_type: "senior_secondary", class_name: "ss1", stream: "science", olevel_subjects: SUBJECTS };
let mockParams: Record<string, string> = SS1;
let mockAnswer: unknown;
let mockHold: Promise<void> | null = null;
let mockSaved: Record<string, unknown> | null = null;
let mockUser: { id: string; auth_provider?: string; account_type?: string } | null = null;
let mockHoldSave: Promise<void> | null = null;
let mockAnswered = true;
let mockOnDevice: Record<string, unknown> | null = null;
const mockToast = jest.fn();
const mockToastGone = jest.fn();
const mockDomains = jest.fn();
const mockMatcher = jest.fn();
const mockAsked = jest.fn();
jest.mock("expo-router", () => { const router = { push: jest.fn(), replace: jest.fn(), back: jest.fn() }; const react = jest.requireActual("react"); const Shown = react.createContext(true); return { Shown, useFocusEffect: (run: () => void) => { const shown = react.useContext(Shown); react.useEffect(() => (shown ? run() : undefined), [run, shown]); }, useLocalSearchParams: () => mockParams, useRouter: () => router }; });
jest.mock("@/lib/careerData", () => ({ careerData: {
  getProgrammesBySubjects: async (...a: unknown[]) => { mockAsked(...a); await mockHold; return mockAnswer; },
  saveStartingPoint: async () => ({ status: "real" }),
  getSubjectGrades: async () => ({ status: "real", data: { current: null }, meta: {} }),
} }));
jest.mock("@/lib/api", () => ({ API: {} }));
jest.mock("@/lib/startingPoint", () => ({ getStartingPoint: jest.fn(async () => mockSaved), readStartingPoint: jest.fn(async () => { await mockHoldSave; return { profile: mockSaved, answered: mockAnswered, schoolRecord: null }; }), saveStartingPoint: jest.fn(), cacheStartingPoint: async () => undefined, startingPointOnDevice: async () => mockOnDevice }));
jest.mock("@/components/careerIntelligence/Toast", () => ({ showToast: (...a: unknown[]) => mockToast(...a), clearToast: (...a: unknown[]) => mockToastGone(...a) }));
jest.mock("@/lib/onboardingDraft", () => ({ ...jest.requireActual("@/lib/onboardingDraft"), clearOnboardingDraft: jest.fn(), checkedWriteHeaders: async () => ({}) }));
jest.mock("@/hooks/useAuth", () => { const refreshUser = jest.fn(); return { useAuth: () => ({ user: mockUser, refreshUser }) }; });
jest.mock("@/components/careerIntelligence", () => ({ invalidateGuidancePathCache: jest.fn() }));
jest.mock("@/components/careerIntelligence/CareerDisclaimer", () => ({ CareerDisclaimer: () => null }));
jest.mock("@/components/onboarding/LiveSubjectMultiSelect", () => ({
  LiveSubjectMultiSelect: ({ label, onChange, value }: { label: string; onChange: (next: string[]) => void; value: string[] }) => {
    const ReactActual = jest.requireActual("react");
    return ReactActual.createElement("button", { "data-picker": label, onClick: () => onChange([...value.slice(0, 5), "Geography"]) }, label);
  },
  MAX_OLEVEL_SUBJECTS: 6,
}));
jest.mock("@/lib/exploreNav", () => { const nav = { programme: jest.fn(), domains: (...a: unknown[]) => mockDomains(...a), skillsMatcher: (...a: unknown[]) => mockMatcher(...a) }; return { useExploreNav: () => nav }; });
jest.mock("@/lib/provisioningData", () => ({ provisioningData: { getGuidancePath: async () => ({ path: {} }), getSubjectGrades: async () => ({ current: null }) } }));
jest.mock("@/lib/featureFlags", () => ({ featureFlags: { jsUserTypes: true } }));
jest.mock("@expo/vector-icons", () => ({ Feather: () => null }));

import { click, mount, q, qa, type Mounted } from "@/components/onboarding/domTestHarness";
import { resetBrowseStateMemory } from "@/lib/browseSessionState";
import { ThemeProvider } from "@/theme";
import { featureFlags } from "@/lib/featureFlags";
import AdmissionBrowseScreen from "./AdmissionBrowseScreen";

const flags = featureFlags as { jsUserTypes: boolean };

const found = (count: number) => Array.from({ length: count }, (_, i) => ({ id: `p${i}`, jambProgrammeId: `p${i}`, jambName: `Programme ${i}`, matchedSubjectCount: 5, matchedSubjects: [], matchBasis: "olevel" }));
const settle = () => act(async () => { await new Promise((resolve) => setTimeout(resolve, 20)); });
const scroll = jest.fn();
const { Shown } = jest.requireMock("expo-router") as { Shown: React.Context<boolean> };
/** `inFront`: false while a page that was opened from this one covers it. */
const page = (inFront = true) => <ThemeProvider><Shown.Provider value={inFront}><AdmissionBrowseScreen /></Shown.Provider></ThemeProvider>;
let m: Mounted;
const open = async () => {
  m = mount(page());
  await settle();
  return m.container;
};
const press = (c: HTMLElement, name: string) => click(qa(c, 'button, [role="button"]').find((el) => (el.getAttribute("aria-label") ?? el.textContent) === name)!);
const focused = () => document.activeElement?.textContent ?? "";

beforeEach(() => {
  resetBrowseStateMemory();
  sessionStorage.clear();
  mockParams = SS1; mockSaved = null; mockUser = null; mockHold = null; mockHoldSave = null; mockAnswered = true; mockOnDevice = null; flags.jsUserTypes = true;
  mockAnswer = { status: "real", data: found(3), meta: {} };
  scroll.mockClear(); mockAsked.mockClear(); mockToast.mockClear(); mockToastGone.mockClear();
  Element.prototype.scrollIntoView = scroll;
});
afterEach(() => m.unmount());

it.each([["on the page with both searches", undefined, true], ["on the page of the programme search only", "programme_search", false]])("names Subjects only where it can be pressed: %s", async (_name, entry, named) => {
  mockParams = { ...SS1, mode: "programme", ...(entry ? { entry } : {}) } as typeof mockParams;
  const c = await open();
  expect(c.textContent).toContain("Open a programme to see what it is and which universities offer it.");
  expect(c.textContent!.includes("press Subjects")).toBe(named);
  expect(qa(c, '[role="button"],[role="tab"],button').some((el) => /^Subjects/.test(el.textContent ?? ""))).toBe(named);
});

describe("the answer to Continue", () => {
  it("moves nothing for the match made while the page opens", async () => {
    const c = await open();
    expect(c.textContent).toContain("3 programmes");
    expect(scroll).not.toHaveBeenCalled();
    expect(document.activeElement).toBe(document.body);
  });

  it.each([
    ["the number found", { status: "real", data: found(3), meta: {} }, /^3 programmes$/, /^3 programmes$/],
    ["no match", { status: "real", data: [], meta: {} }, /^None of the stored programme rules/, /^None of the stored programme rules/],
    ["a failed check", { status: "error", data: null, meta: {} }, /^We could not check your subjects$/, /^We could not check your subjects$/],
    ["no matcher", { status: "coming_soon", data: null, meta: {} }, /^Subject matching is unavailable$/, /^Subject matching is unavailable$/],
    ["a note above the number", { status: "fallback", data: found(2), meta: {} }, /^2 programmes$/, /^We found possible programmes/],
  ])("takes the focus and comes into view: %s", async (_name, answer, focus, top) => {
    const c = await open();
    mockAnswer = answer;
    press(c, "Continue");
    await settle();
    expect(focused()).toMatch(focus);
    expect(document.activeElement?.getAttribute("tabindex")).toBe("-1");
    expect(scroll).toHaveBeenCalledTimes(1);
    expect((scroll.mock.contexts[0] as HTMLElement).textContent).toMatch(top);
  });

  it("leaves a dialog alone that was opened while the match was made", async () => {
    const c = await open();
    const match: { open: () => void } = { open: () => undefined };
    mockHold = new Promise((resolve) => { match.open = resolve; });
    press(c, "Continue");
    const dialog = document.createElement("div");
    dialog.setAttribute("aria-modal", "true");
    document.body.appendChild(dialog);
    match.open();
    await settle();
    dialog.remove();
    expect(c.textContent).toContain("3 programmes");
    expect(scroll).not.toHaveBeenCalled();
    expect(focused()).not.toBe("3 programmes");
  });

  it("does the same for Try again", async () => {
    mockAnswer = { status: "error", data: null, meta: {} };
    const c = await open();
    expect(scroll).not.toHaveBeenCalled();
    mockAnswer = { status: "real", data: found(1), meta: {} };
    press(c, "Try matching my subjects again");
    await settle();
    expect(focused()).toBe("1 programme");
  });

  it("leaves a student alone who went on choosing, or who is typing", async () => {
    const c = await open();
    let answer: () => void = () => undefined;
    mockHold = new Promise((resolve) => { answer = resolve; });
    press(c, "Continue");
    click(q(c, "[data-picker]")!);
    answer();
    await settle();
    expect(scroll).not.toHaveBeenCalled();
    const field = document.createElement("input");
    field.getClientRects = () => [{}] as never;
    m.container.appendChild(field);
    press(c, "Continue");
    field.focus();
    await settle();
    expect(document.activeElement).toBe(field);
    expect(scroll).not.toHaveBeenCalled();
  });
});

describe("the words that say the account did not change", () => {
  const REPLACES = /^These subjects are not the ones saved in your account.*Save these subjects to my account$/;
  const FAILED = /^We could not save these subjects.*Try again$/;
  const starts = () => scroll.mock.contexts.map((el) => (el as HTMLElement).textContent ?? "");
  const held = () => { let open: () => void = () => undefined; const wait = new Promise<void>((resolve) => { open = resolve; }); return { wait, open }; };
  const start = async (says: RegExp) => {
    mockUser = { id: "u1" };
    mockSaved = { userType: "senior_secondary", ssClass: "ss1", stream: "science", olevelSubjects: [...SUBJECTS.split(","), "Government"] };
    const c = await open();
    if (says === FAILED) mockAnswered = false;
    return c;
  };

  it.each([["not the saved ones", REPLACES], ["saving failed", FAILED]])("are where the page starts when they come before the results: %s", async (_name, says) => {
    const c = await start(says);
    const match = held();
    mockHold = match.wait;
    press(c, "Continue");
    await settle();
    expect(c.textContent).toMatch(/Your account has not changed|We could not save these subjects/);
    expect(scroll).not.toHaveBeenCalled();
    match.open();
    await settle();
    expect(starts()).toEqual([expect.stringMatching(says)]);
    expect(focused()).toBe("3 programmes");
  });

  it.each([["not the saved ones", REPLACES], ["saving failed", FAILED]])("are where the page starts when they come after the results: %s", async (_name, says) => {
    const c = await start(says);
    const save = held();
    mockHoldSave = save.wait;
    press(c, "Continue");
    await settle();
    expect(starts()).toEqual(["3 programmes"]);
    // Still moving there: what is above the results can be passing through the upper half.
    HTMLElement.prototype.getClientRects = () => [{}] as never;
    save.open();
    await settle();
    delete (HTMLElement.prototype as Partial<HTMLElement>).getClientRects;
    expect(starts()).toEqual(["3 programmes", expect.stringMatching(says)]);
    expect(focused()).toBe("3 programmes");
  });

  it("come before a note when both stand above the results", async () => {
    const c = await start(REPLACES);
    mockAnswer = { status: "fallback", data: found(2), meta: {} };
    const match = held();
    mockHold = match.wait;
    press(c, "Continue");
    await settle();
    match.open();
    await settle();
    expect(c.textContent).toContain("We found possible programmes");
    expect(starts()).toEqual([expect.stringMatching(REPLACES)]);
  });

  const later = (ms: number) => { const now = Date.now(); jest.spyOn(Date, "now").mockReturnValue(now + ms); };
  it.each([
    ["put the focus elsewhere", () => (document.activeElement as HTMLElement).blur()],
    ["turned the wheel", () => window.dispatchEvent(new Event("wheel"))],
    ["moved a finger", () => window.dispatchEvent(new Event("touchmove"))],
    ["pressed Page Down", () => window.dispatchEvent(new KeyboardEvent("keydown", { key: "PageDown" }))],
    ["used the scroll bar", () => { later(1500); window.dispatchEvent(new Event("scroll")); }],
  ])("come late without moving the page for a student who %s, and are told where that student is", async (_name, goOn) => {
    const c = await start(REPLACES);
    const save = held();
    mockHoldSave = save.wait;
    press(c, "Continue");
    await settle();
    goOn();
    save.open();
    await settle();
    jest.restoreAllMocks();
    expect(c.textContent).toContain("Your account has not changed");
    expect(starts()).toEqual(["3 programmes"]);
    expect(mockToast).toHaveBeenCalledTimes(1);
    expect(mockToast.mock.calls[0][0]).toBe("These subjects are not saved in your account. See the note above the results.");
    // Once it no longer holds, the message goes too.
    mockToastGone.mockClear();
    click(q(c, "[data-picker]")!);
    await settle();
    expect(mockToastGone).toHaveBeenCalledWith(mockToast.mock.calls[0][3]);
  });

  it("are told, not shown, to a student who is typing at the start of the results", async () => {
    const c = await start(REPLACES);
    const save = held();
    mockHoldSave = save.wait;
    press(c, "Continue");
    await settle();
    const heading = document.activeElement as HTMLElement;
    heading.setAttribute("contenteditable", "true");
    Object.defineProperty(heading, "isContentEditable", { value: true });
    heading.getClientRects = () => [{}] as never;
    save.open();
    await settle();
    expect(c.textContent).toContain("Your account has not changed");
    expect(starts()).toEqual(["3 programmes"]);
    expect(mockToast).toHaveBeenCalledTimes(1);
  });

  it("are looked out for again: a student who scrolls on after the first ones is not moved by the next", async () => {
    const c = await start(REPLACES);
    const first = held();
    mockHoldSave = first.wait;
    press(c, "Continue");
    await settle();
    first.open();
    await settle();
    expect(starts()).toEqual(["3 programmes", expect.stringMatching(REPLACES)]);
    const second = held();
    mockHoldSave = second.wait;
    press(c, "Save these subjects to my account");
    window.dispatchEvent(new Event("wheel"));
    mockAnswered = false;
    second.open();
    await settle();
    expect(c.textContent).toMatch(/We could not save these subjects/);
    expect(scroll).toHaveBeenCalledTimes(2);
    expect(mockToast).toHaveBeenCalledTimes(1);
  });

  it("and the movement they cause is the page's own: the next ones still come into view", async () => {
    const c = await start(REPLACES);
    const first = held();
    mockHoldSave = first.wait;
    press(c, "Continue");
    await settle();
    later(1500);
    first.open();
    await settle();
    window.dispatchEvent(new Event("scroll"));
    const second = held();
    mockHoldSave = second.wait;
    press(c, "Save these subjects to my account");
    (qa(c, '[tabindex="-1"]').find((el) => el.textContent === "3 programmes")!).focus();
    mockAnswered = false;
    second.open();
    await settle();
    jest.restoreAllMocks();
    expect(c.textContent).toMatch(/We could not save these subjects/);
    expect(scroll).toHaveBeenCalledTimes(3);
    expect(mockToast).not.toHaveBeenCalled();
  });

  describe("on a page behind another one", () => {
    const back = async () => { m.rerender(page()); await act(async () => { await new Promise((resolve) => setTimeout(resolve, 340)); }); };
    const lateBehind = async () => {
      const c = await start(REPLACES);
      const save = held();
      mockHoldSave = save.wait;
      press(c, "Continue");
      await settle();
      (document.activeElement as HTMLElement).blur();
      m.rerender(page(false));
      save.open();
      await settle();
      expect(c.textContent).toContain("Your account has not changed");
      expect(mockToast).not.toHaveBeenCalled();
      return c;
    };

    it("are told after coming back, once", async () => {
      await lateBehind();
      await back();
      expect(mockToast).toHaveBeenCalledTimes(1);
      m.rerender(page(false));
      await back();
      expect(mockToast).toHaveBeenCalledTimes(1);
    });

    it("are not told while another page is opened again at once, but after the next return", async () => {
      await lateBehind();
      m.rerender(page());
      m.rerender(page(false));
      await act(async () => { await new Promise((resolve) => setTimeout(resolve, 340)); });
      expect(mockToast).not.toHaveBeenCalled();
      await back();
      expect(mockToast).toHaveBeenCalledTimes(1);
    });

    it("are not told after coming back to where they are in sight", async () => {
      await lateBehind();
      HTMLElement.prototype.getClientRects = () => [{}] as never;
      await back();
      delete (HTMLElement.prototype as Partial<HTMLElement>).getClientRects;
      expect(mockToast).not.toHaveBeenCalled();
    });

    it.each([["another page opens", () => m.rerender(page(false))], ["this page closes", () => m.unmount()]])("the message goes when %s", async (_name, leave) => {
      const c = await start(REPLACES);
      const save = held();
      mockHoldSave = save.wait;
      press(c, "Continue");
      await settle();
      window.dispatchEvent(new Event("wheel"));
      save.open();
      await settle();
      expect(mockToast).toHaveBeenCalledTimes(1);
      mockToastGone.mockClear();
      leave();
      expect(mockToastGone).toHaveBeenCalledWith(mockToast.mock.calls[0][3]);
      m = mount(<></>);
    });
  });

  it("are not told twice to a student who already sees them", async () => {
    const c = await start(REPLACES);
    const save = held();
    mockHoldSave = save.wait;
    press(c, "Continue");
    await settle();
    (document.activeElement as HTMLElement).blur();
    HTMLElement.prototype.getClientRects = () => [{}] as never;
    save.open();
    await settle();
    delete (HTMLElement.prototype as Partial<HTMLElement>).getClientRects;
    expect(c.textContent).toContain("Your account has not changed");
    expect(mockToast).not.toHaveBeenCalled();
  });

  it.each([
    ["the page's own movement", () => window.dispatchEvent(new Event("scroll"))],
    ["another key", () => window.dispatchEvent(new KeyboardEvent("keydown", { key: "Shift" }))],
  ])("still come into view after %s", async (_name, happens) => {
    const c = await start(REPLACES);
    const save = held();
    mockHoldSave = save.wait;
    press(c, "Continue");
    await settle();
    happens();
    save.open();
    await settle();
    expect(starts()).toEqual(["3 programmes", expect.stringMatching(REPLACES)]);
    expect(mockToast).not.toHaveBeenCalled();
  });

  it("go when nothing is left to save: the page starts at the results again", async () => {
    const c = await start(REPLACES);
    mockSaved = { ...mockSaved, olevelSubjects: [] };
    press(c, "Continue");
    await settle();
    expect(c.textContent).toContain("These subjects are saved to your account.");
    mockSaved = { ...mockSaved, olevelSubjects: SUBJECTS.split(",") };
    const save = held();
    mockHoldSave = save.wait;
    scroll.mockClear();
    press(c, "Continue");
    await settle();
    expect(starts()).toEqual(["3 programmes"]);
    save.open();
    await settle();
    expect(c.textContent).not.toContain("These subjects are saved to your account.");
    expect(starts()).toEqual(["3 programmes", "3 programmes"]);
  });

  it("are not needed when the subjects were saved: the page starts at the results", async () => {
    const c = await start(REPLACES);
    mockSaved = { ...mockSaved, olevelSubjects: [] };
    press(c, "Continue");
    await settle();
    expect(c.textContent).toContain("These subjects are saved to your account.");
    expect(new Set(starts())).toEqual(new Set(["3 programmes"]));
  });
});

describe("the Subjects tab of a junior student", () => {
  beforeEach(() => { mockUser = { id: "u1" }; mockParams = { mode: "subjects" }; });
  const pickers = (c: HTMLElement) => qa(c, "[data-picker]").length;

  it("gives JS1 things to look at instead of exam subjects", async () => {
    mockSaved = { userType: "js1" };
    const c = await open();
    expect(pickers(c)).toBe(0);
    expect(c.textContent).toContain("there is nothing to choose now");
    expect(c.textContent).not.toMatch(/UTME|O-level/);
    expect(qa(c, '[aria-label="Continue"]')).toHaveLength(0);
    press(c, "Browse fields");
    press(c, "What can I do with my skills?");
    expect([mockDomains.mock.calls.length, mockMatcher.mock.calls.length]).toEqual([1, 1]);
    press(c, "Look at a programme");
    expect(c.textContent).toContain("Programme name");
    expect(c.textContent).not.toContain("subject-based matching");
    // The same page has "Choose the exact programme you mean" and a Select button.
    expect(c.textContent).not.toContain("nothing to choose");
  });

  it("keeps the subjects while the JS setting is off, whatever the account or the link says", async () => {
    flags.jsUserTypes = false;
    mockSaved = { userType: "js1" };
    mockParams = { mode: "subjects", user_type: "js1" };
    const c = await open();
    expect(pickers(c)).toBeGreaterThan(0);
    expect(c.textContent).not.toContain("Subjects you will meet later");
  });

  it.each([["js2"], ["js3"], ["senior_secondary"]])("keeps the subjects for %s", async (userType) => {
    mockSaved = { userType };
    expect(pickers(await open())).toBeGreaterThan(0);
  });

  const wait = async () => { let answer: () => void = () => undefined; mockHoldSave = new Promise((resolve) => { answer = resolve; }); const c = await open(); return { c, answer: async () => { answer(); await settle(); } }; };

  it.each([["js1", 0, "Subjects you will meet later"], ["js2", 2, "Choose the subjects"], ["senior_secondary", 2, "Choose the subjects"]])("says that it is loading until the account has answered: %s", async (userType, count, says) => {
    mockSaved = { userType };
    const { c, answer } = await wait();
    expect(pickers(c)).toBe(0);
    expect(c.textContent).toContain("Loading your profile");
    await answer();
    expect(c.textContent).not.toContain("Loading your profile");
    expect(pickers(c)).toBe(count);
    expect(c.textContent).toContain(says);
  });

  it("shows no programmes found from a link before the account has answered", async () => {
    mockSaved = { userType: "js1" };
    mockParams = SS1;
    const { c, answer } = await wait();
    expect(c.textContent).not.toContain("3 programmes");
    await answer();
    expect(c.textContent).not.toContain("3 programmes");
  });

  it("does not wait for a student this device knows to be past JS1, only for JS1", async () => {
    mockSaved = mockOnDevice = { userType: "senior_secondary" };
    const known = await wait();
    expect(pickers(known.c)).toBeGreaterThan(0);
    m.unmount();
    mockSaved = mockOnDevice = { userType: "js1" };
    expect(pickers((await wait()).c)).toBe(0);
  });

  it("waits for the next account on this device, whatever is known about the last one", async () => {
    mockSaved = mockOnDevice = { userType: "senior_secondary" };
    const { c } = await wait();
    expect(pickers(c)).toBe(2);
    mockOnDevice = null;
    mockUser = { id: "u2" };
    m.rerender(page());
    await settle();
    expect(pickers(c)).toBe(0);
    expect(c.textContent).toContain("Loading your profile");
  });

  it.each([
    ["staff at once", { id: "s1", account_type: "educator" }, true],
    ["a learner only once it is known who reads", { id: "u1" }, false],
  ])("offers the search by university to %s", async (_who, user, atOnce) => {
    mockUser = user;
    mockParams = { mode: "programme" };
    const { c, answer } = await wait();
    const offered = () => qa(c, '[role="button"]').some((el) => /^My university$/.test(el.textContent ?? ""));
    expect(offered()).toBe(atOnce);
    await answer();
    expect(offered()).toBe(true);
  });

  it.each([
    ["nobody", null, {}],
    ["a guest, who has an account id too", { id: "g1", auth_provider: "guest" }, {}],
    ["staff who came without the administrators' link", { id: "s1", account_type: "educator" }, {}],
    ["an owner who came without it", { id: "o1", account_type: "institution_admin" }, {}],
    ["staff who guide a student", { id: "s1" }, { guidance_student_id: "stu-1", guidance_target: "authorised_student" }],
  ])("does not wait for %s, nor speaks of a class that person does not have", async (_who, user, params) => {
    mockUser = user;
    mockParams = { mode: "subjects", ...params } as Record<string, string>;
    mockAnswered = false;
    const { c, answer } = await wait();
    expect(pickers(c)).toBeGreaterThan(0);
    await answer();
    expect(pickers(c)).toBeGreaterThan(0);
    expect(c.textContent).not.toMatch(/Loading your profile|your class/);
  });

  describe("when the account takes long to answer", () => {
    afterEach(() => jest.useRealTimers());
    const pass = (ms: number) => act(async () => { await jest.advanceTimersByTimeAsync(ms); });
    const OFFER = "Choose subjects now";
    const slow = async () => {
      jest.useFakeTimers();
      let answer: () => void = () => undefined;
      mockHoldSave = new Promise((resolve) => { answer = resolve; });
      m = mount(page());
      await pass(4900);
      expect(m.container.textContent).toContain("Loading your profile…");
      expect(m.container.textContent).not.toContain(OFFER);
      await pass(200);
      expect(m.container.textContent).toContain("taking longer than usual");
      return { c: m.container, answer: async () => { answer(); await pass(50); } };
    };

    it.each([["js1", 0], ["senior_secondary", 2]])("offers the subjects after 5 seconds, and still goes by the account once it answers: %s", async (userType, count) => {
      mockSaved = { userType };
      const { c, answer } = await slow();
      press(c, OFFER);
      await pass(20);
      expect(pickers(c)).toBe(2);
      expect(c.textContent).toContain("still loading, so we do not know your class yet. If you are in JS1, you do not need to choose any subjects now.");
      expect(focused()).toBe("Choose the subjects you want to use");
      await answer();
      expect(pickers(c)).toBe(count);
      expect(c.textContent).not.toContain("still loading");
    });

    it("goes on by itself when nobody presses, and asks the next account anew", async () => {
      mockSaved = { userType: "senior_secondary" };
      const { c, answer } = await slow();
      press(c, OFFER);
      mockUser = { id: "u2" };
      m.rerender(page());
      await pass(20);
      expect(pickers(c)).toBe(0);
      expect(c.textContent).not.toContain(OFFER);
      await answer();
      expect(pickers(c)).toBe(2);
    });
  });

  it("does not wait for an administrator, or while the JS setting is off", async () => {
    mockUser = { id: "u1" };
    mockParams = { ...SS1, admin: "1", admin_type: "secondary_school", guidance_target: "self" };
    expect(pickers((await wait()).c)).toBeGreaterThan(0);
    m.unmount();
    mockParams = { mode: "subjects" };
    flags.jsUserTypes = false;
    expect(pickers((await wait()).c)).toBeGreaterThan(0);
  });

  it("says that the profile was not read, keeps the subjects open, and reads it again when asked", async () => {
    mockAnswered = false;
    const c = await open();
    expect(c.textContent).toContain("We could not load your profile, so we do not know your class. You can still choose subjects here.");
    expect(pickers(c)).toBeGreaterThan(0);
    mockAnswered = true;
    mockSaved = { userType: "js1" };
    press(c, "Try loading my profile again");
    await settle();
    expect(c.textContent).toContain("Subjects you will meet later");
    expect(c.textContent).not.toContain("We could not load your profile");
    expect(pickers(c)).toBe(0);
  });

  it("goes by the account, not by the link, and shows JS1 no match from a link", async () => {
    mockSaved = { userType: "js2" };
    mockParams = { mode: "subjects", user_type: "js1" };
    expect(pickers(await open())).toBeGreaterThan(0);
    m.unmount();
    mockSaved = { userType: "js1" };
    mockParams = SS1;
    const c = await open();
    expect(pickers(c)).toBe(0);
    expect(c.textContent).not.toContain("3 programmes");
  });
});
