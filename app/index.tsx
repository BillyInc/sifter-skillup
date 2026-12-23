import React, { useEffect, useMemo, useState } from "react";
import AsyncStorage from "@react-native-async-storage/async-storage";
import {
  ActivityIndicator,
  StyleSheet,
  View,
} from "react-native";
import { Redirect } from "expo-router";
import { useAuth } from "@/hooks/useAuth";
import { isAdminAccount, needsLegacyTypeSelection, useEffectiveAccountType } from "../src/lib/accountType";
import { useAdminLanding } from "@/hooks/useAdminLanding";
import { resolvePostAuthHref } from "../src/lib/resumeNavigation";
import {
  Brand,
  Spacing,
  useTheme,
  INTRO_SEEN_KEY,
} from "../src/theme";
import { LevelUpLogo } from "../src/components/brand/LevelUpLogo";
import { IntroCarousel } from "../src/components/brand/IntroCarousel";
import { hasExplicitLogout } from "../src/lib/logoutState";
import AuthScreen from "../src/screens/AuthScreen";
import { WebMainRegion } from "../src/components/shell/WebPageRegions";

export default function LandingPage() {
  const { colors } = useTheme();
  const { user, loading } = useAuth();
  const { accountType, hydrated } = useEffectiveAccountType(user?.account_type, user?.id);
  const { ready: landingReady, adminHref } = useAdminLanding(isAdminAccount(accountType) ? user?.id : null);
  const [introState, setIntroState] = useState<"loading" | "show" | "done" | "logged_out">("loading");

  useEffect(() => {
    Promise.all([hasExplicitLogout(), AsyncStorage.getItem(INTRO_SEEN_KEY)])
      .then(([loggedOut, introSeen]) => setIntroState(loggedOut ? "logged_out" : introSeen === "1" ? "done" : "show"))
      .catch(() => setIntroState("show"));
  }, []);

  const signedInHref = useMemo(() => {
    if (!user) return null;
    if (user.auth_provider === "guest") return "/(tabs)/explore";
    if (needsLegacyTypeSelection(user)) return "/(auth)/onboarding?restart=1";
    if (!user.onboarding_completed) return "/(auth)/onboarding";
    if (isAdminAccount(accountType)) return adminHref;
    return resolvePostAuthHref(user);
  }, [accountType, adminHref, user]);

  if (introState === "loading" || loading || (user && (!hydrated || !landingReady))) {
    return (
      <View style={[styles.loading, { backgroundColor: colors.bg }]}>
        <LevelUpLogo size={96} animated />
        <ActivityIndicator color={Brand.primary} />
      </View>
    );
  }

  if (!user && introState === "show") {
    return <WebMainRegion><IntroCarousel onDone={() => setIntroState("done")} /></WebMainRegion>;
  }

  if (!user && introState === "logged_out") {
    return <WebMainRegion><AuthScreen initialMode="welcome" /></WebMainRegion>;
  }

  if (signedInHref) {
    return <Redirect href={signedInHref as any} />;
  }

  // There is one public auth entry point. The old centred landing page with
  // audience copy duplicated this flow and made browser back navigation land
  // in a different auth experience.
  return <WebMainRegion><AuthScreen initialMode="welcome" /></WebMainRegion>;
}

const styles = StyleSheet.create({
  loading: { flex: 1, alignItems: "center", justifyContent: "center", gap: Spacing.lg },
});
