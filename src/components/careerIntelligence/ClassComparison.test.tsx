import React from "react";
import { act, fireEvent, render, screen, within } from "@testing-library/react-native";
import { ThemeProvider } from "@/theme";
import { ClassComparison } from "./ClassComparison";
import { BeforeYouChoosePanel } from "./BeforeYouChoosePanel";
import { FINISH_ERROR_SESSION_CHANGED, SessionChangedError } from "@/lib/onboardingDraft";
import * as school from "@/lib/schoolClasses";
import { careerData } from "@/lib/careerData";
import type { ComparedProgramme, MyClass } from "@/lib/schoolClasses";

let mockRefocus: () => void = () => undefined;
jest.mock("expo-router", () => ({
  useRouter: () => ({ setParams: jest.fn() }),
  useLocalSearchParams: () => ({}),
  useFocusEffect: (effect: () => void | (() => void)) => {
    mockRefocus = effect;
    jest.requireActual("react").useEffect(effect, [effect]);
  },
}));
jest.mock("@/lib/careerData", () => ({ careerData: { getSavedItems: jest.fn(), getJambProgramme: jest.fn() } }));
jest.mock("@/lib/schoolClasses", () => ({
  ...jest.requireActual("@/lib/schoolClasses"),
  readMyClasses: jest.fn(), compareMyClasses: jest.fn(), readConsidering: jest.fn(), setConsidering: jest.fn(), readOpenedProgrammes: jest.fn(),
  identifyProgrammes: jest.fn(),
}));

const mocked = school as jest.Mocked<typeof school>;
const saves = careerData.getSavedItems as jest.Mock;
const listed = (classKey: MyClass["classKey"], names: string[], patch: Partial<MyClass> = {}): MyClass => ({
  classKey, state: "listed", listComplete: true, subjects: names.map((name) => ({ code: name, name })), updatedAt: "2026-12-23T10:00:00Z", ...patch,
});
const none = (classKey: MyClass["classKey"], state: MyClass["state"]): MyClass => ({ classKey, state, listComplete: false, subjects: [], updatedAt: null });
const SCIENCE = listed("science", ["Physics", "Chemistry"]);
const ART = listed("art", ["Government"], { listComplete: false });
const COMMERCIAL = listed("commercial", ["Commerce"]);
const savedProgramme = (id: string, label: string) => ({ id: `s-${id}`, entityType: "programme", entityId: id, label, createdAt: "" });
const medicine: ComparedProgramme = {
  jambProgrammeId: "med", name: "Medicine", sourceLabel: "JAMB brochure, Health, page 9", recordedOn: "2026-09-11", reason: null,
  classes: [
    { classKey: "science", result: "all_listed", reason: null, missing: [], namesDiffer: false },
    { classKey: "art", result: "needs_checking", reason: "list_not_finished", missing: [], namesDiffer: false },
    { classKey: "commercial", result: "some_missing", reason: null, missing: [{ kind: "subject", name: "Physics" }], namesDiffer: false },
  ],
};

/** What the server knows about each id. An id not named here is a JAMB programme. */
let known: Record<string, { jamb: string | null; name?: string | null; reason?: string }> = {};

const flush = () => act(async () => { await new Promise((r) => setTimeout(r, 0)); });
const openProgramme = jest.fn();
const findProgramme = jest.fn();
const ui = (stage: "js2" | "js3", userId = "u1") => (
  <ThemeProvider><ClassComparison stage={stage} userId={userId} openProgramme={openProgramme} findProgramme={findProgramme} /></ThemeProvider>
);
const show = async (stage: "js2" | "js3", classes: MyClass[] = [SCIENCE, ART, COMMERCIAL]) => {
  mocked.readMyClasses.mockResolvedValue({ kind: "ready", schoolId: "s1", classes });
  render(ui(stage));
  await flush();
};
const tick = (name: string | RegExp) => screen.getByRole("checkbox", { name });
const press = async (role: "button" | "checkbox", name: string | RegExp) => { fireEvent.press(screen.getByRole(role, { name })); await flush(); };

beforeEach(() => {
  jest.clearAllMocks();
  mocked.readConsidering.mockResolvedValue([]);
  mocked.readOpenedProgrammes.mockResolvedValue([]);
  mocked.compareMyClasses.mockResolvedValue({ kind: "ready", programmes: [medicine] });
  known = {};
  mocked.identifyProgrammes.mockImplementation(async (_user, ids) =>
    [...new Set(ids)].map((programmeId) => {
      const { jamb, name = null, reason = null } = known[programmeId] ?? { jamb: programmeId };
      return { programmeId, jambProgrammeId: jamb, name, reason };
    }),
  );
  saves.mockResolvedValue({ status: "real", data: [savedProgramme("med", "Medicine")] });
});

describe("the school's lists (JS2)", () => {
  it("shows subjects, date and what the school has not said, with no comparison", async () => {
    await show("js2", [SCIENCE, none("art", "not_offered"), none("commercial", "not_filled")]);
    expect(screen.getByText("Physics, Chemistry")).toBeTruthy();
    expect(screen.getByText("Your school, last updated 23 Dec 2026")).toBeTruthy();
    expect(screen.getByText("Your school says it does not have an Art class.")).toBeTruthy();
    expect(screen.getByText("Your school has not listed subjects for Commercial yet.")).toBeTruthy();
    expect(screen.getByText(school.CLASS_COPY.together)).toBeTruthy();
    expect(screen.getAllByRole("checkbox")).toHaveLength(1);
    expect(screen.queryByText(school.CLASS_COPY.unfinished)).toBeNull();
    expect(screen.queryByText(school.CLASS_COPY.compareTitle)).toBeNull();
    expect(saves).not.toHaveBeenCalled();
  });
  it("says when a list is unfinished", async () => {
    await show("js2");
    expect(screen.getAllByText(school.CLASS_COPY.unfinished)).toHaveLength(1);
  });
  it("keeps today's words when the school has confirmed nothing", async () => {
    mocked.readMyClasses.mockResolvedValue({ kind: "not_confirmed" });
    render(ui("js3"));
    expect(screen.getByText(school.CLASS_COPY.loading)).toBeTruthy();
    await flush();
    expect(screen.getByText("Your school has not confirmed its streams here yet")).toBeTruthy();
    expect(screen.queryByText(school.CLASS_COPY.compareTitle)).toBeNull();
  });
  it("a failed read says so and can be tried again", async () => {
    mocked.readMyClasses.mockResolvedValueOnce({ kind: "failed" });
    render(ui("js2"));
    await flush();
    expect(screen.getByText(school.CLASS_COPY.failed)).toBeTruthy();
    expect(screen.queryByText(/has not confirmed/)).toBeNull();
    mocked.readMyClasses.mockResolvedValue({ kind: "ready", schoolId: "s1", classes: [SCIENCE] });
    await press("button", "Try again");
    expect(screen.getByText("Physics, Chemistry")).toBeTruthy();
  });
  it("shows the session message when another account is signed in", async () => {
    mocked.readMyClasses.mockResolvedValue({ kind: "session_changed" });
    render(ui("js2"));
    await flush();
    expect(screen.getByText(FINISH_ERROR_SESSION_CHANGED)).toBeTruthy();
  });
  it("never shows one student's lists to the next", async () => {
    await show("js2");
    mocked.readMyClasses.mockReturnValue(new Promise(() => undefined));
    screen.rerender(ui("js2", "u2"));
    expect(screen.queryByText("Physics, Chemistry")).toBeNull();
  });
});

describe("thinking about a class", () => {
  const name = `${school.CLASS_COPY.thinking}: Science`;
  const kept = (listUpdatedAt: string) => [{ classKey: "science" as const, listUpdatedAt, savedAt: "x" }];
  it("is unticked until pressed, says where it is saved, and can be undone", async () => {
    await show("js2");
    expect(tick(name).props.accessibilityState).toMatchObject({ checked: false });
    expect(screen.queryByText(school.CLASS_COPY.thinkingNote)).toBeNull();
    mocked.setConsidering.mockResolvedValueOnce(kept(SCIENCE.updatedAt!));
    await press("checkbox", name);
    expect(mocked.setConsidering).toHaveBeenLastCalledWith("u1", "s1", SCIENCE, true);
    expect(screen.getByText(school.CLASS_COPY.thinkingNote)).toBeTruthy();
    expect(screen.queryByText(school.CLASS_COPY.listChanged)).toBeNull();
    mocked.setConsidering.mockResolvedValueOnce([]);
    await press("checkbox", name);
    expect(mocked.setConsidering).toHaveBeenLastCalledWith("u1", "s1", SCIENCE, false);
    expect(screen.queryByText(school.CLASS_COPY.thinkingNote)).toBeNull();
  });
  it("says when the school changed the list since", async () => {
    mocked.readConsidering.mockResolvedValue(kept("2026-01-01T00:00:00Z"));
    await show("js2");
    expect(screen.getByText(school.CLASS_COPY.listChanged)).toBeTruthy();
  });
  it.each([[new Error("full"), school.CLASS_COPY.saveFailed], [new SessionChangedError(), FINISH_ERROR_SESSION_CHANGED]])(
    "a save that failed is not shown as saved (%#)", async (error, message) => {
      await show("js2");
      mocked.setConsidering.mockRejectedValueOnce(error);
      await press("checkbox", name);
      expect(screen.getByText(message)).toBeTruthy();
      expect(tick(name).props.accessibilityState).toMatchObject({ checked: false });
    });
});

describe("comparing (JS3)", () => {
  it("checks ticked programmes and shows each class in words", async () => {
    await show("js3");
    expect(screen.queryByRole("button", { name: school.CLASS_COPY.check })).toBeNull();
    expect(mocked.compareMyClasses).not.toHaveBeenCalled();
    await press("checkbox", "Medicine");
    await press("button", school.CLASS_COPY.check);
    expect(mocked.compareMyClasses).toHaveBeenCalledWith("u1", ["med"]);
    const card = within(screen.getByLabelText("Results"));
    expect(card.getByText("Science: the subjects this programme asks for are on your school's list.")).toBeTruthy();
    expect(card.getByText("Art: Needs checking. Your school has not finished this list.")).toBeTruthy();
    expect(card.getByText("Commercial: not on your school's list: Physics.")).toBeTruthy();
    expect(card.getByText(/^Source: JAMB brochure, Health, page 9\. Sifter recorded it on 11/)).toBeTruthy();
    await press("button", "Open programme: Medicine");
    expect(openProgramme).toHaveBeenCalledWith("med");
    // Unticking a class or the programme takes its words away.
    await press("checkbox", "Art");
    expect(screen.queryByText(/^Art: /)).toBeNull();
    await press("checkbox", "Commercial");
    expect(screen.getByText(school.CLASS_COPY.pickTwo)).toBeTruthy();
    expect(screen.queryByLabelText("Results")).toBeNull();
    expect(screen.getByText(school.CLASS_COPY.scope)).toBeTruthy();
  });
  it("one listed class is still checked against programmes", async () => {
    await show("js3", [SCIENCE, none("art", "not_filled"), none("commercial", "not_offered")]);
    expect(screen.getByText(school.onlyOneText("science"))).toBeTruthy();
    expect(screen.queryByText(school.CLASS_COPY.pickClasses)).toBeNull();
    await press("checkbox", "Medicine");
    await press("button", school.CLASS_COPY.check);
    expect(screen.getByText(/^Science: the subjects/)).toBeTruthy();
  });
  it("no listed class: nothing to compare", async () => {
    await show("js3", [none("science", "not_filled"), none("art", "not_offered"), none("commercial", "not_filled")]);
    expect(screen.queryByText(school.CLASS_COPY.compareTitle)).toBeNull();
  });
  it("a programme without a checked record says why and claims nothing", async () => {
    mocked.compareMyClasses.mockResolvedValue({ kind: "ready", programmes: [{ ...medicine, name: null, reason: "not_verified", classes: [] }] });
    await show("js3");
    await press("checkbox", "Medicine");
    await press("button", school.CLASS_COPY.check);
    expect(screen.getByText(`Needs checking. ${school.reasonText("not_verified")}`)).toBeTruthy();
    expect(screen.queryByText(/^Source|No source page/)).toBeNull();
  });
  it("lists saved first, then opened, the same programme once under its JAMB id, and only programmes", async () => {
    known = { "curriculum-law": { jamb: "jamb-law", name: "Law" } };
    saves.mockResolvedValue({ status: "real", data: [savedProgramme("curriculum-law", "Law"), savedProgramme("med", "Medicine"), { ...savedProgramme("r", "Lawyer"), entityType: "role" }] });
    mocked.readOpenedProgrammes.mockResolvedValue([{ programmeId: "nur", name: "Nursing" }, { programmeId: "jamb-law", name: "LAW" }]);
    await show("js3");
    const names = screen.getAllByRole("checkbox").map((box) => box.props.accessibilityLabel as string).slice(-3);
    expect(names).toEqual(["Law", "Medicine", "Nursing"]);
    await press("checkbox", "Law");
    await press("button", school.CLASS_COPY.check);
    expect(mocked.compareMyClasses).toHaveBeenCalledWith("u1", ["jamb-law"]);
  });
  it("a programme saved from the main search is checked as the one JAMB programme behind it, and says so", async () => {
    known = { mbbs: { jamb: "med", name: "Medicine and Surgery" } };
    saves.mockResolvedValue({ status: "real", data: [savedProgramme("mbbs", "MBBS")] });
    mocked.readOpenedProgrammes.mockResolvedValue([{ programmeId: "mbbs", name: "Medicine and Surgery" }]);
    await show("js3");
    expect(screen.queryByRole("checkbox", { name: "Medicine and Surgery" })).toBeNull();
    await press("checkbox", "MBBS");
    await press("button", school.CLASS_COPY.check);
    expect(mocked.compareMyClasses).toHaveBeenCalledWith("u1", ["med"]);
    expect(screen.getByText(school.checkedAsText("Medicine and Surgery"))).toBeTruthy();
    expect(screen.getByText(/^Science: the subjects/)).toBeTruthy();
    await press("button", "Open programme: MBBS");
    expect(openProgramme).toHaveBeenCalledWith("med");
  });
  it("one that is several JAMB programmes, or none, says why and how to go on, beside one that can be checked", async () => {
    known = {
      acc: { jamb: null, name: "Accounting", reason: "several_programmes" },
      odd: { jamb: null, name: "Odd", reason: "no_jamb_programme" },
    };
    saves.mockResolvedValue({ status: "real", data: [savedProgramme("med", "Medicine"), savedProgramme("acc", "Accounting")] });
    mocked.readOpenedProgrammes.mockResolvedValue([{ programmeId: "odd", name: "Odd" }]);
    await show("js3");
    await press("checkbox", "Accounting");
    await press("checkbox", "Odd");
    await press("button", school.CLASS_COPY.check);
    // Nothing the server could compare, so it is not asked.
    expect(mocked.compareMyClasses).not.toHaveBeenCalled();
    expect(screen.getByText(`Needs checking. ${school.reasonText("several_programmes")}`)).toBeTruthy();
    expect(screen.getByText(`Needs checking. ${school.reasonText("no_jamb_programme")}`)).toBeTruthy();
    expect(screen.queryByText(/no checked record|^Checked as/)).toBeNull();
    await press("button", "Find a programme instead of Accounting");
    expect(findProgramme).toHaveBeenCalled();
    await press("checkbox", "Medicine");
    await press("button", school.CLASS_COPY.check);
    expect(mocked.compareMyClasses).toHaveBeenCalledWith("u1", ["med"]);
    expect(screen.getByText(/^Science: the subjects/)).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Find a programme instead of Medicine" })).toBeNull();
  });
  it("the exact programme, once opened, replaces the one of the same name that could not be told apart", async () => {
    known = { acc: { jamb: null, name: "Accounting", reason: "several_programmes" } };
    saves.mockResolvedValue({ status: "real", data: [savedProgramme("acc", "Accounting")] });
    mocked.readOpenedProgrammes.mockResolvedValue([{ programmeId: "jamb-acc", name: "Accounting" }]);
    await show("js3");
    expect(screen.getAllByRole("checkbox", { name: "Accounting" })).toHaveLength(1);
    await press("checkbox", "Accounting");
    await press("button", school.CLASS_COPY.check);
    expect(mocked.compareMyClasses).toHaveBeenCalledWith("u1", ["jamb-acc"]);
  });
  it("programmes that could not be looked up are not called empty or unlinked", async () => {
    mocked.identifyProgrammes.mockRejectedValueOnce(new Error("offline"));
    await show("js3");
    expect(screen.getByText(school.CLASS_COPY.savedFailed)).toBeTruthy();
    expect(screen.queryByText(school.CLASS_COPY.noProgrammes)).toBeNull();
    expect(screen.queryByRole("checkbox", { name: "Medicine" })).toBeNull();
    await press("button", "Try again to load your saved programmes");
    expect(tick("Medicine")).toBeTruthy();
  });
  it("a programme taken off the saved list is no longer ticked", async () => {
    saves.mockResolvedValue({ status: "real", data: [savedProgramme("med", "Medicine"), savedProgramme("nur", "Nursing")] });
    await show("js3");
    await press("checkbox", "Medicine");
    await press("checkbox", "Nursing");
    saves.mockResolvedValue({ status: "real", data: [savedProgramme("nur", "Nursing")] });
    act(() => mockRefocus());
    await flush();
    await press("button", school.CLASS_COPY.check);
    expect(mocked.compareMyClasses).toHaveBeenCalledWith("u1", ["nur"]);
    saves.mockResolvedValue({ status: "real", data: [savedProgramme("law", "Law")] });
    act(() => mockRefocus());
    await flush();
    expect(tick("Law")).toBeTruthy();
    expect(screen.queryByRole("button", { name: school.CLASS_COPY.check })).toBeNull();
  });
  it("a saved list that cannot be read again keeps what was shown", async () => {
    await show("js3");
    saves.mockResolvedValue({ status: "unavailable", data: null });
    act(() => mockRefocus());
    await flush();
    expect(screen.getByText(school.CLASS_COPY.savedFailed)).toBeTruthy();
    expect(tick("Medicine")).toBeTruthy();
  });
  it("a save without a name takes the JAMB name", async () => {
    known = { mbbs: { jamb: "med", name: "Medicine and Surgery" } };
    (careerData.getJambProgramme as jest.Mock).mockResolvedValue({ status: "unavailable", data: null });
    saves.mockResolvedValue({ status: "real", data: [savedProgramme("mbbs", "")] });
    await show("js3");
    expect(tick("Medicine and Surgery")).toBeTruthy();
  });
  it("two saved programmes without a known name stay two", async () => {
    (careerData.getJambProgramme as jest.Mock).mockRejectedValue(new Error("offline"));
    saves.mockResolvedValue({ status: "real", data: [savedProgramme("a", ""), savedProgramme("b", "")] });
    await show("js3");
    expect(screen.getAllByRole("checkbox", { name: "Bookmarked programme" })).toHaveLength(2);
  });
  it("at most five at a time, and a long list is opened on request", async () => {
    saves.mockResolvedValue({ status: "real", data: Array.from({ length: 10 }, (_, i) => savedProgramme(`p${i}`, `Programme ${i}`)) });
    await show("js3");
    expect(screen.queryByRole("checkbox", { name: "Programme 9" })).toBeNull();
    await press("button", "Show all 10 programmes");
    for (const i of [0, 1, 2, 3, 9]) await press("checkbox", `Programme ${i}`);
    expect(tick("Programme 5").props.accessibilityState).toMatchObject({ disabled: true });
    expect(tick("Programme 9").props.accessibilityState).toMatchObject({ checked: true, disabled: false });
    expect(screen.getByText(school.CLASS_COPY.pickLimit)).toBeTruthy();
  });
  it("nothing saved or opened: says so, and finds one after coming back", async () => {
    saves.mockResolvedValue({ status: "real", data: [] });
    await show("js3");
    expect(screen.getByText(school.CLASS_COPY.noProgrammes)).toBeTruthy();
    await press("button", "Find a programme");
    expect(findProgramme).toHaveBeenCalled();
    mocked.readOpenedProgrammes.mockResolvedValue([{ programmeId: "nur", name: "Nursing" }]);
    act(() => mockRefocus());
    await flush();
    expect(tick("Nursing")).toBeTruthy();
  });
  it("saved programmes that could not be read are not called empty", async () => {
    saves.mockResolvedValue({ status: "coming_soon", data: null });
    await show("js3");
    expect(screen.getByText(school.CLASS_COPY.savedFailed)).toBeTruthy();
    expect(screen.queryByText(school.CLASS_COPY.noProgrammes)).toBeNull();
    saves.mockResolvedValue({ status: "real", data: [savedProgramme("med", "Medicine")] });
    await press("button", "Try again to load your saved programmes");
    expect(tick("Medicine")).toBeTruthy();
    expect(screen.queryByText(school.CLASS_COPY.savedFailed)).toBeNull();
  });
  it("a failed check keeps the ticks; a second press while checking sends nothing", async () => {
    await show("js3");
    await press("checkbox", "Medicine");
    let answer: (value: { kind: "failed" }) => void = () => undefined;
    mocked.compareMyClasses.mockReturnValueOnce(new Promise((resolve) => { answer = resolve; }));
    await press("button", school.CLASS_COPY.check);
    await press("button", school.CLASS_COPY.checking);
    expect(mocked.compareMyClasses).toHaveBeenCalledTimes(1);
    await act(async () => answer({ kind: "failed" }));
    expect(screen.getByText(school.CLASS_COPY.checkFailed)).toBeTruthy();
    expect(tick("Medicine").props.accessibilityState).toMatchObject({ checked: true });
    await press("button", school.CLASS_COPY.check);
    expect(screen.queryByText(school.CLASS_COPY.checkFailed)).toBeNull();
    expect(screen.getByLabelText("Results")).toBeTruthy();
  });
  it("a school that is no longer confirmed goes back to today's words", async () => {
    await show("js3");
    await press("checkbox", "Medicine");
    mocked.compareMyClasses.mockResolvedValue({ kind: "not_confirmed" });
    await press("button", school.CLASS_COPY.check);
    expect(screen.getByText("Your school has not confirmed its streams here yet")).toBeTruthy();
    expect(screen.queryByText("Physics, Chemistry")).toBeNull();
  });
});

describe("inside the panel", () => {
  const actions = { openRoles: jest.fn(), openDomains: jest.fn(), openSkillsMatcher: jest.fn(), openProgrammeRequirements: jest.fn(), openProgramme };
  const panel = async (stage: "js1" | "js2" | "js3", schoolClasses: boolean) => {
    mocked.readMyClasses.mockResolvedValue({ kind: "ready", schoolId: "s1", classes: [SCIENCE] });
    render(<ThemeProvider><BeforeYouChoosePanel stage={stage} userId="u1" actions={actions} schoolClasses={schoolClasses} /></ThemeProvider>);
    await flush();
    await press("button", { js1: /^What are streams/, js2: /^Subjects, streams/, js3: /^Streams and programme/ }[stage]);
  };
  it.each(["js1", "js2", "js3"] as const)("%s with the switch off: as before, and no request", async (stage) => {
    await panel(stage, false);
    expect(mocked.readMyClasses).not.toHaveBeenCalled();
    expect(saves).not.toHaveBeenCalled();
    expect(screen.queryByText(school.CLASS_COPY.js1)).toBeNull();
    expect(Boolean(screen.queryByText("Your school has not confirmed its streams here yet"))).toBe(stage === "js3");
  });
  it("js1 only reads about classes", async () => {
    await panel("js1", true);
    expect(screen.getByText(school.CLASS_COPY.js1)).toBeTruthy();
    expect(mocked.readMyClasses).not.toHaveBeenCalled();
  });
  it.each(["js2", "js3"] as const)("%s sees the school's lists in place of today's words", async (stage) => {
    await panel(stage, true);
    expect(screen.getByText("Physics, Chemistry")).toBeTruthy();
    expect(screen.queryByText("Your school has not confirmed its streams here yet")).toBeNull();
    expect(Boolean(screen.queryByText(school.CLASS_COPY.compareTitle))).toBe(stage === "js3");
    // Today's questions and requirement search stay.
    expect(screen.getByRole("button", { name: stage === "js2" ? "Save question" : "Check a programme's requirements" })).toBeTruthy();
  });
});
