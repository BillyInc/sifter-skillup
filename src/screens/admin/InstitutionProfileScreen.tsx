/**
 * InstitutionProfileScreen — organisation profile + team access.
 *
 * Product decision: the normal Profile tab is a person/account profile. This
 * admin screen is the organisation profile and seat-management surface. Multiple
 * officials from the same school/university/tutorial centre join the same
 * dashboard through institution_members, not by sharing one login.
 */
import React, { useEffect, useMemo, useState } from "react";
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TextInput,
  TouchableOpacity,
} from "react-native";
import {
  useTheme,
  Spacing,
  Radius,
  FontSize,
  CompassFonts,
  webContainer,
} from "@/theme";
import { adminData } from "@/lib/adminData";
import { isValidEmail } from "@/lib/authMessages";
import { SpacePressable, a11yState, radioGroupKeys, webNoTabStop } from "@/components/onboarding/a11y";
import { getEducatorProfile, needsSecurityCode } from "@/lib/educatorProfile";
import { OrganizationProblem } from "@/components/admin/AdminOrganizationGate";
import { useAuth } from "@/hooks/useAuth";
import type { DataState } from "../../types/career";
import type {
  EducatorProfile,
  OrgRole,
  OrganizationTeam,
} from "../../types/institution";
import { AdminShell } from "./AdminShell";
import { ComingSoonPanel } from "./ComingSoonPanel";
import { SectionLabel } from "@/components/careerIntelligence";
import { DeleteAccountSection } from "@/components/admin/DeleteAccountSection";
import { institutionTypeLabel } from "@/lib/adminAudience";
import { ADMIN_NAV_LABELS } from "@/lib/adminNav";

const ROLE_OPTIONS: { value: OrgRole; label: string; body: string }[] = [
  {
    value: "institution_admin",
    label: "Admin",
    body: "Manage profile, verification, team seats and intelligence access.",
  },
  {
    value: "counsellor",
    label: "Counsellor",
    body: "Use guidance intelligence and student-consent workflows.",
  },
  {
    value: "provisioning_manager",
    label: "Provisioning manager",
    body: "Create student claim codes and manage consent-gated rosters.",
  },
  {
    value: "data_viewer",
    label: "Viewer",
    body: "Read aggregate dashboards without changing settings.",
  },
];

export function InstitutionProfileScreen() {
  const { colors } = useTheme();
  const { user } = useAuth();
  const [profile, setProfile] = useState<EducatorProfile | null>(null);
  const [team, setTeam] = useState<DataState<OrganizationTeam>>({
    status: "pending",
    data: null,
  });
  const [problem, setProblem] = useState<"code" | "error" | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [email, setEmail] = useState("");
  const [role, setRole] = useState<OrgRole>("counsellor");
  const [feedback, setFeedback] = useState<string | null>(null);
  const [emailError, setEmailError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    let active = true;
    let failure: "code" | "error" | null = null;
    Promise.all([
      getEducatorProfile(user?.id).catch((error) => { failure = needsSecurityCode(error) ? "code" : "error"; return null; }),
      adminData.getOrganizationTeam(),
    ]).then(
      ([p, t]) => {
        if (!active) return;
        setProblem(failure);
        setProfile(p);
        setTeam(t);
      },
    );
    return () => {
      active = false;
    };
  }, [user?.id, attempt]);

  const canInvite = team.status === "real" ? Boolean(team.data?.canInvite) : false;
  const organization = team.status === "real" ? team.data?.organization ?? null : null;
  const orgName =
    organization?.officialName || organization?.name
      ? organization.officialName || organization.name
      : profile?.organizationName || "Organisation profile";
  const orgType = institutionTypeLabel(organization?.type || profile?.organizationType) || "Not set";
  // No badge without an organisation: "unverified" would describe one that was not read.
  const verification = organization?.verificationStatus || profile?.verificationStatus || null;
  const memberCount = team.status === "real" ? team.data?.members.length ?? 0 : 0;
  // The server keeps answered invitations too. Someone who joined is a member.
  const invites = team.status === "real" ? team.data?.invites ?? [] : [];
  const pendingInvites = invites.filter((i) => i.status === "pending");
  const closedInvites = invites.filter((i) => i.status !== "pending" && i.status !== "accepted");
  const pendingInviteCount = pendingInvites.length;

  const selectedRole = useMemo(
    () => ROLE_OPTIONS.find((r) => r.value === role) ?? ROLE_OPTIONS[1],
    [role],
  );

  const invite = async () => {
    const cleanEmail = email.trim().toLowerCase();
    if (!cleanEmail || submitting) return;
    setFeedback(null);
    if (!isValidEmail(cleanEmail)) {
      setEmailError("Enter a full email address, such as name@school.edu.ng. Nothing was saved.");
      return;
    }
    setEmailError(null);
    setSubmitting(true);
    const res = await adminData.inviteOrganizationMember({
      invitedEmail: cleanEmail,
      role,
    });
    setSubmitting(false);
    if (res.status === "real") {
      setEmail("");
      setFeedback(
        `Invitation saved for ${cleanEmail}. We do not email it, so tell them what to do. ` +
          `New to LevelUp: sign up with this address and choose "Educator / Institution". ` +
          `Already using LevelUp with this address: sign in, open Profile, press "Update your starting point" and choose "Educator / Institution". ` +
          `Then join from the first page. No access code is needed.`,
      );
      const refreshed = await adminData.getOrganizationTeam();
      setTeam(refreshed);
    } else {
      setFeedback(
        res.meta?.notice ??
          "Team invitations will activate after organisation verification is online.",
      );
    }
  };

  return (
    <AdminShell title={ADMIN_NAV_LABELS.profileTeam} eyebrow="Organisation workspace">
      <ScrollView
        style={{ flex: 1, backgroundColor: colors.surface.base }}
        contentContainerStyle={[styles.scroll, webContainer as object]}
        showsVerticalScrollIndicator={false}
      >
        {problem ? <OrganizationProblem needsCode={problem === "code"} onRetry={() => setAttempt((value) => value + 1)} /> : <>
        <View
          style={[
            styles.hero,
            { backgroundColor: colors.surface.raised, borderColor: colors.borderRole.subtle },
          ]}
        >
          <View style={styles.heroCopy}>
            <Text style={[styles.kicker, CompassFonts.bodySemibold, { color: colors.textRole.muted }]}>
              ORGANISATION
            </Text>
            <Text accessibilityRole="header" style={[styles.title, CompassFonts.bodySemibold, { color: colors.textRole.primary }]}>{orgName}</Text>
            <View style={styles.statusLine}>
              <Text style={[styles.lede, { color: colors.textRole.secondary }]}>
                {orgType}
              </Text>
              {verification ? <VerificationBadge status={verification} /> : null}
            </View>
          </View>
          <View style={styles.stats}>
            <Stat label="Members" value={String(memberCount)} />
            <Stat label="Pending" value={String(pendingInviteCount)} />
          </View>
        </View>

        <View
          style={[
            styles.identityPanel,
            { backgroundColor: colors.surface.raised, borderColor: colors.borderRole.subtle },
          ]}
        >
          <SectionLabel>Recorded organisation identity</SectionLabel>
          {organization ? (
            <View style={styles.identityGrid}>
              <IdentityField label="Full name" value={organization.officialName || organization.name} />
              {organization.shortName ? <IdentityField label="Short name" value={organization.shortName} /> : null}
              {organization.address ? <IdentityField label="Address" value={organization.address} /> : null}
              {[organization.city, organization.state, organization.country].some(Boolean) ? (
                <IdentityField
                  label="Location"
                  value={[organization.city, organization.state, organization.country].filter(Boolean).join(", ")}
                />
              ) : null}
              {organization.jambCode ? <IdentityField label="JAMB code" value={organization.jambCode} /> : null}
              {organization.nucCode ? <IdentityField label="NUC code" value={organization.nucCode} /> : null}
              {organization.moeApprovalNo ? <IdentityField label="MoE approval" value={organization.moeApprovalNo} /> : null}
              {organization.cacNo ? <IdentityField label="CAC number" value={organization.cacNo} /> : null}
              {organization.schoolCode ? <IdentityField label="School code" value={organization.schoolCode} /> : null}
            </View>
          ) : (
            <Text style={[styles.body, { color: colors.textRole.muted }]}>Authoritative organisation identity is unavailable until the live organisation record is returned. No address or registry value is inferred here.</Text>
          )}
        </View>

        <View style={styles.section}>
          <SectionLabel>Access model</SectionLabel>
          <Text style={[styles.body, { color: colors.textRole.secondary }]}>
            One school, university or tutorial centre can have multiple
            officials. The owner or verified admin invites each person by email,
            assigns a role, and that person signs in with their own account.
            Access is scoped through the shared organisation membership.
          </Text>
        </View>

        <View style={styles.grid}>
          <View
            style={[
              styles.panel,
              { backgroundColor: colors.surface.raised, borderColor: colors.borderRole.subtle },
            ]}
          >
            <SectionLabel>Team members</SectionLabel>
            <ComingSoonPanel state={team}>
              {(data) => (
                <View style={styles.rows}>
                  {data.members.length ? (
                    data.members.map((m) => (
                      <TeamRow
                        key={m.id}
                        primary={m.displayName || m.email || m.userId}
                        secondary={`${roleLabel(m.role)} · ${m.seatStatus}`}
                      />
                    ))
                  ) : (
                    <Text style={[styles.empty, { color: colors.textRole.muted }]}>
                      No member seats have been returned yet.
                    </Text>
                  )}
                </View>
              )}
            </ComingSoonPanel>
          </View>

          <View
            style={[
              styles.panel,
              { backgroundColor: colors.surface.raised, borderColor: colors.borderRole.subtle },
            ]}
          >
            <SectionLabel>Invite an official</SectionLabel>
            <Text style={[styles.body, { color: colors.textRole.secondary }]}>
              {canInvite
                ? "Invite another official into this same workspace."
                : "Invites unlock for verified owners/admins. Until then, this explains the workflow."}
            </Text>

            <TextInput
              value={email}
              onChangeText={(value) => { setEmail(value); setEmailError(null); }}
              onSubmitEditing={() => void invite()}
              accessibilityLabel="Email address of the official"
              editable={canInvite && !submitting}
              keyboardType="email-address"
              autoCapitalize="none"
              placeholder="official@school.edu.ng"
              placeholderTextColor={colors.textMuted}
              style={[
                styles.input,
              {
                  color: colors.textRole.primary,
                  borderColor: colors.borderRole.subtle,
                  backgroundColor: colors.surface.raised,
                },
              ]}
            />

            {emailError ? (
              <Text accessibilityRole="alert" style={[styles.feedback, { color: colors.danger }]}>{emailError}</Text>
            ) : null}

            <View accessibilityRole="radiogroup" accessibilityLabel="Role for this official" style={styles.roleList} {...radioGroupKeys()}>
              {ROLE_OPTIONS.map((option) => {
                const active = option.value === role;
                return (
                  <SpacePressable
                    key={option.value}
                    accessibilityRole="radio"
                    accessibilityLabel={`${option.label}. ${option.body}`}
                    {...a11yState({ checked: active })}
                    {...(active ? null : webNoTabStop())}
                    onPress={() => setRole(option.value)}
                    style={[
                      styles.roleOption,
                      {
                        borderColor: active ? colors.borderRole.strong : colors.borderRole.subtle,
                        backgroundColor: active ? colors.surface.subtle : colors.surface.raised,
                      },
                    ]}
                  >
                    <Text style={[styles.roleLabel, CompassFonts.bodySemibold, { color: colors.textRole.primary }]}>
                      {option.label}
                    </Text>
                    <Text style={[styles.roleBody, { color: colors.textRole.secondary }]}>
                      {option.body}
                    </Text>
                  </SpacePressable>
                );
              })}
            </View>

            <TouchableOpacity
              accessibilityRole="button"
              accessibilityState={{ disabled: !canInvite || !email.trim() || submitting }}
              onPress={() => void invite()}
              activeOpacity={0.85}
              disabled={!canInvite || !email.trim() || submitting}
              style={[
                styles.cta,
                {
                  backgroundColor:
                    canInvite && email.trim() ? colors.surface.inverse : colors.surface.subtle,
                },
              ]}
            >
              <Text
                style={[
                  styles.ctaText,
                  CompassFonts.bodySemibold,
                  { color: canInvite && email.trim() ? colors.textRole.inverse : colors.textRole.muted },
                ]}
              >
                {submitting ? "Creating invite..." : `Invite as ${selectedRole.label}`}
              </Text>
            </TouchableOpacity>

            {feedback ? (
              <Text accessibilityRole="alert" style={[styles.feedback, { color: colors.textRole.muted }]}>
                {feedback}
              </Text>
            ) : null}
          </View>
        </View>

        {[
          { title: "Pending invitations", list: pendingInvites },
          { title: "Closed invitations", list: closedInvites },
        ].map(({ title, list }) => list.length ? (
          <View key={title} style={styles.section}>
            <SectionLabel>{title}</SectionLabel>
            <View style={styles.rows}>
              {list.map((invite) => (
                <TeamRow
                  key={invite.id}
                  primary={invite.invitedEmail}
                  secondary={`${roleLabel(invite.role)} · ${invite.status}`}
                />
              ))}
            </View>
          </View>
        ) : null)}

        </>}

        <DeleteAccountSection />
      </ScrollView>
    </AdminShell>
  );
}

function roleLabel(role: OrgRole): string {
  return role.replace(/_/g, " ");
}

function Stat({ label, value }: { label: string; value: string }) {
  const { colors } = useTheme();
  return (
    <View style={[styles.stat, { backgroundColor: colors.surface.subtle }]}>
      <Text style={[styles.statValue, CompassFonts.bodySemibold, { color: colors.textRole.primary }]}>{value}</Text>
      <Text style={[styles.statLabel, CompassFonts.bodySemibold, { color: colors.textRole.muted }]}>{label}</Text>
    </View>
  );
}

function TeamRow({ primary, secondary }: { primary: string; secondary: string }) {
  const { colors } = useTheme();
  return (
    <View style={[styles.teamRow, { borderColor: colors.borderRole.subtle }]}>
      <Text style={[styles.teamPrimary, CompassFonts.bodySemibold, { color: colors.textRole.primary }]} numberOfLines={1}>
        {primary}
      </Text>
      <Text style={[styles.teamSecondary, { color: colors.textRole.muted }]}>
        {secondary}
      </Text>
    </View>
  );
}

function IdentityField({ label, value }: { label: string; value?: string | null }) {
  const { colors } = useTheme();
  if (!value) return null;
  return (
    <View style={styles.identityField}>
      <Text style={[styles.identityLabel, CompassFonts.bodySemibold, { color: colors.textRole.muted }]}>{label}</Text>
      <Text style={[styles.identityValue, { color: colors.textRole.primary }]}>{value}</Text>
    </View>
  );
}

function VerificationBadge({ status }: { status: string }) {
  const { colors } = useTheme();
  const normalized = status.replace(/_/g, " ");
  const tone =
    status === "verified"
      ? { bg: colors.state.verifiedSoft, text: colors.state.verified }
      : status === "rejected"
        ? { bg: colors.dangerSoft, text: colors.danger }
        : status === "pending"
          ? { bg: colors.state.pendingSoft, text: colors.state.pending }
          : { bg: colors.state.lockedSoft, text: colors.state.locked };
  return (
    <View style={[styles.verifyBadge, { backgroundColor: tone.bg }]}>
      <Text style={[styles.verifyBadgeText, CompassFonts.bodySemibold, { color: tone.text }]}>
        {normalized}
      </Text>
    </View>
  );
}

export default InstitutionProfileScreen;

const styles = StyleSheet.create({
  scroll: {
    paddingVertical: Spacing.lg,
    paddingHorizontal: Spacing.lg,
    gap: Spacing.xl,
    flexGrow: 1,
  },
  hero: {
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: Radius.md,
    padding: Spacing.lg,
    flexDirection: "row",
    flexWrap: "wrap",
    gap: Spacing.lg,
  },
  // A basis, not flex: 1: the counts wrap below when the name would have less
  // than this, instead of squeezing it to a letter per line.
  heroCopy: { flexGrow: 1, flexShrink: 1, flexBasis: 220, minWidth: 0 },
  kicker: {
    fontSize: FontSize.xs,
    letterSpacing: 0.9,
  },
  title: {
    fontSize: FontSize.xxl,
    marginTop: Spacing.xs,
  },
  lede: {
    fontSize: FontSize.sm,
    marginTop: Spacing.xs,
    textTransform: "capitalize",
  },
  statusLine: {
    flexDirection: "row",
    alignItems: "center",
    flexWrap: "wrap",
    gap: Spacing.sm,
    marginTop: Spacing.xs,
  },
  verifyBadge: {
    minHeight: 22,
    borderRadius: Radius.full,
    paddingHorizontal: Spacing.sm,
    alignItems: "center",
    justifyContent: "center",
  },
  verifyBadgeText: {
    fontSize: FontSize.xs,
    textTransform: "capitalize",
  },
  stats: {
    flexDirection: "row",
    gap: Spacing.sm,
  },
  identityPanel: {
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: Radius.md,
    padding: Spacing.lg,
    gap: Spacing.md,
  },
  identityGrid: { flexDirection: "row", flexWrap: "wrap", gap: Spacing.md },
  identityField: { minWidth: 220, maxWidth: "100%", flexGrow: 1, flexShrink: 1, gap: 3 },
  identityLabel: { fontSize: FontSize.xs, textTransform: "uppercase", letterSpacing: 0.5 },
  identityValue: { fontSize: FontSize.sm, lineHeight: FontSize.sm * 1.4 },
  stat: {
    minWidth: 92,
    borderRadius: Radius.md,
    padding: Spacing.md,
  },
  statValue: {
    fontSize: FontSize.xl,
  },
  statLabel: {
    fontSize: FontSize.xs,
    marginTop: 2,
  },
  section: { gap: Spacing.sm },
  body: { fontSize: FontSize.sm, lineHeight: FontSize.sm * 1.5 },
  grid: { flexDirection: "row", flexWrap: "wrap", gap: Spacing.lg },
  panel: {
    flexGrow: 1,
    flexShrink: 1,
    flexBasis: 300,
    minWidth: 0,
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: Radius.md,
    padding: Spacing.lg,
    gap: Spacing.md,
  },
  rows: { gap: Spacing.sm },
  empty: { fontSize: FontSize.sm },
  input: {
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: Radius.md,
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.sm,
    fontSize: FontSize.md,
    minHeight: 44,
  },
  roleList: { gap: Spacing.sm },
  roleOption: {
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: Radius.md,
    padding: Spacing.md,
    gap: 3,
  },
  roleLabel: { fontSize: FontSize.sm },
  roleBody: { fontSize: FontSize.xs, lineHeight: FontSize.xs * 1.45 },
  cta: {
    minHeight: 44,
    borderRadius: Radius.md,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: Spacing.md,
  },
  ctaText: { fontSize: FontSize.sm },
  feedback: { fontSize: FontSize.sm, lineHeight: FontSize.sm * 1.45 },
  teamRow: {
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: Radius.md,
    padding: Spacing.md,
  },
  teamPrimary: { fontSize: FontSize.sm },
  teamSecondary: {
    fontSize: FontSize.xs,
    textTransform: "capitalize",
    marginTop: 2,
  },
});
