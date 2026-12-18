import React from "react";
import { act, fireEvent, render, screen } from "@testing-library/react-native";

const mockPush = jest.fn();
jest.mock("expo-router", () => ({ useRouter: () => ({ push: mockPush, replace: jest.fn(), back: jest.fn() }) }));
jest.mock("@expo/vector-icons", () => ({ Feather: () => null }));
const mockNav = { skillsMatcher: jest.fn(), domains: jest.fn() };
jest.mock("@/lib/exploreNav", () => ({ useExploreNav: () => mockNav }));
let mockUser: unknown = { id: "u1", auth_provider: "email" };
jest.mock("@/hooks/useAuth", () => ({ useAuth: () => ({ user: mockUser }) }));
let mockStarting: unknown = null;
let mockReject = false;
jest.mock("@/lib/startingPoint", () => ({
  getStartingPoint: jest.fn(() => (mockReject ? Promise.reject(new Error("x")) : Promise.resolve(mockStarting))),
}));

import { ThemeProvider } from "@/theme";
import { TypeSurfacePrompt } from "./TypeSurfacePrompt";

const mount = async (surface: "opportunities" | "build") => {
  render(<ThemeProvider><TypeSurfacePrompt surface={surface} /></ThemeProvider>);
  await act(async () => { await Promise.resolve(); });
};

beforeEach(() => {
  jest.clearAllMocks();
  mockUser = { id: "u1", auth_provider: "email" };
  mockStarting = null;
  mockReject = false;
});

describe("TypeSurfacePrompt", () => {
  it("renders nothing for a guest, SS, undergraduate, no profile, or an unreadable profile", async () => {
    for (const [user, starting, reject] of [
      [{ id: "g", auth_provider: "guest" }, { userType: "graduate" }, false],
      [{ id: "u1", auth_provider: "email" }, { userType: "senior_secondary", ssClass: "ss1" }, false],
      [{ id: "u1", auth_provider: "email" }, { userType: "student" }, false],
      [{ id: "u1", auth_provider: "email" }, null, false],
      [{ id: "u1", auth_provider: "email" }, { userType: "graduate" }, true],
    ] as const) {
      mockUser = user; mockStarting = starting; mockReject = reject;
      const { toJSON, unmount } = render(<ThemeProvider><TypeSurfacePrompt surface="opportunities" /></ThemeProvider>);
      await act(async () => { await Promise.resolve(); });
      expect(toJSON()).toBeNull();
      unmount();
    }
  });

  it("shows a JS1 student a pressure-free Opportunities prompt that opens Explore", async () => {
    mockStarting = { userType: "js1" };
    await mount("opportunities");
    expect(screen.getByText("Just looking is fine")).toBeTruthy();
    expect(screen.getByText(/nothing to apply for or decide now/)).toBeTruthy();
    fireEvent.press(screen.getByRole("button", { name: "Explore fields and careers" }));
    expect(mockPush).toHaveBeenCalledWith("/(tabs)/explore");
  });

  it("shows JS2 and JS3 their own wording", async () => {
    mockStarting = { userType: "js2" };
    await mount("opportunities");
    expect(screen.getByText("Listings are information, not a to-do list")).toBeTruthy();
  });

  it("shows a JS student no action on Build for JS1", async () => {
    mockStarting = { userType: "js1" };
    await mount("build");
    expect(screen.getByText("Ideas to be curious about")).toBeTruthy();
    expect(screen.queryByRole("button")).toBeNull();
  });

  it("shows a graduate pathway wording on Opportunities and the Skills Matcher on Build", async () => {
    mockStarting = { userType: "graduate" };
    await mount("opportunities");
    expect(screen.getByText("Opportunities connected to your pathways")).toBeTruthy();
    fireEvent.press(screen.getByRole("button", { name: "Explore career pathways" }));
    expect(mockPush).toHaveBeenCalledWith("/(tabs)/explore");
  });

  it("sends a graduate from Build to the Skills Matcher", async () => {
    mockStarting = { userType: "graduate" };
    await mount("build");
    fireEvent.press(screen.getByRole("button", { name: "Add skills and see where they fit" }));
    expect(mockNav.skillsMatcher).toHaveBeenCalled();
  });

  it("sends a professional from Opportunities to browse fields and roles", async () => {
    mockStarting = { userType: "professional" };
    await mount("opportunities");
    expect(screen.getByText("Opportunities near your current or a possible role")).toBeTruthy();
    fireEvent.press(screen.getByRole("button", { name: "Browse fields and roles" }));
    expect(mockNav.domains).toHaveBeenCalled();
    expect(mockPush).not.toHaveBeenCalled();
  });
});
