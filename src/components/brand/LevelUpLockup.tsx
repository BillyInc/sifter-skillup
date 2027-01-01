/**
 * The supplied LevelUp lockup (route mark and wordmark) for app surfaces.
 * Same artwork as web/public/brand, with the background removed so it sits on
 * any surface. "light" is for light surfaces, "dark" for dark ones.
 */
import React from "react";
import { Image, type ImageStyle, type StyleProp } from "react-native";

const SOURCES = {
  light: require("../../../assets/brand/levelup-lockup-light.png"),
  dark: require("../../../assets/brand/levelup-lockup-dark.png"),
};
const RATIO = { light: 640 / 139, dark: 640 / 153 };

export function LevelUpLockup({ variant, width, style }: { variant: "light" | "dark"; width: number; style?: StyleProp<ImageStyle> }) {
  return (
    <Image
      source={SOURCES[variant]}
      accessible
      accessibilityLabel="Sifter LevelUp"
      resizeMode="contain"
      style={[{ width, height: Math.round(width / RATIO[variant]) }, style]}
    />
  );
}
