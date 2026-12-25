/**
 * @jest-environment jsdom
 *
 * DOM-level checks (react-native-web in jsdom) for the subject picker: web ARIA
 * state on the chips, keyboard focus after removing a chip, and the polite
 * announcements while typing.
 */
import React, { act } from "react";

jest.mock("react-native", () => jest.requireActual("react-native-web"));
jest.mock("../careerIntelligence/ComingSoon", () => ({ LockedPill: () => null }));

const mockGetSubjects = jest.fn();
jest.mock("@/lib/careerData", () => ({ careerData: { getSubjects: (...a: unknown[]) => mockGetSubjects(...a) } }));

import { Feather } from "@expo/vector-icons";
import { LiveSubjectMultiSelect, RESULTS_ANNOUNCE_DELAY_MS } from "./LiveSubjectMultiSelect";
import { click, flush, key, mount, q, qa, type, type Mounted } from "./domTestHarness";

const catalogue = [
  { id: "english", name: "English Language", streamTags: ["science"] },
  { id: "math", name: "Mathematics", streamTags: ["science"] },
  { id: "biology", name: "Biology", streamTags: ["science"] },
  { id: "chemistry", name: "Chemistry", streamTags: ["science"] },
  { id: "physics", name: "Physics", streamTags: ["science"] },
  { id: "physed", name: "Physical Education", streamTags: ["science"] },
  { id: "geography", name: "Geography", streamTags: ["science"] },
];

function Host({ initial, onChange, ignoreFirstChange, ...rest }: { initial: string[]; onChange?: (v: string[]) => void; ignoreFirstChange?: boolean } & Record<string, unknown>) {
  const [value, setValue] = React.useState(initial);
  const ignored = React.useRef(false);
  const handle = React.useCallback((next: string[]) => {
    if (ignoreFirstChange && !ignored.current) {
      ignored.current = true; // a parent that rejects the change
      return;
    }
    setValue(next);
    onChange?.(next);
  }, [onChange, ignoreFirstChange]);
  return (
    <LiveSubjectMultiSelect label="O-level subjects" value={value} onChange={handle} minSelected={1} maxSelected={6} {...rest} />
  );
}

const byLabel = (c: ParentNode, label: string) => qa(c, "[aria-label]").find((n) => n.getAttribute("aria-label") === label)!;

beforeEach(() => {
  mockGetSubjects.mockReset();
  mockGetSubjects.mockResolvedValue({ status: "real", data: catalogue, meta: {} });
});

describe("subject picker on the web DOM", () => {
  let m: Mounted;
  afterEach(() => m?.unmount());

  it("names the subjects a stream change takes off the list", async () => {
    mockGetSubjects.mockResolvedValue({ status: "real", data: [...catalogue, { id: "eco", name: "Economics", streamTags: ["commercial"] }], meta: {} });
    const onChange = jest.fn();
    m = mount(<Host initial={["Physics", "Biology"]} stream="science" streamScoped onChange={onChange} />);
    await flush(250);
    m.rerender(<Host initial={["Physics", "Biology"]} stream="commercial" streamScoped onChange={onChange} />);
    await flush(50);
    expect(onChange).toHaveBeenLastCalledWith([]);
    expect(m.container.textContent).toContain("Removed because they are not in this stream: Physics, Biology.");
  });

  it("exposes a core subject checkbox as aria-disabled=\"true\" and aria-checked=\"true\", and it does not toggle", async () => {
    const onChange = jest.fn();
    m = mount(<Host initial={["English Language"]} fixedSubjects={["English Language"]} onChange={onChange} />);
    await flush(250);
    const core = byLabel(m.container, "English Language, core subject");
    const checkboxes = qa(m.container, '[role="checkbox"]');
    const coreBox = checkboxes.find((c) => c.getAttribute("aria-label") === "English Language, core subject")!;
    expect(coreBox).toBeTruthy();
    expect(core).toBeTruthy();
    expect(coreBox.getAttribute("aria-disabled")).toBe("true");
    expect(coreBox.getAttribute("aria-checked")).toBe("true");
    click(coreBox);
    key(coreBox, " ");
    expect(onChange).not.toHaveBeenCalled();
    // A normal subject is not disabled.
    const math = checkboxes.find((c) => c.getAttribute("aria-label") === "Mathematics")!;
    expect(math.getAttribute("aria-disabled")).not.toBe("true");
    expect(math.getAttribute("aria-checked")).toBe("false");
    click(math);
    expect(onChange).toHaveBeenCalledWith(["English Language", "Mathematics"]);
    expect(qa(m.container, '[role="checkbox"]').find((c) => c.getAttribute("aria-label") === "Mathematics")!.getAttribute("aria-checked")).toBe("true");
  });

  it("announces the count, not the query, while typing, and nothing at all when the count is unchanged", async () => {
    m = mount(<Host initial={["Biology"]} />);
    await flush(250);
    const results = qa(m.container, '[role="status"]')[1];
    const seen: string[] = [];
    new MutationObserver(() => seen.push(results.textContent ?? "")).observe(results, { childList: true, characterData: true, subtree: true });
    const input = q(m.container, "input") as HTMLInputElement;
    for (const text of ["p", "ph", "phy", "phys", "physi", "physic"]) {
      type(input, text);
      await flush(250); // slower than the search debounce, faster than the announce delay
    }
    await flush(RESULTS_ANNOUNCE_DELAY_MS + 300);
    expect(results.textContent).toBe("2 subjects match");
    expect(seen.filter(Boolean)).toEqual(["2 subjects match"]);
    expect(seen.join("|")).not.toMatch(/physic/i);
    // Another keystroke that leaves the count unchanged is silent.
    seen.length = 0;
    type(input, "physics");
    await flush(RESULTS_ANNOUNCE_DELAY_MS + 300);
    expect(results.textContent).toBe("1 subject matches");
    expect(seen).toEqual(["1 subject matches"]);
    seen.length = 0;
    type(input, "physic");
    await flush(RESULTS_ANNOUNCE_DELAY_MS + 300);
    expect(results.textContent).toBe("2 subjects match");
    type(input, "physi");
    await flush(RESULTS_ANNOUNCE_DELAY_MS + 300);
    expect(seen).toEqual(["2 subjects match"]);
  });

  it("holds the results announcement while a search is in flight and announces once it completes", async () => {
    m = mount(<Host initial={["Biology"]} />);
    await flush(250);
    const results = qa(m.container, '[role="status"]')[1];
    let release: (v: unknown) => void = () => {};
    mockGetSubjects.mockReturnValue(new Promise((r) => (release = r)));
    type(q(m.container, "input") as HTMLInputElement, "phy");
    // Past the debounce and past the announce delay, request still pending.
    await flush(RESULTS_ANNOUNCE_DELAY_MS + 300);
    expect(results.textContent).toBe("");
    release({ status: "real", data: catalogue, meta: {} });
    await flush(RESULTS_ANNOUNCE_DELAY_MS + 300);
    expect(results.textContent).toBe("3 subjects match");
  });

  describe("the limit notice and the running count", () => {
    const six = ["English Language", "Mathematics", "Biology", "Chemistry", "Physics", "Physical Education"];
    const status = (c: ParentNode) => qa(c, '[role="status"]')[0];
    const warning = (c: ParentNode) => qa(c, "div").find((n) => /^You can choose up to 6 subjects here/.test(n.textContent ?? "") && n.children.length === 0);

    it("replaces the count with the limit message at the cap, then announces the count and clears the warning when a subject is removed", async () => {
      m = mount(<Host initial={six} />);
      await flush(250);
      expect(status(m.container).textContent).toBe("6 of 6 subjects selected");
      expect(warning(m.container)).toBeUndefined();
      click(qa(m.container, '[role="checkbox"]').find((c) => c.getAttribute("aria-label") === "Geography")!);
      expect(status(m.container).textContent).toBe("You can choose up to 6 subjects here. Remove one before adding another.");
      expect(warning(m.container)).toBeTruthy();
      click(byLabel(m.container, "Remove Physics"));
      expect(status(m.container).textContent).toBe("5 of 6 subjects selected");
      expect(warning(m.container)).toBeUndefined();
      expect(m.container.textContent).not.toMatch(/Remove one before adding another/);
    });

    it("also clears the limit notice when a subject is unchecked in the grid", async () => {
      m = mount(<Host initial={six} />);
      await flush(250);
      click(qa(m.container, '[role="checkbox"]').find((c) => c.getAttribute("aria-label") === "Geography")!);
      expect(warning(m.container)).toBeTruthy();
      click(qa(m.container, '[role="checkbox"]').find((c) => c.getAttribute("aria-label") === "Biology")!);
      expect(status(m.container).textContent).toBe("5 of 6 subjects selected");
      expect(warning(m.container)).toBeUndefined();
    });
  });

  describe("removing a chip with the keyboard", () => {
    const remove = (name: string) => {
      const chip = byLabel(m.container, `Remove ${name}`);
      act(() => chip.focus());
      expect(document.activeElement).toBe(chip);
      click(chip);
    };
    const activeLabel = () => document.activeElement?.getAttribute("aria-label");

    it("moves focus to the next chip, else the previous, else the options group", async () => {
      m = mount(<Host initial={["Biology", "Chemistry", "Physics"]} />);
      await flush(250);
      remove("Chemistry");
      expect(activeLabel()).toBe("Remove Physics");
      remove("Physics");
      expect(activeLabel()).toBe("Remove Biology");
      remove("Biology");
      expect(activeLabel()).toBe("O-level subjects options");
    });

    it("does not steal focus later when the parent never applied the removal", async () => {
      m = mount(<Host initial={["Biology", "Chemistry"]} ignoreFirstChange />);
      await flush(250);
      remove("Biology"); // rejected by the parent: the chip stays
      expect(byLabel(m.container, "Remove Biology")).toBeTruthy();
      await flush(1100);
      const math = qa(m.container, '[role="checkbox"]').find((c) => c.getAttribute("aria-label") === "Mathematics")!;
      act(() => math.focus());
      click(math);
      expect(document.activeElement).toBe(math);
    });

    it("moves focus to the chips group when only a core chip is left", async () => {
      m = mount(<Host initial={["English Language", "Biology"]} fixedSubjects={["English Language"]} />);
      await flush(250);
      remove("Biology");
      expect(activeLabel()).toBe("Selected subjects");
    });
  });

  describe("compact chips", () => {
    const long = "Ladies Garment Construction and Finishing";
    const longCatalogue = [
      { id: "lgcf", name: long, category: "technical", streamTags: ["art"] },
      { id: "math", name: "Mathematics", category: "general", streamTags: ["science", "commercial", "art"] },
    ];

    it("never lets a chip outgrow its container or drop below a 44px target, and wraps the label", async () => {
      mockGetSubjects.mockResolvedValue({ status: "real", data: longCatalogue, meta: {} });
      m = mount(<Host initial={[long]} />);
      await flush(250);
      const option = qa(m.container, '[role="checkbox"]').find((c) => c.getAttribute("aria-label") === long)!;
      const remove = byLabel(m.container, `Remove ${long}`);
      for (const chip of [option, remove]) {
        const style = getComputedStyle(chip);
        expect(style.maxWidth).toBe("100%");
        expect(parseFloat(style.minHeight)).toBeGreaterThanOrEqual(44);
        expect(chip.textContent).not.toMatch(/Subject group|Stream tags/);
        const text = qa(chip, "[dir]").find((n) => n.textContent === long)!;
        expect(text).toBeTruthy();
        expect(getComputedStyle(text.parentElement!).flexShrink).toBe("1");
      }
    });

    it("marks the chosen state with a hidden check glyph and exposes it only through aria-checked", async () => {
      mockGetSubjects.mockResolvedValue({ status: "real", data: longCatalogue, meta: {} });
      m = mount(<Host initial={["Mathematics"]} />);
      await flush(250);
      const checked = qa(m.container, '[role="checkbox"]').find((c) => c.getAttribute("aria-label") === "Mathematics")!;
      const unchecked = qa(m.container, '[role="checkbox"]').find((c) => c.getAttribute("aria-label") === long)!;
      expect(checked.getAttribute("aria-checked")).toBe("true");
      expect(qa(checked, '[aria-hidden="true"]').length).toBeGreaterThan(0);
      expect(qa(unchecked, '[aria-hidden="true"]')).toHaveLength(0);
      // The glyph never reaches the accessible name.
      expect(checked.getAttribute("aria-label")).toBe("Mathematics");
      // A selected chip has a thicker border than an unselected one (visible without colour).
      expect(parseFloat(getComputedStyle(checked).borderTopWidth)).toBeGreaterThan(parseFloat(getComputedStyle(unchecked).borderTopWidth));
    });

    // The Feather glyph is drawn from a font: its text content is the private-use
    // code point of the icon, which is what tells a check from a cross in the DOM.
    const glyphOf = (el: HTMLElement) => {
      const hidden = qa(el, '[aria-hidden="true"]');
      return hidden.length === 1 ? hidden[0].textContent : hidden.map((h) => h.textContent);
    };
    const CHECK = String.fromCodePoint((Feather.glyphMap as Record<string, number>).check);
    const CROSS = String.fromCodePoint((Feather.glyphMap as Record<string, number>).x);

    it("draws a check on a chosen option and a cross on a removable tag, and none on an unchosen option or a core subject", async () => {
      mockGetSubjects.mockResolvedValue({ status: "real", data: catalogue, meta: {} });
      m = mount(<Host initial={["English Language", "Mathematics"]} fixedSubjects={["English Language"]} />);
      await flush(250);
      expect(CHECK).not.toBe(CROSS);
      const option = (name: string, core = false) =>
        qa(m.container, '[role="checkbox"]').find((c) => c.getAttribute("aria-label") === (core ? `${name}, core subject` : name))!;
      expect(glyphOf(option("Mathematics"))).toBe(CHECK);
      expect(glyphOf(option("English Language", true))).toBe(CHECK); // a core subject is chosen too
      expect(qa(option("Biology"), '[aria-hidden="true"]')).toHaveLength(0);
      expect(glyphOf(byLabel(m.container, "Remove Mathematics"))).toBe(CROSS);
      // A core subject's tag cannot be removed, so it carries no cross.
      const coreTag = qa(m.container, '[role="button"]').find((b) => b.getAttribute("aria-label") === "English Language, core subject")!;
      expect(coreTag).toBeTruthy();
      expect(qa(coreTag, '[aria-hidden="true"]')).toHaveLength(0);
      expect(qa(m.container, '[aria-label="Remove English Language"]')).toHaveLength(0);
      // The glyphs stay out of every accessible name.
      for (const el of [option("Mathematics"), byLabel(m.container, "Remove Mathematics")]) {
        expect(el.getAttribute("aria-label")).not.toContain(CHECK);
        expect(el.getAttribute("aria-label")).not.toContain(CROSS);
      }
    });

    it("choosing a chip never changes its box: border plus padding is the same chosen and unchosen", async () => {
      mockGetSubjects.mockResolvedValue({ status: "real", data: catalogue, meta: {} });
      m = mount(<Host initial={["Mathematics"]} />);
      await flush(250);
      const box = (el: HTMLElement) => {
        const st = getComputedStyle(el);
        const n = (v: string) => parseFloat(v) || 0;
        return {
          vertical: n(st.borderTopWidth) + n(st.paddingTop) + n(st.paddingBottom) + n(st.borderBottomWidth),
          horizontal: n(st.borderLeftWidth) + n(st.paddingLeft) + n(st.paddingRight) + n(st.borderRightWidth),
          minHeight: n(st.minHeight),
        };
      };
      const chosen = qa(m.container, '[role="checkbox"]').find((c) => c.getAttribute("aria-label") === "Mathematics")!;
      const idle = qa(m.container, '[role="checkbox"]').find((c) => c.getAttribute("aria-label") === "Biology")!;
      expect(parseFloat(getComputedStyle(chosen).borderTopWidth)).toBe(2);
      expect(parseFloat(getComputedStyle(idle).borderTopWidth)).toBe(1);
      expect(box(chosen)).toEqual(box(idle));
      // The tag form of a chosen chip has the same box as the chosen option.
      expect(box(byLabel(m.container, "Remove Mathematics"))).toEqual(box(chosen));
    });
  });
});
