import React from "react";
import { Text } from "react-native";
import { render, screen } from "@testing-library/react-native";
import { ThemeProvider } from "@/theme";
import { RowBoundary } from "./RowBoundary";

const Row = ({ bad }: { bad?: boolean }) => { if (bad) throw new Error("private words"); return <Text>good</Text>; };
const page = (bad: boolean) => <ThemeProvider><RowBoundary message="Not shown."><Row bad={bad} /></RowBoundary><Text>rest</Text></ThemeProvider>;

it("replaces only the row that failed, and shows it again when its data is fixed", () => {
  const errors = jest.spyOn(console, "error").mockImplementation(() => undefined);
  render(page(true));
  expect(screen.getByText("Not shown.")).toBeTruthy();
  expect(screen.getByText("rest")).toBeTruthy();
  expect(errors.mock.calls.filter(([first]) => first === "RowBoundary:")).toEqual([["RowBoundary:", "Error"]]);
  screen.rerender(page(false));
  expect(screen.getByText("good")).toBeTruthy();
  errors.mockRestore();
});
