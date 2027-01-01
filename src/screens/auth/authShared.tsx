/**
 * Shared building blocks for the auth flow (Welcome / Login / Signup / Forgot).
 *
 * Visual grammar (BRIEF-wins-on-chrome):
 *   - CompassFonts (Inter) for all text
 *   - Semantic tokens: surface.raised, textRole.*, borderRole.*, accentRole.*
 *   - Hairline borders, one accent per screen (Brand.primary for CTA only)
 *   - 4px grid spacing
 */
import React, { useEffect, useId, useRef, useState, type ReactNode } from "react";
import {
  View,
  Text,
  StyleSheet,
  TextInput,
  TouchableOpacity,
  Animated,
  Platform,
  KeyboardAvoidingView,
  ScrollView,
  SafeAreaView,
  Modal,
  type KeyboardTypeOptions,
  type TextInputProps,
} from "react-native";
import { a11yState, SpacePressable } from "@/components/onboarding/a11y";
import {
  useTheme,
  Spacing,
  CompassFonts,
} from "../../theme";
import { LevelUpLockup } from "../../components/brand/LevelUpLockup";
import { AUTH_HEADLINE, RouteGraphic } from "../../components/brand/RouteGraphic";
import { useResponsive } from "../../hooks/useResponsive";
import { TOUCH_TARGET_MIN } from "../../components/ui";
import TermsScreen from "../TermsScreen";
import PrivacyScreen from "../PrivacyScreen";

// ─── Terms Modal ────────────────────────────────────────────
export function TermsModal({
  visible,
  onClose,
}: {
  visible: boolean;
  onClose: () => void;
}) {
  return (
    <Modal
      visible={visible}
      animationType="slide"
      presentationStyle="pageSheet"
      onRequestClose={onClose}
    >
      <TermsScreen onClose={onClose} />
    </Modal>
  );
}

export function PrivacyModal({
  visible,
  onClose,
}: {
  visible: boolean;
  onClose: () => void;
}) {
  return (
    <Modal
      visible={visible}
      animationType="slide"
      presentationStyle="pageSheet"
      onRequestClose={onClose}
    >
      <PrivacyScreen onClose={onClose} />
    </Modal>
  );
}

// ─── Scaffold ─────────────────────────────────────────────────
/**
 * One frame for every auth page. Wide web windows get the brand panel beside
 * the form; phones get the logo and go straight to the form. `hero` is for the
 * first page only, where a phone also has room for the headline and the routes.
 */
export function AuthScaffold({
  children,
  hero = false,
}: {
  children: ReactNode;
  hero?: boolean;
}) {
  const { colors, isDark } = useTheme();
  const { isDesktop, isWeb } = useResponsive();
  const split = isDesktop && isWeb;
  const fade = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (Platform.OS === "web") {
      fade.setValue(1);
      return;
    }
    Animated.timing(fade, {
      toValue: 1,
      duration: 240,
      useNativeDriver: true,
    }).start();
  }, [fade]);

  return (
    <View style={[styles.screen, split && styles.split, { backgroundColor: colors.surface.raised }]}>
      {split ? (
        <View style={styles.panel}>
          <LevelUpLockup variant="dark" width={196} />
          <View style={styles.panelBody}>
            <Text accessibilityRole={hero ? "header" : undefined} style={[styles.panelHeadline, CompassFonts.displayBold]}>{AUTH_HEADLINE}</Text>
            <RouteGraphic tone="dark" />
          </View>
          <Text style={[styles.panelNote, CompassFonts.body]}>Guidance only. Schools and employers make their own decisions.</Text>
        </View>
      ) : null}
      <SafeAreaView style={{ flex: 1 }}>
        <KeyboardAvoidingView
          style={{ flex: 1 }}
          behavior={Platform.OS === "ios" ? "padding" : "height"}
        >
          <ScrollView
            contentContainerStyle={[styles.scroll, split && styles.scrollSplit]}
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}
          >
            <Animated.View style={[styles.column, Platform.OS === "web" ? null : { opacity: fade }]}>
              {split ? null : <LevelUpLockup variant={isDark ? "dark" : "light"} width={148} style={styles.logo} />}
              {hero && !split ? (
                <View style={styles.hero}>
                  <Text accessibilityRole="header" style={[styles.heroHeadline, { color: colors.textRole.primary }, CompassFonts.displayBold]}>
                    {AUTH_HEADLINE}
                  </Text>
                  <RouteGraphic tone={isDark ? "dark" : "light"} size="sm" />
                </View>
              ) : null}
              {children}
            </Animated.View>
          </ScrollView>
        </KeyboardAvoidingView>
      </SafeAreaView>
    </View>
  );
}

/** Way back, title and one line of help, the same on every auth page. */
export function AuthHeading({ title, body, onBack, backLabel = "Back" }: { title: string; body?: ReactNode; onBack?: () => void; backLabel?: string }) {
  const { colors } = useTheme();
  return (
    <View style={styles.heading}>
      {onBack ? (
        <TouchableOpacity accessibilityRole="button" accessibilityLabel={backLabel} onPress={onBack} style={styles.back} hitSlop={8}>
          <Text aria-hidden style={[styles.backText, { color: colors.textRole.secondary }]}>←</Text>
          <Text style={[styles.backText, { color: colors.textRole.secondary }, CompassFonts.bodyMedium]}>{backLabel}</Text>
        </TouchableOpacity>
      ) : null}
      <Text accessibilityRole="header" style={[styles.title, { color: colors.textRole.primary }, CompassFonts.displayBold]}>{title}</Text>
      {body ? <Text style={[styles.body, { color: colors.textRole.secondary }, CompassFonts.body]}>{body}</Text> : null}
    </View>
  );
}

/** A note under the heading: what will happen to a code, a session or guest browsing. */
export function AuthNote({ children }: { children: ReactNode }) {
  const { colors } = useTheme();
  return <Text style={[styles.body, { color: colors.textRole.secondary }, CompassFonts.body]}>{children}</Text>;
}

/** Optional fields, closed until someone needs them. */
export function AuthDisclosure({ label, open, onToggle, children }: { label: string; open: boolean; onToggle: () => void; children: ReactNode }) {
  const { colors } = useTheme();
  return (
    <View style={[styles.disclosure, { borderColor: colors.borderRole.subtle }]}>
      <SpacePressable accessibilityRole="button" {...a11yState({ expanded: open })} onPress={onToggle} style={styles.disclosureButton}>
        <Text style={[styles.disclosureText, { color: colors.textRole.primary }, CompassFonts.bodyMedium]}>{label}</Text>
        <Text aria-hidden accessibilityElementsHidden importantForAccessibility="no" style={[styles.disclosureSign, { color: colors.accentRole.action }]}>{open ? "−" : "+"}</Text>
      </SpacePressable>
      {open ? <View style={styles.disclosureBody}>{children}</View> : null}
    </View>
  );
}

/** "Already have an account? Log in" under a form. */
export function AuthSwitch({ question, action, onPress }: { question: string; action: string; onPress: () => void }) {
  const { colors } = useTheme();
  return (
    <View style={styles.switchRow}>
      <Text style={[styles.switchText, { color: colors.textRole.secondary }, CompassFonts.body]}>{question}</Text>
      <TouchableOpacity accessibilityRole="link" onPress={onPress} style={styles.linkTarget}>
        <Text style={[styles.switchText, { color: colors.accentRole.action }, CompassFonts.bodyBold]}>{action}</Text>
      </TouchableOpacity>
    </View>
  );
}

/**
 * Enter submits the form on the web, as in an ordinary web form, and focus stays
 * in the field so a mistake can be corrected there. Native keyboards keep
 * their own return key.
 */
export function submitOnEnter(onSubmit?: () => void) {
  return Platform.OS === "web" && onSubmit
    ? { onSubmitEditing: () => onSubmit(), blurOnSubmit: false }
    : null;
}

/**
 * For the Clear buttons: Tab goes from field to field. Clear is still there for
 * the mouse, touch and screen readers; a keyboard clears the field itself.
 */
export const NOT_A_TAB_STOP = Platform.OS === "web" ? { focusable: false } : null;

// ─── Labelled input (with optional password reveal) ───────────
export function AuthField({
  label,
  value,
  onChangeText,
  placeholder,
  secure,
  keyboardType,
  autoFocus,
  hint,
  autoComplete,
  onSubmit,
}: {
  label: string;
  value: string;
  onChangeText: (v: string) => void;
  placeholder?: string;
  secure?: boolean;
  keyboardType?: KeyboardTypeOptions;
  autoFocus?: boolean;
  hint?: string;
  /** Explicit browser/native autofill policy for each auth form. */
  autoComplete?: TextInputProps["autoComplete"];
  /** What Enter does on the web: the same as the form's main button. */
  onSubmit?: () => void;
}) {
  const { colors } = useTheme();
  const [hidden, setHidden] = useState(!!secure);
  const [focused, setFocused] = useState(false);
  const hintId = `${useId()}-hint`;

  return (
    <View style={styles.fieldGroup}>
      <Text
        // The input carries this text as its accessible name; reading the
        // visible label too would announce "Password" twice.
        // react-native-web ignores the native props, so aria-hidden is set too.
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
        aria-hidden
        style={[
          styles.label,
          { color: colors.textRole.primary },
          CompassFonts.bodyMedium,
        ]}
      >
        {label}
      </Text>
      <View
        style={[
          styles.inputWrap,
          {
            backgroundColor: colors.surface.raised,
            borderColor: focused ? colors.borderRole.focus : colors.borderRole.control,
          },
          focused && { boxShadow: `0 0 0 3px ${colors.borderRole.focus}33` },
        ]}
      >
        <TextInput
          style={[
            styles.input,
            { color: colors.textRole.primary },
            CompassFonts.body,
            // The box around the input shows focus; the browser's own ring would sit inside it.
            Platform.OS === "web" && ({ outlineStyle: "none" } as object),
          ]}
          accessibilityLabel={label}
          // The visible hint is the input's description (screen readers read it
          // after the name). react-native-web maps aria-describedby to the hint
          // element's nativeID; native uses accessibilityHint.
          accessibilityHint={hint}
          aria-describedby={hint ? hintId : undefined}
          value={value}
          onChangeText={onChangeText}
          placeholder={placeholder}
          placeholderTextColor={colors.textRole.placeholder}
          secureTextEntry={hidden}
          keyboardType={keyboardType}
          autoCapitalize="none"
           autoCorrect={false}
           autoFocus={autoFocus}
           autoComplete={autoComplete}
           onFocus={() => setFocused(true)}
           onBlur={() => setFocused(false)}
           {...submitOnEnter(onSubmit)}
         />
        {value ? (
          <TouchableOpacity
            accessibilityRole="button"
            accessibilityLabel={`Clear ${label.toLowerCase()}`}
            onPress={() => onChangeText("")}
            {...NOT_A_TAB_STOP}
            hitSlop={8}
            style={styles.clearBtn}
          >
            <Text style={[styles.clearText, { color: colors.textRole.muted }]}>Clear</Text>
          </TouchableOpacity>
        ) : null}
        {secure ? (
          <SpacePressable
            // A switch whose name does not flip: the state ("on"/"off") says
            // whether the value is shown. The name carries the field label so
            // Password and Confirm password are told apart.
            accessibilityRole="switch"
            accessibilityLabel={`Show ${label.toLowerCase()}`}
            {...a11yState({ checked: !hidden })}
            onPress={() => setHidden((h) => !h)}
            hitSlop={10}
            style={styles.eyeBtn}
          >
            {/* The word stays "Show", as in the name; filled means it is on. */}
            <Text
              accessibilityElementsHidden
              importantForAccessibility="no"
              aria-hidden
              style={[
                styles.show,
                hidden
                  ? { color: colors.accentRole.action }
                  : { color: colors.surface.raised, backgroundColor: colors.accentRole.action },
                CompassFonts.bodyBold,
              ]}
            >
              Show
            </Text>
          </SpacePressable>
        ) : null}
      </View>
      {hint ? (
        // The hint stays visible while the field is focused: it is the
        // description the input points at, so it is never swapped for filler.
        <Text
          nativeID={hintId}
          style={[
            styles.hint,
            { color: colors.textRole.muted },
            CompassFonts.body,
          ]}
        >
          {hint}
        </Text>
      ) : null}
    </View>
  );
}

// ─── Legal footer — tappable Terms & Privacy ──────────────────
export function LegalFooter({
  action,
  onShowTerms,
  onShowPrivacy,
  agreement = true,
}: {
  action: string;
  onShowTerms?: () => void;
  onShowPrivacy?: () => void;
  agreement?: boolean;
}) {
  const { colors } = useTheme();
  return (
    <Text
      style={[
        styles.legal,
        { color: colors.textRole.muted },
        CompassFonts.body,
      ]}
    >
      {agreement ? `By ${action}, you agree to our ` : "Review our "}
      <Text
        style={[
          { color: colors.textRole.secondary, fontWeight: "700" },
          CompassFonts.bodyBold,
        ]}
        onPress={onShowTerms}
      >
        Terms of Service
      </Text>{" "}
      and{" "}
      <Text
        style={[
          { color: colors.textRole.secondary, fontWeight: "700" },
          CompassFonts.bodyBold,
        ]}
        onPress={onShowPrivacy}
      >
        Privacy Policy
      </Text>
      .
    </Text>
  );
}

// ─── Inline banners ──────────────────────────────────────────
export function ErrorNote({ message, alert }: { message?: string; alert?: boolean }) {
  const { colors } = useTheme();
  if (!message) return null;
  return (
    <View
      accessibilityRole={alert ? "alert" : undefined}
      style={[styles.errorBox, { backgroundColor: colors.accentRole.danger + "14" }]}
    >
      <Text
        style={[
          styles.errorText,
          { color: colors.accentRole.danger },
          CompassFonts.bodyMedium,
        ]}
      >
        {message}
      </Text>
    </View>
  );
}

export function InfoNote({ message }: { message?: string }) {
  const { colors } = useTheme();
  if (!message) return null;
  return (
    <View
      style={[
        styles.infoBox,
        {
          backgroundColor: colors.accentRole.action + "0D",
          borderColor: colors.accentRole.action + "30",
        },
      ]}
    >
      <Text
        style={[
          styles.infoText,
          { color: colors.accentRole.action },
          CompassFonts.bodyMedium,
        ]}
      >
        {message}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  split: { flexDirection: "row" },
  // The navy of the supplied dark artwork, in light and dark themes.
  panel: { width: "46%", maxWidth: 720, backgroundColor: "#020B24", padding: 48, justifyContent: "space-between", gap: 32 },
  panelBody: { gap: 40, maxWidth: 460 },
  panelHeadline: { maxWidth: 400, color: "#FFFFFF", fontSize: 44, lineHeight: 50, letterSpacing: -1 },
  panelNote: { color: "#B9C3DA", fontSize: 14, lineHeight: 20 },
  scroll: { flexGrow: 1, alignItems: "center", paddingHorizontal: 20, paddingTop: 28, paddingBottom: 40 },
  scrollSplit: { justifyContent: "center", paddingVertical: 48 },
  column: { width: "100%", maxWidth: 420, gap: 18 },
  logo: { marginBottom: 8 },
  hero: { gap: 20, marginBottom: 8 },
  heroHeadline: { maxWidth: 290, fontSize: 32, lineHeight: 38, letterSpacing: -0.6 },
  heading: { gap: 6 },
  back: { flexDirection: "row", alignItems: "center", alignSelf: "flex-start", gap: 6, minHeight: TOUCH_TARGET_MIN, minWidth: TOUCH_TARGET_MIN },
  backText: { fontSize: 15 },
  title: { fontSize: 28, lineHeight: 34, letterSpacing: -0.4 },
  body: { fontSize: 15, lineHeight: 22 },
  disclosure: { borderTopWidth: 1, borderBottomWidth: 1 },
  disclosureButton: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", minHeight: 52, gap: 12 },
  disclosureText: { flex: 1, fontSize: 15, lineHeight: 21 },
  disclosureSign: { fontSize: 22, lineHeight: 26 },
  disclosureBody: { gap: 18, paddingBottom: 18 },
  switchRow: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", justifyContent: "center", columnGap: 6 },
  switchText: { fontSize: 15, lineHeight: 21 },
  linkTarget: { minHeight: TOUCH_TARGET_MIN, minWidth: TOUCH_TARGET_MIN, justifyContent: "center" },
  fieldGroup: { gap: 6 },
  label: { fontSize: 14, lineHeight: 20 },
  inputWrap: {
    flexDirection: "row",
    alignItems: "center",
    minHeight: 50,
    borderWidth: 1,
    borderRadius: 10,
    paddingLeft: 14,
    paddingRight: 4,
  },
  // 16px: smaller text makes iPhone browsers zoom into the field.
  input: { flex: 1, minWidth: 0, paddingVertical: 13, fontSize: 16 },
  eyeBtn: {
    // No extra padding, so the input keeps its width.
    flexShrink: 0,
    minWidth: TOUCH_TARGET_MIN,
    minHeight: TOUCH_TARGET_MIN,
    alignItems: "center",
    justifyContent: "center",
  },
  show: { fontSize: 13, lineHeight: 18, paddingHorizontal: 7, paddingVertical: 4, borderRadius: 6, overflow: "hidden" },
  clearBtn: {
    // A true 44px target (not a hitSlop that web ignores); never grows the row.
    flexShrink: 0,
    minWidth: TOUCH_TARGET_MIN,
    minHeight: TOUCH_TARGET_MIN,
    alignItems: "center",
    justifyContent: "center",
  },
  clearText: { fontSize: 13 },
  hint: { fontSize: 13, lineHeight: 18 },
  legal: { fontSize: 13, lineHeight: 19, textAlign: "center" },
  errorBox: { borderRadius: 10, paddingHorizontal: 14, paddingVertical: 12 },
  errorText: { fontSize: 14, lineHeight: 20 },
  infoBox: { borderRadius: 10, paddingHorizontal: 14, paddingVertical: 12, borderWidth: 1 },
  infoText: { fontSize: 14, lineHeight: 20 },
});
