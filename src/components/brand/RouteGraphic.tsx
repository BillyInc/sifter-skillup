/**
 * The route mark from the LevelUp logo, drawn large with words on its ends:
 * one starting point, three places it can lead. Used on the auth pages of both
 * the app and the Vite web shell, so the two say the same thing.
 */
import React from "react";
import { StyleSheet, Text, View } from "react-native";
import Svg, { Circle, Path } from "react-native-svg";
import { CompassFonts } from "@/theme";
import { useResponsive } from "@/hooks/useResponsive";

export const AUTH_HEADLINE = "See what people do, what you can learn, and where your interests may lead.";

/** One colour for each place a start can lead; lists of programmes, jobs and opportunities use the same ones. */
export const ROUTES = [
  { title: "Programmes", detail: "that fit your subjects", light: "#00B5A5", dark: "#00E5C3" },
  { title: "Careers", detail: "your course can lead to", light: "#0A84FF", dark: "#3B9BFF" },
  { title: "Opportunities", detail: "you can apply for", light: "#7038FF", dark: "#9A73FF" },
] as const;

export function RouteGraphic({ tone, size: wanted = "md" }: { tone: "light" | "dark"; size?: "sm" | "md" }) {
  // The large drawing leaves no room for the words on a phone.
  const { isMobile } = useResponsive();
  const size = isMobile ? "sm" : wanted;
  const row = size === "md" ? 84 : 58;
  const width = size === "md" ? 150 : 104;
  const height = row * ROUTES.length;
  const mid = height / 2;
  const node = size === "md" ? 13 : 9;
  const line = size === "md" ? 9 : 6;
  const startX = node;
  const endX = width - node;
  const ink = tone === "dark" ? "#FFFFFF" : "#0B1430";
  const soft = tone === "dark" ? "#B9C3DA" : "#47526B";

  return (
    <View style={styles.wrap}>
      <View aria-hidden accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
        <Svg width={width} height={height} viewBox={`0 0 ${width} ${height}`} fill="none">
          {ROUTES.map((route, i) => {
            const y = row * i + row / 2;
            const bend = (startX + endX) / 2;
            return (
              <Path
                key={route.title}
                d={`M${startX} ${mid} C${bend} ${mid} ${bend} ${y} ${endX} ${y}`}
                stroke={route[tone]}
                strokeWidth={line}
                strokeLinecap="round"
              />
            );
          })}
          {ROUTES.map((route, i) => (
            <Circle key={route.title} cx={endX} cy={row * i + row / 2} r={node} fill={route[tone]} />
          ))}
          <Circle cx={startX} cy={mid} r={node} fill={ROUTES[0][tone]} />
        </Svg>
      </View>
      <View style={styles.labels}>
        {ROUTES.map((route) => (
          <View key={route.title} style={[styles.label, { height: row }]}>
            <Text style={[{ color: ink, fontSize: size === "md" ? 20 : 16, lineHeight: size === "md" ? 26 : 21 }, CompassFonts.displayBold]}>{route.title}</Text>
            <Text style={[{ color: soft, fontSize: size === "md" ? 15 : 14, lineHeight: size === "md" ? 21 : 19 }, CompassFonts.body]}>{route.detail}</Text>
          </View>
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { flexDirection: "row", alignItems: "center", gap: 16 },
  labels: { flex: 1, minWidth: 0 },
  label: { justifyContent: "center" },
});
