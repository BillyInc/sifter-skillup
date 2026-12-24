/**
 * @jest-environment jsdom
 *
 * What a screen reader is told about the shared student controls on the web.
 */
import React, { act } from "react";

jest.mock("react-native", () => jest.requireActual("react-native-web"));
jest.mock("../../hooks/useResponsive", () => ({ useResponsive: () => ({ isWeb: true, isDesktop: false }) }));

jest.mock("@expo/vector-icons", () => ({ Feather: ({ name }: { name: string }) => <i data-icon={name} /> }));
jest.mock("./SaveButton", () => ({ SaveButton: () => <button>Save</button> }));
jest.mock("../../theme/motion", () => ({ ...jest.requireActual("../../theme/motion"), useReducedMotion: () => true }));

import { FilterChip, ListRow, SearchBar, TextTabs } from "./RedesignPrimitives";
import { ChipSelect, SifterSelect } from "./InputComponents";
import { SearchResultRow } from "./SearchComponents";
import { PressableCard } from "../ui";
import { PressLift } from "../animations/PressLift";
import { click, key, mount, q, qa, type Mounted } from "../onboarding/domTestHarness";

let m: Mounted;
const show = (ui: React.ReactElement) => { m = mount(ui); return m.container; };
afterEach(() => m.unmount());
const noop = () => undefined;
const pressed = (c: HTMLElement) => qa(c, "button").map((el) => [el.textContent, el.getAttribute("aria-pressed")]);

it("a filter is a button that says whether it is on; a plain shortcut has no state", () => {
  expect(pressed(show(<>
    <FilterChip label="All" active onPress={noop} />
    <FilterChip label="Local" active={false} onPress={noop} />
    <FilterChip label="Browse" onPress={noop} />
  </>))).toEqual([["All", "true"], ["Local", "false"], ["Browse", null]]);
});

it("chips and choices in a form say which is chosen", () => {
  const options = [{ value: "a", label: "A" }, { value: "b", label: "B" }];
  expect(pressed(show(<ChipSelect options={options} value="b" onChange={noop} />))).toEqual([["A", "false"], ["B", "true"]]);
  m.unmount();
  const c = show(<SifterSelect label="Stream" options={options} value="a" onSelect={noop} />);
  expect(q(c, 'button[aria-label="Stream: A"]')!.getAttribute("aria-expanded")).toBe("false");
});

it("tabs say which one is open", () => {
  const c = show(<TextTabs tabs={[{ value: "a", label: "A" }, { value: "b", label: "B" }]} value="b" onChange={noop} />);
  expect(qa(q(c, '[role="tablist"]')!, '[role="tab"]').map((el) => el.getAttribute("aria-selected"))).toEqual(["false", "true"]);
});

it("a card that opens a page is a link, and Enter on the card itself opens it once", () => {
  const open = jest.fn();
  const c = show(<PressLift onPress={open}><button>Remind me</button></PressLift>);
  const enter = (el: Element) => act(() => { for (const type of ["keydown", "keyup"]) el.dispatchEvent(new KeyboardEvent(type, { key: "Enter", bubbles: true })); });
  enter(q(c, "button")!);
  expect(open).not.toHaveBeenCalled();
  enter(q(c, '[role="link"]')!);
  expect(open).toHaveBeenCalledTimes(1);
});

it("the clear control in a search field has a name", () => {
  expect(q(show(<SearchBar value="law" onChangeText={noop} />), 'button[aria-label="Clear search"]')).toBeTruthy();
});

it.each([
  ["row", <ListRow key="r" title="Law" onPress={noop} right={<button>Save</button>} />],
  ["card", <PressableCard key="c" onPress={noop} aside={<button>Save</button>}><>Law</></PressableCard>],
])("a %s keeps its second action beside its button, not inside it", (_name, ui) => {
  const c = show(ui);
  expect(qa(c, "button")).toHaveLength(2);
  expect(qa(c, "button button")).toHaveLength(0);
});

describe.each([
  ["a result in Explore", (open: () => void) => <ListRow title="Law" onPress={open} right={<button>Save</button>} />],
  ["a result in the search window", (open: () => void) => <SearchResultRow result={{ id: "p1", type: "programme", title: "Law" }} onPress={open} showSave />],
])("%s", (_name, row) => {
  it("opens from the arrow at its end; only Save stands beside it", () => {
    const open = jest.fn();
    const c = show(row(open));
    const save = qa(c, "button")[1];
    expect(save.textContent).toBe("Save");
    click(q(c, '[data-icon="chevron-right"]')!);
    expect(open).toHaveBeenCalledTimes(1);
    click(save);
    expect(open).toHaveBeenCalledTimes(1);
  });
});

it("a result without Save is pressable up to its edge", () => {
  const c = show(<SearchResultRow result={{ id: "p1", type: "programme", title: "Law" }} onPress={noop} />);
  const body = q(c, "button")!;
  expect(parseFloat(getComputedStyle(body).paddingRight)).toBeGreaterThan(0);
  expect(parseFloat(getComputedStyle(body.parentElement!).paddingRight) || 0).toBe(0);
});

it.each([false, true])("a row that can be ticked (now %s) answers to Space and Enter, once each", (selected) => {
  const press = jest.fn();
  const c = show(<ListRow title="Law" selected={selected} onPress={press} />);
  const el = q(c, '[role="checkbox"]')!;
  expect(el.getAttribute("aria-checked")).toBe(String(selected));
  for (const [i, name] of [" ", "Enter"].entries()) {
    key(el, name);
    act(() => { el.dispatchEvent(new KeyboardEvent("keyup", { key: name, bubbles: true })); });
    expect(press).toHaveBeenCalledTimes(i + 1);
  }
});

it("a row that opens a page is a plain button, which leaves its keys to the browser", () => {
  const press = jest.fn();
  const c = show(<ListRow title="Law" onPress={press} />);
  key(q(c, "button")!, " ");
  expect(press).not.toHaveBeenCalled(); // the browser turns Space into a click, so pressing here too would open it twice
  click(q(c, "button")!);
  expect(press).toHaveBeenCalledTimes(1);
});

it("a row that cannot be ticked now ignores Space", () => {
  const press = jest.fn();
  const c = show(<ListRow title="Law" selected={false} locked onPress={press} />);
  key(q(c, '[role="checkbox"]')!, " ");
  expect(press).not.toHaveBeenCalled();
});
