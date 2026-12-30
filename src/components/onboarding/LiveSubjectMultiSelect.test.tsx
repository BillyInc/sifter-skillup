import React from "react";
import { Platform } from "react-native";
import { act, fireEvent, render, waitFor } from "@testing-library/react-native";

const mockGetSubjects = jest.fn();

jest.mock("@/lib/careerData", () => ({ careerData: { getSubjects: (...args: unknown[]) => mockGetSubjects(...args) } }));
jest.mock("@/theme", () => ({
  Brand: { primary: "#f80" },
  FontSize: { xs: 10, sm: 12 },
  Radius: { sm: 6, full: 99 },
  Spacing: { xs: 3, sm: 6, md: 10 },
  useTheme: () => ({ colors: {
    text: "#111", textMuted: "#666", textRole: { primary: "#111", secondary: "#333", inverse: "#fff" },
    borderRole: { subtle: "#ddd" }, surface: { subtle: "#eee", raised: "#fff" },
    accentRole: { action: "#126", warning: "#a60" },
  } }),
}));
jest.mock("./primitives", () => ({
  SearchField: (props: any) => {
    const ReactActual = jest.requireActual("react");
    const { TextInput } = jest.requireActual("react-native");
    return ReactActual.createElement(TextInput, { accessibilityLabel: props.label, value: props.value, onChangeText: props.onChangeText, placeholder: props.placeholder });
  },
}));

import { LiveSubjectMultiSelect } from "./LiveSubjectMultiSelect";

const catalogue = [
  { id: "english", name: "English Language", streamTags: ["science", "commercial"] },
  { id: "math", name: "Mathematics", streamTags: ["science", "commercial", "art"] },
  { id: "biology", name: "Biology", streamTags: ["science"] },
  { id: "economics", name: "Economics", streamTags: ["commercial", "art"] },
  { id: "history", name: "History", streamTags: ["art"] },
];

describe("LiveSubjectMultiSelect stream scoping", () => {
  beforeEach(() => {
    mockGetSubjects.mockReset();
    mockGetSubjects.mockResolvedValue({ status: "real", data: catalogue, meta: {} });
  });

  it("shows tagged and cross-listed subjects first and reveals other streams only on request", async () => {
    const ui = render(
      <LiveSubjectMultiSelect label="O-level subjects" value={[]} onChange={jest.fn()} stream="science" streamScoped minSelected={5} maxSelected={6} fixedSubjects={["English Language", "Mathematics"]} />,
    );

    await waitFor(() => expect(ui.getByText("Biology")).toBeTruthy());
    expect(ui.getAllByText("English Language").length).toBeGreaterThan(0);
    expect(ui.queryByText("Economics")).toBeNull();
    expect(mockGetSubjects).toHaveBeenCalledWith("", undefined, undefined);

    fireEvent.press(ui.getByText("Show subjects outside my stream"));
    expect(ui.getByText("Economics")).toBeTruthy();
    expect(ui.getByText("History")).toBeTruthy();
    // The section heading says it once; chips do not repeat it as a caption, but their name does.
    expect(ui.getAllByText("Outside your stream")).toHaveLength(1);
    expect(ui.getByRole("checkbox", { name: "Economics, outside your stream" })).toBeTruthy();
  });

  it("drops subjects not tagged for a changed stream and keeps cross-listed subjects", async () => {
    const onChange = jest.fn();
    const props = { label: "O-level subjects", value: ["English Language", "Mathematics", "Biology", "Economics"], onChange, stream: "science", streamScoped: true, minSelected: 5, maxSelected: 6, fixedSubjects: ["English Language", "Mathematics"] };
    const ui = render(<LiveSubjectMultiSelect {...props} />);
    await waitFor(() => expect(ui.getByText("Biology")).toBeTruthy());

    await act(async () => {
      ui.rerender(<LiveSubjectMultiSelect {...props} stream="commercial" />);
    });

    await waitFor(() => expect(onChange).toHaveBeenCalledWith(["English Language", "Mathematics", "Economics"]));
  });

  it("rechecks selected tags when a stream changes before the live catalogue finishes loading", async () => {
    let resolveCatalogue: ((value: { status: string; data: typeof catalogue; meta: Record<string, never> }) => void) | undefined;
    const pendingCatalogue = new Promise<{ status: string; data: typeof catalogue; meta: Record<string, never> }>((resolve) => { resolveCatalogue = resolve; });
    mockGetSubjects.mockReturnValue(pendingCatalogue);
    const onChange = jest.fn();
    const props = { label: "O-level subjects", value: ["English Language", "Mathematics", "Biology", "Economics"], onChange, stream: "science", streamScoped: true, minSelected: 5, maxSelected: 6, fixedSubjects: ["English Language", "Mathematics"] };
    const ui = render(<LiveSubjectMultiSelect {...props} />);
    await waitFor(() => expect(mockGetSubjects).toHaveBeenCalled());
    ui.rerender(<LiveSubjectMultiSelect {...props} stream="commercial" />);
    await waitFor(() => expect(mockGetSubjects).toHaveBeenCalledTimes(1));

    await act(async () => {
      resolveCatalogue?.({ status: "real", data: catalogue, meta: {} });
      await pendingCatalogue;
    });

    await waitFor(() => expect(onChange).toHaveBeenCalledWith(["English Language", "Mathematics", "Economics"]));
  });
});

describe("LiveSubjectMultiSelect selected summary", () => {
  beforeEach(() => {
    mockGetSubjects.mockReset();
    mockGetSubjects.mockResolvedValue({ status: "real", data: catalogue, meta: {} });
  });

  it("does not repeat chosen subjects as a second tag row when the grid already shows them", async () => {
    const ui = render(
      <LiveSubjectMultiSelect label="O-level subjects" value={["Biology"]} onChange={jest.fn()} showSearch={false} minSelected={1} maxSelected={6} />,
    );
    await waitFor(() => expect(ui.getAllByText("Biology").length).toBeGreaterThan(0));
    expect(ui.getAllByText("Biology")).toHaveLength(1);
    expect(ui.queryByRole("button", { name: "Remove Biology" })).toBeNull();
  });

  it("keeps the removable tag row when search can hide a chosen subject", async () => {
    const ui = render(
      <LiveSubjectMultiSelect label="O-level subjects" value={["Biology"]} onChange={jest.fn()} minSelected={1} maxSelected={6} />,
    );
    await waitFor(() => expect(ui.getAllByText("Biology")).toHaveLength(2));
    expect(ui.getByRole("button", { name: "Remove Biology" })).toBeTruthy();
    // The chip shows the name only; the remove cue is a hidden glyph, not an "x" in the text.
    expect(ui.getAllByText("Biology")).toHaveLength(2);
    expect(ui.queryByText("Biology x")).toBeNull();
  });
});

describe("LiveSubjectMultiSelect with a subject its list does not offer", () => {
  const science = catalogue.filter((row) => row.streamTags.includes("science"));
  const pick = ["Biology", "Mathematics", "Government"];
  const show = (value: string[], onChange = jest.fn()) => ({
    onChange,
    ui: render(<LiveSubjectMultiSelect label="O-level subjects" value={value} onChange={onChange} stream="science" showSearch={false} minSelected={1} maxSelected={6} />),
  });
  beforeEach(() => { mockGetSubjects.mockReset(); });

  it("shows it to be seen and removed, so everything that counts is visible", async () => {
    mockGetSubjects.mockResolvedValue({ status: "real", data: science, meta: {} });
    const { ui, onChange } = show(pick);
    await waitFor(() => expect(ui.getByText("Also chosen, but not in the list below")).toBeTruthy());
    const ticked = ui.getAllByRole("checkbox").filter((box) => (box.props.accessibilityState?.checked ?? box.props["aria-checked"]) === true).length;
    const chips = ui.getAllByRole("button", { name: /^Remove / });
    expect([ticked, chips.length]).toEqual([2, 1]);
    expect(ui.getByText(`O-level subjects (${ticked + chips.length}/6)`)).toBeTruthy();
    fireEvent.press(ui.getByRole("button", { name: "Remove Government" }));
    expect(onChange).toHaveBeenCalledWith(["Biology", "Mathematics"]);
  });

  it("says nothing extra while the list loads, or when the list has them all", async () => {
    let answer: (value: unknown) => void = () => undefined;
    mockGetSubjects.mockReturnValue(new Promise((resolve) => { answer = resolve; }));
    const { ui } = show(["biology"]);
    await waitFor(() => expect(mockGetSubjects).toHaveBeenCalled());
    expect(ui.queryByRole("button", { name: /^Remove / })).toBeNull();
    await act(async () => { answer({ status: "real", data: science, meta: {} }); });
    expect(ui.getByText("Biology")).toBeTruthy();
    expect(ui.queryByRole("button", { name: /^Remove / })).toBeNull();
  });

  it("keeps the choices removable when the list could not be read", async () => {
    mockGetSubjects.mockResolvedValue({ status: "error", data: null, meta: {} });
    const { ui } = show(pick);
    await waitFor(() => expect(ui.getAllByRole("button", { name: /^Remove / })).toHaveLength(3));
  });
});

describe("LiveSubjectMultiSelect accessibility", () => {
  const renderGrid = (props: Record<string, unknown> = {}) => {
    const onChange = jest.fn();
    const ui = render(
      <LiveSubjectMultiSelect label="O-level subjects" value={["Biology"]} onChange={onChange} minSelected={1} maxSelected={6} {...props} />,
    );
    return { ui, onChange };
  };
  const pressKey = (node: any, key: string, extra: Record<string, unknown> = {}) => {
    const preventDefault = jest.fn();
    fireEvent(node, "keyDown", { key, preventDefault, ...extra });
    return preventDefault;
  };

  beforeEach(() => {
    mockGetSubjects.mockReset();
    mockGetSubjects.mockResolvedValue({ status: "real", data: catalogue, meta: {} });
  });
  afterEach(() => jest.restoreAllMocks());

  it("exposes each subject as a named checkbox with its checked state", async () => {
    const { ui } = renderGrid();
    await waitFor(() => expect(ui.getByRole("checkbox", { name: "Economics" })).toBeTruthy());
    expect(ui.getByRole("checkbox", { name: "Biology", checked: true })).toBeTruthy();
    expect(ui.getByRole("checkbox", { name: "Economics", checked: false })).toBeTruthy();
    // The accessible name is the subject, not its group / stream-tag caption.
    expect(ui.getAllByRole("checkbox").every((c) => !/Stream tags/.test(String(c.props.accessibilityLabel)))).toBe(true);
    expect(ui.getByLabelText("Selected subjects").props.role).toBe("group");
    expect(ui.getByLabelText("O-level subjects options").props.role).toBe("group");
  });

  it("marks fixed core subjects as checked and not removable", async () => {
    const { ui } = renderGrid({ value: [], fixedSubjects: ["English Language"] });
    await waitFor(() => expect(ui.getByRole("checkbox", { name: "Economics" })).toBeTruthy());
    expect(ui.getAllByRole("checkbox", { name: "English Language, core subject", checked: true }).length).toBeGreaterThan(0);
    expect(ui.queryByRole("button", { name: "Remove English Language" })).toBeNull();
  });

  it("toggles on press and removes through a 'Remove <subject>' button", async () => {
    const { ui, onChange } = renderGrid();
    await waitFor(() => expect(ui.getByRole("checkbox", { name: "Economics" })).toBeTruthy());
    fireEvent.press(ui.getByRole("checkbox", { name: "Economics" }));
    expect(onChange).toHaveBeenLastCalledWith(["Biology", "Economics"]);
    fireEvent.press(ui.getByRole("button", { name: "Remove Biology" }));
    expect(onChange).toHaveBeenLastCalledWith([]);
  });

  it("announces the selected count politely and the limit message when the cap is hit", async () => {
    const { ui, onChange } = renderGrid({ value: ["Biology", "Economics"], maxSelected: 2 });
    await waitFor(() => expect(ui.getByRole("checkbox", { name: "History" })).toBeTruthy());
    const status = ui.getByText("2 of 2 subjects selected");
    expect(status.props.accessibilityLiveRegion).toBe("polite");
    expect(status.props["aria-live"]).toBe("polite");
    fireEvent.press(ui.getByRole("checkbox", { name: "History" }));
    expect(onChange).not.toHaveBeenCalled();
    const limit = "You can choose up to 2 subjects here. Remove one before adding another.";
    // Shown on screen and announced by the polite region (not only visible text).
    expect(ui.getAllByText(limit).some((n) => n.props["aria-live"] === "polite")).toBe(true);
    expect(ui.getAllByText(limit).some((n) => n.props["aria-live"] !== "polite")).toBe(true);
  });

  it("announces only how many subjects match a search (never the typed text), after a pause", async () => {
    const { ui } = renderGrid();
    await waitFor(() => expect(ui.getByRole("checkbox", { name: "Economics" })).toBeTruthy());
    fireEvent.changeText(ui.getByLabelText("O-level subjects (1/6)"), "bio");
    await waitFor(() => expect(ui.getByText("1 subject matches")).toBeTruthy(), { timeout: 3000 });
    expect(ui.getByText("1 subject matches").props["aria-live"]).toBe("polite");
    expect(ui.queryByText("1 subject matches bio")).toBeNull();
    fireEvent.changeText(ui.getByLabelText("O-level subjects (1/6)"), "zzz");
    await waitFor(() => expect(ui.getByText("No subjects match")).toBeTruthy(), { timeout: 3000 });
  });

  describe("on web", () => {
    beforeEach(() => {
      jest.replaceProperty(Platform, "OS", "web");
    });

    it("activates a checkbox with Space (and prevents page scroll) as well as Enter", async () => {
      const { ui, onChange } = renderGrid();
      await waitFor(() => expect(ui.getByRole("checkbox", { name: "Economics" })).toBeTruthy());
      const chip = ui.getByRole("checkbox", { name: "Economics" });
      const preventDefault = pressKey(chip, " ");
      expect(preventDefault).toHaveBeenCalled();
      expect(onChange).toHaveBeenCalledTimes(1);
      expect(onChange).toHaveBeenLastCalledWith(["Biology", "Economics"]);
      // Enter is handled by react-native-web's own press handling, so it must not be handled twice here.
      pressKey(chip, "Enter");
      expect(onChange).toHaveBeenCalledTimes(1);
      // Held-down Space must not toggle repeatedly.
      pressKey(chip, " ", { repeat: true });
      expect(onChange).toHaveBeenCalledTimes(1);
      pressKey(chip, "a");
      expect(onChange).toHaveBeenCalledTimes(1);
    });

    it("leaves Space on the 'Remove' button to the platform so it is not toggled twice", async () => {
      const { ui, onChange } = renderGrid();
      await waitFor(() => expect(ui.getByRole("button", { name: "Remove Biology" })).toBeTruthy());
      pressKey(ui.getByRole("button", { name: "Remove Biology" }), " ");
      expect(onChange).not.toHaveBeenCalled();
    });
  });

  it("does not add its own Space handling off web", async () => {
    const { ui, onChange } = renderGrid();
    await waitFor(() => expect(ui.getByRole("checkbox", { name: "Economics" })).toBeTruthy());
    pressKey(ui.getByRole("checkbox", { name: "Economics" }), " ");
    expect(onChange).not.toHaveBeenCalled();
  });
});

describe("LiveSubjectMultiSelect tab stops", () => {
  beforeEach(() => {
    mockGetSubjects.mockReset();
    mockGetSubjects.mockResolvedValue({ status: "real", data: catalogue, meta: {} });
  });
  afterEach(() => jest.restoreAllMocks());

  // tabIndex maps to `focusable` on native; keep it web-only everywhere.
  const tabIndexes = (node: any, found: unknown[] = []): unknown[] => {
    if (!node || typeof node !== "object") return found;
    if (node.props && "tabIndex" in node.props) found.push(node.props.tabIndex);
    (node.children ?? []).forEach((child: unknown) => tabIndexes(child, found));
    return found;
  };
  const renderPicker = () =>
    render(<LiveSubjectMultiSelect label="O-level subjects" value={["Biology"]} onChange={jest.fn()} minSelected={1} maxSelected={6} />);

  it.each(["android", "ios"] as const)("sends no tabIndex to any element on %s", async (os) => {
    jest.replaceProperty(Platform, "OS", os);
    const ui = renderPicker();
    await waitFor(() => expect(ui.getByRole("checkbox", { name: "Economics" })).toBeTruthy());
    expect(ui.getByRole("button", { name: "Remove Biology" })).toBeTruthy();
    expect(tabIndexes(ui.toJSON())).toEqual([]);
  });

  it("keeps the two groups out of the Tab order on web (they are only programmatic focus targets)", async () => {
    jest.replaceProperty(Platform, "OS", "web");
    const ui = renderPicker();
    await waitFor(() => expect(ui.getByRole("checkbox", { name: "Economics" })).toBeTruthy());
    expect(tabIndexes(ui.toJSON())).toEqual([-1, -1]);
  });
});

describe("LiveSubjectMultiSelect compact chips", () => {
  // Names, groups and stream tags copied from the live catalogue seed
  // (backend/seed_subject_catalog.sql); the longest name there is 41 characters.
  const real = [
    { id: "lgcf", name: "Ladies Garment Construction and Finishing", category: "technical", streamTags: ["art"] },
    { id: "bcfs", name: "Basic Catering and Food Services", category: "technical", streamTags: ["art", "commercial"] },
    { id: "crs", name: "Christian Religious Studies", category: "art", streamTags: ["art"] },
    { id: "math", name: "Mathematics", category: "general", streamTags: ["science", "commercial", "art"] },
  ];
  beforeEach(() => {
    mockGetSubjects.mockReset();
    mockGetSubjects.mockResolvedValue({ status: "real", data: real, meta: {} });
  });

  it("shows only the subject name on each chip, with the full name as its accessible name", async () => {
    const ui = render(
      <LiveSubjectMultiSelect label="O-level subjects" value={[]} onChange={jest.fn()} minSelected={1} maxSelected={6} />,
    );
    await waitFor(() => expect(ui.getByRole("checkbox", { name: "Ladies Garment Construction and Finishing" })).toBeTruthy());
    expect(ui.queryByText(/Subject group/)).toBeNull();
    expect(ui.queryByText(/Stream tags/)).toBeNull();
    expect(ui.queryByText(/Technical\/vocational/)).toBeNull();
    expect(ui.getByText("Ladies Garment Construction and Finishing")).toBeTruthy();
  });

  it("keeps the count visible and flags a chosen subject that is outside the stream", async () => {
    const ui = render(
      <LiveSubjectMultiSelect label="O-level subjects" value={["Christian Religious Studies"]} onChange={jest.fn()} stream="science" streamScoped showSearch={false} minSelected={1} maxSelected={6} />,
    );
    expect(ui.getByText("O-level subjects (1/6)")).toBeTruthy();
    await waitFor(() => expect(ui.getByText("Outside your stream")).toBeTruthy());
    expect(ui.getByRole("button", { name: "Remove Christian Religious Studies" })).toBeTruthy();
  });
});

describe("LiveSubjectMultiSelect with a list from the caller", () => {
  it("fetches nothing and counts picks without a target", () => {
    mockGetSubjects.mockReset();
    const ui = render(
      <LiveSubjectMultiSelect label="Art subjects" value={["History"]} onChange={jest.fn()} catalogue={catalogue.map((subject) => ({ ...subject, aliases: [] }))} countOnly minSelected={0} maxSelected={5} />,
    );
    expect(ui.getByRole("checkbox", { name: "Biology" })).toBeTruthy();
    expect(ui.getByLabelText("Art subjects (1 picked)")).toBeTruthy();
    expect(ui.getByText("1 subject picked")).toBeTruthy();
    expect(mockGetSubjects).not.toHaveBeenCalled();
  });
});
