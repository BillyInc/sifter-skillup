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
});
