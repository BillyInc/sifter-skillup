import React from "react";
import { act, fireEvent, render, screen } from "@testing-library/react-native";
import { ThemeProvider } from "@/theme";

jest.mock("expo-router", () => ({ useRouter: () => ({ replace: jest.fn() }) }));
jest.mock("expo-linear-gradient", () => ({ LinearGradient: () => null }));
jest.mock("./LevelUpLogo", () => ({ LevelUpLogo: () => null }));

import { IntroCarousel } from "./IntroCarousel";

it("has one page heading, the slide that is showing", async () => {
  render(<ThemeProvider><IntroCarousel onDone={() => undefined} /></ThemeProvider>);
  const heading = () => screen.getAllByRole("header").map((node) => node.props.children);
  const first = heading();
  expect(first).toHaveLength(1);
  await act(async () => { fireEvent.press(screen.getByText("Next")); });
  expect(heading()).toHaveLength(1);
  expect(heading()).not.toEqual(first);
});

it("Skip and the sign-in line are buttons, and no slide calls all opportunities verified", async () => {
  render(<ThemeProvider><IntroCarousel onDone={() => undefined} /></ThemeProvider>);
  expect(screen.getByRole("button", { name: "Skip" })).toBeTruthy();
  expect(screen.queryByText(/verified/i)).toBeNull();
  for (let i = 0; i < 2; i += 1) await act(async () => { fireEvent.press(screen.getByText("Next")); });
  expect(screen.getByRole("button", { name: "I already have an account" })).toBeTruthy();
});
