/** Someone without an account who opened a link: an Explore page can be seen as a guest, other pages cannot. */
import React from "react";
import { act, fireEvent, render, screen } from "@testing-library/react-native";
import { ThemeProvider } from "../src/theme";
import AuthScreen from "../src/screens/AuthScreen";

const mockSignInGuest = jest.fn(async () => undefined);
const mockReplace = jest.fn();
let mockLink: string | null = null;
let mockNotice: string | null = null;
jest.mock("expo-router", () => ({
  useRouter: () => ({ replace: mockReplace, push: jest.fn(), back: jest.fn() }),
  useLocalSearchParams: () => ({}),
  useFocusEffect: () => undefined,
}));
jest.mock("../src/hooks/useAuth", () => ({ useAuth: () => ({ user: null, signInEmail: jest.fn(), signInGuest: mockSignInGuest }) }));
jest.mock("../src/lib/sharedLink", () => ({ useSharedLink: () => mockLink }));
jest.mock("../src/lib/signInNotice", () => ({ useSignInNotice: () => mockNotice }));
jest.mock("../src/lib/provisioningData", () => ({ studentAccountApi: {} }));
jest.mock("expo-linear-gradient", () => ({ LinearGradient: ({ children }: { children: React.ReactNode }) => children }));

const open = (link: string | null, notice: string | null = null) => {
  mockLink = link;
  mockNotice = notice;
  render(<ThemeProvider><AuthScreen /></ThemeProvider>);
};
beforeEach(() => jest.clearAllMocks());

it.each(["/explore", "/explore/programme/p1", "/explore?q=law"])("offers a look without an account (%s)", async (link) => {
  open(link);
  expect(screen.getByText("You don't need an account to see this page.")).toBeTruthy();
  await act(async () => { fireEvent.press(screen.getByRole("button", { name: "Continue as Guest" })); });
  expect(mockSignInGuest).toHaveBeenCalledTimes(1);
  // The tabs then open the link itself (OpenSharedLink).
  expect(mockReplace).toHaveBeenCalledWith("/(tabs)/explore");
});

it.each([[null, null], ["/myworld", null], ["/explorer", null], ["/explore", "Your session ended. Log in again."]])("asks for the account otherwise (%s, %s)", (link, notice) => {
  open(link, notice);
  expect(screen.queryByRole("button", { name: "Continue as Guest" })).toBeNull();
});
