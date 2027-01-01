/**
 * The orders in which the plan is read, the JAMB lookup answers, a choice is
 * pressed and its save is stored, refused or lost. In every one the tick and
 * the sentences must agree with the plan that is stored.
 */
import { guidanceRow } from "@/lib/testing/guidanceServer";

let mockRow = guidanceRow();
/** Each read or save of the plan, and each JAMB lookup, waits here while its list is set. */
const mockWaiting: Record<"read" | "save" | "lookup", (() => void)[] | null> = { read: null, save: null, lookup: null };
const mockWait = (kind: "read" | "save" | "lookup") => mockWaiting[kind] && new Promise<void>((resolve) => mockWaiting[kind]!.push(resolve));
/** What the next saves do: "lost" is stored without a reply. */
let mockOutcomes: ("ok" | "failed" | "refused" | "lost")[] = [];
let mockResume = "university_offerings";
let mockUser = "u1";
let mockSignIn = "email";
let mockUnread = false;
const mockOpen = jest.fn();
jest.mock("@/components/careerIntelligence/SaveButton", () => jest.requireActual("@/components/careerIntelligence/planSaveDouble"));
jest.mock("expo-router", () => {
  const react = jest.requireActual("react");
  const Shown = react.createContext(true);
  return {
    Shown,
    useFocusEffect: (run: () => void) => { const shown = react.useContext(Shown); react.useEffect(() => (shown ? run() : undefined), [run, shown]); },
    useLocalSearchParams: () => ({ user_type: "jamb", resume: mockResume }),
    usePathname: () => "/explore/programme/soc",
    useRouter: () => ({ push: jest.fn(), replace: jest.fn(), back: jest.fn(), canGoBack: () => true }),
  };
});
jest.mock("react-native/Libraries/Utilities/useWindowDimensions", () => ({ __esModule: true, default: () => ({ width: 390, height: 844, scale: 1, fontScale: 1 }) }));
jest.mock("expo-secure-store", () => require("@/lib/testing/staleTabHarness").secureStoreMock);
jest.mock("@/lib/deviceId", () => ({ getOrCreateDeviceId: jest.fn().mockResolvedValue("device-1") }));
jest.mock("@/lib/config", () => ({ API_BASE: "https://example.invalid" }));
jest.mock("@react-native-async-storage/async-storage", () => ({ __esModule: true, default: { getItem: async () => null, setItem: async () => undefined, removeItem: async () => undefined } }));
jest.mock("@/hooks/useAuth", () => ({ useAuth: () => ({ user: { id: mockUser, auth_provider: mockSignIn } }) }));
jest.mock("@/lib/exploreNav", () => ({
  ADMIN_EXPLORE_BASE: "/(admin)/workspace-explore",
  useExploreNav: () => ({ base: "/explore", domain: jest.fn(), programme: mockOpen }),
}));
jest.mock("@expo/vector-icons", () => ({ Feather: () => null }));
const mockNames: Record<string, string> = { soc: "Sociology", eco: "Economics" };
jest.mock("@/lib/programmeIdentity", () => ({
  ...jest.requireActual("@/lib/programmeIdentity"),
  findJambProgramme: async (id: string) => { await mockWait("lookup"); return { status: "exact", row: { jambProgrammeId: `jamb-${id}`, programmeId: id, jambName: mockNames[id] } }; },
}));
/** What this device last read of the plan, when a test gives it one. */
let mockDeviceCopy: (() => Promise<unknown>) | null = null;
jest.mock("@/lib/careerCache", () => {
  const actual = jest.requireActual("@/lib/careerCache");
  return { ...actual, lastKnownGuidance: () => (mockDeviceCopy ?? actual.lastKnownGuidance)() };
});
jest.mock("@/lib/careerData", () => {
  const actual = jest.requireActual("@/lib/careerData");
  const real = (data: unknown) => ({ status: "real", data, meta: {} });
  return {
    ...actual,
    careerData: {
      ...actual.careerData,
      getGuidancePath: async () => { const now = mockRow.read(); await mockWait("read"); return mockUnread ? { status: "error", data: null, meta: { notice: "Could not read." } } : real(now); },
      saveGuidancePath: async ({ path, ...save }: { path: Record<string, any> }) => {
        await mockWait("save");
        const outcome = mockOutcomes.shift() ?? "ok";
        if (outcome === "failed") return { status: "error", data: null, meta: { notice: "The server did not answer." } };
        if (outcome === "refused") return { status: "locked", data: null, meta: { notice: "Not saved. Your role cannot change this student's guidance." } };
        if (!mockRow.save(path, save)) return { status: "error", data: null, outOfDate: true };
        return outcome === "lost" ? { status: "error", data: null, meta: { notice: "The server did not answer." } } : real(mockRow.read());
      },
      getSavedItems: async () => real([]),
      getProgrammeForStudent: async (id: string) => real({ id, name: mockNames[id], studentName: mockNames[id], domains: [] }),
      getJambProgramme: async (id: string) => real({ jambName: mockNames[id.slice(5)], studentName: mockNames[id.slice(5)], requirements: null }),
      getJambProgrammeSchools: async () => real([{ schoolId: "sch-1", officialName: "Test University", schoolName: "Test University" }]),
      // "sch-old" is an earlier record of the same university.
      getSchoolProgrammes: async (id: string) => real([{ schoolId: id === "sch-old" ? "sch-1" : id }]),
    },
  };
});
const mockStudents: Record<string, ReturnType<typeof guidanceRow>> = {};
jest.mock("@/lib/provisioningData", () => ({
  provisioningData: {
    getGuidancePath: async (id: string) => mockStudents[id].read(),
    saveGuidancePath: async (id: string, path: Record<string, any>, _headers: unknown, save: object) => {
      await mockWait("save");
      if (mockOutcomes.shift() === "failed") throw new (jest.requireActual("@/lib/errors").ApiError)("down", 500);
      mockStudents[id].save(path, save);
      return mockStudents[id].read();
    },
  },
}));

import React from "react";
import { act, fireEvent, render, screen } from "@testing-library/react-native";
import { ThemeProvider } from "@/theme";
import { SEAT_REFUSED } from "@/lib/guidanceSave";
import { setCareerCacheIdentity, unsentWork } from "@/lib/careerCache";
import { cancelPendingOnboardingDraft } from "@/lib/onboardingDraft";
import { jwt, resetHarness } from "@/lib/testing/staleTabHarness";
import { PersistentLearningPlanDockProvider } from "@/components/careerIntelligence/PersistentLearningPlanDock";
import ProgrammeDetailRefinedScreen from "./ProgrammeDetailRefinedScreen";

const { Shown } = jest.requireMock("expo-router") as { Shown: React.Context<boolean> };
const flush = async () => { for (let i = 0; i < 8; i += 1) await act(async () => { await new Promise((r) => setTimeout(r, 0)); }); };
const hold = (...kinds: (keyof typeof mockWaiting)[]) => kinds.forEach((kind) => { mockWaiting[kind] = []; });
/** Lets the oldest one that waits go on. */
const letGo = async (kind: keyof typeof mockWaiting) => { mockWaiting[kind]!.shift()!(); await flush(); };
/** Nothing waits any more. */
const open = async (kind: keyof typeof mockWaiting) => { const all = mockWaiting[kind] ?? []; mockWaiting[kind] = null; all.forEach((go) => go()); await flush(); };

/** The pages that are mounted, as a stack of them is: only the last one named in `shown` is in front. */
const pages = (ids: string[], shown: string) => <ThemeProvider>{ids.map((id) => (
  <Shown.Provider key={id} value={id === shown}><ProgrammeDetailRefinedScreen programmeId={id} userType="jamb" initialSchoolId={mockResume === "university_context" && id === "soc" ? "sch-1" : undefined} /></Shown.Provider>
))}</ThemeProvider>;
const show = async () => { render(pages(["soc"], "soc")); await flush(); };
const goTo = async (ids: string[], shown: string) => { screen.rerender(pages(ids, shown)); await flush(); };

const box = (name = "Sociology") => screen.getByRole("checkbox", { name: new RegExp(`^(Save ${name}|Select ${name} programme)$`) });
const ticked = (name?: string) => box(name).props.accessibilityState.checked;
const press = async (target: Parameters<typeof fireEvent.press>[0]) => { fireEvent.press(target); await flush(); };
const instead = (name: string) => press(screen.getByRole("button", { name: `Plan for ${name} instead` }));
const university = () => press(screen.getAllByText("See this university's requirements")[0]);
const SAVED = "Test University is saved in your guidance path.";
/** The university's own page, which opens after choosing one. */
const onItsPage = async () => { await goTo([], "none"); mockResume = "university_context"; await goTo(["soc"], "soc"); };
/** Try again there says that it is saved. */
const savedUniversity = async () => {
  mockOutcomes = ["failed"];
  await university();
  await onItsPage();
  await press(retry()!);
  expect(screen.getByText(SAVED)).toBeTruthy();
};
const UNSAVED = "Your last choice is not saved yet.";
const retry = () => screen.queryByRole("button", { name: "Try saving your choice again" });
/** What the plan's own line says, read from the dock's props so that a closed tray counts too. */
const says = () => screen.UNSAFE_root.findAll((node: any) => typeof node.type === "function" && node.type.name === "ProgrammePageLearningTray").map((node: any) => node.props.statusMessage ?? null)[0];
/** The university that the tray ticks. */
const inTray = () => screen.UNSAFE_root.findAll((node: any) => typeof node.type === "function" && Boolean(node.props.d078Route?.programmeLabel)).map((node: any) => node.props.d078Route.institutionContextLabel ?? null)[0];
const INSTITUTION = "Institution: Test University";
const stored = () => mockRow.stored.programme?.name;
const plan = (id: string, name: string) => ({ programme: { id, name }, programmes: [{ programme: { id, name } }] });
/** The tick, what is stored and the sentence all say the same. */
const agree = (has: boolean) => {
  expect(stored() === "Sociology").toBe(has);
  expect(ticked()).toBe(has);
  expect(says() ?? "").toMatch(has ? /^Sociology (is in|added to) your learning plan\.$/ : /^$|^Sociology (is not in|removed from) your learning plan\.$/);
  expect(screen.queryByText(UNSAVED)).toBeNull();
};

beforeEach(() => {
  mockRow = guidanceRow({});
  mockWaiting.read = mockWaiting.save = mockWaiting.lookup = null;
  mockOutcomes = [];
  mockResume = "university_offerings";
  mockUser = "u1";
  mockSignIn = "email";
  mockUnread = false;
  mockDeviceCopy = null;
  mockOpen.mockClear();
  cancelPendingOnboardingDraft();
  resetHarness(jwt("u1"));
});

describe("the JAMB lookup", () => {
  it.each([["while the save is running", true], ["after the save", false]])("that answers %s leaves the tick on", async (_name, during) => {
    hold("lookup", "save");
    await show();
    await press(box());
    if (!during) await open("save");
    await open("lookup");
    expect(ticked()).toBe(true);
    await open("save");
    agree(true);
  });

  it("finds a plan that has the programme under its other id, and unticking takes that out", async () => {
    mockRow = guidanceRow(plan("jamb-soc", "Sociology"));
    hold("lookup");
    await show();
    expect(ticked()).toBe(false);
    await open("lookup");
    agree(true);
    await press(box());
    agree(false);
  });

  it("another programme under the other id is not this one", async () => {
    mockRow = guidanceRow(plan("jamb-soc", "Law"));
    await show();
    agree(false);
  });

  it("that answers after the programme was added under its first id: unticking takes it out", async () => {
    mockRow = guidanceRow(plan("jamb-soc", "Sociology"));
    hold("lookup");
    await show();
    await press(box());
    await open("lookup");
    agree(true);
    await press(box());
    agree(false);
  });
});

describe("a read of the plan", () => {
  it.each([["before", false], ["after", true]])("from before the press that answers %s the save does not count", async (_name, afterSave) => {
    hold("read");
    await show();
    const [early] = mockWaiting.read!;
    mockWaiting.read = null;
    if (!afterSave) hold("save");
    await press(box());
    early();
    await flush();
    expect(ticked()).toBe(true);
    await open("save");
    agree(true);
  });

  it("that would start while a save is running waits for it", async () => {
    hold("save");
    await show();
    await press(box());
    await goTo(["soc"], "none");
    await goTo(["soc"], "soc");
    expect(ticked()).toBe(true);
    await open("save");
    agree(true);
  });
});

describe("pressing again while a save is running", () => {
  it.each([[2, false], [3, true]])("%s presses: the last one counts", async (presses, has) => {
    hold("save");
    await show();
    for (let i = 0; i < presses; i += 1) await press(box());
    expect(ticked()).toBe(has);
    for (let i = 0; i < presses; i += 1) {
      await letGo("save");
      expect(ticked()).toBe(has);
    }
    agree(has);
  });

  it("the last one counts also when the server would answer it first", async () => {
    hold("save");
    await show();
    await press(box());
    await press(box());
    mockWaiting.save!.pop()!();
    await flush();
    await open("save");
    agree(false);
  });

  it("a refusal of the first press does not move the tick of the second", async () => {
    await show();
    hold("save");
    mockOutcomes = ["refused", "ok"];
    await press(box());
    await press(box());
    await press(box());
    await letGo("save");
    expect(ticked()).toBe(true);
    await open("save");
    agree(true);
  });
});

describe("two reads of the plan", () => {
  it("the later one counts when the earlier one answers last", async () => {
    mockRow = guidanceRow(plan("soc", "Sociology"));
    hold("read");
    await show();
    await goTo(["soc"], "none");
    mockRow = guidanceRow({}); // changed on another device
    await goTo(["soc"], "soc");
    const [early, late] = mockWaiting.read!;
    late();
    await flush();
    early();
    await flush();
    agree(false);
  });
});

describe("a save that did not work", () => {
  it("after coming back and before the plan was read: the new choice stays, called not saved", async () => {
    await show();
    await goTo(["soc"], "none");
    hold("read");
    await goTo(["soc"], "soc");
    mockOutcomes = ["failed"];
    await press(box());
    await open("read");
    expect([ticked(), stored(), Boolean(retry())]).toEqual([true, undefined, true]);
  });

  it("is refused: the tick shows the plan and there is no retry", async () => {
    mockOutcomes = ["refused"];
    await show();
    await press(box());
    expect([ticked(), stored(), says()]).toEqual([false, undefined, SEAT_REFUSED]);
    expect(retry()).toBeNull();
  });

  it("can be tried again: the choice stays, called not saved, also after the plan is read again, and Try again saves it", async () => {
    hold("lookup");
    mockOutcomes = ["failed"];
    await show();
    await press(box());
    await open("lookup");
    expect([ticked(), stored(), says()]).toEqual([true, undefined, "The server did not answer."]);
    expect(screen.getByText(UNSAVED)).toBeTruthy();
    await press(retry()!);
    agree(true);
  });

  it("was stored after all, with only its reply lost: nothing is called unsaved", async () => {
    mockOutcomes = ["lost"];
    await show();
    await press(box());
    agree(true);
  });

  it("may have been stored, and the plan cannot be read: unticking is not called nothing to change", async () => {
    await show();
    mockOutcomes = ["lost"];
    hold("save");
    await press(box());
    mockUnread = true;
    await open("save");
    expect([ticked(), Boolean(retry())]).toEqual([true, true]);
    await press(box());
    expect([ticked(), Boolean(retry())]).toEqual([false, true]);
    expect(says()).not.toBe("Nothing was changed in your learning plan.");
    mockUnread = false;
    await press(retry()!);
    agree(false);
  });

  it("and what this device last read of the plan comes after a newer press: that press keeps the tick", async () => {
    mockUnread = true;
    mockOutcomes = ["failed", "failed"];
    let answer: (known: unknown) => void = () => undefined;
    mockDeviceCopy = () => new Promise((resolve) => { answer = resolve; });
    await show();
    await press(box());
    const first = answer;
    await press(box());
    first({ data: { path: plan("soc", "Sociology") } });
    await flush();
    expect(ticked()).toBe(false);
    expect(says()).not.toBe("Sociology is in your learning plan.");
  });

  it("taking it out failed: the choice stays until Try again, and then it is out", async () => {
    mockRow = guidanceRow(plan("soc", "Sociology"));
    mockOutcomes = ["failed"];
    await show();
    await press(box());
    expect([ticked(), stored()]).toEqual([false, "Sociology"]);
    await press(retry()!);
    agree(false);
  });

  it("then Back from another page: the tick shows the plan, and Try again still makes the choice", async () => {
    mockOutcomes = ["failed"];
    await show();
    await press(box());
    await goTo(["soc"], "none");
    await goTo(["soc"], "soc");
    expect(ticked()).toBe(false);
    expect(screen.getByText(UNSAVED)).toBeTruthy();
    await press(retry()!);
    agree(true);
  });
});

describe("Back after another programme was chosen", () => {
  it.each([["the programme was", false], ["its university was", true]])("when %s saved here: the tick and every sentence say that it is no longer in the plan", async (_name, withUniversity) => {
    await show();
    if (withUniversity) await savedUniversity();
    else await press(box());
    agree(true);
    await goTo(["soc", "eco"], "eco");
    await instead("Economics");
    await goTo(["soc", "eco"], "soc");
    expect(says()).toBe("Sociology is not in your learning plan.");
    agree(false);
    expect(screen.queryByText(SAVED)).toBeNull();
    expect(inTray()).toBeNull();
    // The plan has something else, so the open tray does not call it empty.
    await press(screen.getAllByRole("button", { name: /Open learning plan tray/ })[0]);
    expect(screen.getByText("Sociology is not in your learning plan.")).toBeTruthy();
    expect(screen.queryByText("Your learning plan is empty")).toBeNull();
  });

  it("keeps an older choice that was not saved while the later one was refused: nothing took its place", async () => {
    mockOutcomes = ["failed", "refused"];
    await show();
    await press(box());
    await goTo(["soc", "eco"], "eco");
    await press(box("Economics"));
    await goTo(["soc", "eco"], "soc");
    expect(screen.getByText(UNSAVED)).toBeTruthy();
    await press(retry()!);
    agree(true);
  });

  it("drops an older choice that was not saved: it is not the last one any more", async () => {
    mockOutcomes = ["failed"];
    await show();
    await press(box());
    await goTo(["soc", "eco"], "eco");
    await press(box("Economics"));
    await goTo(["soc", "eco"], "soc");
    agree(false);
    expect(stored()).toBe("Economics");
  });

  it("while the first save is still running: the plan keeps the first, and the page offers the later one", async () => {
    hold("save");
    await show();
    await press(box());
    await goTo(["soc", "eco"], "eco");
    await press(box("Economics"));
    await open("save");
    expect([stored(), ticked("Economics")]).toEqual(["Sociology", false]);
    await instead("Economics");
    expect([stored(), ticked("Economics")]).toEqual(["Economics", true]);
    await goTo(["soc", "eco"], "soc");
    agree(false);
  });

  it.each([["is refused", "refused", true], ["is stored", "ok", false]] as const)("a slow first save that then %s: the page in front hears what the plan has", async (_name, outcome, has) => {
    mockRow = guidanceRow(plan("eco", "Economics"));
    mockOutcomes = [outcome];
    hold("save");
    await show();
    await instead("Sociology");
    await goTo(["soc", "eco"], "eco");
    await open("save");
    expect([stored() === "Economics", ticked("Economics")]).toEqual([has, has]);
  });

  describe("in the dock of the shell", () => {
    const docked = (ids: string[], shown: string) => <PersistentLearningPlanDockProvider>{pages(ids, shown)}</PersistentLearningPlanDockProvider>;
    const go = async (ids: string[], shown: string) => { screen.rerender(docked(ids, shown)); await flush(); };
    const dock = () => screen.UNSAFE_root.findAll((node: any) => typeof node.type === "function" && Boolean(node.props.d078Route?.programmeLabel))
      .map((node: any) => [node.props.d078Route.programmeLabel, node.props.statusMessage])[0];

    it("the plan is the one of the page in front, whatever the page behind has to say", async () => {
      hold("save");
      render(docked(["soc"], "soc"));
      await flush();
      await press(box());
      await go(["soc", "eco"], "eco");
      expect(dock()[0]).toBe("Economics");
      await letGo("save"); // the page behind hears that it was saved
      expect(dock()[0]).toBe("Economics");
      await instead("Economics");
      await open("save");
      expect(dock()).toEqual(["Economics", "Economics added to your learning plan."]);
      await go(["soc", "eco"], "soc");
      expect(dock()).toEqual(["Sociology", "Sociology is not in your learning plan."]);
    });

    it("a page without a plan of its own leaves it there, and it goes on to say what became of the save", async () => {
      hold("save");
      render(docked(["soc"], "soc"));
      await flush();
      await press(box());
      await go(["soc"], "none");
      await open("save");
      expect(dock()).toEqual(["Sociology", "Sociology added to your learning plan."]);
    });

    it.each([
      ["only on the page", "u1", {}, null],
      ["in the plan", "u1", { university: { id: "sch-1" } }, INSTITUTION],
      ["in the plan under an earlier id", "u1", { university: { id: "sch-old" } }, INSTITUTION],
      ["on the page of a guest, who has no plan to ask", "guest", {}, INSTITUTION],
    ])("a university that is %s", async (_name, who, more, ticks) => {
      if (who === "guest") mockSignIn = "guest";
      else mockRow = guidanceRow({ ...plan("soc", "Sociology"), ...more });
      mockResume = "university_context";
      render(docked(["soc"], "soc"));
      await flush();
      expect(inTray()).toBe(ticks);
    });
  });

  it("a slow first save that is done only then takes the tick off the page in front", async () => {
    mockRow = guidanceRow(plan("eco", "Economics"));
    hold("save");
    await show();
    await instead("Sociology");
    await goTo(["soc", "eco"], "eco");
    await open("save");
    expect([stored(), ticked("Economics")]).toEqual(["Sociology", false]);
  });
});

describe("choosing a university", () => {
  it("is ticked in the tray once the plan has it, and until the plan has not", async () => {
    await show();
    hold("save");
    await university();
    expect(inTray()).toBeNull();
    await open("save");
    expect(inTray()).toBe("Institution: Test University");
    await press(box());
    expect(inTray()).toBeNull();
  });

  it("is ticked in the tray when the plan has the programme under its other id", async () => {
    mockRow = guidanceRow({ ...plan("jamb-soc", "Sociology"), university: { id: "sch-1" } });
    mockResume = "university_context";
    await show();
    expect(inTray()).toBe(INSTITUTION);
  });

  it("that failed is not ticked in the tray", async () => {
    mockOutcomes = ["failed"];
    await show();
    await university();
    expect(inTray()).toBeNull();
  });

  it("that is stored after a later press leaves the tick where that press put it", async () => {
    hold("save");
    await show();
    await university();
    await press(box());
    await press(box());
    await letGo("save"); // the university, with its programme
    await letGo("save");
    expect(ticked()).toBe(false);
    await open("save");
    agree(false);
  });

  it("while the programme is being saved puts both in the plan, and unticking takes both out", async () => {
    hold("save");
    await show();
    await press(box());
    await university();
    await open("save");
    agree(true);
    expect(mockRow.stored.university).toMatchObject({ id: "sch-1" });
    await press(box());
    agree(false);
    expect(mockRow.stored.university).toBeUndefined();
  });

  it("after unticking puts the programme back, and no sentence goes on saying that it was removed", async () => {
    mockRow = guidanceRow(plan("soc", "Sociology"));
    await show();
    await press(box());
    agree(false);
    await university();
    agree(true);
  });

  it("is called saved only while the plan has it", async () => {
    await show();
    await savedUniversity();
    await press(box());
    agree(false);
    expect(screen.queryByText(SAVED)).toBeNull();
  });

  it("that failed leaves the tick with the plan, and Try again saves both", async () => {
    await show();
    mockOutcomes = ["failed"];
    await university();
    expect([ticked(), stored()]).toEqual([false, undefined]);
    await onItsPage();
    expect([ticked(), stored()]).toEqual([false, undefined]);
    await press(retry()!);
    agree(true);
    expect(mockRow.stored.university).toMatchObject({ id: "sch-1" });
  });

  it("that failed after the programme's own save did too: no sentence goes on saying that it is being added", async () => {
    hold("save");
    mockOutcomes = ["failed", "failed"];
    await show();
    await press(box());
    await university();
    await open("save");
    expect(says()).toBe("Could not save this programme. Try again.");
    expect(stored()).toBeUndefined();
  });

  it("that failed while the plan was being read: the plan is read again", async () => {
    mockRow = guidanceRow(plan("soc", "Sociology"));
    hold("read");
    await show();
    const [early] = mockWaiting.read!;
    mockWaiting.read = null;
    mockOutcomes = ["failed"];
    await university();
    early();
    await flush();
    expect(ticked()).toBe(true);
  });

  it("does not open its page once the person has gone on to another programme", async () => {
    hold("save");
    await show();
    await university();
    screen.rerender(pages(["eco"], "eco"));
    await open("save");
    expect(mockOpen).not.toHaveBeenCalled();
  });
});

describe("a change of student on the same page", () => {
  const guide = (id: string) => <ThemeProvider><ProgrammeDetailRefinedScreen programmeId="soc" userType="jamb" guidanceStudentId={id} guidanceTarget="authorised_student" /></ThemeProvider>;
  beforeEach(() => { mockStudents["stu-1"] = guidanceRow({}); mockStudents["stu-2"] = guidanceRow({}); });

  it.each([["is still running", "ok"], ["failed", "failed"]] as const)("while the first student's save %s: nothing of it shows for the second", async (_name, outcome) => {
    mockOutcomes = [outcome];
    if (outcome === "ok") hold("save");
    render(guide("stu-1"));
    await flush();
    await press(box());
    screen.rerender(guide("stu-2"));
    await flush();
    await open("save");
    expect([ticked(), says(), retry()]).toEqual([false, null, null]);
    expect(mockStudents["stu-2"].writes).toBe(0);
    expect(Boolean(mockStudents["stu-1"].stored.programme)).toBe(outcome === "ok");
  });
});

describe("the question before a sign-out", () => {
  beforeEach(() => setCareerCacheIdentity("u1"));
  afterEach(() => setCareerCacheIdentity(null));

  it("names the person's own choice while it is being saved", async () => {
    hold("save");
    await show();
    await press(box());
    expect((await unsentWork())?.guidance).toBe(true);
    await open("save");
    expect(await unsentWork()).toBeNull();
  });

  it("does not name what staff choose for a student", async () => {
    mockStudents["stu-1"] = guidanceRow({});
    hold("save");
    render(<ThemeProvider><ProgrammeDetailRefinedScreen programmeId="soc" userType="jamb" guidanceStudentId="stu-1" guidanceTarget="authorised_student" /></ThemeProvider>);
    await flush();
    await press(box());
    expect(mockWaiting.save).toHaveLength(1);
    expect(await unsentWork()).toBeNull();
    await open("save");
  });
});

it("a change of account on the same page: the tick of the first is gone before the second one's plan is read", async () => {
  mockRow = guidanceRow(plan("soc", "Sociology"));
  await show();
  expect(ticked()).toBe(true);
  mockRow = guidanceRow({});
  mockUser = "u2";
  hold("read");
  await goTo(["soc"], "soc");
  expect(ticked()).toBe(false);
  await open("read");
  expect(ticked()).toBe(false);
});
