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

export function PageHero({ children, style, inset = webContainer.paddingHorizontal, top = webContainer.paddingTop }: {
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
  /** The page's own side and top padding, which the navy reaches over. */
  inset?: number;
  top?: number;
}) {
  const navy = useContext(PhoneShellContext);
  const { isDesktop } = useResponsive();
  return (
    <View
      testID={navy ? "page-hero" : undefined}
      style={[styles.body, style, navy ? [styles.navy, { marginHorizontal: -inset, marginTop: -top, paddingHorizontal: inset }] : isDesktop ? styles.wide : null]}
    >
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  body: { gap: Spacing.sm },
  wide: { paddingTop: Spacing.lg, paddingBottom: Spacing.sm },
  navy: { backgroundColor: Navy.base, paddingTop: Spacing.md, paddingBottom: Spacing.xxl, marginBottom: Spacing.sm },
});
