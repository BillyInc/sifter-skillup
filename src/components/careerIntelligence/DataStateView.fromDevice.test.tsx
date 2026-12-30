/** A list that comes from this device says so, above the list and when it is empty. */
import React from "react";
import { Text } from "react-native";
import { render, screen } from "@testing-library/react-native";
import { ThemeProvider } from "@/theme";
import type { DataMeta } from "@/types/career";
import { DataStateView } from "./DataStateView";

const show = (data: string[], meta?: DataMeta) =>
  render(
    <ThemeProvider>
      <DataStateView state={{ status: "real", data, meta }} empty={(rows) => rows.length === 0}>
        {(rows) => <Text>{rows.join(", ")}</Text>}
      </DataStateView>
    </ThemeProvider>,
  );

it("says that a list is this device's copy", () => {
  show(["Law"], { fromDevice: true, notice: "Copy on this device." });
  expect(screen.getByText("Copy on this device.")).toBeTruthy();
  expect(screen.getByText("Law")).toBeTruthy();
});

it("says so once when the copy is empty", () => {
  show([], { fromDevice: true, notice: "Copy on this device." });
  expect(screen.getAllByText("Copy on this device.")).toHaveLength(1);
});

it("adds nothing to a list from the account", () => {
  show(["Law"], { notice: "Something else." });
  expect(screen.queryByText("Something else.")).toBeNull();
});
