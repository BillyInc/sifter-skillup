/**
 * @jest-environment jsdom
 */
import { releaseRouteFocus, focusContentHeading, focusContentWhenReady, watchContentFocus, isModalOpen } from "./routeFocus";

// jsdom has no layout: treat an element as rendered unless it or an ancestor is display:none / hidden.
beforeAll(() => {
  (HTMLElement.prototype as unknown as { getClientRects: () => unknown[] }).getClientRects = function (this: HTMLElement) {
    for (let n: HTMLElement | null = this; n; n = n.parentElement) {
      if (n.style.display === "none" || n.hasAttribute("hidden")) return [];
    }
    return [{}];
  };
});

function page(inner: string) {
  document.body.innerHTML = `<a class="skip-link" href="#main-content">Skip to content</a><div id="main-content" tabindex="-1">${inner}</div>`;
}
const tick = () => new Promise((r) => setTimeout(r, 0));
const frames = async (n = 3) => { for (let i = 0; i < n; i++) await new Promise((r) => requestAnimationFrame(() => r(null))); };
const text = () => document.activeElement?.textContent;
const active = () => document.activeElement as HTMLElement;

describe("focusContentHeading", () => {
  afterEach(() => { document.body.innerHTML = ""; });

  it("focuses the first heading, not the skip link, and falls back to the region", () => {
    page("<p>intro</p><h1>Set up</h1><button>Go</button>");
    expect(focusContentHeading()).toBe("heading");
    expect(text()).toBe("Set up");
    page("<p>no heading</p>");
    expect(focusContentHeading()).toBe("region");
    expect(active().id).toBe("main-content");
  });

  it("skips headings hidden by a suspended page", () => {
    page('<div style="display:none"><h1>Old page</h1></div><h1>New page</h1>');
    expect(focusContentHeading()).toBe("heading");
    expect(text()).toBe("New page");
  });

  it("reports nothing when no rendered target can take focus", () => {
    page('<h1>Old</h1>');
    document.getElementById("main-content")!.style.display = "none";
    expect(focusContentHeading()).toBeNull();
  });

  it("reports nothing when the element refuses focus", () => {
    page("<h1>Page</h1>");
    const spy = jest.spyOn(HTMLElement.prototype, "focus").mockImplementation(() => undefined);
    expect(focusContentHeading()).toBeNull();
    expect(document.querySelectorAll("[data-route-focus]").length).toBe(0);
    spy.mockRestore();
  });

  it.each([
    ['<div role="dialog"><button id="safe">Continue onboarding</button></div>'],
    ['<div role="alertdialog"><button id="safe">Continue onboarding</button></div>'],
    ['<div aria-modal="true"><button id="safe">Continue onboarding</button></div>'],
  ])("does nothing while a dialog is open", (dialog) => {
    page("<h1>Page</h1>");
    document.body.insertAdjacentHTML("beforeend", dialog);
    document.getElementById("safe")!.focus();
    expect(isModalOpen()).toBe(true);
    expect(focusContentHeading()).toBeNull();
    expect(active().id).toBe("safe");
  });

  it("marks only the programmatic target and clears the mark on blur", () => {
    page("<h1>Page</h1><button id='b'>B</button>");
    focusContentHeading();
    const h = document.querySelector("h1")!;
    expect(h.hasAttribute("data-route-focus")).toBe(true);
    document.getElementById("b")!.focus();
    expect(h.hasAttribute("data-route-focus")).toBe(false);
    expect(document.querySelectorAll("[data-route-focus]").length).toBe(0);
  });
});

describe("focusContentWhenReady", () => {
  afterEach(() => { document.body.innerHTML = ""; });

  it("moves to the real heading once a lazy route finishes loading", async () => {
    page('<div style="display:none"><h1>Old page</h1></div><p>Loading Sifter LevelUp…</p>');
    const cancel = focusContentWhenReady();
    expect(active().id).toBe("main-content");
    document.getElementById("main-content")!.innerHTML = "<h1>Opportunities</h1><button>Go</button>";
    await frames();
    expect(text()).toBe("Opportunities");
    cancel();
  });

  it("stops retrying once the user moves focus elsewhere", async () => {
    page("<p>Loading…</p><button id='mine'>Mine</button>");
    const cancel = focusContentWhenReady();
    document.getElementById("mine")!.focus();
    document.getElementById("main-content")!.insertAdjacentHTML("beforeend", "<h1>Late</h1>");
    await frames();
    expect(active().id).toBe("mine");
    cancel();
  });

  it("stops retrying when a dialog opens", async () => {
    page("<p>Loading…</p>");
    const cancel = focusContentWhenReady();
    document.body.insertAdjacentHTML("beforeend", '<div role="dialog"><button id="safe">Continue onboarding</button></div>');
    document.getElementById("safe")!.focus();
    document.getElementById("main-content")!.insertAdjacentHTML("beforeend", "<h1>Late</h1>");
    await frames();
    expect(active().id).toBe("safe");
    cancel();
  });

  it("stops retrying after cancel and after the timeout", async () => {
    page("<p>Loading…</p>");
    focusContentWhenReady()();
    document.getElementById("main-content")!.insertAdjacentHTML("beforeend", "<h1>Late</h1>");
    await frames();
    expect(active().id).toBe("main-content");
    page("<p>Loading…</p>");
    focusContentWhenReady(document, 5);
    await new Promise((r) => setTimeout(r, 30));
    document.getElementById("main-content")!.insertAdjacentHTML("beforeend", "<h1>Late</h1>");
    await frames();
    expect(active().id).toBe("main-content");
  });
});

describe("watchContentFocus", () => {
  afterEach(() => { document.body.innerHTML = ""; });

  it("moves focus to the new step heading when the focused control is unmounted", async () => {
    page('<h1>Choose</h1><button id="continue">Continue</button>');
    const stop = watchContentFocus();
    document.getElementById("continue")!.focus();
    document.getElementById("main-content")!.innerHTML = '<h1>Next step</h1><input id="f" />';
    await tick();
    expect(text()).toBe("Next step");
    expect(document.activeElement).not.toBe(document.querySelector(".skip-link"));
    stop();
  });

  it("does not steal focus from an open dialog when the focused control is unmounted", async () => {
    page('<h1>Choose</h1><button id="continue">Continue</button>');
    const stop = watchContentFocus();
    document.getElementById("continue")!.focus();
    document.body.insertAdjacentHTML("beforeend", '<div role="dialog"><button id="safe">Continue onboarding</button></div>');
    document.getElementById("main-content")!.innerHTML = "<h1>Next</h1>";
    document.getElementById("safe")!.focus();
    await tick();
    expect(active().id).toBe("safe");
    stop();
  });

  it("does not steal focus when focus is still on a live control", async () => {
    page('<h1>Form</h1><input id="f" />');
    const stop = watchContentFocus();
    document.getElementById("f")!.focus();
    document.getElementById("main-content")!.insertAdjacentHTML("beforeend", "<p>status</p>");
    await tick();
    expect(active().id).toBe("f");
    stop();
  });

  it("does not move focus when the user blurred a control that is later removed", async () => {
    page('<h1>A</h1><button id="x">X</button>');
    const stop = watchContentFocus();
    document.getElementById("x")!.focus();
    document.getElementById("x")!.blur();
    await tick();
    document.getElementById("main-content")!.innerHTML = "<h1>B</h1>";
    await tick();
    expect(document.activeElement).toBe(document.body);
    stop();
  });

  it("ignores focus that was outside the main region", async () => {
    document.body.innerHTML = '<nav><button id="n">Nav</button></nav><div id="main-content" tabindex="-1"><h1>H</h1></div>';
    const stop = watchContentFocus();
    document.getElementById("n")!.focus();
    document.querySelector("nav")!.remove();
    await tick();
    expect(document.activeElement).toBe(document.body);
    stop();
  });

  it("removes its listeners and cancels a pending settle on cleanup", async () => {
    page('<button id="b">B</button>');
    const removed: string[] = [];
    const orig = document.removeEventListener.bind(document);
    const spy = jest.spyOn(document, "removeEventListener").mockImplementation((t: string, ...rest: [EventListenerOrEventListenerObject, ...unknown[]]) => { removed.push(t); return orig(t, ...(rest as [EventListenerOrEventListenerObject])); });
    const stop = watchContentFocus();
    document.getElementById("b")!.focus();
    document.getElementById("main-content")!.innerHTML = "<p>Loading…</p>";
    await tick();
    expect(active().id).toBe("main-content");
    stop();
    expect(removed).toEqual(expect.arrayContaining(["focusin", "focusout"]));
    document.getElementById("main-content")!.insertAdjacentHTML("beforeend", "<h1>Late</h1>");
    await frames();
    expect(active().id).toBe("main-content");
    spy.mockRestore();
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
});

describe("releaseRouteFocus", () => {
  afterEach(() => { document.body.innerHTML = ""; });
  it("blurs only the element it focused", () => {
    page("<h1>Page</h1><button id='b'>B</button>");
    focusContentHeading();
    releaseRouteFocus();
    expect(document.activeElement).toBe(document.body);
    document.getElementById("b")!.focus();
    releaseRouteFocus();
    expect(active().id).toBe("b");
  });
});
