/**
 * A save made without a connection waits on this device, and the page says so.
 * Once it has reached the account that is no longer true, and the page must not
 * go on saying it. The real careerData, careerCache and request() run against a
 * small fake server.
 */
import { openDetailLines } from "@/lib/testing/openDetailLines";
import { guidanceRow } from "@/lib/testing/guidanceServer";
let mockWidth = 1280;
jest.mock("@/components/careerIntelligence/SaveButton", () => jest.requireActual("@/components/careerIntelligence/planSaveDouble"));
jest.mock("react-native/Libraries/Utilities/useWindowDimensions", () => ({ __esModule: true, default: () => ({ width: mockWidth, height: 900, scale: 1, fontScale: 1 }) }));
jest.mock("@/theme/motion", () => ({ useReducedMotion: () => true }));
jest.mock("@/hooks/useAuth", () => ({ useAuth: () => ({ user: { id: "u1", auth_provider: "email" } }) }));
jest.mock("react-native-safe-area-context", () => ({
  ...jest.requireActual("react-native-safe-area-context"),
  useSafeAreaInsets: () => ({ top: 0, right: 0, bottom: 0, left: 0 }),
}));
let mockPathname = "/explore/guided";
let mockParams: Record<string, string> = {};
jest.mock("expo-router", () => {
  const react = jest.requireActual("react");
  /** False for a page that another one covers. */
  const Shown = react.createContext(true);
  return {
    Shown,
    useFocusEffect: (run: () => void) => { const shown = react.useContext(Shown); react.useEffect(() => (shown ? run() : undefined), [run, shown]); },
    useLocalSearchParams: () => mockParams,
    usePathname: () => mockPathname,
    useSegments: () => [],
    useRouter: () => ({ push: jest.fn(), replace: jest.fn(), back: jest.fn(), canGoBack: () => false }),
  };
});

jest.mock("expo-secure-store", () => require("@/lib/testing/staleTabHarness").secureStoreMock);
jest.mock("@/lib/deviceId", () => ({ getOrCreateDeviceId: jest.fn().mockResolvedValue("device-1") }));
jest.mock("@/lib/config", () => ({ API_BASE: "https://example.invalid" }));
jest.mock("@/lib/exploreNav", () => ({ ADMIN_EXPLORE_BASE: "/admin", useExploreNav: () => ({ base: "/explore", domain: jest.fn(), programme: jest.fn() }) }));
jest.mock("expo-clipboard", () => ({ setStringAsync: jest.fn() }));
const mockOpenDocument = jest.fn(async (..._args: unknown[]) => true);
const mockShare = jest.fn(async (..._args: unknown[]) => true);
jest.mock("@/lib/provisioningData", () => ({ ...jest.requireActual("@/lib/provisioningData"), openStudentDocument: (...args: unknown[]) => mockOpenDocument(...args), shareTextSummary: (...args: unknown[]) => mockShare(...args) }));
jest.mock("expo-crypto", () => {
  class Key {
    static generate = async () => new Key();
    static import = () => new Key();
    encoded = async () => "k";
  }
  return {
    AESEncryptionKey: Key,
    AESKeySize: { AES256: 256 },
    AESSealedData: { fromCombined: (v: string) => v },
    aesEncryptAsync: async (v: Uint8Array) => ({ combined: async () => Buffer.from(v).toString("base64") }),
    aesDecryptAsync: async (v: string) => Buffer.from(v, "base64"),
  };
});
jest.mock("@craftzdog/react-native-buffer", () => ({ Buffer: require("buffer").Buffer }));

import React from "react";
import { NavigationContext } from "@react-navigation/native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { act, fireEvent, render, renderHook, screen, within } from "@testing-library/react-native";
import { ThemeProvider } from "@/theme";
import { careerAccount, flushQueue, heldGuidancePath, setCareerCacheIdentity, settleGuidancePath, unsentWork, waitingGuidancePath } from "@/lib/careerCache";
import { careerData, PATH_SET_ASIDE_NOTICE } from "@/lib/careerData";
import { HELD_ON_DEVICE, REMOVED_ON_DEVICE } from "@/lib/heldOnDevice";
import { GuidedLearningTray } from "@/components/careerIntelligence/GuidedLearningTray";
import { PersistentLearningPlanDockProvider } from "@/components/careerIntelligence/PersistentLearningPlanDock";
import { cancelPendingOnboardingDraft } from "@/lib/onboardingDraft";
import { jwt, resetHarness } from "@/lib/testing/staleTabHarness";
import { INITIAL_D078_SELECTION } from "@/lib/d078RouteProjection";
import { buildD078SnapshotForSave, D078MethodAwareJourney } from "./D078MethodAwareJourney";
import GuidedFieldSelectionScreen from "./GuidedFieldSelectionScreen";
import { useWaitingSave } from "./useWaitingSave";
import ProgrammeDetailRefinedScreen from "./ProgrammeDetailRefinedScreen";

const { Shown } = jest.requireMock("expo-router") as { Shown: React.Context<boolean> };
const PATH = "/api/student/guidance-path";
const law = { id: "law", name: "Law" };
const start = { programme: law, university: { id: "u", name: "Test University" }, domains: [{ id: "D001", name: "Field D001", intent: "primary", sequence: 1 }] };
let row = guidanceRow(start);
let down = false;
let unread = false;
let schools: object[] = [];
/** Set: each save of the path waits here until it is let go. */
let held: (() => void)[] | null = null;
const letGo = async () => { held!.shift()!(); await settle(); };
const chosen = async () => (await unsentWork())?.guidance ?? false;

async function handle(url: string, init: RequestInit = {}): Promise<Response> {
  const path = String(url).replace("https://example.invalid", "").split("?")[0];
  let data: unknown = { status: "real", data: null };
  if (path === PATH) {
    if (down) throw new TypeError("Network request failed");
    if (init.method === "PUT") {
      if (held) await new Promise<void>((resolve) => held!.push(resolve));
      const { path: sent, ...save } = JSON.parse(String(init.body));
      if (!row.save(sent, save)) return { ok: false, status: 409, headers: { get: () => null }, text: async () => "{}", json: async () => ({}) } as unknown as Response;
    }
    data = unread ? { status: "coming_soon", data: null } : { status: "real", data: row.read() };
  } else if (path === "/api/career/domains") {
    data = { status: "real", data: [{ domains: ["D001", "D002", "D003"].map((id) => ({ id })) }] };
  } else if (path.startsWith("/api/career/domains/")) {
    const id = path.split("/").pop()!;
    data = { status: "real", data: {
      id, name: `Field ${id}`, clusters: [], institutionType: [], eliteDomain: false, foundationSkills: [],
      tools: { distinctive: [], common: [] }, gatewayCertifications: [], roleHintCertifications: [], subgroups: [], roles: [],
    } };
  } else if (path === "/api/student/jamb-programmes/jamb-1") {
    data = { status: "real", data: { id: "jamb-1", jambName: "Sociology", studentName: "Sociology", requirements: null } };
  } else if (path === "/api/student/jamb-programmes/jamb-1/domains") {
    data = { status: "real", data: { domains: [] } };
  } else if (path === "/api/student/jamb-programmes/jamb-1/schools") {
    data = { status: "real", data: schools };
  }
  const body = { success: true, data };
  return { ok: true, status: 200, headers: { get: () => null }, text: async () => JSON.stringify(body), json: async () => body } as unknown as Response;
}

const settle = async () => { for (let i = 0; i < 14; i += 1) await act(async () => { await new Promise((r) => setTimeout(r, 0)); }); };
const press = async (target: Parameters<typeof fireEvent.press>[0]) => { fireEvent.press(target); await settle(); };
const button = (name: string | RegExp) => screen.getAllByRole("button", { name })[0];
const show = async (node: React.ReactElement) => {
  const view = render(<ThemeProvider><PersistentLearningPlanDockProvider>{node}</PersistentLearningPlanDockProvider></ThemeProvider>);
  await settle();
  return view;
};
const online = async () => { down = false; await act(async () => { await flushQueue(); }); await settle(); };
const elsewhere = () => { row.save({ ...row.read().path, notes: ["from a school admin"] }, {}); row.updatedAt = "2026-12-02T10:00:00+00:00"; };
const waits = () => screen.queryAllByText(/keep trying/).length;

const realFetch = global.fetch;
beforeAll(() => { global.fetch = handle as typeof fetch; });
afterAll(() => { global.fetch = realFetch; });
afterEach(() => { jest.restoreAllMocks(); });
beforeEach(async () => {
  mockParams = {};
  mockWidth = 1280;
  mockPathname = "/explore/guided";
  down = false;
  unread = false;
  schools = [];
  held = null;
  row = guidanceRow(start);
  cancelPendingOnboardingDraft();
  resetHarness(jwt("u1"));
  global.fetch = handle as typeof fetch;
  await setCareerCacheIdentity(null);
  await AsyncStorage.clear();
  await setCareerCacheIdentity("u1");
});

describe("the programme page's tick while the account cannot be read", () => {
  const sociology = { programme: { id: "jamb-1", name: "Sociology" } };
  const page = <ProgrammeDetailRefinedScreen programmeId="jamb-1" jambProgrammeId="jamb-1" userType="jamb" />;
  const box = () => screen.getByRole("checkbox", { name: "Save Sociology" });
  const tick = () => press(box());
  const ticked = () => box().props.accessibilityState.checked;
  const retries = () => screen.queryAllByRole("button", { name: "Try saving your choice again" }).length;

  it.each([
    ["putting it in and taking it out again", start, 2, false, 0],
    ["taking it out", sociology, 1, false, 1],
    ["taking it out and putting it in again", sociology, 2, true, 0],
  ])("%s: only a difference from the plan is unsaved", async (_name, plan, presses, on, offered) => {
    row = guidanceRow(plan);
    await show(page);
    unread = true;
    for (let i = 0; i < presses; i += 1) await tick();
    expect([ticked(), retries()]).toEqual([on, offered]);
    expect(row.writes).toBe(0);
  });

  it.each([["this", sociology, 0], ["another", start, 0]])("choosing it when this device last saw %s programme on the account", async (_name, plan, offered) => {
    row = guidanceRow(plan);
    await careerData.getGuidancePath(); // as another page did before
    unread = true;
    await show(page);
    if (!ticked()) await tick();
    // A plan for another programme is kept, and replaced only when asked to.
    expect([ticked(), retries()]).toEqual([plan === sociology, offered]);
    expect(screen.queryAllByText("Plan for Sociology instead")).toHaveLength(plan === sociology ? 0 : 1);
  });

  it("a save that waits on this device is said to wait, also on a later visit, until it has arrived", async () => {
    row = guidanceRow({});
    mockParams = { resume: "university_offerings", user_type: "jamb" };
    down = true;
    await show(page);
    down = false;
    await tick();
    expect(row.stored.programme.name).toBe("Sociology");
    down = true;
    await tick();
    expect(ticked()).toBe(false);
    await tick();
    expect([ticked(), waits()]).toEqual([true, 1]);
    screen.unmount();
    await show(page);
    expect(ticked()).toBe(true);
    await press(button(/^Open learning plan tray/));
    expect(waits()).toBe(1);
    expect(screen.queryByText("Sociology is in your learning plan.")).toBeNull();
    await online();
    expect(waits()).toBe(0);
    expect(screen.getByText("Sociology is in your learning plan.")).toBeTruthy();
    expect(ticked()).toBe(true);
  });

  it("unticking waits on this device too: the page says so until the account has it", async () => {
    row = guidanceRow(sociology);
    await show(page);
    down = true;
    await tick();
    expect(ticked()).toBe(false);
    expect(screen.getAllByText(REMOVED_ON_DEVICE)).toHaveLength(1);
    await online();
    expect(row.stored.programme).toBeUndefined();
    expect([ticked(), waits()]).toEqual([false, 0]);
  });

  describe("unticked while offline, and then another page puts the programme back", () => {
    const again = () => careerData.saveGuidancePath({ path: { ...sociology, university: { id: "u", name: "Test University" } } });
    const status = () => screen.UNSAFE_getByType(GuidedLearningTray).props.statusMessage;
    const removed = () => screen.queryAllByText(REMOVED_ON_DEVICE).length;
    /** The page stays mounted behind the one that is opened from it. */
    const stack = (inFront: boolean) => <ThemeProvider><Shown.Provider value={inFront}>{page}</Shown.Provider></ThemeProvider>;
    const show2 = async (inFront: boolean) => { screen.rerender(stack(inFront)); await settle(); };
    const untick = async () => {
      row = guidanceRow(sociology);
      render(stack(true));
      await settle();
      down = true;
      await tick();
      expect([ticked(), removed()]).toEqual([false, 1]);
      await show2(false);
    };

    it("still offline: it waits on this device, until it has arrived", async () => {
      await untick();
      await again();
      await show2(true);
      expect([ticked(), removed()]).toEqual([true, 0]);
      expect(status()).toBe(HELD_ON_DEVICE);
      await online();
      expect(row.stored.programme.name).toBe("Sociology");
      expect(status()).toBe("Sociology is in your learning plan.");
    });

    it.each([["before", true], ["after", false]])("and it arrived %s coming back", async (_name, early) => {
      await untick();
      down = false;
      await again();
      if (early) await online();
      await show2(true);
      await online();
      expect(row.stored.programme.name).toBe("Sociology");
      expect([ticked(), removed(), waits()]).toEqual([true, 0, 0]);
      expect(status()).toBe("Sociology is in your learning plan.");
    });

    it("and another tab sent it, which this one does not hear", async () => {
      await untick();
      down = false;
      row.save({ ...sociology, programmes: [sociology] }, {});
      await settleGuidancePath(careerAccount(), { status: "real", data: row.read(), meta: {} } as Parameters<typeof settleGuidancePath>[1]);
      await show2(true);
      expect([ticked(), removed()]).toEqual([true, 0]);
      expect(status()).toBe("Sociology is in your learning plan.");
    });

    it("or this page does, with a university: it waits on this device", async () => {
      mockParams = { resume: "university_offerings", user_type: "jamb" };
      schools = [{ schoolId: "u", schoolName: "Test University" }];
      row = guidanceRow(sociology);
      await show(page);
      down = true;
      await tick();
      expect(removed()).toBe(1);
      await press(screen.getAllByText("See this university's requirements")[0]);
      expect([ticked(), removed()]).toEqual([true, 0]);
      expect(status()).toBe(HELD_ON_DEVICE);
      await online();
      expect([ticked(), waits()]).toEqual([true, 0]);
    });

    it("the page still says that the removal waits when nothing put it back", async () => {
      await untick();
      await show2(true);
      expect([ticked(), removed()]).toEqual([false, 1]);
    });
  });

  it("unticking that could not replace the account's plan is not called waiting any more", async () => {
    row = guidanceRow(sociology);
    await show(page);
    down = true;
    await tick();
    elsewhere();
    await online();
    expect(waits()).toBe(0);
    expect(screen.getAllByText(PATH_SET_ASIDE_NOTICE).length).toBeGreaterThan(0);
  });

  it("a save that could not replace the account's plan does not leave the tick on", async () => {
    row = guidanceRow({ notes: ["mine"] });
    await show(page);
    down = true;
    await tick();
    expect(ticked()).toBe(true);
    elsewhere();
    await online();
    expect(row.stored.programme).toBeUndefined();
    expect(ticked()).toBe(false);
    expect(screen.getAllByText(PATH_SET_ASIDE_NOTICE).length).toBeGreaterThan(0);
  });
});

describe("field selection", () => {
  const add = () => press(screen.getAllByText("Add secondary")[0]);

  it("neither the page nor the plan beside it says that nothing was saved after Try again saved it", async () => {
    await show(<GuidedFieldSelectionScreen />);
    unread = true;
    await add();
    expect(screen.getAllByText(/Nothing was saved|Could not/)).toHaveLength(2);
    unread = false;
    await press(button("Try saving your choices again"));
    expect(row.stored.domains).toHaveLength(2);
    expect(screen.queryByText(/Nothing was saved|Could not/)).toBeNull();
  });

  it("a choice that waited and has arrived is no longer said to be held", async () => {
    await show(<GuidedFieldSelectionScreen />);
    down = true;
    await add();
    expect(waits()).toBeGreaterThan(0);
    await online();
    expect(row.stored.domains).toHaveLength(2);
    expect(waits()).toBe(0);
  });

  it("signing out would delete a choice that waits, but a step that waits is no choice", async () => {
    await show(<GuidedFieldSelectionScreen />);
    await add();
    down = true;
    await press(screen.getAllByText("Review")[1]);
    expect(await waitingGuidancePath()).not.toBeNull();
    expect(await unsentWork()).toBeNull();
    await press(screen.getAllByText("Fields")[1]);
    await add();
    expect(await unsentWork()).toEqual({ saves: 0, removals: 0, notes: 0, guidance: true });
    await online();
    expect(await unsentWork()).toBeNull();
  });

  it("each choice is named to who signs out until it is saved, but a step is not", async () => {
    await show(<GuidedFieldSelectionScreen />);
    held = [];
    await press(screen.getAllByText("Review")[1]);
    expect(await chosen()).toBe(false);
    await letGo();
    await press(screen.getAllByText("Fields")[1]);
    await add(); // behind the step
    expect(await chosen()).toBe(true);
    await add();
    await letGo();
    await letGo();
    expect(held).toHaveLength(1); // the second one has begun
    expect(await chosen()).toBe(true);
    await letGo();
    expect(await chosen()).toBe(false);
    expect(row.stored.domains).toHaveLength(3);
    await press(screen.getAllByText("Review")[1]);
    await letGo();
    await press(screen.getByText("Complete review"));
    expect(await chosen()).toBe(true);
    await letGo();
    expect(await chosen()).toBe(false);
  });

  it("a review that waited says that it is saved", async () => {
    await show(<GuidedFieldSelectionScreen />);
    await press(screen.getAllByText("Review")[1]);
    down = true;
    await press(screen.getByText("Complete review"));
    expect(waits()).toBeGreaterThan(0);
    await online();
    expect(row.read().path.learningPlanSnapshots).toHaveLength(1);
    expect(waits()).toBe(0);
    expect(screen.getAllByText("Saved to My World.").length).toBeGreaterThan(0);
  });

  it("still asks which path to keep after a later choice has saved", async () => {
    await show(<GuidedFieldSelectionScreen />);
    down = true;
    await add();
    down = false;
    elsewhere();
    await online();
    expect(screen.getAllByText(PATH_SET_ASIDE_NOTICE)).toHaveLength(1);
    await add();
    await press(screen.getAllByText("Fields")[1]);
    expect(screen.getAllByText(PATH_SET_ASIDE_NOTICE)).toHaveLength(1);
    expect(await heldGuidancePath()).not.toBeNull();
  });

  it("keeps the choices on screen when the account's path cannot be read, and reads it again later", async () => {
    await show(<GuidedFieldSelectionScreen />);
    down = true;
    await add();
    elsewhere();
    const read = jest.spyOn(careerData, "getGuidancePath").mockResolvedValue({ status: "coming_soon", data: null });
    await online();
    expect(await heldGuidancePath()).not.toBeNull();
    expect(screen.getAllByText(PATH_SET_ASIDE_NOTICE)).toHaveLength(1);
    expect(screen.getAllByText("Add secondary")).toHaveLength(1);
    read.mockRestore();
    await online();
    expect(screen.getAllByText("Add secondary")).toHaveLength(2); // the account's path has one field
  });
});

describe("the Social Sciences plan", () => {
  const field = <D078MethodAwareJourney domainKey="D078" programmeName="Sociology" guidanceContext={{ domainId: "D078", programmeId: "prog-soc" }} />;

  it("a plan with a new title is shared by it, while its save waits and after it arrived", async () => {
    const programme = { id: "prog-soc", name: "Sociology" };
    const { d078RouteTitle: _none, ...older } = buildD078SnapshotForSave({ programme }, INITIAL_D078_SELECTION, "prog-soc", "Sociology", undefined, "older", "2026-12-01T10:00:00Z");
    row = guidanceRow({ programme, learningPlanSnapshot: older });
    await show(field);
    const shared = async () => { await press(button(/^Share/)); return String(mockShare.mock.calls.at(-1)![1]).split(" learning route")[0]; };
    expect(await shared()).toBe("My Sociology");
    down = true;
    await press(button("Select Interviews"));
    expect(await shared()).toBe("My Social Sciences");
    await online();
    expect(row.stored.learningPlanSnapshot.d078RouteTitle).toBe("social_sciences");
    expect(await shared()).toBe("My Social Sciences");
  });

  it("each choice is named to who signs out until it is saved, but printing is not", async () => {
    await show(field);
    held = [];
    await press(button("Select Interviews"));
    await press(button("Deselect Interviews"));
    expect(await chosen()).toBe(true);
    await letGo();
    expect(held).toHaveLength(1);
    expect(await chosen()).toBe(true);
    await letGo();
    expect(await chosen()).toBe(false);
    held = null;
    let answer!: () => void;
    jest.spyOn(careerData, "getGuidancePath").mockReturnValueOnce(new Promise((resolve) => { answer = () => resolve({ status: "coming_soon", data: null }); }));
    await press(button("Print / download"));
    expect(answer).toBeTruthy();
    expect(await chosen()).toBe(false);
    await press(button("Select Interviews")); // behind it
    expect(await chosen()).toBe(true);
    answer();
    await settle();
    expect(await chosen()).toBe(false);
  });

  it("on a phone, the closed plan stops saying Not saved yet when the save has arrived", async () => {
    mockWidth = 390;
    await show(field);
    down = true;
    await press(button("Select Interviews"));
    expect(screen.getByText("Not saved yet")).toBeTruthy();
    await online();
    expect(row.stored.learningPlanSnapshot.d078SelectionsByRoute["prog-soc::D078"].methodIds).toHaveLength(1);
    expect(screen.queryByText("Not saved yet")).toBeNull();
  });

  it("the address gets a choice made offline once it has been saved, and not before", async () => {
    mockParams = { d078_selection: "{}" };
    const setParams = jest.fn();
    await show(<NavigationContext.Provider value={{ isFocused: () => true, setParams } as never}>{field}</NavigationContext.Provider>);
    down = true;
    await press(button("Select Interviews"));
    expect(setParams).not.toHaveBeenCalled();
    await online();
    const { snapshotId, d078SelectionsByRoute } = row.stored.learningPlanSnapshot;
    const [saved] = setParams.mock.lastCall!;
    expect(saved.snapshot_id).toBe(snapshotId);
    expect(JSON.parse(saved.d078_selection).methodIds).toEqual(d078SelectionsByRoute["prog-soc::D078"].methodIds);
  });

  it("goes on saying it when the path was set aside instead", async () => {
    mockWidth = 390;
    await show(field);
    down = true;
    await press(button("Select Interviews"));
    elsewhere();
    await online();
    expect(await heldGuidancePath()).not.toBeNull();
    expect(screen.getByText("Not saved yet")).toBeTruthy();
    await press(button(/Open learning plan/));
    expect(screen.getAllByText(PATH_SET_ASIDE_NOTICE).length).toBeGreaterThan(0);
  });

  it("goes on saying it while a newer choice has not been saved", async () => {
    mockWidth = 390;
    await show(field);
    down = true;
    await press(button("Select Interviews"));
    down = false;
    unread = true; // the server answers, but cannot read the account's path
    openDetailLines();
    await press(button("Add Jupyter to your learning"));
    expect(screen.getByText("Not saved yet")).toBeTruthy();
  });

  it("Save and Print / download say what is true once they have arrived", async () => {
    await show(field);
    await press(button("Select Interviews"));
    down = true;
    await press(within(screen.getByTestId("guided-learning-tray")).getAllByRole("button", { name: "Save" }).at(-1)!);
    expect(waits()).toBeGreaterThan(0);
    await online();
    expect(waits()).toBe(0);
    expect(screen.getAllByText("Saved this route to My World.").length).toBeGreaterThan(0);
    // Nothing to send, so printing leaves nothing waiting.
    down = true;
    await press(button("Print / download"));
    expect(waits()).toBe(0);
    expect(screen.getAllByText("The report needs a connection. Try again when you are online.").length).toBeGreaterThan(0);
    openDetailLines();
    await press(button(/^Add .* to your learning/));
    await press(button("Print / download"));
    expect(mockOpenDocument).not.toHaveBeenCalled();
    await online();
    expect(waits()).toBe(0);
    expect(screen.getAllByText("Your route has synced. You can download its report now.").length).toBeGreaterThan(0);
  });
});

it("a message about something else stays when the save arrives", async () => {
  const { result } = renderHook(() => {
    const [notice, setNotice] = React.useState<string | null>("Held");
    return { notice, setNotice, waits: useWaitingSave(setNotice) };
  });
  await act(async () => { result.current.waits({ said: "Held", then: null }); });
  await act(async () => { result.current.setNotice("Message copied."); });
  await online();
  expect(result.current.notice).toBe("Message copied.");
});

it.each([[false, "Saved."], [true, PATH_SET_ASIDE_NOTICE]])("hears of a save that was sent before the page listened (set aside: %s)", async (refused, said) => {
  await careerData.getGuidancePath();
  const settled = jest.fn();
  const { result } = renderHook(() => {
    const [notice, setNotice] = React.useState<string | null>("Held");
    return { notice, waits: useWaitingSave(setNotice, settled) };
  });
  down = true;
  await careerData.saveGuidancePath({ path: { programme: law, notes: ["mine"] } });
  if (refused) elsewhere();
  down = false;
  await flushQueue();
  await act(async () => { result.current.waits({ said: "Held", then: "Saved." }); });
  await settle();
  expect(result.current.notice).toBe(said);
  expect(settled.mock.calls).toEqual([[!refused]]);
});

it("the programme page says that the programme is saved once it is", async () => {
  row = guidanceRow({ notes: ["mine"] });
  await show(<ProgrammeDetailRefinedScreen programmeId="jamb-1" jambProgrammeId="jamb-1" userType="jamb" />);
  await careerData.getGuidancePath(); // as another page did before
  down = true;
  await press(screen.getByRole("checkbox", { name: "Save Sociology" }));
  expect(waits()).toBeGreaterThan(0);
  await online();
  expect(row.stored.programme.name).toBe("Sociology");
  expect(waits()).toBe(0);
  expect(screen.getAllByText("Sociology added to your learning plan.").length).toBeGreaterThan(0);
});
