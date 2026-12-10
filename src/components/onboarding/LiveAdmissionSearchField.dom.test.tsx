/**
 * @jest-environment jsdom
 *
 * DOM-level checks (react-native-web in jsdom) for the school/programme
 * typeahead: the combobox ARIA wiring, active-option cue and scrolling, the
 * index reset, announcements and the cost of moving the active option.
 */
import React from "react";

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

import { LiveAdmissionSearchField } from "./LiveAdmissionSearchField";
import { click, flush, key, mount, q, qa, type, type Mounted } from "./domTestHarness";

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
    expect(scrollIntoView).not.toHaveBeenCalled();
    key(ctx.input(), "ArrowDown");
    key(ctx.input(), "ArrowDown");
    expect(scrollIntoView).toHaveBeenCalledTimes(2);
    expect(scrollIntoView).toHaveBeenLastCalledWith({ block: "nearest" });
    expect(scrollIntoView.mock.instances[1]).toBe(ctx.options()[1]);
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
    expect(buttons.every((b) => b.getAttribute("tabindex") !== "-1")).toBe(true);
    ctx.m.unmount();
  });
});
