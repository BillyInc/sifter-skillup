import React from "react";
import { render, screen } from "@testing-library/react-native";
import { ThemeProvider } from "@/theme";

let mockUser = { id: "u1", auth_provider: "email" };
jest.mock("@/hooks/useAuth", () => ({ useAuth: () => ({ user: mockUser }) }));

import { MappingFeedbackButton } from "./MappingFeedbackButton";

it.each([["email", 1], ["guest", 0]])("offers feedback to an account holder and not to a guest (%s)", (provider, count) => {
  mockUser = { id: "u1", auth_provider: provider };
  render(<ThemeProvider><MappingFeedbackButton edgeType="skill_match" sourceId="a" sourceLabel="A" targetId="b" targetLabel="B" label="Flag a weak match" /></ThemeProvider>);
  expect(screen.queryAllByRole("button", { name: "Flag a weak match" })).toHaveLength(count);
});
