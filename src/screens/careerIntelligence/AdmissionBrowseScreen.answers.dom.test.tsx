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
let mockUser: { id: string } | null = null;
const mockDomains = jest.fn();
const mockMatcher = jest.fn();
const mockAsked = jest.fn();
jest.mock("expo-router", () => { const router = { push: jest.fn(), replace: jest.fn(), back: jest.fn() }; return { useLocalSearchParams: () => mockParams, useRouter: () => router }; });
jest.mock("@/lib/careerData", () => ({ careerData: {
  getProgrammesBySubjects: async (...a: unknown[]) => { mockAsked(...a); await mockHold; return mockAnswer; },
  getSubjectGrades: async () => ({ status: "real", data: { current: null }, meta: {} }),
} }));
jest.mock("@/lib/api", () => ({ API: {} }));
jest.mock("@/lib/startingPoint", () => ({ getStartingPoint: jest.fn(async () => mockSaved), readStartingPoint: jest.fn(async () => ({ profile: mockSaved, answered: true, schoolRecord: null })), saveStartingPoint: jest.fn() }));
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
jest.mock("@/lib/adminLearnerAudience", () => ({ adminLearnerAudienceForOrg: () => null }));
jest.mock("@/lib/provisioningData", () => ({ provisioningData: {} }));
jest.mock("@/lib/featureFlags", () => ({ featureFlags: { jsUserTypes: true } }));
jest.mock("@expo/vector-icons", () => ({ Feather: () => null }));

import { click, mount, q, qa, type Mounted } from "@/components/onboarding/domTestHarness";
import { resetBrowseStateMemory } from "@/lib/browseSessionState";
import { ThemeProvider } from "@/theme";
import AdmissionBrowseScreen from "./AdmissionBrowseScreen";

const found = (count: number) => Array.from({ length: count }, (_, i) => ({ id: `p${i}`, jambProgrammeId: `p${i}`, jambName: `Programme ${i}`, matchedSubjectCount: 5, matchedSubjects: [], matchBasis: "olevel" }));
const settle = () => act(async () => { await new Promise((resolve) => setTimeout(resolve, 20)); });
const scroll = jest.fn();
let m: Mounted;
const open = async () => {
  m = mount(<ThemeProvider><AdmissionBrowseScreen /></ThemeProvider>);
  await settle();
  return m.container;
};
const press = (c: HTMLElement, name: string) => click(qa(c, 'button, [role="button"]').find((el) => (el.getAttribute("aria-label") ?? el.textContent) === name)!);
const focused = () => document.activeElement?.textContent ?? "";

beforeEach(() => {
  resetBrowseStateMemory();
  sessionStorage.clear();
  mockParams = SS1; mockSaved = null; mockUser = null; mockHold = null;
  mockAnswer = { status: "real", data: found(3), meta: {} };
  scroll.mockClear(); mockAsked.mockClear();
  Element.prototype.scrollIntoView = scroll;
});
afterEach(() => m.unmount());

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
    press(c, "Open Skills Matcher");
    expect([mockDomains.mock.calls.length, mockMatcher.mock.calls.length]).toEqual([1, 1]);
    press(c, "Look at a programme");
    expect(c.textContent).toContain("Programme name");
    expect(c.textContent).not.toContain("subject-based matching");
  });

  it.each([["js2"], ["js3"], ["senior_secondary"]])("keeps the subjects for %s", async (userType) => {
    mockSaved = { userType };
    expect(pickers(await open())).toBeGreaterThan(0);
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
