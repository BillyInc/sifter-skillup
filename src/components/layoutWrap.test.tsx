/**
 * Long unbroken text (a 40-character interest, a long domain name) must wrap
 * inside its chip instead of running past the container.
 */
import React from "react";
import { StyleSheet } from "react-native";
import { fireEvent, render, screen } from "@testing-library/react-native";
import { ThemeProvider } from "@/theme";
import { ProgrammeConnections } from "./home/StageHome";
import { JuniorSecondarySetupForm } from "./onboarding/JuniorSecondarySetupForm";

jest.mock("@/components/ui", () => ({}));
jest.mock("./ui", () => ({ SifterButton: () => null }));
jest.mock("./onboarding/LiveAdmissionSearchField", () => ({ LiveAdmissionSearchField: () => null }));

const LONG = "Supercalifragilisticexpialidocious12345".slice(0, 40);

const flat = (el: { props: { style?: unknown } }) => StyleSheet.flatten(el.props.style as never) as Record<string, unknown>;

it("a long unbroken JS interest chip is capped to its row and its text wraps", () => {
  let value: any = { userType: "js2" };
  const ui = (v: any) => (
    <ThemeProvider>
      <JuniorSecondarySetupForm value={v} onChange={(p: any) => { value = { ...value, ...p }; view.rerender(ui(value)); }} onContinue={jest.fn()} userId="u1" />
    </ThemeProvider>
  );
  const view = render(ui(value));
  fireEvent.changeText(screen.getByLabelText("Things you enjoy (optional)"), LONG);
  fireEvent.press(screen.getByLabelText("Add interest"));
  const chip = screen.getByLabelText(`Remove ${LONG}`);
  expect(flat(chip).maxWidth).toBe("100%");
  const text = screen.getByText(`${LONG}  ×`);
  expect(flat(text).flexShrink).toBe(1);
  expect(flat(text).overflowWrap).toBe("anywhere");
  expect(flat(text).wordBreak).toBe("break-word");
});

it("a long domain name chip on Home is capped to its card and its text wraps", () => {
  const name = "D".repeat(100);
  render(
    <ThemeProvider>
      <ProgrammeConnections groups={[{ key: "direct", title: "Direct", hint: "h", domains: [{ domainId: "d1", domainName: name, matchType: "direct" }] } as never]} />
    </ThemeProvider>,
  );
  const chip = screen.getByTestId("home-domain-d1");
  expect(flat(chip).maxWidth).toBe("100%");
  const text = screen.getByText(name);
  expect(flat(text).flexShrink).toBe(1);
  expect(flat(text).overflowWrap).toBe("anywhere");
});
