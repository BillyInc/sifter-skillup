/**
 * @jest-environment jsdom
 */
import { focusContentHeading, watchContentFocus } from "./routeFocus";

function page(inner: string) {
  document.body.innerHTML = `<a class="skip-link" href="#main-content">Skip to content</a><div id="main-content" tabindex="-1">${inner}</div>`;
}
const tick = () => new Promise((r) => setTimeout(r, 0));

describe("routeFocus", () => {
  afterEach(() => { document.body.innerHTML = ""; });

  it("focuses the first heading, not the skip link, and falls back to the region", () => {
    page('<p>intro</p><h1>Set up</h1><button>Go</button>');
    expect(focusContentHeading()?.textContent).toBe("Set up");
    expect(document.activeElement?.textContent).toBe("Set up");
    page("<p>no heading</p>");
    focusContentHeading();
    expect((document.activeElement as HTMLElement).id).toBe("main-content");
  });

  it("moves focus to the new step heading when the focused control is unmounted", async () => {
    page('<h1>Choose</h1><button id="continue">Continue</button>');
    const stop = watchContentFocus();
    const btn = document.getElementById("continue")!;
    btn.focus();
    const main = document.getElementById("main-content")!;
    main.innerHTML = '<h1>Next step</h1><input id="f" />';
    await tick();
    expect(document.activeElement?.textContent).toBe("Next step");
    expect(document.activeElement).not.toBe(document.querySelector(".skip-link"));
    stop();
  });

  it("does not steal focus when focus is still on a live control", async () => {
    page('<h1>Form</h1><input id="f" />');
    const stop = watchContentFocus();
    document.getElementById("f")!.focus();
    document.getElementById("main-content")!.insertAdjacentHTML("beforeend", "<p>status</p>");
    await tick();
    expect((document.activeElement as HTMLElement).id).toBe("f");
    stop();
  });

  it("ignores focus that was outside the main region (e.g. the sidebar)", async () => {
    document.body.innerHTML = '<nav><button id="n">Nav</button></nav><div id="main-content" tabindex="-1"><h1>H</h1></div>';
    const stop = watchContentFocus();
    document.getElementById("n")!.focus();
    document.getElementById("main-content")!.innerHTML = "<h1>Other</h1>";
    await tick();
    expect((document.activeElement as HTMLElement).id).toBe("n");
    stop();
  });

  it("stops watching after cleanup", async () => {
    page('<button id="b">B</button>');
    const stop = watchContentFocus();
    document.getElementById("b")!.focus();
    stop();
    document.getElementById("main-content")!.innerHTML = "<h1>X</h1>";
    await tick();
    expect(document.activeElement).toBe(document.body);
  });

  it("does not steal focus the user already moved elsewhere in the same update", async () => {
    page('<h1>A</h1><button id="x">X</button>');
    const stop = watchContentFocus();
    document.getElementById("x")!.focus();
    const main = document.getElementById("main-content")!;
    main.innerHTML = '<h1>B</h1><input id="y" />';
    document.getElementById("y")!.focus();
    await tick();
    expect((document.activeElement as HTMLElement).id).toBe("y");
    stop();
  });

  it("does not move focus when the user blurred a control that still exists", async () => {
    page('<h1>A</h1><button id="x">X</button>');
    const stop = watchContentFocus();
    const x = document.getElementById("x")!;
    x.focus();
    x.blur();
    document.getElementById("main-content")!.insertAdjacentHTML("beforeend", "<p>more</p>");
    await tick();
    expect(document.activeElement).toBe(document.body);
    stop();
  });

  it("does not pull focus into main when a control outside it is removed", async () => {
    document.body.innerHTML = '<nav><button id="n">Nav</button></nav><div id="main-content" tabindex="-1"><h1>H</h1></div>';
    const stop = watchContentFocus();
    document.getElementById("n")!.focus();
    document.querySelector("nav")!.remove();
    await tick();
    expect(document.activeElement).toBe(document.body);
    stop();
  });
});
