/**
 * Small accessibility helpers shared by the onboarding pickers.
 *
 * Kept out of `primitives.tsx` so the pickers can import them without pulling
 * in the theme-dependent form primitives.
 */
import React from "react";
import {
  Platform,
  Pressable,
  Text,
  StyleSheet,
  type PressableProps,
  type StyleProp,
  type ViewStyle,
} from "react-native";

type PressableStyle = StyleProp<ViewStyle>;

/**
 * `listbox` is a valid ARIA role that react-native-web renders, but it is not in
 * React Native's `role` union. Native gets the closest supported role.
 */
export const listboxRole = () => (Platform.OS === "web" ? "listbox" : "list") as "list";

export type A11yState = {
  checked?: boolean;
  selected?: boolean;
  expanded?: boolean;
  disabled?: boolean;
  busy?: boolean;
};

/**
 * Widget state for assistive tech. React Native maps `accessibilityState`, but
 * react-native-web 0.21 does not turn it into ARIA attributes, so the `aria-*`
 * equivalents are sent too (React Native maps those on native).
 */
export function a11yState(state: A11yState) {
  const clean = Object.fromEntries(
    Object.entries(state).filter(([, v]) => v !== undefined),
  ) as A11yState;
  return {
    accessibilityState: clean,
    "aria-checked": clean.checked,
    "aria-selected": clean.selected,
    "aria-expanded": clean.expanded,
    "aria-disabled": clean.disabled,
    "aria-busy": clean.busy,
  };
}

const isSpaceKey = (key: unknown) => key === " " || key === "Spacebar";

/**
 * Pressable for controls that are exposed as checkbox / option / radio.
 *
 * react-native-web activates a pressable on Enter for every role, but on Space
 * only for `role="button"`. A checkbox or option must also respond to Space, so
 * this adds it on web. It also keeps the press feedback of the
 * `TouchableOpacity` it replaces (opacity while pressed).
 */
export function SpacePressable({
  onPress,
  disabled,
  pressedOpacity = 0.8,
  style,
  ...rest
}: Omit<PressableProps, "style"> & {
  style?: PressableStyle;
  pressedOpacity?: number;
}) {
  const role = (rest as { role?: string }).role ?? rest.accessibilityRole;
  // react-native-web already handles Space for buttons; handling it again here
  // would toggle twice.
  const needsSpace = Platform.OS === "web" && role !== "button";
  const onKeyDown = (event: any) => {
    if (
      !needsSpace ||
      disabled ||
      !isSpaceKey(event?.key) ||
      event.repeat ||
      (event.currentTarget && event.target !== event.currentTarget)
    ) {
      return;
    }
    event.preventDefault?.();
    onPress?.(event);
  };
  const keyProps = { onKeyDown } as Record<string, unknown>;
  return (
    <Pressable
      {...rest}
      {...keyProps}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [style, pressed && !disabled ? { opacity: pressedOpacity } : null]}
    />
  );
}

/**
 * Visually hidden polite live region. It is always mounted so screen readers
 * register it before the text changes. Pass an empty string to stay silent.
 */
export function LiveStatus({ message }: { message: string }) {
  return (
    <Text
      role="status"
      accessibilityLiveRegion="polite"
      aria-live="polite"
      style={styles.visuallyHidden}
    >
      {message}
    </Text>
  );
}

const styles = StyleSheet.create({
  visuallyHidden: {
    position: "absolute",
    width: 1,
    height: 1,
    overflow: "hidden",
    opacity: 0,
  },
});
