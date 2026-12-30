import React from "react";
import { Text } from "react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { render, act } from "@testing-library/react-native";
import { SIGN_IN_NOTICE_SHOWN_MS, SIGN_IN_NOTICE_TEXT, SIGN_IN_NOTICE_TTL_MS, clearSignInNotice, peekSignInNotice, setSignInNotice, useSignInNotice } from "../src/lib/signInNotice";

function Probe({ showing }: { showing?: boolean }) { const text = useSignInNotice(showing); return <Text testID="n">{text ?? "none"}</Text>; }

beforeEach(() => clearSignInNotice());

describe("sign-in notice", () => {
  it("uses the agreed neutral wording", () => {
    expect(SIGN_IN_NOTICE_TEXT["session-ended"]).toBe("Your session ended. Sign in again to continue.");
    expect(SIGN_IN_NOTICE_TEXT["maybe-deleted"]).toBe("If you deleted your account, thank you for being with us. If you didn't, sign in again or contact support.");
  });
  it("shows once and is cleared once the page has stayed up, so a second visit shows nothing", () => {
    jest.useFakeTimers();
    setSignInNotice("session-ended");
    const first = render(<React.StrictMode><Probe /></React.StrictMode>);
    expect(first.getByTestId("n").props.children).toBe(SIGN_IN_NOTICE_TEXT["session-ended"]);
    act(() => { jest.advanceTimersByTime(SIGN_IN_NOTICE_SHOWN_MS); });
    expect(first.getByTestId("n").props.children).toBe(SIGN_IN_NOTICE_TEXT["session-ended"]);
    expect(peekSignInNotice()).toBeNull();
    first.unmount();
    const second = render(<Probe />);
    expect(second.getByTestId("n").props.children).toBe("none");
    jest.useRealTimers();
  });
  it("is not used up by a sign-in page the router takes down at once", () => {
    setSignInNotice("session-ended-removed");
    render(<Probe />).unmount();
    expect(render(<Probe />).getByTestId("n").props.children).toBe(SIGN_IN_NOTICE_TEXT["session-ended-removed"]);
  });
  it("waits for a page that does not show it yet", () => {
    jest.useFakeTimers();
    setSignInNotice("session-ended");
    const page = render(<Probe showing={false} />);
    act(() => { jest.advanceTimersByTime(SIGN_IN_NOTICE_SHOWN_MS); });
    expect(page.getByTestId("n").props.children).toBe("none");
    page.rerender(<Probe showing />);
    expect(page.getByTestId("n").props.children).toBe(SIGN_IN_NOTICE_TEXT["session-ended"]);
    jest.useRealTimers();
  });
  it("leaves a newer notice alone when an older one has been shown", () => {
    jest.useFakeTimers();
    setSignInNotice("session-ended");
    render(<Probe />);
    setSignInNotice("maybe-deleted");
    act(() => { jest.advanceTimersByTime(SIGN_IN_NOTICE_SHOWN_MS); });
    expect(peekSignInNotice()).toBe("maybe-deleted");
    jest.useRealTimers();
  });
  it("shows nothing when no notice is set", () => {
    expect(render(<Probe />).getByTestId("n").props.children).toBe("none");
  });
  it("is memory only: nothing is written to storage", async () => {
    await AsyncStorage.clear();
    setSignInNotice("maybe-deleted");
    await act(async () => { await Promise.resolve(); });
    expect(await AsyncStorage.getAllKeys()).toEqual([]);
  });
});

describe("sign-in notice expiry", () => {
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => jest.useRealTimers());

  it("expires after ten minutes", () => {
    expect(SIGN_IN_NOTICE_TTL_MS).toBe(10 * 60 * 1000);
  });
  it("is still shown just before the TTL", () => {
    setSignInNotice("maybe-deleted");
    jest.advanceTimersByTime(SIGN_IN_NOTICE_TTL_MS - 1);
    const view = render(<Probe />);
    expect(view.getByTestId("n").props.children).toBe(SIGN_IN_NOTICE_TEXT["maybe-deleted"]);
  });
  it("is never shown once the TTL has passed, and is dropped", () => {
    setSignInNotice("maybe-deleted");
    jest.advanceTimersByTime(SIGN_IN_NOTICE_TTL_MS);
    expect(peekSignInNotice()).toBeNull();
    const view = render(<Probe />);
    expect(view.getByTestId("n").props.children).toBe("none");
  });
  it("a notice set again restarts the clock", () => {
    setSignInNotice("session-ended");
    jest.advanceTimersByTime(SIGN_IN_NOTICE_TTL_MS - 1000);
    setSignInNotice("maybe-deleted");
    jest.advanceTimersByTime(SIGN_IN_NOTICE_TTL_MS - 1000);
    expect(peekSignInNotice()).toBe("maybe-deleted");
  });
  it("is dropped when the wall clock jumps backwards", () => {
    setSignInNotice("maybe-deleted");
    jest.setSystemTime(Date.now() - 60 * 60 * 1000);
    expect(peekSignInNotice()).toBeNull();
    expect(render(<Probe />).getByTestId("n").props.children).toBe("none");
  });
});
