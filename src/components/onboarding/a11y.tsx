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
  View,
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

/**
 * `tabIndex: -1` takes a control out of the Tab order on web. It must never be
 * sent on native: React Native maps `tabIndex` onto `focusable` (View.js:
 * `focusable={tabIndex !== undefined ? !tabIndex : focusable}`), so `-1` makes a
 * Pressable `focusable={false}` and Android drops its click accessibility
 * action (TalkBack, Switch Access and hardware keyboards can no longer press it).
 * Resolved at render so the platform check is not frozen at import time.
 */
export const webNoTabStop = (): object | null => (Platform.OS === "web" ? { tabIndex: -1 } : null);

/**
 * Web focus ring. Marks a subtree whose focusable controls share the single
 * ring defined in `web/src/styles.css` (`[data-focus-scope="onboarding"]`). Put
 * it on the root of every onboarding screen and on the content of each modal,
 * which react-native-web portals out of the screen root. Native has no DOM and
 * draws its own focus, so nothing is sent there.
 */
export const onboardingFocusScope = (): object | null =>
  Platform.OS === "web" ? { dataSet: { focusScope: "onboarding" } } : null;

/**
 * Marks a bordered box that wraps a text input. The ring is drawn on the box,
 * not on the input inside it, so a focused field shows one ring rather than a
 * ring inside a border (web only, like `onboardingFocusScope`).
 */
export const focusFieldBox = (): object | null =>
  Platform.OS === "web" ? { dataSet: { focusField: "" } } : null;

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

/**
 * State for a toggle button (a filter chip that is either on or off, exposed as
 * role="button"). On web that is `aria-pressed`, which is what screen readers
 * announce as "pressed / not pressed"; `aria-selected` is not valid on a button.
 * Native has no `aria-pressed` in React Native, so it keeps `accessibilityState`
 * only (TalkBack/VoiceOver announce "selected"). The web-only prop is gated like
 * `webNoTabStop`, resolved at render.
 */
export function a11yToggle(selected: boolean) {
  return {
    accessibilityState: { selected },
    ...(Platform.OS === "web" ? { "aria-pressed": selected } : null),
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
  ref?: React.Ref<View>;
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
      style={visuallyHiddenStyle()}
    >
      {message}
    </Text>
  );
}

/**
 * Web keeps `opacity: 0`, which browsers still expose to assistive tech. On
 * native an alpha-0 view can be treated as not visible by TalkBack, so there the
 * region is a 1x1 clipped box with non-zero alpha and a transparent glyph.
 * Resolved at render so the platform check is not frozen at import time.
 */
export const visuallyHiddenStyle = () =>
  (Platform.OS === "web" ? hiddenWeb : hiddenNative) as StyleProp<ViewStyle>;

const hiddenWeb = StyleSheet.create({ s: { position: "absolute", width: 1, height: 1, overflow: "hidden", opacity: 0 } }).s;
const hiddenNative = StyleSheet.create({
  s: { position: "absolute", width: 1, height: 1, overflow: "hidden", color: "transparent" } as ViewStyle,
}).s;
