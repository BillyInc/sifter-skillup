import React, { useMemo } from "react";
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
} from "../src/theme";
import { LevelUpLogo } from "../src/components/brand/LevelUpLogo";
import AuthScreen from "../src/screens/AuthScreen";
import { WebMainRegion } from "../src/components/shell/WebPageRegions";

export default function LandingPage() {
  const { colors } = useTheme();
  const { user, loading } = useAuth();
  const { accountType, hydrated } = useEffectiveAccountType(user?.account_type, user?.id);
  const { ready: landingReady, adminHref } = useAdminLanding(isAdminAccount(accountType) ? user?.id : null);

  const signedInHref = useMemo(() => {
    if (!user) return null;
    if (user.auth_provider === "guest") return "/(tabs)/explore";
    if (needsLegacyTypeSelection(user)) return "/(auth)/onboarding?restart=1";
    if (!user.onboarding_completed) return "/(auth)/onboarding";
    if (isAdminAccount(accountType)) return adminHref;
    return resolvePostAuthHref(user);
  }, [accountType, adminHref, user]);

  if (loading || (user && (!hydrated || !landingReady))) {
    return (
      <View style={[styles.loading, { backgroundColor: colors.bg }]}>
        <LevelUpLogo size={96} animated />
        <ActivityIndicator color={colors.accentRole.action} />
      </View>
    );
  }

  if (signedInHref) {
    return <Redirect href={signedInHref as any} />;
  }

  // The one page every signed-out visitor meets.
  return <WebMainRegion><AuthScreen initialMode="welcome" /></WebMainRegion>;
}

const styles = StyleSheet.create({
  loading: { flex: 1, alignItems: "center", justifyContent: "center", gap: Spacing.lg },
});
