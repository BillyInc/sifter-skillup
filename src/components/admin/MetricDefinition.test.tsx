import React from "react";
import { Platform, Pressable, Text } from "react-native";
import { act, fireEvent, render, screen } from "@testing-library/react-native";
import { ThemeProvider } from "@/theme";
import {
  describedBy,
  MetricDefinitionButton,
  MetricDefinitionPanel,
  useMetricDefinition,
} from "./MetricDefinition";

const definition = {
  title: "Claimed accounts",
  counts: "Of the student accounts you created, those the student has claimed.",
  notes: "This is not a count of students who signed up themselves.",
};

function Harness() {
  const def = useMetricDefinition();
  return (
    <ThemeProvider>
      <Text testID="value" {...describedBy(def.panelId)}>3</Text>
      <MetricDefinitionButton title={definition.title} open={def.open} toggle={def.toggle} close={def.close} panelId={def.panelId} />
      <MetricDefinitionPanel definition={definition} open={def.open} panelId={def.panelId} />
    </ThemeProvider>
  );
}

describe("MetricDefinition (native)", () => {
  it("is a named button that starts collapsed and shows nothing", () => {
    render(<Harness />);
    const trigger = screen.getByRole("button", { name: "What “Claimed accounts” means" });
    expect(trigger.props.accessibilityState).toEqual({ expanded: false });
    expect(screen.queryByText(/those the student has claimed/)).toBeNull();
    // Not merely hidden: on native the panel is not rendered at all until opened.
    expect(screen.queryByTestId(/^metric-definition-/, { includeHiddenElements: true })).toBeNull();
    fireEvent.press(trigger);
    expect(screen.getByTestId(/^metric-definition-/)).toBeTruthy();
  });

  it("opens on press, shows what is counted and what it is not, and closes on a second press", () => {
    render(<Harness />);
    const trigger = screen.getByRole("button", { name: /What .* means/ });
    fireEvent.press(trigger);
    expect(screen.getByRole("button", { name: /What .* means/ }).props.accessibilityState).toEqual({ expanded: true });
    expect(screen.getByText(/those the student has claimed/)).toBeTruthy();
    expect(screen.getByText(/This is not a count of students who signed up themselves/)).toBeTruthy();
    fireEvent.press(screen.getByRole("button", { name: /What .* means/ }));
    expect(screen.queryByText(/those the student has claimed/)).toBeNull();
  });

  it("gives the trigger a 44px target", () => {
    render(<Harness />);
    const flat = Object.assign({}, ...[screen.getByRole("button", { name: /What .* means/ }).props.style].flat(3).filter(Boolean));
    expect(flat.minWidth).toBeGreaterThanOrEqual(44);
    expect(flat.minHeight).toBeGreaterThanOrEqual(44);
    // In normal flow: a negative margin would let the target overlap its neighbours.
    for (const key of ["margin", "marginTop", "marginBottom", "marginVertical", "marginLeft", "marginRight", "marginHorizontal"]) {
      expect(flat[key] ?? 0).toBeGreaterThanOrEqual(0);
    }
  });
});

// The web-only props (aria-*, dataSet, onKeyDown) sit on the Pressable element; the
// native host view does not forward them, so read them from the element itself.
const triggerProps = () => screen.UNSAFE_getByType(Pressable).props;

describe("MetricDefinition (web)", () => {
  const original = Platform.OS;
  beforeEach(() => { (Platform as { OS: string }).OS = "web"; });
  afterEach(() => { (Platform as { OS: string }).OS = original; });

  it("keeps the panel mounted but hidden so aria-describedby always resolves", () => {
    render(<Harness />);
    const value = screen.getByTestId("value");
    const panelId = value.props["aria-describedby"];
    expect(panelId).toMatch(/^metric-def-/);
    const panel = screen.getByTestId(`metric-definition-${panelId}`, { includeHiddenElements: true });
    expect(panel.props.nativeID).toBe(panelId);
    expect(panel.props.role).toBe("note");
    expect(JSON.stringify(panel.props.style)).toContain('"display":"none"');
    expect(triggerProps()["aria-controls"]).toBe(panelId);
    expect(triggerProps()["aria-expanded"]).toBe(false);
  });

  it("opens the panel and reflects aria-expanded; Escape closes it", () => {
    render(<Harness />);
    fireEvent.press(screen.getByRole("button", { name: /What .* means/ }));
    expect(triggerProps()["aria-expanded"]).toBe(true);
    const panel = screen.getByTestId(/^metric-definition-/);
    expect(JSON.stringify(panel.props.style)).not.toContain('"display":"none"');
    act(() => { triggerProps().onKeyDown({ key: "Escape" }); });
    expect(triggerProps()["aria-expanded"]).toBe(false);
  });

  it("ignores other keys", () => {
    render(<Harness />);
    fireEvent.press(screen.getByRole("button", { name: /What .* means/ }));
    act(() => { triggerProps().onKeyDown({ key: "a" }); });
    expect(triggerProps()["aria-expanded"]).toBe(true);
  });

  it("marks the trigger for the forced-colors rule", () => {
    render(<Harness />);
    expect(triggerProps().dataSet).toEqual({ metricDefinition: "" });
  });
});
