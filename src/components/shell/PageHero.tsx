/**
 * The top of a page. On a phone it continues the navy bar above it, as on the
 * sign-in page; on a computer the navy is in the side menu, so it is plain.
 */
import React, { createContext, useContext, type ReactNode } from "react";
import { StyleSheet, View, type StyleProp, type ViewStyle } from "react-native";
import { Navy, Spacing, useTheme, webContainer } from "@/theme";
import { useResponsive } from "@/hooks/useResponsive";

/** True inside the learner app on a phone. The administrator pages reuse the same screens without it. */
export const PhoneShellContext = createContext(false);

export interface HeroInk {
  /** The text sits on navy. */
  navy: boolean;
  title: string;
  body: string;
  link: string;
  line: string;
}

export function useHeroInk(): HeroInk {
  const navy = useContext(PhoneShellContext);
  const { colors } = useTheme();
  return navy
    ? { navy, title: Navy.text, body: Navy.soft, link: Navy.link, line: Navy.line }
    : { navy, title: colors.textRole.primary, body: colors.textRole.secondary, link: colors.accentRole.action, line: colors.borderRole.subtle };
}

export function PageHero({ children, style, inset = webContainer.paddingHorizontal, top = webContainer.paddingTop, compact = false }: {
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
  /** The page's own side and top padding, which the navy reaches over. */
  inset?: number;
  top?: number;
  /** The page writes its own title in a PageTitleHero straight below. */
  compact?: boolean;
}) {
  const navy = useContext(PhoneShellContext);
  const { isDesktop } = useResponsive();
  return (
    <View
      testID={navy ? "page-hero" : undefined}
      style={[styles.body, style, navy ? [styles.navy, { marginHorizontal: -inset, marginTop: -top, paddingHorizontal: inset }, compact ? styles.compact : null] : isDesktop ? styles.wide : null]}
    >
      {children}
    </View>
  );
}

/** A title inside the page's content. On a phone its navy reaches up to the bar above it. */
export function PageTitleHero({ children, style, inset }: { children: ReactNode; style?: StyleProp<ViewStyle>; inset: number }) {
  const navy = useContext(PhoneShellContext);
  return (
    <View testID={navy ? "page-title-hero" : undefined} style={[style, navy ? styles.titleHero : null]}>
      {navy ? <View pointerEvents="none" style={[styles.reach, { left: -inset, right: -inset }]} /> : null}
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  body: { gap: Spacing.sm },
  wide: { paddingTop: Spacing.lg, paddingBottom: Spacing.sm },
  navy: { backgroundColor: Navy.base, paddingTop: Spacing.md, paddingBottom: Spacing.xxl, marginBottom: Spacing.sm },
  // Above the title's navy, so the back link stays visible.
  compact: { paddingBottom: 0, marginBottom: 0, zIndex: 1 },
  titleHero: { paddingBottom: Spacing.xl },
  reach: { position: "absolute", top: -160, bottom: 0, backgroundColor: Navy.base },
});
