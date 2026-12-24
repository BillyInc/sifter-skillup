/**
 * An invited colleague joins their organisation here, without an access code.
 *
 * An emailed code first proves that the account's address is theirs; only then
 * does the server list the open invitations for it. Before that nothing says
 * whether one exists. The proof is held in memory and lasts half an hour.
 */
import React, { useEffect, useRef, useState } from "react";
import { StyleSheet, Text, TextInput, View } from "react-native";
import { FontSize, Radius, Spacing, useTheme } from "@/theme";
import { SifterButton } from "@/components/ui";
import { adminData } from "@/lib/adminData";
import { API } from "@/lib/api";
import { CANNOT_REACH, isNetworkFailure } from "@/lib/networkFailure";
import { institutionTypeLabel } from "@/lib/adminAudience";
import { seatRoleLabel } from "@/lib/adminSeat";
import { FINISH_ERROR_SESSION_CHANGED, SessionChangedError, checkedWriteHeaders } from "@/lib/onboardingDraft";
import type { JoinedOrganization, ReceivedInvitation, ReceivedInvitations } from "../../types/institution";

type InvitedUser = {
  id: string;
  email?: string | null;
  account_type?: string | null;
  account_type_selected_at?: string | null;
  onboarding_completed?: boolean;
} | null | undefined;

const errorText = (error: unknown, fallback: string) => {
  if (error instanceof SessionChangedError) return FINISH_ERROR_SESSION_CHANGED;
  return isNetworkFailure(error) ? CANNOT_REACH : ((error as Error)?.message || fallback);
};

export function InvitationJoin({
  user,
  onJoined,
  reasonBelow,
}: {
  user: InvitedUser;
  onJoined: (joined: JoinedOrganization) => Promise<void>;
  /** Why no organisation can be set up now, when that is shown below in place of the form. */
  reasonBelow?: string;
}) {
  const { colors } = useTheme();
  const userId = user?.id;
  const email = user?.email?.trim() ?? "";
  // An account already used as a student loses its student pages by joining.
  const isStudent = user?.account_type === "student" && Boolean(user.onboarding_completed || user.account_type_selected_at);

  const [found, setFound] = useState<ReceivedInvitations | null>(null);
  const [codeSent, setCodeSent] = useState(false);
  const [code, setCode] = useState("");
  const [asking, setAsking] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // A refusal to join that was explained below goes when that reason does.
  const [refused, setRefused] = useState(false);
  const [shownBelow, setShownBelow] = useState(reasonBelow);
  if (shownBelow !== reasonBelow) {
    setShownBelow(reasonBelow);
    if (refused && (!reasonBelow || error === shownBelow)) setError(null);
  }
  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; };
  }, []);

  const run = async (work: (headers?: Record<string, string>) => Promise<void>, fallback: string, joining = false) => {
    if (busy) return;
    setBusy(true);
    setRefused(joining);
    setError(null);
    try {
      await work(await checkedWriteHeaders(userId));
    } catch (e) {
      if (!mounted.current) return;
      setError(errorText(e, fallback));
      // The proof ran out, or the invitation died: start again from a new code.
      if ((e as { status?: number } | null)?.status === 403) {
        setFound(null);
        setCodeSent(false);
        setAsking(null);
      }
    } finally {
      if (mounted.current) setBusy(false);
    }
  };

  const sendCode = () => run(async (headers) => {
    await adminData.sendInvitationCode(headers);
    setCode("");
    setCodeSent(true);
  }, "Could not send the code. Please try again.");

  const confirm = () => run(async (headers) => {
    setFound(await adminData.openMyInvitations(code.trim(), headers));
  }, "Could not check the code. Please try again.");

  const join = (invitation: ReceivedInvitation) => run(async (headers) => {
    const { token, ...joined } = await adminData.acceptInvitation(invitation.id, found?.emailProof ?? "", headers);
    // Joining ended every session of this account, the one just used included.
    await checkedWriteHeaders(userId);
    await API.saveToken(token);
    await onJoined(joined);
  }, "Could not accept the invitation. Please try again.", true);

  if (!userId) return null;

  const text = [styles.text, { color: colors.textRole.secondary }];
  const heading = (label: string) => (
    <Text accessibilityRole="header" aria-level={2} style={[styles.heading, { color: colors.textRole.primary }]}>{label}</Text>
  );
  const button = (label: string, onPress: () => void, quiet = false, disabled = false) => (
    <SifterButton
      label={label}
      onPress={onPress}
      loading={busy && !quiet}
      disabled={disabled || (busy && quiet)}
      variant={quiet ? "secondary" : "track"}
      color={colors.accentRole.action}
      fullWidth
    />
  );

  let body: React.ReactNode;
  if (!email) {
    body = <>
      {heading("Invited by your organisation?")}
      <Text style={text}>This account has no email address. Sign up, or sign in, with the address your organisation invited.</Text>
    </>;
  } else if (!found) {
    body = <>
      {heading("Invited by your organisation?")}
      <Text style={text}>
        We email a code to {email} to check it is yours, then show any invitation sent to it. You do not need an access code to join.
      </Text>
      {codeSent ? <>
        <Text style={text}>We sent a code to {email}. Enter it below.</Text>
        <TextInput
          value={code}
          onChangeText={setCode}
          accessibilityLabel="Code from the email"
          placeholder="6-digit code"
          placeholderTextColor={colors.textRole.muted}
          keyboardType="number-pad"
          autoComplete="one-time-code"
          maxLength={6}
          onSubmitEditing={confirm}
          style={[styles.input, { color: colors.textRole.primary, borderColor: colors.borderRole.subtle, backgroundColor: colors.surface.raised }]}
        />
        {button("Show my invitations", confirm, false, code.trim().length !== 6)}
        {button("Send a new code", sendCode, true)}
      </> : button("Email me a code", sendCode)}
    </>;
  } else if (!found.invitations.length) {
    body = <>
      {heading("Invited by your organisation?")}
      <Text style={text}>
        There is no open invitation for {email}. If you were invited at another address, sign in with that one, or ask your organisation to invite this address.
      </Text>
    </>;
  } else {
    body = <>
      {heading(found.invitations.length === 1 ? "You have an invitation" : "You have invitations")}
      {found.invitations.map((invitation) => {
        const asked = asking === invitation.id;
        return (
          <View key={invitation.id} style={styles.invitation}>
            <Text style={[styles.name, { color: colors.textRole.primary }]}>{invitation.organizationName}</Text>
            <Text style={text}>
              {institutionTypeLabel(invitation.organizationType)}. Your role: {seatRoleLabel(invitation.role)}.
            </Text>
            {asked ? <>
              <Text accessibilityRole="alert" style={[styles.text, { color: colors.textRole.primary }]}>
                You use this account as a student. If you join, it becomes a staff account: it opens {invitation.organizationName}&apos;s workspace
                instead of your student pages, and you cannot switch it back yourself. A saved work stack is removed; your other saved work
                stays on the account. To keep your student account, ask to be invited at another email address.
              </Text>
              {button("Change to a staff account and join", () => { void join(invitation); })}
              {button("Stay a student", () => setAsking(null), true)}
            </> : button(`Join ${invitation.organizationName}`, () => {
              setError(null);
              if (isStudent) setAsking(invitation.id);
              else void join(invitation);
            })}
          </View>
        );
      })}
      <Text style={text}>
        Joining signs this account out on your other devices and removes any other way of signing in to it, such as a linked wallet.
      </Text>
      {reasonBelow ? null : <Text style={text}>Not what you want? Set up a different organisation below.</Text>}
    </>;
  }

  return (
    <View style={[styles.panel, { borderColor: colors.borderRole.subtle, backgroundColor: colors.surface.raised }]}>
      {body}
      {error ? (
        <Text accessibilityRole="alert" accessibilityLiveRegion="assertive" style={[styles.text, { color: colors.danger }]}>
          {error === reasonBelow ? "This invitation cannot be accepted yet. The reason is below." : error}
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  panel: { borderWidth: 1, borderRadius: Radius.md, padding: Spacing.lg, gap: Spacing.sm },
  invitation: { gap: Spacing.sm },
  heading: { fontSize: FontSize.lg, fontWeight: "700" },
  name: { fontSize: FontSize.md, fontWeight: "700" },
  text: { fontSize: FontSize.sm, lineHeight: FontSize.sm * 1.5 },
  input: { minHeight: 48, borderWidth: 1, borderRadius: Radius.sm, paddingHorizontal: Spacing.md, fontSize: FontSize.md },
});
