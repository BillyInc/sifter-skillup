/**
 * @jest-environment jsdom
 *
 * DOM-level checks (react-native-web in jsdom) for the school/programme
 * typeahead: the combobox ARIA wiring, active-option cue and scrolling, the
 * index reset, announcements and the cost of moving the active option.
 */
import React, { act } from "react";

import { LiveAdmissionSearchField } from "./LiveAdmissionSearchField";
import { useTheme } from "@/theme";
import { click, flush, key, mount, q, qa, type, type Mounted } from "./domTestHarness";

let mockTextRenders = 0;
jest.mock("react-native", () => {
  const rn = jest.requireActual("react-native-web");
  const ReactActual = jest.requireActual("react");
  const CountedText = ReactActual.forwardRef((props: any, ref: any) => {
    mockTextRenders += 1;
    return ReactActual.createElement(rn.Text, { ...props, ref });
  });
  return { ...rn, Text: CountedText };
});
jest.mock("../careerIntelligence/ComingSoon", () => ({ LockedPill: () => null }));

const mockSearchSchools = jest.fn();
const mockSearchProgrammes = jest.fn();
const mockRegister = jest.fn();
jest.mock("@/lib/careerData", () => ({
  careerData: {
    searchAdmissionSchools: (...a: unknown[]) => mockSearchSchools(...a),
    searchJambProgrammes: (...a: unknown[]) => mockSearchProgrammes(...a),
    registerAdmissionSchool: (...a: unknown[]) => mockRegister(...a),
    getSchoolProgrammes: jest.fn(),
  },
}));

/** A parent that applies the selection, as OnboardingFlow does. */
function Controlled({ onSelect, ...rest }: { onSelect?: (item: any) => void } & Record<string, unknown>) {
  const [value, setValue] = React.useState("");
  const [selectedId, setSelectedId] = React.useState<string | undefined>();
  return (
    <LiveAdmissionSearchField
      label="Your university"
      placeholder="Search your university"
      kind="school"
      institutionType="university"
      value={value}
      selectedId={selectedId}
      onSelect={(item: any) => {
        onSelect?.(item);
        setValue(item.name);
        setSelectedId(item.id || undefined);
      }}
      {...rest}
    />
  );
}
const changeButton = (c: ParentNode, label = "Change your university") =>
  qa(c, "[aria-label]").find((n) => n.getAttribute("aria-label") === label);

function hex(color: string): [number, number, number] {
  const m = /^#([0-9a-f]{6})$/i.exec(color);
  if (!m) throw new Error(`expected a 6-digit hex token, got ${color}`);
  const n = parseInt(m[1], 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}
function rgb(css: string): [number, number, number] {
  const m = /rgba?\((\d+),\s*(\d+),\s*(\d+)/.exec(css);
  if (!m) throw new Error(`expected rgb(), got ${css}`);
  return [+m[1], +m[2], +m[3]];
}
const luminance = ([r, g, b]: [number, number, number]) => {
  const f = (v: number) => {
    const c = v / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
};
const contrast = (a: [number, number, number], b: [number, number, number]) => {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
};

const schools = (n: number) =>
  Array.from({ length: n }, (_, i) => ({ id: `s${i}`, name: `School ${i}`, institutionType: "university", city: "Teststad" }));

const scrollIntoView = jest.fn();

function setup(props: Record<string, unknown> = {}) {
  const onSelect = jest.fn();
  const m = mount(
    <LiveAdmissionSearchField
      label="Your university"
      value=""
      onSelect={onSelect}
      placeholder="Search your university"
      kind="school"
      institutionType="university"
      {...props}
    />,
  );
  const input = () => q(m.container, "input") as HTMLInputElement;
  const status = () => q(m.container, '[role="status"]')!;
  const options = () => qa(m.container, '[role="option"]');
  return { m, onSelect, input, status, options };
}

async function search(ctx: ReturnType<typeof setup>, text = "sch") {
  type(ctx.input(), text);
  await flush(250);
}

beforeEach(() => {
  mockSearchSchools.mockReset();
  mockSearchProgrammes.mockReset();
  mockRegister.mockReset();
  mockSearchSchools.mockResolvedValue({ status: "real", data: schools(8), meta: {} });
  scrollIntoView.mockReset();
  (Element.prototype as any).scrollIntoView = scrollIntoView;
  mockTextRenders = 0;
});

describe("school combobox on the web DOM", () => {
  let ctx: ReturnType<typeof setup>;
  let m: Mounted;
  afterEach(() => m?.unmount());

  it("shows why the server refuses to add a name", async () => {
    const said = "This is another spelling of Test University. Choose that name from the list.";
    mockSearchSchools.mockResolvedValue({ status: "real", data: [], meta: {} });
    mockRegister.mockResolvedValue({ status: "coming_soon", data: null, meta: { notice: said } });
    ctx = setup({ allowRegister: true });
    m = ctx.m;
    await search(ctx, "testuni");
    click(changeButton(m.container, "Add this school")!);
    await flush(20);
    expect(m.container.textContent).toContain(said);
  });

  it("wires the combobox to its listbox: aria-controls only while expanded, activedescendant only after an arrow key", async () => {
    ctx = setup();
    m = ctx.m;
    expect(ctx.input().getAttribute("role")).toBe("combobox");
    expect(ctx.input().getAttribute("aria-expanded")).toBe("false");
    expect(ctx.input().hasAttribute("aria-controls")).toBe(false);
    await search(ctx);
    const listbox = q(m.container, '[role="listbox"]')!;
    expect(listbox).toBeTruthy();
    expect(ctx.input().getAttribute("aria-expanded")).toBe("true");
    expect(ctx.input().getAttribute("aria-controls")).toBe(listbox.id);
    expect(ctx.input().hasAttribute("aria-activedescendant")).toBe(false);
    expect(ctx.options().every((o) => o.getAttribute("aria-selected") === "false")).toBe(true);
    key(ctx.input(), "ArrowDown");
    expect(ctx.input().getAttribute("aria-activedescendant")).toBe(ctx.options()[0].id);
    expect(ctx.options()[0].getAttribute("aria-selected")).toBe("true");
    expect(ctx.options()[1].getAttribute("aria-selected")).toBe("false");
  });

  it("keeps options out of the Tab order (arrow model only)", async () => {
    ctx = setup();
    m = ctx.m;
    await search(ctx);
    expect(ctx.options().length).toBe(8);
    expect(ctx.options().every((o) => o.getAttribute("tabindex") === "-1")).toBe(true);
  });

  it("shows a non-text cue on the active row only after arrow use, and moves it with the arrows (wrapping)", async () => {
    ctx = setup();
    m = ctx.m;
    await search(ctx);
    const cueIn = (el: HTMLElement) => qa(el, '[aria-hidden="true"]').length;
    expect(ctx.options().every((o) => cueIn(o) === 0)).toBe(true);
    key(ctx.input(), "ArrowDown");
    expect(cueIn(ctx.options()[0])).toBe(1);
    key(ctx.input(), "ArrowDown");
    expect(cueIn(ctx.options()[0])).toBe(0);
    expect(cueIn(ctx.options()[1])).toBe(1);
    key(ctx.input(), "ArrowUp");
    key(ctx.input(), "ArrowUp");
    expect(ctx.options()[7].getAttribute("aria-selected")).toBe("true");
    expect(ctx.options().filter((o) => cueIn(o) === 1)).toHaveLength(1);
  });

  it("scrolls the active option into view (nearest) on each arrow press, and not before", async () => {
    ctx = setup();
    m = ctx.m;
    await search(ctx);
    // Showing the results scrolls their first row into view (covered below);
    // arrow keys then add one scroll each.
    const afterSearch = scrollIntoView.mock.calls.length;
    key(ctx.input(), "ArrowDown");
    key(ctx.input(), "ArrowDown");
    expect(scrollIntoView).toHaveBeenCalledTimes(afterSearch + 2);
    expect(scrollIntoView).toHaveBeenLastCalledWith({ block: "nearest" });
    expect(scrollIntoView.mock.instances[afterSearch + 1]).toBe(ctx.options()[1]);
  });

  it("does not throw where scrollIntoView does not exist", async () => {
    delete (Element.prototype as any).scrollIntoView;
    ctx = setup();
    m = ctx.m;
    await search(ctx);
    expect(() => key(ctx.input(), "ArrowDown")).not.toThrow();
    expect(ctx.options()[0].getAttribute("aria-selected")).toBe("true");
  });

  it("Escape closes the list; the first ArrowDown after it reopens with the first option active", async () => {
    ctx = setup();
    m = ctx.m;
    await search(ctx);
    key(ctx.input(), "ArrowDown");
    key(ctx.input(), "ArrowDown");
    key(ctx.input(), "Escape");
    expect(ctx.options()).toHaveLength(0);
    expect(ctx.input().getAttribute("aria-expanded")).toBe("false");
    expect(ctx.input().hasAttribute("aria-activedescendant")).toBe(false);
    key(ctx.input(), "ArrowDown");
    expect(ctx.options()).toHaveLength(8);
    expect(ctx.input().getAttribute("aria-expanded")).toBe("true");
    expect(ctx.input().getAttribute("aria-activedescendant")).toBe(ctx.options()[0].id);
  });

  it("resets the active option when a new result list arrives", async () => {
    ctx = setup();
    m = ctx.m;
    await search(ctx);
    key(ctx.input(), "ArrowDown");
    key(ctx.input(), "ArrowDown");
    expect(ctx.input().getAttribute("aria-activedescendant")).toBe(ctx.options()[1].id);
    mockSearchSchools.mockResolvedValue({ status: "real", data: schools(3), meta: {} });
    type(ctx.input(), "schoo");
    expect(ctx.input().hasAttribute("aria-activedescendant")).toBe(false);
    await flush(250);
    expect(ctx.options()).toHaveLength(3);
    expect(ctx.input().hasAttribute("aria-activedescendant")).toBe(false);
    key(ctx.input(), "ArrowDown");
    expect(ctx.input().getAttribute("aria-activedescendant")).toBe(ctx.options()[0].id);
  });

  it("selects the active option with Enter and leaves Enter alone before any arrow key", async () => {
    ctx = setup();
    m = ctx.m;
    await search(ctx);
    expect(key(ctx.input(), "Enter").defaultPrevented).toBe(false);
    expect(ctx.onSelect).toHaveBeenLastCalledWith(expect.objectContaining({ id: "" }));
    key(ctx.input(), "ArrowDown");
    key(ctx.input(), "ArrowDown");
    key(ctx.input(), "Enter");
    expect(ctx.onSelect).toHaveBeenLastCalledWith(expect.objectContaining({ id: "s1", name: "School 1" }));
  });

  it("announces '1 result' (singular) and 'N results' (plural)", async () => {
    mockSearchSchools.mockResolvedValue({ status: "real", data: schools(1), meta: {} });
    ctx = setup();
    m = ctx.m;
    await search(ctx);
    expect(ctx.status().textContent).toBe("1 result available");
    mockSearchSchools.mockResolvedValue({ status: "real", data: schools(2), meta: {} });
    await search(ctx, "scho");
    expect(ctx.status().textContent).toBe("2 results available");
  });

  it("disables 'Add this school' without an address and announces a failed registration in the status region", async () => {
    mockSearchSchools.mockResolvedValue({ status: "real", data: [], meta: {} });
    mockRegister.mockResolvedValue({ status: "unavailable", data: null, meta: { notice: "STUB register failure" } });
    ctx = setup({ allowRegister: true, registerAddressRequired: true, registerAddress: "short" });
    m = ctx.m;
    await search(ctx, "nowhere");
    expect(ctx.status().textContent).toMatch(/^No results\./);
    const add = qa(m.container, '[role="button"]').find((b) => b.getAttribute("aria-label") === "Add this school")!;
    expect(add.getAttribute("aria-disabled")).toBe("true");
    expect(m.container.textContent).toContain("Enter the full address below before you add it.");
    m.unmount();
    ctx = setup({ allowRegister: true, registerAddressRequired: true, registerAddress: "12 Stub Road, Teststad" });
    m = ctx.m;
    await search(ctx, "nowhere");
    const add2 = qa(m.container, '[role="button"]').find((b) => b.getAttribute("aria-label") === "Add this school")!;
    expect(add2.getAttribute("aria-disabled")).not.toBe("true");
    click(add2);
    await flush(10);
    expect(ctx.status().textContent).toBe("STUB register failure");
  });

  it("names the kind of place it adds, and asks for no address once there is one", async () => {
    mockSearchSchools.mockResolvedValue({ status: "real", data: [], meta: {} });
    ctx = setup({ institutionType: "tutorial_centre", allowRegister: true, registerAddressRequired: true, registerAddress: "12 Stub Road, Teststad" });
    m = ctx.m;
    await search(ctx, "nowhere");
    expect(qa(m.container, '[role="button"]').map((b) => b.getAttribute("aria-label"))).toContain("Add this tutorial centre");
    expect(m.container.textContent).not.toContain("before you add it");
  });

  it("moving the active option re-renders only the rows that changed, even with 500 options", async () => {
    mockSearchSchools.mockResolvedValue({ status: "real", data: schools(500), meta: {} });
    ctx = setup();
    m = ctx.m;
    await search(ctx);
    expect(ctx.options()).toHaveLength(500);
    key(ctx.input(), "ArrowDown"); // first activation
    mockTextRenders = 0;
    key(ctx.input(), "ArrowDown");
    key(ctx.input(), "ArrowDown");
    key(ctx.input(), "ArrowDown");
    // 3 presses x (2 rows x 2 texts) plus the field chrome; a full re-render
    // would be 3 x 1000.
    expect(mockTextRenders).toBeLessThan(100);
  });
});

describe("programme suggestions on the web DOM", () => {
  it("keep their per-row buttons in the Tab order (they are not a listbox)", async () => {
    mockSearchProgrammes.mockResolvedValue({
      status: "real",
      data: [
        { id: "p1", jambName: "STUB Programme A" },
        { id: "p2", jambName: "STUB Programme B" },
      ],
      meta: {},
    });
    const ctx = setup({ kind: "programme", label: "Programme", placeholder: "Search programmes", institutionType: undefined });
    await search(ctx, "stub");
    expect(q(ctx.m.container, '[role="listbox"]')).toBeNull();
    const buttons = qa(ctx.m.container, '[role="button"]').filter((b) => /^Choose /.test(b.getAttribute("aria-label") ?? ""));
    expect(buttons).toHaveLength(2);
    // WCAG 2.5.3 label-in-name: the accessible name contains the visible label.
    for (const b of buttons) {
      expect(b.textContent).toBe("Choose this programme");
      expect(b.getAttribute("aria-label")).toContain(b.textContent as string);
    }
    expect(buttons.every((b) => b.getAttribute("tabindex") !== "-1")).toBe(true);
    ctx.m.unmount();
  });
});


describe("focus after a learner's own selection (web)", () => {
  let m: Mounted;
  afterEach(() => {
    jest.restoreAllMocks();
    m?.unmount();
  });
  const focused = () => document.activeElement as HTMLElement | null;

  it("moves focus to the Change button after Enter selects the active option", async () => {
    m = mount(<Controlled />);
    const input = q(m.container, "input") as HTMLInputElement;
    act(() => input.focus());
    type(input, "sch");
    await flush(250);
    key(input, "ArrowDown");
    key(input, "ArrowDown");
    key(input, "Enter");
    await flush(10);
    expect(q(m.container, "input")).toBeNull(); // the "selected" view replaced the field
    const change = changeButton(m.container)!;
    expect(change).toBeTruthy();
    expect(focused()).toBe(change);
  });

  it("moves focus to the Change button after a mouse selection", async () => {
    m = mount(<Controlled />);
    type(q(m.container, "input") as HTMLInputElement, "sch");
    await flush(250);
    click(qa(m.container, '[role="option"]')[3]);
    await flush(10);
    expect(focused()).toBe(changeButton(m.container));
    expect(focused()).not.toBe(document.body);
  });

  it("moves focus to the Change button after a programme row is chosen", async () => {
    mockSearchProgrammes.mockResolvedValue({
      status: "real",
      data: [{ id: "p1", jambName: "STUB Programme A" }, { id: "p2", jambName: "STUB Programme B" }],
      meta: {},
    });
    m = mount(<Controlled kind="programme" label="Programme" placeholder="Search programmes" institutionType={undefined} />);
    type(q(m.container, "input") as HTMLInputElement, "stub");
    await flush(250);
    const choose = qa(m.container, '[role="button"]').find((b) => b.getAttribute("aria-label") === "Choose this programme: STUB Programme B")!;
    click(choose);
    await flush(10);
    expect(focused()).toBe(changeButton(m.container, "Change programme"));
  });

  it("moves focus to the Change button after a school is added", async () => {
    mockSearchSchools.mockResolvedValue({ status: "real", data: [], meta: {} });
    mockRegister.mockResolvedValue({ status: "real", data: { id: "new1", name: "STUB Added School" }, meta: {} });
    m = mount(<Controlled allowRegister />);
    type(q(m.container, "input") as HTMLInputElement, "nowhere");
    await flush(250);
    const add = qa(m.container, '[role="button"]').find((b) => b.getAttribute("aria-label") === "Add this school")!;
    click(add);
    await flush(10);
    expect(focused()).toBe(changeButton(m.container));
  });

  it("keeps the same input, and the focus in it, when a single programme matches while the learner types", async () => {
    mockSearchProgrammes.mockResolvedValue({ status: "real", data: [{ id: "only", jambName: "STUB Only Programme" }], meta: {} });
    const onSelect = jest.fn();
    m = mount(<Controlled kind="programme" label="Programme" placeholder="Search programmes" institutionType={undefined} onSelect={onSelect} />);
    const input = q(m.container, "input") as HTMLInputElement;
    act(() => input.focus());
    type(input, "stub only");
    await flush(250);
    // Not auto-selected: the field is still the typing field and still focused.
    expect(changeButton(m.container, "Change programme")).toBeUndefined();
    expect(q(m.container, "input")).toBe(input);
    expect(focused()).toBe(input);
    expect(onSelect).not.toHaveBeenCalledWith(expect.objectContaining({ id: "only" }));
    // The match is offered as an explicit choice.
    const choose = qa(m.container, '[role="button"]').find((b) => b.getAttribute("aria-label") === "Choose this programme: STUB Only Programme")!;
    expect(choose).toBeTruthy();
    // The learner can keep typing without losing the input.
    type(input, "stub only p");
    await flush(250);
    expect(q(m.container, "input")).toBe(input);
    expect(focused()).toBe(input);
    click(qa(m.container, '[role="button"]').find((b) => b.getAttribute("aria-label") === "Choose this programme: STUB Only Programme")!);
    await flush(10);
    expect(changeButton(m.container, "Change programme")).toBeTruthy();
    expect(onSelect).toHaveBeenLastCalledWith(expect.objectContaining({ id: "only" }));
  });

  it("does not move focus when the parent never applies the selection, nor on a later selection set by the parent", async () => {
    const { m: mm, input, onSelect } = setup();
    m = mm;
    act(() => input().focus());
    type(input(), "sch");
    await flush(250);
    click(qa(m.container, '[role="option"]')[0]);
    await flush(10);
    expect(onSelect).toHaveBeenCalled();
    expect(changeButton(m.container)).toBeUndefined();
    // Later the parent applies a selection of its own (e.g. a restored draft)
    // more than a second after the click: that must not steal focus.
    const realNow = Date.now();
    jest.spyOn(Date, "now").mockReturnValue(realNow + 1500);
    m.rerender(
      <LiveAdmissionSearchField label="Your university" value="School 0" selectedId="s0" onSelect={onSelect} placeholder="Search your university" kind="school" institutionType="university" />,
    );
    await flush(10);
    const change = changeButton(m.container)!;
    expect(change).toBeTruthy();
    expect(focused()).not.toBe(change);
  });
});

describe("Try again keeps keyboard focus (web)", () => {
  let m: Mounted;
  afterEach(() => m?.unmount());
  const tryAgain = (c: ParentNode) =>
    qa(c, '[role="button"]').find((b) => /^Try(ing)? again$/.test(b.getAttribute("aria-label") ?? ""))!;
  const focused = () => document.activeElement as HTMLElement | null;

  it("stays on the button while the retry runs and when it fails again, and is never natively disabled", async () => {
    let release: (v: unknown) => void = () => {};
    mockSearchSchools
      .mockResolvedValueOnce({ status: "unavailable", data: null, meta: {} })
      .mockReturnValueOnce(new Promise((r) => (release = r)));
    const ctx = setup();
    m = ctx.m;
    await search(ctx, "alp");
    const button = tryAgain(m.container);
    act(() => button.focus());
    expect(focused()).toBe(button);
    click(button);
    await flush(10);
    // Same element, busy but focusable and focused, announced politely.
    const busy = tryAgain(m.container);
    expect(busy).toBe(button);
    expect(busy.getAttribute("aria-label")).toBe("Trying again");
    expect(busy.getAttribute("aria-busy")).toBe("true");
    expect(busy.hasAttribute("disabled")).toBe(false);
    expect((busy as HTMLButtonElement).disabled).toBe(false);
    expect(busy.tabIndex).toBeGreaterThanOrEqual(0);
    expect(focused()).toBe(button);
    expect(ctx.status().textContent).toBe("Trying again.");
    release({ status: "unavailable", data: null, meta: {} });
    await flush(250);
    expect(tryAgain(m.container)).toBe(button);
    expect(button.getAttribute("aria-label")).toBe("Try again");
    expect(focused()).toBe(button);
    expect(ctx.status().textContent).toBe("We could not search universities right now. Try again.");
  });

  it("moves focus to the search input when the retry succeeds and the button goes away", async () => {
    mockSearchSchools
      .mockResolvedValueOnce({ status: "unavailable", data: null, meta: {} })
      .mockResolvedValueOnce({ status: "real", data: schools(3), meta: {} });
    const ctx = setup();
    m = ctx.m;
    await search(ctx, "alp");
    const button = tryAgain(m.container);
    act(() => button.focus());
    click(button);
    await flush(250);
    expect(ctx.options()).toHaveLength(3);
    expect(tryAgain(m.container)).toBeUndefined();
    expect(focused()).toBe(ctx.input());
    expect(ctx.status().textContent).toBe("3 results available");
  });

  it("does not focus the search input after a touch retry (focus was never on the button)", async () => {
    mockSearchSchools
      .mockResolvedValueOnce({ status: "unavailable", data: null, meta: {} })
      .mockResolvedValueOnce({ status: "real", data: schools(3), meta: {} });
    const ctx = setup();
    m = ctx.m;
    await search(ctx, "alp");
    const button = tryAgain(m.container);
    // A tap does not focus the button, so focus is on the page (BODY).
    act(() => (document.activeElement as HTMLElement | null)?.blur?.());
    expect(focused()).toBe(document.body);
    click(button);
    await flush(250);
    expect(ctx.options()).toHaveLength(3);
    expect(tryAgain(m.container)).toBeUndefined();
    expect(focused()).toBe(document.body); // raising the soft keyboard unasked is worse than losing focus
    expect(focused()).not.toBe(ctx.input());
  });

  it("forgets a pending focus request when the query changes, so the new search never takes focus", async () => {
    let release: (v: unknown) => void = () => {};
    mockSearchSchools
      .mockResolvedValueOnce({ status: "unavailable", data: null, meta: {} })
      .mockReturnValueOnce(new Promise((r) => (release = r))) // the retry for "alp", still in flight
      .mockResolvedValue({ status: "real", data: schools(3), meta: {} }); // the new query "alph"
    const ctx = setup();
    m = ctx.m;
    await search(ctx, "alp");
    const button = tryAgain(m.container);
    act(() => button.focus());
    click(button); // keyboard retry: a focus request is now pending
    await flush(250); // past the search debounce: the retry request is in flight
    expect(tryAgain(m.container).getAttribute("aria-label")).toBe("Trying again");
    await search(ctx, "alph"); // a different query; the old retry is abandoned
    expect(ctx.options()).toHaveLength(3);
    expect(tryAgain(m.container)).toBeUndefined();
    release({ status: "unavailable", data: null, meta: {} }); // late result of the abandoned retry
    await flush(250);
    expect(focused()).toBe(document.body);
    expect(focused()).not.toBe(ctx.input());
  });

  it("does not take focus from the learner when a retry settles elsewhere", async () => {
    mockSearchSchools
      .mockResolvedValueOnce({ status: "unavailable", data: null, meta: {} })
      .mockResolvedValueOnce({ status: "real", data: schools(3), meta: {} });
    const outside = document.createElement("button");
    document.body.appendChild(outside);
    const ctx = setup();
    m = ctx.m;
    await search(ctx, "alp");
    const button = tryAgain(m.container);
    act(() => button.focus());
    click(button);
    act(() => outside.focus());
    await flush(250);
    expect(focused()).toBe(outside);
    outside.remove();
  });
});

describe("Add this school needs a name of 2 or more characters (web)", () => {
  let m: Mounted;
  afterEach(() => m?.unmount());
  const add = (c: ParentNode) => qa(c, '[role="button"]').find((b) => b.getAttribute("aria-label") === "Add this school");

  it("hides Add after a 1-character miss, keeps the explanation, and shows Add from 2 characters", async () => {
    mockSearchSchools.mockResolvedValue({ status: "real", data: [], meta: {} });
    const ctx = setup({ allowRegister: true });
    m = ctx.m;
    await search(ctx, "z");
    expect(add(m.container)).toBeUndefined();
    expect(ctx.status().textContent).toBe("No results. We could not find this university. Check the spelling or try a shorter name.");
    await search(ctx, "zz");
    expect(add(m.container)).toBeTruthy();
    expect(ctx.status().textContent).toMatch(/Add its name/);
  });
});

describe("keyboard cue colours and forced-colors fallback", () => {
  let m: Mounted;
  afterEach(() => m?.unmount());

  function Probe({ onColors }: { onColors: (c: any) => void }) {
    onColors(useTheme().colors);
    return null;
  }

  it("draws the active-row cue in the action token, at least 3:1 against both the white list and the row tint", async () => {
    let colors: any;
    const ctx = setup();
    m = ctx.m;
    m.rerender(
      <>
        <Probe onColors={(c) => (colors = c)} />
        <LiveAdmissionSearchField label="Your university" value="" onSelect={ctx.onSelect} placeholder="Search your university" kind="school" institutionType="university" />
      </>,
    );
    type(ctx.input(), "sch");
    await flush(250);
    key(ctx.input(), "ArrowDown");
    const row = ctx.options()[0];
    const cue = qa(row, '[aria-hidden="true"]')[0];
    const style = getComputedStyle(cue);
    const painted = rgb(style.borderLeftColor);
    expect(painted).toEqual(hex(colors.accentRole.action)); // not the row tint (mutant A3)
    expect(painted).not.toEqual(hex(colors.surface.subtle));
    expect(contrast(painted, hex(colors.card))).toBeGreaterThanOrEqual(3);
    expect(contrast(painted, hex(colors.surface.subtle))).toBeGreaterThanOrEqual(3);
    // The cue is a 4px border, which Windows High Contrast (forced-colors) still
    // draws; a background fill would be replaced by the canvas colour.
    expect(style.borderLeftWidth).toBe("4px");
    expect(style.borderLeftStyle).toBe("solid");
  });
});

describe("result-list lifecycle", () => {
  let m: Mounted;
  afterEach(() => m?.unmount());

  it("resets the active option when the results are replaced without any typing (prop change re-runs the search)", async () => {
    const ctx = setup();
    m = ctx.m;
    await search(ctx);
    key(ctx.input(), "ArrowDown");
    key(ctx.input(), "ArrowDown");
    expect(ctx.input().getAttribute("aria-activedescendant")).toBe(ctx.options()[1].id);
    mockSearchSchools.mockResolvedValue({ status: "real", data: schools(5), meta: {} });
    m.rerender(
      <LiveAdmissionSearchField label="Your university" value="" onSelect={ctx.onSelect} placeholder="Search your university" kind="school" institutionType="polytechnic" />,
    );
    await flush(250);
    expect(ctx.options()).toHaveLength(5);
    expect(ctx.input().hasAttribute("aria-activedescendant")).toBe(false);
    expect(ctx.options().every((o) => o.getAttribute("aria-selected") === "false")).toBe(true);
  });

  it("stays silent while a search is in flight and announces the new count when it completes", async () => {
    const ctx = setup();
    m = ctx.m;
    await search(ctx);
    expect(ctx.status().textContent).toBe("8 results available");
    let release: (v: unknown) => void = () => {};
    mockSearchSchools.mockReturnValue(new Promise((r) => (release = r)));
    type(ctx.input(), "scho");
    await flush(250); // debounce elapsed, request pending, old list still on screen
    expect(ctx.options()).toHaveLength(8);
    expect(ctx.status().textContent).toBe("");
    release({ status: "real", data: schools(3), meta: {} });
    await flush(50);
    expect(ctx.status().textContent).toBe("3 results available");
  });
});

describe("results brought into view while typing (web)", () => {
  let m: Mounted;
  afterEach(() => m?.unmount());

  it("scrolls the first result row into view without moving focus", async () => {
    const ctx = setup();
    m = ctx.m;
    act(() => ctx.input().focus());
    type(ctx.input(), "sch");
    await flush(250);
    const list = q(m.container, '[role="listbox"]')!;
    expect(scrollIntoView).toHaveBeenCalled();
    expect(scrollIntoView.mock.contexts.some((el: Element) => el === list.firstElementChild)).toBe(true);
    expect(scrollIntoView).toHaveBeenCalledWith({ block: "nearest" });
    expect(document.activeElement).toBe(ctx.input());
  });

  it("scrolls a no-results message and a search error into view", async () => {
    mockSearchSchools.mockResolvedValue({ status: "real", data: [], meta: {} });
    const ctx = setup();
    m = ctx.m;
    type(ctx.input(), "zz");
    await flush(250);
    expect(scrollIntoView).toHaveBeenCalled();
    scrollIntoView.mockClear();
    mockSearchSchools.mockResolvedValue({ status: "unavailable", data: null, meta: {} });
    type(ctx.input(), "zzy");
    await flush(250);
    expect(ctx.status().textContent).toBe("We could not search universities right now. Try again.");
    // The whole message panel is brought in, so its Try again button is visible too.
    const scrolled = scrollIntoView.mock.contexts as Element[];
    expect(scrolled.some((el) => /We could not search/.test(el.textContent ?? "") && el.querySelector('[aria-label="Try again"]'))).toBe(true);
  });

  it("does not scroll when there is nothing to show", async () => {
    const ctx = setup();
    m = ctx.m;
    await flush(50);
    expect(scrollIntoView).not.toHaveBeenCalled();
  });
});
