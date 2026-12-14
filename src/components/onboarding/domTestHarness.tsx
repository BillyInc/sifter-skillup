/**
 * Test-only helpers for the `*.dom.test.tsx` suites. Those suites run under
 * jsdom with `react-native` aliased to `react-native-web`, so assertions are on
 * the real DOM attributes a browser (and its accessibility tree) sees, which the
 * native test renderer cannot show.
 */
import React, { act } from "react";
import { createRoot, type Root } from "react-dom/client";

export type Mounted = { container: HTMLElement; root: Root; unmount: () => void; rerender: (ui: React.ReactElement) => void };

export function mount(ui: React.ReactElement): Mounted {
  const container = document.createElement("div");
  document.body.appendChild(container);
  const root = createRoot(container);
  act(() => root.render(ui));
  return {
    container,
    root,
    rerender: (next) => act(() => root.render(next)),
    unmount: () => {
      act(() => root.unmount());
      container.remove();
    },
  };
}

export const q = (c: ParentNode, sel: string) => c.querySelector<HTMLElement>(sel);
export const qa = (c: ParentNode, sel: string) => Array.from(c.querySelectorAll<HTMLElement>(sel));

export function key(el: Element, k: string, init: KeyboardEventInit = {}) {
  const event = new KeyboardEvent("keydown", { key: k, bubbles: true, cancelable: true, ...init });
  act(() => {
    el.dispatchEvent(event);
  });
  return event;
}

export function type(input: HTMLInputElement, value: string) {
  const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!;
  act(() => {
    setter.call(input, value);
    input.dispatchEvent(new Event("input", { bubbles: true }));
  });
}

export function click(el: Element) {
  act(() => {
    el.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true }));
  });
}

/**
 * Lets real timers and promises run for `ms`. React defers renders queued inside
 * an async `act` until it exits, so the wait is cut into short acts; otherwise
 * a chain such as timer -> setState -> effect -> timer would never advance.
 */
export async function flush(ms = 0) {
  const step = 25;
  for (let waited = 0; waited <= ms; waited += step) {
    await act(async () => {
      await new Promise((r) => setTimeout(r, step));
    });
  }
}
