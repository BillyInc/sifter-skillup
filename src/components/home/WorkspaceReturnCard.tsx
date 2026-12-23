/**
 * The way back to the organisation workspace from the student Home.
 *
 * Shown to an administrator or educator, and to someone whose account was
 * turned into a student account while they still hold a seat: the server knows
 * the seat and gives the account its workspace back when asked.
 */
import React, { useEffect, useState } from "react";
import { ActivityIndicator, Text, TouchableOpacity, View } from "react-native";
import { useRouter } from "expo-router";
import { useAuth } from "@/hooks/useAuth";
import { isAdminAccount, type AccountType } from "@/lib/accountType";
import { adminData } from "@/lib/adminData";
import { adminHomeForProfile } from "@/lib/adminAudience";
import { API } from "@/lib/api";
import { getEducatorProfile } from "@/lib/educatorProfile";
import { checkedWriteHeaders } from "@/lib/onboardingDraft";
import { clearProfessional } from "@/lib/professionalStack";
import { CompassFonts, useTheme } from "@/theme";
import { homeStyles as styles } from "./StageHome";

export const WORKSPACE_RETURN_LABEL = "Back to my workspace";
export const WORKSPACE_RETURN_ERROR = "We could not open your workspace. Please try again.";

export function WorkspaceReturnCard() {
  const { colors } = useTheme();
  const { user, refreshUser } = useAuth();
  const router = useRouter();
  const isAdmin = isAdminAccount(user?.account_type as AccountType | undefined);
  /** The organisation this account still has a seat in, although it is a student account now. */
  const [seatIn, setSeatIn] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (!user?.id || isAdmin) return undefined;
    let active = true;
    void adminData.getMyOrganization().then((state) => {
      if (active && state.status === "real" && state.data) setSeatIn(state.data.officialName || state.data.name);
    });
    return () => { active = false; };
  }, [isAdmin, user?.id]);

  if (!isAdmin && seatIn === null) return null;

  const open = async () => {
    if (busy) return;
    setBusy(true);
    setFailed(false);
    try {
      if (!isAdmin) {
        // The server decides the type from the seat, not from this request.
        await API.completeOnboarding({ account_type: "institution_admin" }, await checkedWriteHeaders(user?.id));
        // As when an organisation is set up: an administrator keeps no work stack.
        await clearProfessional(user?.id);
        await refreshUser();
      }
      router.replace(adminHomeForProfile(await getEducatorProfile(user?.id).catch(() => null)) as never);
    } catch {
      setFailed(true);
    } finally {
      setBusy(false);
    }
  };

  return (
    <View
      testID="workspace-return"
      style={[styles.primary, { backgroundColor: colors.surface.raised, borderColor: colors.borderRole.subtle }]}
    >
      <Text style={[styles.title, { color: colors.textRole.primary }, CompassFonts.displayBold]}>
        {isAdmin ? "You are on the student side" : "You still have a workspace"}
      </Text>
      <Text style={[styles.body, { color: colors.textRole.secondary }, CompassFonts.body]}>
        {isAdmin
          ? "Your students and guidance tools are in your organisation workspace."
          : `Your account is still part of ${seatIn || "an organisation"}, but it opens as a student account. You can switch it back.`}
      </Text>
      <TouchableOpacity
        accessibilityRole="button"
        accessibilityState={{ disabled: busy, busy }}
        disabled={busy}
        onPress={() => void open()}
        style={{ minHeight: 44, justifyContent: "center", alignSelf: "flex-start" }}
      >
        {busy
          ? <ActivityIndicator accessibilityLabel="Opening your workspace" color={colors.accentRole.action} />
          : <Text style={[styles.editText, { color: colors.accentRole.action }, CompassFonts.bodyBold]}>{WORKSPACE_RETURN_LABEL}</Text>}
      </TouchableOpacity>
      {failed ? (
        <Text accessibilityRole="alert" accessibilityLiveRegion="assertive" style={[styles.body, { color: colors.textRole.primary }, CompassFonts.body]}>
          {WORKSPACE_RETURN_ERROR}
        </Text>
      ) : null}
    </View>
  );
}
