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
  Modal,
  Platform,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { useFocusEffect, useLocalSearchParams, useRouter } from "expo-router";
import {
  Brand,
  CompassFonts,
  useTheme,
} from "@/theme";
import { useAuth } from "@/hooks/useAuth";
import { useSignInNotice } from "@/lib/signInNotice";
import { studentAccountApi } from "@/lib/provisioningData";
import { CLAIM_HREF, CLAIM_SIGN_IN_NOTE, normaliseClaimCode, withClaimCode } from "@/lib/claimLink";
import { isAdminAccount, type AccountType } from "@/lib/accountType";
import { getSavedSessionProfile } from "@/lib/sessionProfile";
import { guestSaveName } from "@/lib/guestSave";
import { useSharedLink } from "@/lib/sharedLink";
import { friendlyLoginError, guestNote, isValidEmail } from "@/lib/authMessages";
import { GUEST_READY_TEXT, GUEST_THROTTLED_TEXT, RateLimitedError } from "@/lib/rateLimit";
import { SifterButton, TOUCH_TARGET_MIN } from "@/components/ui";
import {
  AuthDisclosure,
  AuthField,
  AuthHeading,
  AuthNote,
  AuthScaffold,
  AuthSwitch,
  ErrorNote,
  InfoNote,
  LegalFooter,
  TermsModal,
  PrivacyModal,
} from "@/screens/auth/authShared";
import { EXAMPLE_FIELD, VisitorLimits, VisitorStart } from "@/screens/auth/VisitorStart";
import { makeExploreNav, TABS_EXPLORE_BASE } from "@/lib/exploreNav";
import { exploreQueryHref } from "@/lib/exploreQuery";
import { openMySubjects, type ExploreStart } from "@/lib/exploreEntry";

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
  const { colors } = useTheme();
  const { user, signInEmail, signInGuest } = useAuth();

  // This screen is the login form only. The shared auth entry lives at `/`.
  const [mode, setMode] = useState<Mode>(initialMode);
  const sessionNotice = useSignInNotice(mode === "login");
  // Someone who opened a link to an Explore page can see it as a guest (OpenSharedLink).
  // A session that ended belongs to an account: that person logs in again.
  const linkOpenToGuests = /^\/explore([/?]|$)/.test(useSharedLink() ?? "") && !user && !sessionNotice;
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [schoolCode, setSchoolCode] = useState(() => {
    const value = params.school_code;
    return (Array.isArray(value) ? value[0] : value) ?? "";
  });
  // From a school's login card. It stays in the address until it is used or cleared.
  const linkClaim = normaliseClaimCode(params.claim);
  const [claimCode, setClaimCode] = useState(linkClaim);
  // Until it is opened or closed by hand, the section opens when there is a code in it.
  const [codesChoice, setCodesOpen] = useState<boolean | null>(null);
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
      // The cooldown belongs to the guest button. If the user has moved on to
      // log in, expiry must not wipe their login error or announce anything.
      if (mode !== "welcome" && !linkOpenToGuests) return;
      // The wait is over: the "wait a moment" text is now stale, so it is
      // replaced (not just removed) and announced once.
      setError((shown) => (mode === "welcome" || shown === GUEST_THROTTLED_TEXT ? "" : shown));
      setGuestReadyNote(GUEST_READY_TEXT);
      announceGuest(GUEST_READY_TEXT);
      restoreGuestFocus(guestButtonRef.current);
      return;
    }
    const id = setTimeout(() => setGuestCooldown((s) => (s === null ? null : s - 1)), 1000);
    return () => clearTimeout(id);
  }, [guestCooldown, mode, linkOpenToGuests, announceGuest]);

  // What the visitor asked for. Kept when it has to be tried again after a wait.
  const wanted = useRef<((page: { push: (href: never) => void }) => void) | null>(null);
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
      if (guestClaim) router.replace(withClaimCode(`${CLAIM_HREF}?from=guest`, guestClaim) as any);
      else if (wanted.current) wanted.current({ push: (href) => router.replace(href) });
      else router.replace(TABS_EXPLORE_BASE as any);
      wanted.current = null;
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

  const explore = makeExploreNav(TABS_EXPLORE_BASE);
  const look = (open: NonNullable<typeof wanted.current>) => {
    if (guestLoading) return;
    wanted.current = open;
    void handleGuest();
  };
  const startWith = (start: ExploreStart["key"]) => look((page) => {
    if (start === "subjects") openMySubjects(page, explore as never, null);
    else explore.skillsMatcher(page as never);
  });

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
      <View style={[styles.connecting, { backgroundColor: colors.surface.base }]}>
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

  const legalModals = (
    <>
      <TermsModal visible={showTerms} onClose={() => setShowTerms(false)} />
      <PrivacyModal visible={showPrivacy} onClose={() => setShowPrivacy(false)} />
    </>
  );

  const guestButton = (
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
  );
  const guestStatus = (
    <>
      <InfoNote message={guestReadyNote} />
      <Text
        accessibilityLiveRegion="polite"
        accessibilityRole="text"
        style={styles.srOnly}
        testID="guest-announcement"
      >
        {guestAnnouncement}
      </Text>
    </>
  );

  if (mode === "welcome") {
    return (
      <>
        <AuthScaffold hero>
          <VisitorStart
            onSearch={(text) => look((page) => page.push(exploreQueryHref(TABS_EXPLORE_BASE, { text, scope: "all" }) as never))}
            onStart={startWith}
            onExample={() => look((page) => explore.domain(page as never, EXAMPLE_FIELD.id))}
          />
          <ErrorNote message={error} alert={guestCooldown !== null} />
          {guestStatus}
          {guestLoading || guestCooldown !== null ? guestButton : null}
          <View style={[styles.actions, styles.accounts, { borderTopColor: colors.borderRole.subtle }]}>
            <SifterButton
              label="Log in"
              onPress={() => {
                setError("");
                setGuestReadyNote("");
                resetLoginFields();
                setClaimCode(linkClaim);
                setMode("login");
              }}
              variant="track"
              color={Brand.primary}
              size="lg"
              fullWidth
            />
            <SifterButton label="Create account" onPress={goToSignup} variant="ghost" size="lg" fullWidth />
            <TouchableOpacity accessibilityRole="link" onPress={goToSignup} style={styles.school}>
              <Text style={[styles.link, { color: colors.accentRole.action }, CompassFonts.bodyBold]}>I represent a school or institution</Text>
            </TouchableOpacity>
          </View>
          <VisitorLimits />
          <LegalFooter
            action="continuing"
            agreement={false}
            onShowTerms={() => setShowTerms(true)}
            onShowPrivacy={() => setShowPrivacy(true)}
          />
        </AuthScaffold>
        {legalModals}
      </>
    );
  }

  const codesOpen = codesChoice ?? Boolean(schoolCode || claimCode);

  return (
    <>
      <AuthScaffold>
        <AuthHeading title="Welcome back" body="Log in to see what is saved to your account." onBack={goToWelcome} />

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
        <View>
          <AuthField
            label="Password"
            value={password}
            onChangeText={setPassword}
            secure
            placeholder="Password"
            autoComplete="current-password"
            onSubmit={handleLogin}
          />
          <TouchableOpacity
            accessibilityRole="link"
            style={styles.forgot}
            onPress={() =>
              router.replace(withClaimCode("/(auth)/forgot-password?intent=reset", claimCode) as any)
            }
          >
            <Text style={[styles.link, { color: colors.accentRole.action }, CompassFonts.bodyBold]}>
              Forgot password?
            </Text>
          </TouchableOpacity>
        </View>

        <AuthDisclosure label="My school gave me a code" open={codesOpen} onToggle={() => setCodesOpen(!codesOpen)}>
          <AuthField
            label="School code (optional)"
            value={schoolCode}
            onChangeText={(value) => { setCodesOpen(true); setSchoolCode(value.toUpperCase()); }}
            placeholder="SCHOOL-XXXXXXXX"
            hint="Link your account to your school after signing in."
            onSubmit={handleLogin}
          />
          <AuthField
            label="Student claim code (optional)"
            value={claimCode}
            onChangeText={(value) => { setCodesOpen(true); handleClaimChange(value); }}
            placeholder="SCHOOL-SS1-XXXXXXXX"
            hint="Use this if your school already created your student account."
            onSubmit={handleLogin}
          />
        </AuthDisclosure>

        <ErrorNote message={error} />
        <SifterButton
          label="Log in"
          onPress={handleLogin}
          loading={emailLoading}
          variant="track"
          color={Brand.primary}
          size="lg"
          fullWidth
        />
        <AuthSwitch question="New to LevelUp?" action="Create an account" onPress={requestSignup} />
        {linkOpenToGuests ? <>
          <View style={[styles.guest, { borderTopColor: colors.borderRole.subtle }]}>
            <AuthNote>You don't need an account to see this page.</AuthNote>
            {guestButton}
          </View>
          {guestStatus}
        </> : null}
        <LegalFooter
          action="logging in"
          agreement={false}
          onShowTerms={() => setShowTerms(true)}
          onShowPrivacy={() => setShowPrivacy(true)}
        />
      </AuthScaffold>
      {legalModals}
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
    </>
  );
}

const styles = StyleSheet.create({
  // Visually hidden but still exposed to assistive technology.
  srOnly: { position: "absolute", width: 1, height: 1, overflow: "hidden", opacity: 0 },
  connecting: { flex: 1, alignItems: "center", justifyContent: "center" },
  connectingText: { marginTop: 12, fontSize: 15 },
  actions: { gap: 12 },
  accounts: { paddingTop: 18, borderTopWidth: 1 },
  school: { minHeight: 44, justifyContent: "center", alignSelf: "center" },
  guest: { gap: 12, paddingTop: 18, borderTopWidth: 1 },
  formSub: { fontSize: 15, lineHeight: 22 },
  forgot: { alignSelf: "flex-end", minHeight: TOUCH_TARGET_MIN, justifyContent: "center" },
  link: { fontSize: 14, lineHeight: 20 },
  modalBackdrop: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.45)",
    justifyContent: "center",
    padding: 20,
  },
  modalCard: {
    width: "100%",
    maxWidth: 420,
    alignSelf: "center",
    borderWidth: 1,
    borderRadius: 14,
    padding: 20,
    gap: 12,
  },
  modalTitle: { fontSize: 20, lineHeight: 26 },
  modalBody: { fontSize: 15, lineHeight: 22 },
  modalActions: {
    flexDirection: "row",
    justifyContent: "flex-end",
    flexWrap: "wrap",
    gap: 8,
  },
});
