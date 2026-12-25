/**
 * @jest-environment jsdom
 */
jest.mock("react-native", () => jest.requireActual("react-native-web"));

import { bringIntoView, showAnswer } from "./bringIntoView";

const scroll = jest.fn();
/** A header of 69, then a page that scrolls, with an answer at `top`. */
function answerAt(top: number, scrolls = true) {
  document.body.innerHTML = '<div id="page" style="overflow-y:auto"><div><h2 tabindex="-1">Answer</h2></div></div>';
  const [page, answer] = [document.getElementById("page")!, document.querySelector("h2")!];
  Object.defineProperty(page, "scrollHeight", { value: scrolls ? 3000 : 700 });
  Object.defineProperty(page, "clientHeight", { value: 700 });
  page.getBoundingClientRect = () => ({ top: 69 }) as DOMRect;
  answer.getBoundingClientRect = () => ({ top }) as DOMRect;
  answer.getClientRects = () => [{}] as never;
  answer.scrollIntoView = scroll;
  return answer;
}
beforeEach(() => { scroll.mockClear(); });

it.each([
  ["behind the header", 42, true], ["just below the header", 69, false], ["in the upper half", 300, false],
  ["low on the screen", 500, true], ["above the screen", -40, true],
])("an answer %s: scrolls %s", (_name, top, moves) => {
  bringIntoView(answerAt(top));
  expect(scroll).toHaveBeenCalledTimes(moves ? 1 : 0);
});

it("moves also from the upper half when asked, for an answer still being carried away", () => {
  bringIntoView(answerAt(300), true);
  expect(scroll).toHaveBeenCalledTimes(1);
});

it("takes the top of the window when nothing around it scrolls", () => {
  bringIntoView(answerAt(42, false));
  expect(scroll).not.toHaveBeenCalled();
});

it("gives focus without a jump, and can start at a note above the answer", () => {
  const answer = answerAt(500);
  const note = document.createElement("p");
  note.scrollIntoView = jest.fn();
  const focus = jest.spyOn(answer, "focus");
  showAnswer(answer, note);
  expect(focus).toHaveBeenCalledWith({ preventScroll: true });
  expect(document.activeElement).toBe(answer);
  expect([note.scrollIntoView, scroll].map((fn) => (fn as jest.Mock).mock.calls.length)).toEqual([1, 0]);
  expect(() => { showAnswer(null); bringIntoView(null); }).not.toThrow();
});
