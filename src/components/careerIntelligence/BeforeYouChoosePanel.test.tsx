import React from "react";
import { act, fireEvent, render, screen } from "@testing-library/react-native";

jest.mock("expo-secure-store", () => require("@/lib/testing/staleTabHarness").secureStoreMock);
jest.mock("@/lib/deviceId", () => ({ getOrCreateDeviceId: jest.fn().mockResolvedValue("device-1") }));
jest.mock("@/lib/config", () => ({ API_BASE: "https://example.invalid" }));
const mockStore = new Map<string, string>();
jest.mock("@react-native-async-storage/async-storage", () => ({
  __esModule: true,
  default: {
    getItem: async (k: string) => (mockStore.has(k) ? mockStore.get(k)! : null),
    setItem: async (k: string, v: string) => void mockStore.set(k, v),
    removeItem: async (k: string) => void mockStore.delete(k),
  },
}));

let mockParams: { before?: string } = {};
const mockSetParams = jest.fn();
jest.mock("expo-router", () => ({ useRouter: () => ({ setParams: mockSetParams }), useLocalSearchParams: () => mockParams }));

import { ThemeProvider } from "@/theme";
import { BeforeYouChoosePanel, type BeforeYouChooseActions } from "./BeforeYouChoosePanel";
import { BeforeYouChooseHomeCard } from "./BeforeYouChooseHomeCard";
import { FINISH_ERROR_SESSION_CHANGED } from "@/lib/onboardingDraft";
import { harness, jwt, resetHarness } from "@/lib/testing/staleTabHarness";
import type { JsStage } from "@/lib/beforeYouChoose";
import { writeResume } from "@/lib/beforeYouChoose";

const flush = () => act(async () => { await new Promise((r) => setTimeout(r, 0)); await new Promise((r) => setTimeout(r, 0)); });
const actions = (): BeforeYouChooseActions => ({
  openRoles: jest.fn(), openDomains: jest.fn(), openSkillsMatcher: jest.fn(), openProgrammeRequirements: jest.fn(), openProgramme: jest.fn(),
});
const open = async (stage: JsStage, a = actions(), userId = "u1") => {
  render(<ThemeProvider><BeforeYouChoosePanel stage={stage} userId={userId} actions={a} /></ThemeProvider>);
  await flush();
  return a;
};
const pressEntry = async (name: RegExp) => { fireEvent.press(screen.getByRole("button", { name })); await flush(); };

beforeEach(() => { mockParams = {}; mockSetParams.mockClear(); mockStore.clear(); resetHarness(jwt("u1")); });

describe("BeforeYouChoosePanel stage copy", () => {
  it.each([
    ["js1", /Explore what interests you/, /nothing to choose yet/],
    ["js2", /Look at fields, programmes and possible subject routes/, /trusted|parent, guardian/],
    ["js3", /Get ready for your stream and subject decision/, /Look up what a programme's requirements say/],
  ] as const)("%s shows its own outlook", async (stage, headline, body) => {
    await open(stage);
    expect(screen.getByText(headline)).toBeTruthy();
    expect(screen.getByText(body)).toBeTruthy();
  });
  it("offers four entry routes", async () => {
    await open("js2");
    for (const name of [/^A career I have in mind/, /^A field I like/, /^Help me discover/, /^Subjects, streams and programmes/]) {
      expect(screen.getByRole("button", { name })).toBeTruthy();
    }
  });
});

describe("routes", () => {
  it("career in mind opens role search; field opens domains; discover offers both and no verdict", async () => {
    const a = await open("js1");
    await pressEntry(/^A career I have in mind/);
    fireEvent.press(screen.getByRole("button", { name: "Search roles" }));
    expect(a.openRoles).toHaveBeenCalledTimes(1);
    await pressEntry(/^A field I like/);
    fireEvent.press(screen.getByRole("button", { name: "Browse fields" }));
    expect(a.openDomains).toHaveBeenCalledTimes(1);
    await pressEntry(/^Help me discover/);
    expect(screen.getByText(/not a test/)).toBeTruthy();
    fireEvent.press(screen.getByRole("button", { name: "Start from what you can do" }));
    expect(a.openSkillsMatcher).toHaveBeenCalledTimes(1);
  });
  it("marks the chosen route as selected", async () => {
    await open("js2");
    await pressEntry(/^A field I like/);
    expect(screen.getByRole("button", { name: /^A field I like/ }).props.accessibilityState).toMatchObject({ selected: true });
    expect(screen.getByRole("button", { name: /^A career I have in mind/ }).props.accessibilityState).toMatchObject({ selected: false });
  });
});

describe("JS1 streams", () => {
  it("introduces streams as options with no pressure and no comparison table", async () => {
    await open("js1");
    await pressEntry(/^What are streams/);
    expect(screen.getByText(/nothing to choose now/)).toBeTruthy();
    expect(screen.queryByText(/Programme requirements are checked/)).toBeNull();
  });
});

describe("JS2 comparison and questions", () => {
  it("opens the subject-connection route and saves questions only on this device", async () => {
    const a = await open("js2");
    await pressEntry(/^Subjects, streams and programmes/);
    const browse = screen.getByRole("button", { name: "Browse programmes and their listed subjects" });
    expect(browse.props.accessibilityHint).toMatch(/No grades are asked for/);
    fireEvent.press(browse);
    expect(a.openProgrammeRequirements).toHaveBeenCalledTimes(1);
    expect(screen.queryByText(/grade/i)).toBeNull();
    const save = screen.getByRole("button", { name: "Save question" });
    expect(save.props.accessibilityState).toMatchObject({ disabled: true });
    fireEvent.changeText(screen.getByLabelText(/Write a question/), "Which subjects does this programme ask for?");
    fireEvent.press(screen.getByRole("button", { name: "Save question" }));
    await flush();
    expect(screen.getByText("Which subjects does this programme ask for?")).toBeTruthy();
    expect(screen.getByText("Saved on this device.")).toBeTruthy();
    expect(harness.seen).toHaveLength(0);
    fireEvent.press(screen.getByRole("button", { name: /Remove question/ }));
    await flush();
    expect(screen.queryByText("Which subjects does this programme ask for?")).toBeNull();
  });
  it("does not show the questions block at JS1 or JS3", async () => {
    await open("js3");
    await pressEntry(/^Streams and programme requirements/);
    expect(screen.queryByText(/Questions to ask a trusted adult/)).toBeNull();
  });
});

describe("JS3 stream comparison", () => {
  it("shows the honest not-confirmed state, no legend and no stream names, and promises no comparison", async () => {
    const a = await open("js3");
    await pressEntry(/^Streams and programme requirements/);
    expect(screen.getByText("Your school has not confirmed its streams here yet")).toBeTruthy();
    for (const label of ["Verified", "Needs confirmation", "Not available"]) expect(screen.queryByText(label)).toBeNull();
    expect(screen.queryByText(/What the status labels mean/)).toBeNull();
    expect(screen.queryByText(/Compare senior secondary streams|compare your school/i)).toBeNull();
    expect(screen.queryByText(/Science|Commercial|Arts/)).toBeNull();
    fireEvent.press(screen.getByRole("button", { name: "Check a programme's requirements" }));
    expect(a.openProgrammeRequirements).toHaveBeenCalledTimes(1);
  });
  it("shows a confirmed stream with its source, date and state when one is supplied", async () => {
    render(
      <ThemeProvider>
        <BeforeYouChoosePanel
          stage="js3"
          userId="u1"
          actions={actions()}
          confirmedStreams={[
            { name: "Stream A", subjects: ["Mathematics", "English"], source: "School letter", confirmedOn: "2026-01-05", verification: "verified" },
            { name: "Stream A", subjects: ["Biology"], source: "Second letter", confirmedOn: "2026-01-06", verification: "verified" },
          ]}
        />
      </ThemeProvider>,
    );
    await flush();
    await pressEntry(/^Streams and programme requirements/);
    expect(screen.getAllByText("Stream A")).toHaveLength(2);
    expect(screen.getByText(/Source: School letter · Confirmed 2026-01-05$/)).toBeTruthy();
    // A school-confirmed stream is not a requirement record: no requirement-legend wording.
    expect(screen.queryByText(/What the status labels mean/)).toBeNull();
    expect(screen.queryByText(/Verified/)).toBeNull();
    expect(screen.queryByText("Your school has not confirmed its streams here yet")).toBeNull();
  });
});

describe("resume", () => {
  it("restores the exact unfinished route and shows when it was last opened", async () => {
    await writeResume("u1", "js3", "compare_streams", new Date("2026-12-10T09:00:00Z"));
    await open("js3");
    expect(screen.getByText("Your school has not confirmed its streams here yet")).toBeTruthy();
    expect(screen.getByText(/Last opened 2026-12-10/)).toBeTruthy();
  });
  it("does not resume another user's record", async () => {
    await writeResume("u1", "js2", "compare_streams");
    await open("js3", actions(), "u2");
    expect(screen.queryByText(/Last opened/)).toBeNull();
  });
  it("does not resume a record saved at another stage", async () => {
    await writeResume("u1", "js2", "compare_streams");
    await open("js3", actions(), "u1");
    expect(screen.queryByText(/Last opened/)).toBeNull();
    expect(screen.queryByText("Your school has not confirmed its streams here yet")).toBeNull();
  });
  it("home card shows the resume line and opens Explore", async () => {
    await writeResume("u1", "js2", "field_i_like", new Date("2026-12-10T09:00:00Z"));
    const onOpen = jest.fn();
    render(<ThemeProvider><BeforeYouChooseHomeCard stage="js2" userId="u1" onOpen={onOpen} /></ThemeProvider>);
    await flush();
    expect(screen.getByText(/Continue: A field I like · Last opened 2026-12-10/)).toBeTruthy();
    fireEvent.press(screen.getByRole("button", { name: "Continue in Explore" }));
    expect(onOpen).toHaveBeenCalledTimes(1);
  });
});

describe("stale session", () => {
  it("shows the session-changed alert and persists nothing when another tab changed the account", async () => {
    await open("js2");
    resetHarness(jwt("u2"));
    await pressEntry(/^A field I like/);
    expect(screen.getByRole("alert").props.children).toBe(FINISH_ERROR_SESSION_CHANGED);
    expect(mockStore.size).toBe(0);
    await pressEntry(/^Subjects, streams and programmes/);
    fireEvent.changeText(screen.getByLabelText(/Write a question/), "Hello");
    fireEvent.press(screen.getByRole("button", { name: "Save question" }));
    await flush();
    expect(mockStore.size).toBe(0);
    expect(screen.queryByText("Saved on this device.")).toBeNull();
  });
  it("control: the same account persists", async () => {
    await open("js2");
    await pressEntry(/^A field I like/);
    expect(screen.queryByRole("alert")).toBeNull();
    expect(mockStore.size).toBe(1);
  });
});

describe("switching user or stage with work in progress", () => {
  const ui = (stage: JsStage, userId: string) => (
    <ThemeProvider><BeforeYouChoosePanel stage={stage} userId={userId} actions={actions()} /></ThemeProvider>
  );
  it("drops a pending draft and note when the signed-in user changes", async () => {
    const view = render(ui("js2", "u1"));
    await flush();
    await pressEntry(/^Subjects, streams and programmes/);
    fireEvent.changeText(screen.getByLabelText(/Write a question/), "A private draft");
    fireEvent.press(screen.getByRole("button", { name: "Save question" }));
    await flush();
    fireEvent.changeText(screen.getByLabelText(/Write a question/), "Unsent second draft");
    view.rerender(ui("js2", "u2"));
    await flush();
    expect(screen.queryByText("Unsent second draft")).toBeNull();
    expect(screen.queryByText("A private draft")).toBeNull();
    expect(screen.queryByText("Saved on this device.")).toBeNull();
    await pressEntry(/^Subjects, streams and programmes/);
    expect(screen.getByLabelText(/Write a question/).props.value).toBe("");
  });
  it("drops the draft and clears saved questions when the stage moves on from JS2", async () => {
    const view = render(ui("js2", "u1"));
    await flush();
    await pressEntry(/^Subjects, streams and programmes/);
    fireEvent.changeText(screen.getByLabelText(/Write a question/), "Kept for the adult");
    fireEvent.press(screen.getByRole("button", { name: "Save question" }));
    await flush();
    expect([...mockStore.keys()].some((k) => k.includes("questions"))).toBe(true);
    view.rerender(ui("js3", "u1"));
    await flush();
    expect([...mockStore.keys()].some((k) => k.includes("questions"))).toBe(false);
    view.rerender(ui("js2", "u1"));
    await flush();
    await pressEntry(/^Subjects, streams and programmes/);
    expect(screen.getByLabelText(/Write a question/).props.value).toBe("");
    expect(screen.queryByText("Kept for the adult")).toBeNull();
  });
});

describe("failures are visible", () => {
  it("tells the student when a question could not be saved, and clears the note on the next action", async () => {
    await open("js2");
    await pressEntry(/^Subjects, streams and programmes/);
    const original = (jest.requireMock("@react-native-async-storage/async-storage") as { default: { setItem: unknown } }).default;
    const real = original.setItem;
    original.setItem = async () => { throw new Error("disk full"); };
    fireEvent.changeText(screen.getByLabelText(/Write a question/), "Will this save?");
    fireEvent.press(screen.getByRole("button", { name: "Save question" }));
    await flush();
    expect(screen.getByRole("alert").props.children).toBe("Could not save that. Try again.");
    expect(screen.queryByText("Saved on this device.")).toBeNull();
    original.setItem = real;
    fireEvent.press(screen.getByRole("button", { name: "Save question" }));
    await flush();
    expect(screen.queryByRole("alert")).toBeNull();
    expect(screen.getByText("Saved on this device.")).toBeTruthy();
  });
});

describe("focus and questions robustness", () => {
  it("does not move focus when a saved route is restored, but does for the student's own choice", async () => {
    const rn = require("react-native");
    const spy = jest.spyOn(rn, "findNodeHandle");
    await writeResume("u1", "js2", "field_i_like");
    await open("js2");
    expect(screen.getByRole("button", { name: /^A field I like/ }).props.accessibilityState).toMatchObject({ selected: true });
    expect(spy).not.toHaveBeenCalled();
    await pressEntry(/^A career I have in mind/);
    expect(spy).toHaveBeenCalled();
    spy.mockRestore();
  });

  it("guards in-flight submits: a double press stores one question and keeps newer typing", async () => {
    await open("js2");
    await pressEntry(/^Subjects, streams and programmes/);
    const input = screen.getByLabelText(/Write a question/);
    fireEvent.changeText(input, "First question");
    fireEvent.press(screen.getByRole("button", { name: "Save question" }));
    fireEvent.press(screen.getByRole("button", { name: "Save question" }));
    fireEvent.changeText(screen.getByLabelText(/Write a question/), "Typed while saving");
    await flush();
    expect(screen.getAllByText("First question")).toHaveLength(1);
    expect(screen.getByLabelText(/Write a question/).props.value).toBe("Typed while saving");
    expect(screen.queryByText("That question is already saved.")).toBeNull();
  });

  it("refuses to overwrite the stored list when it cannot be read, and says so", async () => {
    await open("js2");
    await pressEntry(/^Subjects, streams and programmes/);
    fireEvent.changeText(screen.getByLabelText(/Write a question/), "Keep me");
    fireEvent.press(screen.getByRole("button", { name: "Save question" }));
    await flush();
    const storage = (jest.requireMock("@react-native-async-storage/async-storage") as { default: { getItem: unknown } }).default;
    const realGet = storage.getItem;
    storage.getItem = async () => { throw new Error("read failed"); };
    fireEvent.changeText(screen.getByLabelText(/Write a question/), "Would overwrite");
    fireEvent.press(screen.getByRole("button", { name: "Save question" }));
    await flush();
    storage.getItem = realGet;
    expect(screen.getByRole("alert").props.children).toBe("Could not save that. Try again.");
    const stored = JSON.parse([...mockStore.entries()].find(([k]) => k.includes("questions"))![1]);
    expect(stored).toEqual(["Keep me"]);
  });
});

describe("device-only note and interests (JS)", () => {
  const withMarker = () => {
    mockStore.set("@levelup_before_you_choose_pending_js_v1:u1", "js2");
  };
  it("the panel says the choice is saved on this device only while the save is pending, and not otherwise", async () => {
    await open("js2");
    expect(screen.queryByText("Saved on this device only for now.")).toBeNull();
    mockStore.clear();
    withMarker();
    const view = render(<ThemeProvider><BeforeYouChoosePanel stage="js2" userId="u1" actions={actions()} /></ThemeProvider>);
    await flush();
    expect(screen.getAllByText("Saved on this device only for now.").length).toBeGreaterThan(0);
    view.unmount();
  });
  it("the Home card shows the pending note and the device-only interests", async () => {
    withMarker();
    mockStore.set("@levelup_before_you_choose_interests_v1:u1", JSON.stringify(["Drawing", "Music"]));
    render(<ThemeProvider><BeforeYouChooseHomeCard stage="js2" userId="u1" onOpen={jest.fn()} /></ThemeProvider>);
    await flush();
    expect(screen.getByText("Saved on this device only for now.")).toBeTruthy();
    expect(screen.getByText("Your interests: Drawing, Music")).toBeTruthy();
  });
  it("without a resume marker the Home card ends in a real Open Explore button, not plain text", async () => {
    const onOpen = jest.fn();
    render(<ThemeProvider><BeforeYouChooseHomeCard stage="js2" userId="u1" onOpen={onOpen} /></ThemeProvider>);
    await flush();
    expect(screen.queryByText(/Open Explore to begin/)).toBeNull();
    const button = screen.getByRole("button");
    // Label-in-name: the accessible name is the visible label.
    expect(button.props.accessibilityLabel).toBe("Open Explore");
    expect(screen.getByText("Open Explore")).toBeTruthy();
    fireEvent.press(button);
    expect(onOpen).toHaveBeenCalledTimes(1);
  });
  it("the device-only note and interests are visible text beside the button, not nested inside it", async () => {
    withMarker();
    mockStore.set("@levelup_before_you_choose_interests_v1:u1", JSON.stringify(["Drawing", "Music"]));
    render(<ThemeProvider><BeforeYouChooseHomeCard stage="js2" userId="u1" onOpen={jest.fn()} /></ThemeProvider>);
    await flush();
    expect(screen.getAllByRole("button")).toHaveLength(1);
    expect(screen.getByText("Your interests: Drawing, Music")).toBeTruthy();
    expect(screen.getByText("Saved on this device only for now.")).toBeTruthy();
    expect(screen.getByRole("button").props.accessibilityLabel).not.toMatch(/interests|device/i);
  });
  it("another user's marker and interests are not shown", async () => {
    withMarker();
    mockStore.set("@levelup_before_you_choose_interests_v1:u1", JSON.stringify(["Drawing"]));
    render(<ThemeProvider><BeforeYouChooseHomeCard stage="js2" userId="u2" onOpen={jest.fn()} /></ThemeProvider>);
    await flush();
    expect(screen.queryByText("Saved on this device only for now.")).toBeNull();
    expect(screen.queryByText(/Your interests/)).toBeNull();
  });
});

describe("the link to the stream comparison", () => {
  const panel = () => <ThemeProvider><BeforeYouChoosePanel stage="js3" userId="u1" actions={actions()} /></ThemeProvider>;
  const heading = () => screen.queryByRole("header", { name: "Streams and programme requirements" });

  it("opens it over an older choice, remembers it, and leaves the address", async () => {
    await writeResume("u1", "js3", "field_i_like");
    mockParams = { before: "compare_streams" };
    render(panel());
    await flush();
    expect(heading()).toBeTruthy();
    expect(screen.getByText(/Continue: Streams and programme requirements/)).toBeTruthy();
    expect(mockSetParams).toHaveBeenCalledWith({ before: undefined });
  });

  it("works on an open page, gives way to the next choice, and works a second time", async () => {
    const view = render(panel());
    await flush();
    expect(heading()).toBeNull();
    for (let visit = 0; visit < 2; visit += 1) {
      mockParams = { before: "compare_streams" };
      view.rerender(panel());
      await flush();
      expect(heading()).toBeTruthy();
      mockParams = {};
      view.rerender(panel());
      await pressEntry(/^A field I like/);
      expect(heading()).toBeNull();
    }
  });

  it("chooses nothing for any other value", async () => {
    mockParams = { before: "admission" };
    render(panel());
    await flush();
    expect(screen.queryByText("Different things, connected")).toBeNull();
    expect(heading()).toBeNull();
    expect(mockSetParams).not.toHaveBeenCalled();
  });
});
