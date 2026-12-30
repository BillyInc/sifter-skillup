/**
 * @jest-environment jsdom
 */
import { releaseRouteFocus, focusAfterNavigation, findMain, isTyping, focusContentHeading, focusContentWhenReady, watchContentFocus, isModalOpen } from "./routeFocus";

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

describe("pages left mounted behind the current one", () => {
  afterEach(() => { document.body.innerHTML = ""; });

  it.each(["inert", 'aria-hidden="true"'])("skips the heading of a tab marked %s", (attr) => {
    page(`<div ${attr}><h1>Old tab</h1></div><div><h1>New tab</h1></div>`);
    expect(focusContentHeading()).toBe("heading");
    expect(text()).toBe("New tab");
  });

  it("uses the region that is showing when several are mounted", () => {
    document.body.innerHTML = '<div style="display:none"><div id="main-content" tabindex="-1"><h1>Old</h1></div></div><div id="main-content" tabindex="-1"><h1>New</h1></div>';
    expect(findMain()?.textContent).toBe("New");
    expect(focusContentHeading()).toBe("heading");
    expect(text()).toBe("New");
  });

  it("focuses a tab that becomes current just after the navigation", async () => {
    page('<div id="old"><p>Old</p></div><div id="new" inert><h1>New tab</h1></div>');
    const cancel = focusContentWhenReady();
    document.getElementById("old")!.setAttribute("inert", "");
    document.getElementById("new")!.removeAttribute("inert");
    await frames();
    expect(text()).toBe("New tab");
    cancel();
  });

  it("waits for a main region that a redirect mounts later", async () => {
    document.body.innerHTML = "<p>Checking your account</p>";
    const cancel = focusContentWhenReady();
    document.body.innerHTML = '<div id="main-content" tabindex="-1"><h1>Home</h1></div>';
    await frames();
    expect(active().tagName).toBe("H1");
    cancel();
  });
});

describe("focusAfterNavigation", () => {
  afterEach(() => { document.body.innerHTML = ""; });
  const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
  const openMenu = () => {
    page("<h1>New page</h1>");
    document.body.insertAdjacentHTML("afterbegin", '<button id="menu">Menu</button>');
    document.body.insertAdjacentHTML("beforeend", '<div role="dialog"><button id="item">Build</button></div>');
    document.getElementById("item")!.focus();
  };

  it("moves to the new heading", () => {
    page("<h1>New page</h1>");
    focusAfterNavigation();
    expect(text()).toBe("New page");
  });

  it.each(["<input id='f'>", "<textarea id='f'></textarea>"])("leaves a user who is typing in %s alone", (field) => {
    page(`<h1>New page</h1>${field}`);
    document.getElementById("f")!.focus();
    expect(isTyping()).toBe(true);
    focusAfterNavigation();
    expect(active().id).toBe("f");
  });

  it("does not count a checkbox, or a field on the page just left, as typing", () => {
    page("<h1>New page</h1><input id='c' type='checkbox'><div id='old'><input id='f'></div>");
    document.getElementById("c")!.focus();
    expect(isTyping()).toBe(false);
    document.getElementById("f")!.focus();
    document.getElementById("old")!.setAttribute("inert", "");
    expect(isTyping()).toBe(false);
  });

  it("waits for the menu it was chosen from to close and hand focus back", async () => {
    openMenu();
    focusAfterNavigation();
    await frames();
    expect(active().id).toBe("item");
    // Something changes inside the menu while it is still open (its close animation).
    document.querySelector("[role='dialog']")!.append("closing");
    await wait(120);
    expect(active().id).toBe("item");
    document.querySelector("[role='dialog']")!.remove();
    await wait(30);
    document.getElementById("menu")!.focus(); // the closing dialog returns focus to its opener
    await wait(150);
    expect(text()).toBe("New page");
  });

  it("never takes focus from a dialog that stays open, even after it closes much later", async () => {
    openMenu();
    focusAfterNavigation(document, 20);
    await wait(60);
    expect(active().id).toBe("item");
    document.getElementById("menu")!.focus();
    document.querySelector("[role='dialog']")!.remove();
    await wait(150);
    expect(active().id).toBe("menu");
  });

  it("cancel stops the wait", async () => {
    openMenu();
    const cancel = focusAfterNavigation();
    document.querySelector("[role='dialog']")!.remove();
    await tick();
    cancel();
    document.getElementById("menu")!.focus();
    await wait(150);
    expect(active().id).toBe("menu");
  });
});
