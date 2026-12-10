/** SifterButton forwards `buttonRef` to its pressable (the real component, not a mock). */
import React from "react";
import { render, screen, fireEvent } from "@testing-library/react-native";
import { ThemeProvider } from "../src/theme";
import { SifterButton } from "../src/components/ui";

describe("SifterButton buttonRef", () => {
  it("attaches the ref to the pressable that carries the button role", () => {
    const ref = React.createRef<any>();
    render(
      <ThemeProvider>
        <SifterButton label="Continue as Guest" onPress={() => undefined} buttonRef={ref} />
      </ThemeProvider>,
    );
    expect(ref.current).not.toBeNull();
    expect(ref.current.props.accessibilityLabel).toBe("Continue as Guest");
    expect(ref.current.props.accessibilityRole).toBe("button");
  });

  it("still presses and works without a ref", () => {
    const onPress = jest.fn();
    render(
      <ThemeProvider>
        <SifterButton label="Go" onPress={onPress} />
      </ThemeProvider>,
    );
    fireEvent.press(screen.getByRole("button", { name: "Go" }));
    expect(onPress).toHaveBeenCalledTimes(1);
  });
});
