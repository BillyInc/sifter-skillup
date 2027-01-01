/**
 * @jest-environment jsdom
 *
 * Signing in, signing up and resetting a password with only a keyboard, on the
 * real web elements: Tab goes from one field to the next, and Enter does what
 * the form's main button does.
 */
import React, { act } from "react";

jest.mock("react-native", () => jest.requireActual("react-native-web"));
jest.mock("expo-linear-gradient", () => ({ LinearGradient: () => null }));
jest.mock("expo-router", () => ({
  useRouter: () => ({ replace: jest.fn(), push: jest.fn(), setParams: jest.fn() }),
  useLocalSearchParams: () => ({}),
  useFocusEffect: () => undefined,
}));
jest.mock("@expo/vector-icons", () => ({ Feather: () => null }));
jest.mock("@/components/brand/LevelUpLogo", () => ({ LevelUpLogo: () => null }));
jest.mock("./TermsScreen", () => ({ __esModule: true, default: () => null }));
jest.mock("./PrivacyScreen", () => ({ __esModule: true, default: () => null }));
jest.mock("@/lib/provisioningData", () => ({ studentAccountApi: {} }));

const mockSignIn = jest.fn();
const mockSignUp = jest.fn();
jest.mock("@/hooks/useAuth", () => ({
  useAuth: () => ({ user: null, signInEmail: mockSignIn, signUpEmail: mockSignUp, signInGuest: jest.fn() }),
}));
const mockResetCode = jest.fn();
const mockResetConfirm = jest.fn();
const mockSignUpCode = jest.fn();
jest.mock("@/lib/api", () => ({
  API: {
    requestPasswordResetCode: (...a: unknown[]) => mockResetCode(...a),
    confirmPasswordReset: (...a: unknown[]) => mockResetConfirm(...a),
    requestEmailVerificationCode: (...a: unknown[]) => mockSignUpCode(...a),
  },
}));

import { click, flush, key, mount, type as typeInto } from "../components/onboarding/domTestHarness";
import { ThemeProvider } from "../theme";
import AuthScreen from "./AuthScreen";
import ForgotPasswordScreen from "./ForgotPasswordScreen";
import SignUpScreen from "./SignUpScreen";

const PASSWORD = "not-a-real-one";
const show = (screen: React.ReactElement) => mount(<ThemeProvider>{screen}</ThemeProvider>);
const field = (name: string) => document.querySelector<HTMLInputElement>(`input[aria-label="${name}"], input[placeholder="${name}"]`)!;
const type = (name: string, value: string) => typeInto(field(name), value);
const enter = async (name: string) => {
  act(() => field(name).focus());
  await act(async () => { key(field(name), "Enter"); });
};
/** What Tab stops at, in page order. */
const tabStops = () => [...document.querySelectorAll<HTMLElement>("input, button, [tabindex]")]
  .filter((el) => el.tabIndex >= 0)
  .map((el) => el.getAttribute("aria-label") || el.getAttribute("placeholder") || el.textContent);
const openSection = (label: string) => click([...document.querySelectorAll<HTMLElement>('[role="button"], button')].find((el) => el.textContent?.startsWith(label))!);
const never = () => new Promise(() => undefined);

beforeEach(() => {
  document.body.innerHTML = "";
  for (const m of [mockSignIn, mockSignUp, mockResetCode, mockResetConfirm, mockSignUpCode]) m.mockReset().mockResolvedValue({});
});

describe("sign in", () => {
  it("goes from the email to the password, and keeps Clear for the mouse and touch", () => {
    show(<AuthScreen />);
    type("Email address", "a@example.test");
    type("Password", PASSWORD);
    const stops = tabStops();
    const email = stops.indexOf("Email address");
    expect(stops.slice(email, email + 4)).toEqual(["Email address", "Password", "Show password", "Forgot password?"]);
    const clear = document.querySelector<HTMLElement>('[aria-label="Clear email address"]')!;
    click(clear);
    expect(field("Email address").value).toBe("");
  });

  it.each(["Email address", "Password", "School code (optional)", "Student claim code (optional)"])("signs in on Enter in %s", async (name) => {
    show(<AuthScreen />);
    openSection("My school gave me a code");
    type("Email address", "a@example.test");
    type("Password", PASSWORD);
    await enter(name);
    expect(mockSignIn.mock.calls).toEqual([["a@example.test", PASSWORD]]);
  });

  it("sends one request however often Enter is pressed", async () => {
    mockSignIn.mockImplementation(never);
    show(<AuthScreen />);
    type("Email address", "a@example.test");
    type("Password", PASSWORD);
    await enter("Password");
    await enter("Password");
    expect(mockSignIn).toHaveBeenCalledTimes(1);
  });

  it("says what is missing and leaves the cursor in the field", async () => {
    show(<AuthScreen />);
    type("Email address", "a@example.test");
    await enter("Email address");
    await flush(); // the field would lose focus on a timer
    expect(document.body.textContent).toContain("Enter your password.");
    expect(document.activeElement).toBe(field("Email address"));
    expect(mockSignIn).not.toHaveBeenCalled();
  });
});

describe("sign up", () => {
  const fill = () => {
    type("First name", "Ada");
    type("Last name", "Tester");
    type("DD/MM/YYYY", "01/01/2005");
    type("Email address", "a@example.test");
    type("Password", PASSWORD);
    type("Confirm password", PASSWORD);
  };

  it("does not stop at any Clear button", () => {
    show(<SignUpScreen />);
    fill();
    expect(document.querySelectorAll('[aria-label^="Clear "]')).toHaveLength(6);
    expect(tabStops().filter((name) => name?.startsWith("Clear"))).toEqual([]);
  });

  it("asks for one code however often Enter is pressed", async () => {
    show(<SignUpScreen />);
    fill();
    mockSignUpCode.mockImplementationOnce(never);
    await enter("Confirm password");
    await enter("DD/MM/YYYY");
    expect(mockSignUpCode.mock.calls).toEqual([["a@example.test"]]);
    expect(mockSignUp).not.toHaveBeenCalled();
  });

  it("keeps the optional fields closed until asked for", () => {
    show(<SignUpScreen />);
    expect(field("Middle name (optional)")).toBeNull();
    expect(field("Student claim code (optional)")).toBeNull();
    openSection("Add a middle name or nickname");
    openSection("My school gave me a code");
    expect(field("Middle name (optional)")).not.toBeNull();
    expect(field("Student claim code (optional)")).not.toBeNull();
  });

  it("puts the slashes in a typed date, and leaves a full date alone", () => {
    show(<SignUpScreen />);
    for (const typed of ["01", "01/0", "01/02", "01/02/2005"]) type("DD/MM/YYYY", typed);
    expect(field("DD/MM/YYYY").value).toBe("01/02/2005");
    type("DD/MM/YYYY", "");
    type("DD/MM/YYYY", "01022005");
    expect(field("DD/MM/YYYY").value).toBe("01/02/2005");
    type("DD/MM/YYYY", "");
    type("DD/MM/YYYY", "1/2/2005");
    expect(field("DD/MM/YYYY").value).toBe("1/2/2005");
  });

  it.each(["01/02/2005", "01022005", "1/2/2005"])("takes %s typed one key at a time", (typed) => {
    show(<SignUpScreen />);
    for (const key of typed) type("DD/MM/YYYY", field("DD/MM/YYYY").value + key);
    expect(field("DD/MM/YYYY").value).toBe(typed.startsWith("1") ? "1/2/2005" : "01/02/2005");
  });

  it.each([["log in", AuthScreen], ["sign up", SignUpScreen]] as const)("closes the school codes on %s without losing them", (_name, Screen) => {
    show(<Screen />);
    openSection("My school gave me a code");
    type("School code (optional)", "SCHOOL-1");
    openSection("My school gave me a code");
    expect(field("School code (optional)")).toBeNull();
    openSection("My school gave me a code");
    expect(field("School code (optional)").value).toBe("SCHOOL-1");
  });

  it("shows only the code once it is sent, and brings the details back with what was typed", async () => {
    show(<SignUpScreen />);
    fill();
    await enter("DD/MM/YYYY");
    expect(document.body.textContent).toContain("a@example.test");
    expect(field("First name")).toBeNull();
    openSection("Change my details");
    expect(field("First name").value).toBe("Ada");
    expect(field("Email verification code")).not.toBeNull();
  });

  it("moves to the code once it is sent, and Enter there creates the account", async () => {
    show(<SignUpScreen />);
    fill();
    await enter("DD/MM/YYYY");
    expect(document.activeElement).toBe(field("Email verification code"));
    type("Email verification code", "123456");
    await enter("Email verification code");
    expect(mockSignUp).toHaveBeenCalledTimes(1);
    expect(mockSignUp.mock.calls[0].slice(0, 2)).toEqual(["a@example.test", PASSWORD]);
  });
});

describe("password reset", () => {
  it("asks for the code, moves to it, then sets the password, without sending twice", async () => {
    show(<ForgotPasswordScreen />);
    type("Email address", "a@example.test");
    await enter("Email address");
    expect(mockResetCode.mock.calls).toEqual([["a@example.test"]]);
    expect(document.activeElement).toBe(field("Reset code"));
    type("Reset code", "123456");
    type("New password", PASSWORD);
    type("Confirm new password", PASSWORD);
    mockResetConfirm.mockImplementation(never);
    await enter("Confirm new password");
    await enter("Confirm new password");
    expect(mockResetConfirm.mock.calls).toEqual([["a@example.test", "123456", PASSWORD]]);
  });

  it("asks for one code however often Enter is pressed", async () => {
    mockResetCode.mockImplementation(never);
    show(<ForgotPasswordScreen />);
    type("Email address", "a@example.test");
    await enter("Email address");
    await enter("Email address");
    expect(mockResetCode).toHaveBeenCalledTimes(1);
  });
});
