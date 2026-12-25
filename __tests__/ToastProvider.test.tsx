/** The real ToastProvider (the other tests mock it). */
import React from "react";
import { Animated, StyleSheet, Text } from "react-native";
import { render, act, screen, fireEvent } from "@testing-library/react-native";
import { ToastProvider, showToast } from "../src/components/careerIntelligence/Toast";

jest.mock("@react-native-community/netinfo", () => ({
  __esModule: true,
  default: { addEventListener: jest.fn(() => () => undefined), fetch: jest.fn() },
}));

beforeEach(() => jest.useFakeTimers());
afterEach(() => { jest.useRealTimers(); });

const mount = () => render(<ToastProvider><Text>app</Text></ToastProvider>);
const flush = async (ms: number) => { await act(async () => { jest.advanceTimersByTime(ms); }); };

describe("ToastProvider", () => {
  it("keeps a polite live region mounted before any toast and renders the message in it", async () => {
    mount();
    const regionProps = () => (screen.toJSON() as any[]).map(n => n.props).filter(p => p?.accessibilityLiveRegion);
    // Present before any toast, so a later change is announced.
    expect(regionProps()).toHaveLength(1);
    expect(regionProps()[0].accessibilityLiveRegion).toBe("polite");
    expect(screen.queryByText("hello")).toBeNull();
    act(() => showToast("hello", "info", 1000));
    expect(screen.getByText("hello")).toBeTruthy();
    expect(regionProps()).toHaveLength(1);
    // No contradictory assertive role on top of the polite region.
    expect(JSON.stringify(screen.toJSON())).not.toContain('"alert"');
  });

  it.each(["info", "error", "warning", "celebration"] as const)("shows a %s message on a solid background, over whatever is behind it", (variant) => {
    mount();
    act(() => showToast("hello", variant, 1000));
    const { backgroundColor } = StyleSheet.flatten(screen.getByTestId("toast-base").props.style);
    expect(backgroundColor).toMatch(/^#[0-9a-f]{6}$/i);
  });

  it("gives the dismiss button a label and a 44pt target, and dismisses", async () => {
    mount();
    act(() => showToast("hello", "info", 5000));
    const btn = screen.getByLabelText("Dismiss notification");
    const flat = Object.assign({}, ...[].concat(btn.props.style ?? []).flat());
    expect(flat.minWidth).toBeGreaterThanOrEqual(44);
    expect(flat.minHeight).toBeGreaterThanOrEqual(44);
    fireEvent.press(btn);
    await flush(500);
    expect(screen.queryByText("hello")).toBeNull();
  });

  it("queues a second toast instead of overwriting the first", async () => {
    mount();
    act(() => { showToast("first", "info", 1000); showToast("second", "warning", 1000); });
    expect(screen.getByText("first")).toBeTruthy();
    expect(screen.queryByText("second")).toBeNull();
    await flush(1000 + 300);
    expect(screen.getByText("second")).toBeTruthy();
    expect(screen.queryByText("first")).toBeNull();
    await flush(1000 + 300);
    expect(screen.queryByText("second")).toBeNull();
  });

  it("a waiting confirmation gives way to a newer one while a failure is being read", async () => {
    mount();
    act(() => {
      showToast("Bola was not saved", "error", 1000, "bola");
      showToast("Ada saved", "info", 1000, "ada");
      showToast("Chidi saved", "info", 1000, "chidi");
    });
    expect(screen.getByText("Bola was not saved")).toBeTruthy();
    await flush(1000 + 300);
    expect(screen.queryByText("Ada saved")).toBeNull();
    expect(screen.getByText("Chidi saved")).toBeTruthy();
    await flush(1000 + 300);
    expect(screen.queryByText("Chidi saved")).toBeNull();
  });

  it("the same toast shown twice stays as one", async () => {
    mount();
    act(() => { showToast("same", "info", 1000); });
    await flush(800);
    act(() => { showToast("same", "info", 1000); });
    await flush(800);
    expect(screen.getByText("same")).toBeTruthy();
    await flush(600);
    expect(screen.queryByText("same")).toBeNull();
  });

  it("a toast shown during the fade-out is not unmounted by it", async () => {
    mount();
    act(() => showToast("one", "info", 1000));
    await flush(1000); // timer fired: fade-out under way
    act(() => showToast("two", "info", 3000));
    await flush(250); // fade-out of "one" completes
    expect(screen.getByText("two")).toBeTruthy();
    await flush(1000);
    expect(screen.getByText("two")).toBeTruthy();
  });

  it("recovers when a fade-out is interrupted, so later toasts still show", async () => {
    mount();
    act(() => showToast("one", "info", 5000));
    expect(screen.getByText("one")).toBeTruthy();
    const spy = jest.spyOn(Animated, "parallel").mockImplementationOnce((() => ({
      start: (cb?: (r: { finished: boolean }) => void) => cb?.({ finished: false }),
      stop: () => undefined,
      reset: () => undefined,
    })) as any);
    fireEvent.press(screen.getByLabelText("Dismiss notification"));
    spy.mockRestore();
    expect(screen.queryByText("one")).toBeNull();
    act(() => showToast("two", "info", 1000));
    expect(screen.getByText("two")).toBeTruthy();
  });

  it("an unmounted provider does not clear a newer provider's registration", async () => {
    const a = mount();
    const b = render(<ToastProvider><Text>b</Text></ToastProvider>);
    a.unmount();
    act(() => showToast("still works", "info", 1000));
    expect(screen.getByText("still works")).toBeTruthy();
    b.unmount();
  });
});
