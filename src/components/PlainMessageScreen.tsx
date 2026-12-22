import { useEffect, useRef } from "react";
import { Platform, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";

import { CompassFonts, FontSize, Radius, Spacing, useTheme } from "@/theme";
import { TOUCH_TARGET_MIN } from "@/theme/touchTarget";
import { LevelUpLogo } from "./brand/LevelUpLogo";

const IS_WEB = Platform.OS === "web";

export interface PlainMessageAction {
  label: string;
  onPress?: () => void;
  /** Web only: a real address, opened with a full page load. */
  href?: string;
}

/**
 * A whole-screen message with one or two ways on, for pages that have no menu
 * around them. On the web it also names the browser tab and moves focus to the
 * heading, because the page that had focus is gone.
 */
export function PlainMessageScreen({ title, message, actions }: {
  title: string;
  message: string;
  /** The first action is the main one. */
  actions: PlainMessageAction[];
}) {
  // Outside ThemeProvider (the root error screen) this is the light palette.
  const { colors } = useTheme();
  const heading = useRef<Text>(null);

  useEffect(() => {
    if (!IS_WEB) return;
    const previousTitle = document.title;
    document.title = `${title} | Sifter LevelUp`;
    (heading.current as unknown as HTMLElement | null)?.focus?.();
    return () => { document.title = previousTitle; };
  }, [title]);

  return (
    <ScrollView
      role="main"
      style={[styles.screen, { backgroundColor: colors.surface.base }]}
      contentContainerStyle={styles.content}
    >
      <View style={[styles.card, { backgroundColor: colors.surface.raised, borderColor: colors.borderRole.subtle }]}>
        <LevelUpLogo size={44} style={styles.logo} />
        <Text
          ref={heading}
          accessibilityRole="header"
          aria-level={1}
          {...(IS_WEB ? { tabIndex: -1 as const } : null)}
          style={[styles.title, CompassFonts.displayBold, { color: colors.textRole.primary }, IS_WEB ? WEB_NO_OUTLINE : null]}
        >
          {title}
        </Text>
        <Text style={[styles.message, CompassFonts.body, { color: colors.textRole.secondary }]}>{message}</Text>
        {actions.map((action, index) => {
          const primary = index === 0;
          return (
            <Pressable
              key={action.label}
              accessibilityRole={action.href ? "link" : "button"}
              onPress={action.onPress}
              {...(action.href ? { href: action.href } : null)}
              style={[
                styles.action,
                primary
                  ? { backgroundColor: colors.accentRole.action, borderColor: colors.accentRole.action }
                  : { backgroundColor: colors.surface.raised, borderColor: colors.borderRole.control },
              ]}
            >
              <Text style={[styles.actionText, CompassFonts.bodyBold, { color: primary ? colors.textRole.inverse : colors.textRole.primary }]}>
                {action.label}
              </Text>
            </Pressable>
          );
        })}
      </View>
    </ScrollView>
  );
}

// Focus lands on the heading from code, not from the keyboard, so no ring.
const WEB_NO_OUTLINE = { outlineStyle: "none" } as object;

const styles = StyleSheet.create({
  screen: { flex: 1 },
  content: { flexGrow: 1, justifyContent: "center", padding: Spacing.xl },
  card: { alignSelf: "center", width: "100%", maxWidth: 480, borderWidth: 1, borderRadius: Radius.lg, padding: Spacing.xxl },
  logo: { marginBottom: Spacing.lg },
  title: { fontSize: FontSize.display, lineHeight: 34, marginBottom: Spacing.md },
  message: { fontSize: FontSize.lg, lineHeight: 24, marginBottom: Spacing.xl },
  action: {
    minHeight: TOUCH_TARGET_MIN, marginTop: Spacing.md, borderWidth: 1, borderRadius: Radius.md,
    alignItems: "center", justifyContent: "center", paddingHorizontal: Spacing.lg, paddingVertical: Spacing.md,
  },
  actionText: { fontSize: FontSize.lg },
});
