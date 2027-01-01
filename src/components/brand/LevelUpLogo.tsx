/**
 * The route mark from the LevelUp lockup without the word: one starting point
 * and the three places it can lead. For spots too small for the full lockup.
 * Native plays a short entrance when `animated`; the web keeps it still.
 */
import React, { useEffect, useRef } from "react";
import { Animated, Platform, View, type ViewStyle } from "react-native";
import Svg, { Circle, Path } from "react-native-svg";
import { useTheme } from "../../theme";
import { ROUTES } from "./RouteGraphic";

export interface LevelUpLogoProps {
  size?: number;
  /** The surface under it. Follows the theme when left out. */
  tone?: "light" | "dark";
  /** Play a one-shot entrance (fade + rise + settle) on mount. */
  animated?: boolean;
  style?: ViewStyle;
}

export function LevelUpLogo({ size = 96, tone: wanted, animated = false, style }: LevelUpLogoProps) {
  const { isDark } = useTheme();
  const tone = wanted ?? (isDark ? "dark" : "light");
  // React Native Web cannot reliably serialize Animated transform arrays into
  // CSSStyleDeclaration, so only native platforms animate.
  const shouldAnimate = animated && Platform.OS !== "web";
  const t = useRef(new Animated.Value(shouldAnimate ? 0 : 1)).current;

  useEffect(() => {
    if (!shouldAnimate) return;
    Animated.spring(t, { toValue: 1, tension: 70, friction: 9, useNativeDriver: true }).start();
  }, [shouldAnimate, t]);

  const logo = (
    <Svg width={size} height={size} viewBox="0 0 100 100" fill="none">
      {ROUTES.map((route, i) => {
        const y = 14 + i * 36;
        return <Path key={route.title} d={`M14 50 C50 50 50 ${y} 86 ${y}`} stroke={route[tone]} strokeWidth={9} strokeLinecap="round" />;
      })}
      {ROUTES.map((route, i) => <Circle key={route.title} cx={86} cy={14 + i * 36} r={11} fill={route[tone]} />)}
      <Circle cx={14} cy={50} r={11} fill={ROUTES[0][tone]} />
    </Svg>
  );

  if (!shouldAnimate) return <View style={style}>{logo}</View>;

  return (
    <Animated.View
      style={[
        {
          opacity: t,
          transform: [
            { translateY: t.interpolate({ inputRange: [0, 1], outputRange: [14, 0] }) },
            { scale: t.interpolate({ inputRange: [0, 1], outputRange: [0.9, 1] }) },
          ],
        },
        style,
      ]}
    >
      {logo}
    </Animated.View>
  );
}

export default LevelUpLogo;
