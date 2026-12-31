/**
 * AuthScreen - Sifter LevelUp sign-in and auth landing.
 *
 * Account creation lives only at /(auth)/signup so every signup path uses the
 * full profile, date-of-birth, legal, and email-code flow.
 */
import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  AccessibilityInfo,
  ActivityIndicator,
  Animated,
  KeyboardAvoidingView,
  Modal,
  Platform,
  SafeAreaView,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { useFocusEffect, useLocalSearchParams, useRouter } from "expo-router";
import { LinearGradient } from "expo-linear-gradient";
import {
  Brand,
  CompassFonts,
  FontSize,
  Radius,
  Spacing,
  useTheme,
} from "@/theme";
import { useAuth } from "@/hooks/useAuth";
import { useSignInNotice } from "@/lib/signInNotice";
import { studentAccountApi } from "@/lib/provisioningData";
import { CLAIM_HREF, CLAIM_SIGN_IN_NOTE, normaliseClaimCode, withClaimCode } from "@/lib/claimLink";
import { isAdminAccount, type AccountType } from "@/lib/accountType";
import { getSavedSessionProfile } from "@/lib/sessionProfile";
import { guestSaveName } from "@/lib/guestSave";
import { friendlyLoginError, guestNote, isValidEmail } from "@/lib/authMessages";
import { GUEST_READY_TEXT, GUEST_THROTTLED_TEXT, RateLimitedError } from "@/lib/rateLimit";
import { useResponsive } from "@/hooks/useResponsive";
import { SifterButton, TOUCH_TARGET_MIN } from "@/components/ui";
import { LevelUpLogo } from "@/components/brand/LevelUpLogo";
import {
  AuthField,
  ErrorNote,
  InfoNote,
  LegalFooter,
  TermsModal,
  PrivacyModal,
} from "@/screens/auth/authShared";

/**
 * A disabled button can drop keyboard focus (web). When the wait ends, put
 * focus back on the guest button, but only if focus was on it or had fallen to
 * the page body: never pull focus away from a field the user moved on to.
 * Native has no keyboard focus to restore; screen-reader focus is left alone.
 */
function restoreGuestFocus(node: any) {
  if (Platform.OS !== "web" || typeof document === "undefined" || typeof node?.focus !== "function") return;
  const active = document.activeElement;
  if (!active || active === document.body || active === node) node.focus();
}

type Mode = "welcome" | "login" | "connecting";

export default function AuthScreen({ initialMode = "login" }: { initialMode?: Exclude<Mode, "connecting"> }) {
  const router = useRouter();
  const params = useLocalSearchParams<{ claim?: string | string[]; school_code?: string | string[] }>();
  const { colors, isDark } = useTheme();
  const { user, signInEmail, signInGuest } = useAuth();
  const resp = useResponsive();
  const isDesktop = resp.isDesktop && resp.isWeb;

  // This screen is the login form only. The shared auth entry lives at `/`.
  const [mode, setMode] = useState<Mode>(initialMode);
  const sessionNotice = useSignInNotice(mode === "login");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [schoolCode, setSchoolCode] = useState(() => {
    const value = params.school_code;
    return (Array.isArray(value) ? value[0] : value) ?? "";
  });
  // From a school's login card. It stays in the address until it is used or cleared.
  const linkClaim = normaliseClaimCode(params.claim);
  const [claimCode, setClaimCode] = useState(linkClaim);
  const [error, setError] = useState("");
  const [emailLoading, setEmailLoading] = useState(false);
  const [guestLoading, setGuestLoading] = useState(false);
  // Seconds left before guest creation may be retried after a 429; null = not throttled.
  const [guestCooldown, setGuestCooldown] = useState<number | null>(null);
  // Polite live-region text, set once when the cooldown ends (not per second).
  const [guestAnnouncement, setGuestAnnouncement] = useState("");
  // Shown in place of the "wait a moment" error once the cooldown ends; cleared by the next action.
  const [guestReadyNote, setGuestReadyNote] = useState("");
  const guestButtonRef = useRef<any>(null);
  const [showTerms, setShowTerms] = useState(false);
  const [showPrivacy, setShowPrivacy] = useState(false);
  const [showSignupGuard, setShowSignupGuard] = useState(false);

  const cardAnim = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (Platform.OS === "web") {
      cardAnim.setValue(1);
      return;
    }
    Animated.timing(cardAnim, {
      toValue: 1,
      duration: 420,
      useNativeDriver: true,
    }).start();
  }, [cardAnim]);

  const cardStyle = Platform.OS === "web"
    ? undefined
    : {
        opacity: cardAnim,
        transform: [
          {
            translateY: cardAnim.interpolate({
              inputRange: [0, 1],
              outputRange: [24, 0],
            }),
          },
        ],
      };

  const resetLoginFields = () => {
    setEmail("");
    setPassword("");
    setSchoolCode("");
    setClaimCode("");
  };

  // Login credentials are intentionally ephemeral. This also handles browser
  // back/forward and native navigation where the route may remain mounted.
  useFocusEffect(
    useCallback(() => {
      return () => resetLoginFields();
    }, []),
  );
  // Leaving the page clears the form; the link's code is filled in again on return.
  useFocusEffect(
    useCallback(() => {
      if (linkClaim) setClaimCode(linkClaim);
    }, [linkClaim]),
  );
  const handleClaimChange = (value: string) => {
    setClaimCode(value.toUpperCase());
    if (!value.trim() && linkClaim) router.setParams({ claim: undefined });
  };

  const goToSignup = () => {
    const next = withClaimCode("/(auth)/signup", claimCode);
    setError("");
    resetLoginFields();
    setShowSignupGuard(false);
    // Replace the auth state so an old reset URL cannot remain in the browser
    // history when the user switches to account creation.
    router.replace(next as any);
  };

  const requestSignup = () => {
    if (mode === "login" && (email.trim() || password.trim())) {
      setShowSignupGuard(true);
      return;
    }
    goToSignup();
  };

  const goToWelcome = () => {
    const next = withClaimCode("/", claimCode);
    setError("");
    resetLoginFields();
    setShowSignupGuard(false);
    router.replace(next as any);
  };

  // Android reads the polite live region; VoiceOver ignores accessibilityLiveRegion,
  // so on iOS the same text goes through an explicit announcement.
  const announceGuest = useCallback((text: string) => {
    setGuestAnnouncement(text);
    if (Platform.OS === "ios") AccessibilityInfo.announceForAccessibility(text);
  }, []);

  useEffect(() => {
    if (guestCooldown === null) return;
    if (guestCooldown <= 0) {
      // The cooldown belongs to the welcome screen. If the user has moved on to
      // log in, expiry must not wipe their login error or announce anything.
      if (mode !== "welcome") return;
      // The wait is over: the "wait a moment" text is now stale, so it is
      // replaced (not just removed) and announced once.
      setError("");
      setGuestReadyNote(GUEST_READY_TEXT);
      announceGuest(GUEST_READY_TEXT);
      restoreGuestFocus(guestButtonRef.current);
      return;
    }
    const id = setTimeout(() => setGuestCooldown((s) => (s === null ? null : s - 1)), 1000);
    return () => clearTimeout(id);
  }, [guestCooldown, mode, announceGuest]);

  const handleGuest = async () => {
    if (guestLoading || (guestCooldown !== null && guestCooldown > 0)) return;
    setError("");
    setGuestAnnouncement("");
    setGuestReadyNote("");
    // The button stays mounted (and keeps focus) while the retry is in flight.
    // Guest entry is not a login submission. Clear any credentials the user
    // may have typed before navigating so the browser does not interpret the
    // guest action as a successful credential submission or offer to save it.
    const guestClaim = normaliseClaimCode(claimCode);
    resetLoginFields();
    setGuestLoading(true);
    try {
      await signInGuest();
      // A guest cannot use a claim code. My school shows it and offers an account.
      router.replace((guestClaim ? withClaimCode(`${CLAIM_HREF}?from=guest`, guestClaim) : "/(tabs)/explore") as any);
    } catch (e) {
      setClaimCode(guestClaim);
      if (e instanceof RateLimitedError) {
        setGuestCooldown(e.retryAfterSeconds);
        setError(GUEST_THROTTLED_TEXT);
        // The alert role is not read by VoiceOver, so announce it explicitly.
        if (Platform.OS === "ios") AccessibilityInfo.announceForAccessibility(GUEST_THROTTLED_TEXT);
      } else {
        setGuestCooldown(null);
        setError(friendlyLoginError(e, "Could not continue as guest."));
      }
    } finally {
      setGuestLoading(false);
    }
  };

  const handleLogin = async () => {
    if (emailLoading) return;
    setError("");
    setGuestReadyNote("");
    const normalizedEmail = email.trim();
    if (!normalizedEmail) {
      setError("Enter your email address.");
      return;
    }
    if (!isValidEmail(normalizedEmail)) {
      setError("Enter a valid email address, such as name@example.com.");
      return;
    }
    if (!password) {
      setError("Enter your password.");
      return;
    }
    setEmailLoading(true);
    try {
      await signInEmail(normalizedEmail, password);
      if (schoolCode.trim()) {
        try { await studentAccountApi.affiliate(schoolCode.trim()); } catch { /* login remains successful; code can be linked later */ }
      }
      // A claim link opened by a teacher must not move the student's account into the teacher's.
      const signedIn = claimCode.trim() ? await getSavedSessionProfile<{ account_type?: AccountType }>() : null;
      if (claimCode.trim() && !isAdminAccount(signedIn?.account_type)) {
        try {
          await studentAccountApi.claim({ code: claimCode.trim() });
          router.replace("/(tabs)/home");
        } catch {
          router.replace(withClaimCode(CLAIM_HREF, claimCode) as any);
        }
      }
      // No navigation here: `/` and the auth layout send each account type to
      // its own home. Going to the student Home from here overrode that and
      // left admins on it.
    } catch (e) {
      setError(friendlyLoginError(e));
    } finally {
      setEmailLoading(false);
    }
  };

  if (mode === "connecting") {
    return (
      <View style={[styles.screen, { backgroundColor: colors.surface.base }]}>
        <ActivityIndicator color={Brand.primary} size="large" />
        <Text
          style={[
            styles.connectingText,
            { color: colors.textRole.secondary },
            CompassFonts.bodyMedium,
          ]}
        >
          Signing you in...
        </Text>
      </View>
    );
  }

  const gradient: [string, string] = isDark
    ? ["#0B0B10", "#13100A"]
    : [colors.surface.base, colors.surface.subtle];

  if (mode === "welcome") {
    return (
      <View style={[styles.screen, { backgroundColor: colors.surface.base }]}>
        <LinearGradient colors={gradient} style={StyleSheet.absoluteFill} />
        <View style={[styles.splitContainer, isDesktop && styles.splitWide]}>
          {isDesktop ? (
            <View
              style={[
                styles.brandPanel,
                { backgroundColor: colors.surface.sunken },
              ]}
            >
              <View style={styles.brandPanelContent}>
                <LevelUpLogo size={80} />
                <Text
                  accessibilityRole="header"
                  style={[
                    styles.brandHeadline,
                    { color: colors.textRole.primary },
                    CompassFonts.displayBold,
                  ]}
                >
                  Every career has{"\n"}a route.{"\n"}See yours.
                </Text>
                <Text
                  style={[
                    styles.brandSub,
                    { color: colors.textRole.muted },
                    CompassFonts.body,
                  ]}
                >
                  Career intelligence for every Nigerian starting point.
                </Text>
              </View>
            </View>
          ) : null}

          <ScrollView
            contentContainerStyle={[
              styles.welcomeContent,
              isDesktop && styles.welcomeContentWide,
            ]}
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}
          >
            <Animated.View
              style={[
                styles.card,
                {
                  backgroundColor: colors.surface.raised,
                  borderColor: colors.borderRole.subtle,
                },
                cardStyle,
              ]}
            >
              {!isDesktop ? (
                <View style={styles.logoWrap}>
                  <LevelUpLogo size={48} />
                  <Text
                    style={[
                      styles.brand,
                      { color: colors.textRole.primary },
                      CompassFonts.displayBold,
                    ]}
                  >
                    {Brand.name}
                  </Text>
                </View>
              ) : null}

              <Text
                style={[
                  styles.eyebrow,
                  { color: colors.textRole.muted },
                  CompassFonts.bodyBold,
                ]}
              >
                CAREER INTELLIGENCE
              </Text>
              {/* The desktop brand panel has the page heading; phones do not show it. */}
              <Text
                accessibilityRole={isDesktop ? undefined : "header"}
                style={[
                  styles.tagline,
                  { color: colors.textRole.secondary },
                  CompassFonts.bodyMedium,
                ]}
              >
                Every programme has a route. See yours.
              </Text>

              <View style={styles.featureList}>
                {[
                  "Map your programme to real career routes",
                  "Explore before you set up a profile",
                  "Return to your progress when you are ready",
                ].map((item) => (
                  <View
                    key={item}
                    style={[
                      styles.featureItem,
                      {
                        backgroundColor: colors.surface.subtle,
                        borderColor: colors.borderRole.subtle,
                      },
                    ]}
                  >
                    <Text
                      style={[
                        styles.featureText,
                        { color: colors.textRole.secondary },
                        CompassFonts.body,
                      ]}
                    >
                      {item}
                    </Text>
                  </View>
                ))}
              </View>

              <View style={styles.btnGroup}>
                <SifterButton
                  label="Create account"
                  onPress={goToSignup}
                  variant="primary"
                  color={Brand.primary}
                  size="lg"
                  fullWidth
                />
                <SifterButton
                  label="Log in"
                  onPress={() => {
                    setError("");
                    setGuestReadyNote("");
                    resetLoginFields();
                    setClaimCode(linkClaim);
                    setMode("login");
                  }}
                  variant="ghost"
                  size="lg"
                  fullWidth
                />
                <View
                  style={[
                    styles.authDivider,
                    { borderTopColor: colors.borderRole.subtle },
                  ]}
                >
                  <Text
                    style={[
                      styles.authDividerText,
                      { color: colors.textRole.muted },
                      CompassFonts.body,
                    ]}
                  >
                    Explore without setup
                  </Text>
                </View>
                <SifterButton
                  label={
                    guestCooldown === null
                      ? "Continue as Guest"
                      : guestCooldown > 0
                        ? `Try again in ${guestCooldown}s`
                        : "Try again"
                  }
                  onPress={handleGuest}
                  buttonRef={guestButtonRef}
                  loading={guestLoading}
                  disabled={guestCooldown !== null && guestCooldown > 0}
                  variant="ghost"
                  size="lg"
                  fullWidth
                />
              </View>

              <ErrorNote message={error} alert={guestCooldown !== null} />
              <InfoNote message={guestReadyNote} />
              <Text
                accessibilityLiveRegion="polite"
                accessibilityRole="text"
                style={styles.srOnly}
                testID="guest-announcement"
              >
                {guestAnnouncement}
              </Text>
            </Animated.View>

            <LegalFooter
              action="continuing"
              agreement={false}
              onShowTerms={() => setShowTerms(true)}
              onShowPrivacy={() => setShowPrivacy(true)}
            />
          </ScrollView>
        </View>

        <TermsModal visible={showTerms} onClose={() => setShowTerms(false)} />
        <PrivacyModal visible={showPrivacy} onClose={() => setShowPrivacy(false)} />
      </View>
    );
  }

  return (
    <View style={[styles.screen, { backgroundColor: colors.surface.base }]}>
      <LinearGradient colors={gradient} style={StyleSheet.absoluteFill} />
      <SafeAreaView style={{ flex: 1 }}>
        <KeyboardAvoidingView
          style={{ flex: 1 }}
          behavior={Platform.OS === "ios" ? "padding" : "height"}
        >
          <ScrollView
            contentContainerStyle={styles.formContent}
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}
          >
            <Animated.View
              style={[
                styles.card,
                {
                  backgroundColor: colors.surface.raised,
                  borderColor: colors.borderRole.subtle,
                },
                cardStyle,
              ]}
            >
              <TouchableOpacity
                accessibilityRole="button"
                onPress={goToWelcome}
                style={styles.backBtn}
                hitSlop={8}
              >
                <Text
                  style={[
                    styles.backText,
                    { color: colors.accentRole.action },
                    CompassFonts.bodyBold,
                  ]}
                >
                  Back
                </Text>
              </TouchableOpacity>

              <Text
                accessibilityRole="header"
                style={[
                  styles.formTitle,
                  { color: colors.textRole.primary },
                  CompassFonts.displayBold,
                ]}
              >
                Welcome back
              </Text>
              <Text
                style={[
                  styles.formSub,
                  { color: colors.textRole.secondary },
                  CompassFonts.body,
                ]}
              >
                Log in to see what is saved to your account.
              </Text>

              {sessionNotice ? (
                <Text
                  role="status"
                  accessibilityLiveRegion="polite"
                  style={[styles.formSub, { color: colors.textRole.secondary }, CompassFonts.body]}
                >
                  {sessionNotice}
                </Text>
              ) : null}

              {user?.auth_provider === "guest" ? (
                <Text style={[styles.formSub, { color: colors.textRole.secondary }, CompassFonts.body]}>
                  {guestNote("sign-in", guestSaveName())}
                </Text>
              ) : null}
              {linkClaim && normaliseClaimCode(claimCode) === linkClaim ? (
                <Text style={[styles.formSub, { color: colors.textRole.secondary }, CompassFonts.body]}>
                  {CLAIM_SIGN_IN_NOTE}
                </Text>
              ) : null}
              <ErrorNote message={error} />

              <AuthField
                label="Email address"
                value={email}
                onChangeText={setEmail}
                keyboardType="email-address"
                placeholder="you@example.com"
                autoFocus
                autoComplete="email"
                onSubmit={handleLogin}
              />

              <AuthField
                label="Password"
                value={password}
                onChangeText={setPassword}
                secure
                placeholder="Password"
                autoComplete="current-password"
                onSubmit={handleLogin}
              />
              <AuthField
                label="School code (optional)"
                value={schoolCode}
                onChangeText={(value) => setSchoolCode(value.toUpperCase())}
                placeholder="SCHOOL-XXXXXXXX"
                hint="Link your account to your school after signing in."
                onSubmit={handleLogin}
              />
              <AuthField
                label="Student claim code (optional)"
                value={claimCode}
                onChangeText={handleClaimChange}
                placeholder="SCHOOL-SS1-XXXXXXXX"
                hint="Use this if your school already created your student account."
                onSubmit={handleLogin}
              />

              <TouchableOpacity
                accessibilityRole="link"
                style={{ alignSelf: "flex-end", minHeight: TOUCH_TARGET_MIN, justifyContent: "center" }}
                onPress={() =>
                  router.replace(withClaimCode("/(auth)/forgot-password?intent=reset", claimCode) as any)
                }
                hitSlop={8}
              >
                <Text
                  style={[
                    {
                      fontSize: FontSize.sm,
                      color: colors.accentRole.action,
                    },
                    CompassFonts.bodyBold,
                  ]}
                >
                  Forgot password?
                </Text>
              </TouchableOpacity>

              <SifterButton
                label="Log in"
                onPress={handleLogin}
                loading={emailLoading}
                variant="track"
                color={Brand.primary}
                size="lg"
                fullWidth
              />

              <TouchableOpacity
                accessibilityRole="button"
                style={{ alignSelf: "center", minHeight: TOUCH_TARGET_MIN, justifyContent: "center" }}
                onPress={requestSignup}
                hitSlop={8}
              >
                <Text
                  style={[
                    {
                      fontSize: FontSize.md,
                      color: colors.accentRole.action,
                    },
                    CompassFonts.bodyBold,
                  ]}
                >
                  Don&apos;t have an account? Create one
                </Text>
              </TouchableOpacity>

            </Animated.View>

            <LegalFooter
              action="logging in"
              agreement={false}
              onShowTerms={() => setShowTerms(true)}
              onShowPrivacy={() => setShowPrivacy(true)}
            />
          </ScrollView>
        </KeyboardAvoidingView>
      </SafeAreaView>

      <TermsModal visible={showTerms} onClose={() => setShowTerms(false)} />
      <PrivacyModal visible={showPrivacy} onClose={() => setShowPrivacy(false)} />
      <Modal
        visible={showSignupGuard}
        transparent
        animationType="fade"
        onRequestClose={() => setShowSignupGuard(false)}
      >
        <View style={styles.modalBackdrop}>
          <View
            style={[
              styles.modalCard,
              {
                backgroundColor: colors.surface.raised,
                borderColor: colors.borderRole.subtle,
              },
            ]}
          >
            <Text
              style={[
                styles.modalTitle,
                { color: colors.textRole.primary },
                CompassFonts.displayBold,
              ]}
            >
              Create an account instead?
            </Text>
            <Text
              style={[
                styles.modalBody,
                { color: colors.textRole.secondary },
                CompassFonts.body,
              ]}
            >
              For your privacy, account creation starts on a fresh form.
            </Text>
            <View style={styles.modalActions}>
              <SifterButton
                label="Stay on login"
                onPress={() => setShowSignupGuard(false)}
                variant="ghost"
                size="md"
              />
              <SifterButton
                label="Continue to create account"
                onPress={goToSignup}
                variant="track"
                color={Brand.primary}
                size="md"
              />
            </View>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  // Visually hidden but still exposed to assistive technology.
  srOnly: { position: "absolute", width: 1, height: 1, overflow: "hidden", opacity: 0 },
  screen: { flex: 1 },
  splitContainer: { flex: 1 },
  splitWide: { flexDirection: "row" },
  brandPanel: { width: "50%", justifyContent: "center", alignItems: "center" },
  brandPanelContent: {
    maxWidth: 400,
    padding: Spacing.huge,
    gap: Spacing.xl,
  },
  brandHeadline: {
    fontSize: FontSize.hero,
    lineHeight: FontSize.hero * 1.15,
  },
  brandSub: {
    fontSize: FontSize.lg,
    lineHeight: FontSize.lg * 1.5,
  },
  welcomeContent: {
    flexGrow: 1,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: Spacing.xl,
    paddingVertical: Spacing.xxxl,
  },
  welcomeContentWide: { width: "50%" },
  formContent: {
    flexGrow: 1,
    justifyContent: "center",
    paddingHorizontal: Spacing.xl,
    paddingVertical: Spacing.xxxl,
    alignItems: "center",
  },
  card: {
    width: "100%",
    maxWidth: 440,
    borderWidth: 1,
    borderRadius: Radius.xl,
    padding: Spacing.xl,
    gap: Spacing.md,
  },
  logoWrap: { alignItems: "center", gap: Spacing.sm },
  brand: { fontSize: FontSize.xxl, fontWeight: "900" },
  eyebrow: {
    fontSize: FontSize.xs,
    letterSpacing: 0,
    textTransform: "uppercase",
  },
  tagline: { fontSize: FontSize.md, lineHeight: FontSize.md * 1.5 },
  featureList: { gap: Spacing.sm },
  featureItem: {
    borderWidth: 1,
    borderRadius: Radius.md,
    padding: Spacing.md,
  },
  featureText: { fontSize: FontSize.sm, lineHeight: FontSize.sm * 1.45 },
  btnGroup: { gap: Spacing.sm },
  authDivider: {
    borderTopWidth: StyleSheet.hairlineWidth,
    alignItems: "center",
    marginVertical: Spacing.xs,
    paddingTop: Spacing.sm,
  },
  authDividerText: { fontSize: FontSize.xs },
  connectingText: { marginTop: Spacing.md, fontSize: FontSize.md },
  backBtn: {
    alignSelf: "flex-start",
    minHeight: TOUCH_TARGET_MIN,
    minWidth: TOUCH_TARGET_MIN,
    justifyContent: "center",
  },
  backText: { fontSize: FontSize.sm },
  formTitle: { fontSize: FontSize.xxl, lineHeight: FontSize.xxl * 1.15 },
  formSub: { fontSize: FontSize.sm, lineHeight: FontSize.sm * 1.5 },
  modalBackdrop: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.45)",
    justifyContent: "center",
    padding: Spacing.xl,
  },
  modalCard: {
    width: "100%",
    maxWidth: 420,
    alignSelf: "center",
    borderWidth: 1,
    borderRadius: Radius.lg,
    padding: Spacing.xl,
    gap: Spacing.md,
  },
  modalTitle: { fontSize: FontSize.xl },
  modalBody: { fontSize: FontSize.sm, lineHeight: FontSize.sm * 1.5 },
  modalActions: {
    flexDirection: "row",
    justifyContent: "flex-end",
    flexWrap: "wrap",
    gap: Spacing.sm,
  },
});
