import React from "react";
import { ScrollView } from "react-native";
import { render, screen } from "@testing-library/react-native";
import { ThemeProvider } from "@/theme";
import { SearchOverlay } from "./SearchComponents";

jest.mock("@expo/vector-icons", () => ({ Feather: () => null }));

const GENERIC = { label: "Check a university", guidance: "See programmes and admission requirements." };

function overlay(userType: string | null, intent: "programme_guidance" | "university_requirements") {
  return render(
    <ThemeProvider>
      <SearchOverlay visible onClose={() => undefined} value="" onChangeText={() => undefined}
        intent={intent} userType={userType} searchContext={GENERIC} results={[]} />
    </ThemeProvider>,
  );
}

describe("SearchOverlay task copy by user type", () => {
  it("replaces the admission wording for a graduate, even over the server context", () => {
    const view = overlay("graduate", "university_requirements");
    expect(screen.getByText("View university programmes")).toBeTruthy();
    expect(screen.getByText(/background, not an admission step/)).toBeTruthy();
    expect(screen.queryByText(/admission requirements/i)).toBeNull();
    view.unmount();
    overlay("graduate", "programme_guidance");
    expect(screen.getByText(/Open the programme you completed/)).toBeTruthy();
    expect(screen.queryByText(/choose a university/i)).toBeNull();
  });

  it("keeps the server wording for everyone else", () => {
    overlay("jamb", "university_requirements");
    expect(screen.getByText("See programmes and admission requirements.")).toBeTruthy();
    expect(screen.queryByText("View university programmes")).toBeNull();
  });
});

it("leaves closing the keyboard to the device in the app", () => {
  overlay("graduate", "programme_guidance");
  const results = screen.UNSAFE_getAllByType(ScrollView).find((view) => !view.props.horizontal)!;
  expect(results.props.keyboardDismissMode).toBe("on-drag");
  for (const name of ["onScroll", "onWheel", "onPointerDown"]) expect(results.props[name]).toBeUndefined();
});
