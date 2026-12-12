import React from "react";
import { Text } from "react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { render, act } from "@testing-library/react-native";
import { SIGN_IN_NOTICE_TEXT, clearSignInNotice, peekSignInNotice, setSignInNotice, useSignInNotice } from "../src/lib/signInNotice";

function Probe() { const text = useSignInNotice(); return <Text testID="n">{text ?? "none"}</Text>; }

beforeEach(() => clearSignInNotice());

describe("sign-in notice", () => {
  it("uses the agreed neutral wording", () => {
    expect(SIGN_IN_NOTICE_TEXT["session-ended"]).toBe("Your session ended. Sign in again to continue.");
    expect(SIGN_IN_NOTICE_TEXT["maybe-deleted"]).toBe("If you deleted your account, thank you for being with us. If you didn't, sign in again or contact support.");
  });
  it("shows once and is cleared on read, so a second visit shows nothing", () => {
    setSignInNotice("session-ended");
    const first = render(<React.StrictMode><Probe /></React.StrictMode>);
    expect(first.getByTestId("n").props.children).toBe(SIGN_IN_NOTICE_TEXT["session-ended"]);
    expect(peekSignInNotice()).toBeNull();
    first.unmount();
    const second = render(<Probe />);
    expect(second.getByTestId("n").props.children).toBe("none");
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
