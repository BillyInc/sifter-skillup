/**
 * VerificationScreen — institution identity assurance.
 *
 * Reads the confirmed organisation (getEducatorProfile) and refreshes its
 * verification status from adminData.getMyOrganization(). Without an active
 * seat no organisation type or status is claimed; proof can still be sent,
 * because the server accepts it for a claim that awaits approval. Explains
 * the tiers (T0 limited access → T2 verified institution dashboard). The
 * "Resubmit / update verification" CTA calls adminData.submitVerification(),
 * which returns `coming_soon` — we surface that as an inline "review coming
 * online" message. No fake "verified" badge is ever shown: the badge reflects
 * the profile's own status.
 */
import React, { useEffect, useState } from "react";
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  Platform,
} from "react-native";
import * as ImagePicker from "expo-image-picker";
import {
  useTheme,
  Spacing,
  Radius,
  FontSize,
  CompassFonts,
  Shadow,
  webContainer,
} from "@/theme";
import { adminData } from "@/lib/adminData";
import type { VerificationProofMeta } from "@/lib/adminData";
import { CANNOT_REACH, isNetworkFailure } from "@/lib/networkFailure";
import { getEducatorProfile, needsSecurityCode, typedOrganizationName } from "@/lib/educatorProfile";
import { PROOF_ROLES } from "@/components/admin/ClosedOrganizationNotice";
import { OrganizationProblem } from "@/components/admin/AdminOrganizationGate";
import { a11yState } from "@/components/onboarding/a11y";
import { useAuth } from "@/hooks/useAuth";
import type { DataState } from "../../types/career";
import type {
  EducatorProfile,
  Organization,
  VerificationStatus,
} from "../../types/institution";
import { AdminShell } from "./AdminShell";
import { StaggerReveal } from "@/components/animations/StaggerReveal";
import LocalLegalNotice from "@/components/LocalLegalNotice";
import { ADMIN_NAV_LABELS } from "@/lib/adminNav";
import { seatRoleLabel } from "@/lib/adminSeat";

const STATUS_META: Record<
  VerificationStatus,
  { label: string; icon: string; tint: "muted" | "green" | "gold" }
> = {
  unverified: { label: "Unverified", icon: "○", tint: "muted" },
  claimed: { label: "Claimed — awaiting proof", icon: "◔", tint: "gold" },
  pending: { label: "Under review", icon: "◑", tint: "gold" },
  verified: { label: "Verified", icon: "●", tint: "green" },
  rejected: { label: "Rejected", icon: "✕", tint: "muted" },
  suspended: { label: "Suspended", icon: "✕", tint: "muted" },
  revoked: { label: "Verification withdrawn", icon: "✕", tint: "muted" },
};
/** What the server does with a document sent now (institutions_routes.py, _start_review). */
const NEXT_DOCUMENT: Partial<Record<VerificationStatus, string>> = {
  pending: "Your organisation is already under review. Another document is added to that review.",
  verified:
    "Sending a new document starts a new review. Your organisation then reads Under review instead of Verified until it is decided.",
  suspended:
    "Your organisation is suspended. A document you send is kept for the Sifter team, but it does not lift the suspension.",
};
/** The server can add a status before this app knows it. */
const UNKNOWN_STATUS = { label: "Not verified", icon: "○", tint: "muted" as const };

function tiersFor(profile: EducatorProfile | null) {
  if (!profile) return [];
  const type = profile.organizationType;
  const role = profile?.role;
  const roleLabel = seatRoleLabel(role) || "organisation member";
  const unproven = profile.verificationStatus === "verified" ? "" : " Proof has not yet been approved.";
  if (type === "university") {
    return [
      { tier: "T1", title: "Claimed university", body: `The university workspace is linked for the ${roleLabel}.${unproven}` },
      { tier: "T2", title: "Verified university workspace", body: "Verified university staff can use programme, curriculum and peer-intelligence tools within their role scope." },
    ];
  }
  if (type === "secondary_school") {
    return [
      { tier: "T1", title: "Claimed secondary school", body: `The school workspace is linked for the ${roleLabel}.${unproven}` },
      { tier: "T2", title: "Verified school guidance workspace", body: "Verified school owners and staff unlock school-scoped guidance and session tools. Student records still require consent." },
    ];
  }
  return [
    { tier: "T1", title: "Claimed tutorial provider", body: `The provider workspace is linked for the ${roleLabel}.${unproven}` },
    { tier: "T2", title: "Verified provider guidance workspace", body: "Verified tutorial centres and JAMB cafés unlock provider guidance tools; they do not receive a school roster by default." },
  ];
}

function roleOutlookFor(profile: EducatorProfile | null): string {
  switch (profile?.role) {
    case "owner":
      return "Owner outlook: manage the organisation identity, team seats, school code and institution-level settings. Verification proves the organisation; it does not grant access to individual student data without consent.";
    case "institution_admin":
    case "admin":
      return "Administrator outlook: run the organisation workspace and its approved workflows. Ownership and verification decisions remain scoped to the organisation owner or authorised reviewer.";
    case "counsellor":
    case "course_advisor":
    case "provisioning_manager":
      return "Guidance outlook: advise students, manage the workflows assigned to your seat and use aggregate or consented information only. You do not inherit owner controls.";
    case "hod":
    case "dean":
    case "admissions_officer":
      return "Academic outlook: use programme and admissions intelligence within your faculty or admissions role. Institution-wide controls remain outside this seat.";
    case "data_viewer":
      return "Read-only outlook: review the aggregate intelligence your organisation has authorised. You cannot change identity, team or student-provisioning settings.";
    default:
      return "Member outlook: access is limited to the organisation role selected during onboarding and expands only when that role is authorised and verified.";
  }
}

export function VerificationScreen() {
  const { colors } = useTheme();
  const { user } = useAuth();
  const [profile, setProfile] = useState<EducatorProfile | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [failed, setFailed] = useState<"code" | "error" | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [, setOrg] = useState<DataState<Organization>>({
    status: "pending",
    data: null,
  });
  const [feedback, setFeedback] = useState<string | null>(null);
  const [proof, setProof] = useState<VerificationProofMeta | null>(null);
  const [uploading, setUploading] = useState(false);
  /** The organisation this person claimed, while the claim waits for approval. */
  const [claimedName, setClaimedName] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    setFailed(null);
    Promise.all([
      getEducatorProfile(user?.id),
      adminData.getMyOrganization(),
      adminData.getVerificationProof(),
    ]).then(
      async ([p, o, latestProof]) => {
        const claim = p || !user?.id ? "none" : await adminData.getWaitingClaim();
        const typed = claim === "none" || claim === "unknown" || !user?.id ? null : await typedOrganizationName(user.id).catch(() => null);
        if (!active) return;
        setClaimedName(claim === "none" || claim === "unknown" ? null : typed ?? "Waiting for approval");
        setProfile(
          p && o.data
            ? {
                ...p,
                organizationId: o.data.id,
                verificationStatus: o.data.verificationStatus,
                verificationMethod: o.data.verificationMethod ?? p.verificationMethod,
                verificationProofSubmittedAt:
                  o.data.verificationProofSubmittedAt ?? p.verificationProofSubmittedAt,
              }
            : p,
        );
        setOrg(o);
        setProof(latestProof);
        setLoaded(true);
      },
      (error) => { if (active) setFailed(needsSecurityCode(error) ? "code" : "error"); },
    );
    return () => {
      active = false;
    };
  }, [user?.id, attempt]);

  // Contact details and registry anchors do not equal proof submission. Only
  // an explicit proof-submission timestamp may put the account under review.
  const status: VerificationStatus =
    profile?.verificationStatus === "pending" && !profile?.verificationProofSubmittedAt
      ? "claimed"
      : profile?.verificationStatus ?? "unverified";
  // Without a confirmed organisation the only known fact is the proof this
  // person sent; "Unverified" would describe a school that was never read.
  const meta = profile ? STATUS_META[status] ?? UNKNOWN_STATUS : { label: proof ? "Proof sent" : "Not confirmed yet", icon: "○", tint: "muted" as const };
  const tiers = tiersFor(profile);
  const proofGuidance = !profile
    ? "Proof: an official document from the organisation you claimed."
    : profile.organizationType === "university"
    ? "University proof: institutional email, JAMB/NUC anchor, or an official university document."
    : profile.organizationType === "secondary_school"
      ? "Secondary-school proof: State MoE approval, school registry anchor, or an official school document."
      : "Provider proof: CAC record, provider registration, or an official tutorial-centre document.";
  const tintColor =
    meta.tint === "green"
      ? colors.green
      : meta.tint === "gold"
        ? colors.gold
        : colors.textMuted;

  // A role that is not known keeps the button: the server decides. So does a
  // waiting claim, which has no seat yet.
  const maySendDocument = !profile?.role || PROOF_ROLES.includes(profile.role);

  const uploadProof = async (file: Blob, fileName: string, contentType: string) => {
    if (uploading) return;
    setUploading(true);
    setFeedback(null);
    try {
      const uploaded = await adminData.uploadVerificationProof({
        file,
        fileName,
        contentType,
        verificationMethod: profile?.verificationMethod ?? "document_upload",
      });
      setProof(uploaded);
      if (!profile) {
        setFeedback("Proof submitted. We will review it.");
        return;
      }
      // Whether a document changes the status is the server's decision: read it.
      const { data: now } = await adminData.getMyOrganization();
      if (now) {
        setProfile((current) => current
          ? {
              ...current,
              verificationStatus: now.verificationStatus,
              verificationMethod: uploaded.verificationMethod as EducatorProfile["verificationMethod"],
              verificationProofSubmittedAt: uploaded.submittedAt,
            }
          : current,
        );
      }
      setFeedback(
        !now
          ? "Proof submitted. Open this page again to see your organisation’s status."
          : now.verificationStatus === "pending"
            ? "Proof submitted. Your organisation is now under review."
            : now.verificationStatus === "suspended"
              ? "Proof stored for the Sifter team. Your organisation is still suspended."
              : "Proof stored for the Sifter team. Your organisation’s status is shown above.",
      );
    } catch (error) {
      setFeedback(isNetworkFailure(error) ? CANNOT_REACH : error instanceof Error ? error.message : "Could not submit verification proof.");
    } finally {
      setUploading(false);
    }
  };

  const chooseProof = async () => {
    if (uploading) return;
    setFeedback(null);
    try {
      if (Platform.OS === "web" && typeof document !== "undefined") {
        const file = await new Promise<File | null>((resolve) => {
          const input = document.createElement("input");
          input.type = "file";
          input.accept = ".pdf,.jpg,.jpeg,.png,.webp,application/pdf,image/jpeg,image/png,image/webp";
          input.onchange = () => resolve(input.files?.[0] ?? null);
          input.click();
        });
        if (file) await uploadProof(file, file.name, file.type || "application/octet-stream");
        return;
      }

      const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!permission.granted) {
        setFeedback("Photo access is needed to select a proof document.");
        return;
      }
      const result = await ImagePicker.launchImageLibraryAsync({
        allowsEditing: false,
        quality: 0.9,
        mediaTypes: ImagePicker.MediaTypeOptions.Images,
      });
      if (result.canceled || !result.assets[0]) return;
      const asset = result.assets[0];
      const file = await fetch(asset.uri).then((response) => response.blob());
      await uploadProof(
        file,
        asset.fileName ?? `verification-proof.${asset.mimeType?.split("/")[1] ?? "jpg"}`,
        asset.mimeType ?? file.type ?? "image/jpeg",
      );
    } catch (error) {
      setFeedback(error instanceof Error ? error.message : "Could not select verification proof.");
    }
  };

  return (
    <AdminShell title={ADMIN_NAV_LABELS.verification} eyebrow="Identity assurance">
      <ScrollView
        style={{ flex: 1, backgroundColor: colors.bg }}
        contentContainerStyle={[styles.scroll, webContainer as object]}
        showsVerticalScrollIndicator={false}
      >
        {failed ? (
          <OrganizationProblem needsCode={failed === "code"} onRetry={() => setAttempt((value) => value + 1)} />
        ) : !loaded ? null : (
          <>
            {/* Status card */}
            <View
              style={[
                styles.statusCard,
                { backgroundColor: colors.card, borderColor: colors.border },
                Shadow.xs,
              ]}
            >
              <View style={styles.statusHead}>
                <Text style={[styles.statusDot, { color: tintColor }]}>
                  {meta.icon}
                </Text>
                <View style={{ flex: 1 }}>
                  <Text style={[styles.statusLabel, CompassFonts.bodyBold, { color: colors.textMuted }]}>
                    CURRENT STATUS
                  </Text>
                  <Text style={[styles.statusValue, CompassFonts.displayBold, { color: tintColor }]}>
                    {meta.label}
                  </Text>
                </View>
              </View>

              <View
                style={[styles.divider, { backgroundColor: colors.border }]}
              />

              <Row
                label={claimedName ? "Organisation you claimed" : "Organisation"}
                value={profile ? profile.organizationName || "Not provided" : claimedName ?? "No active organisation"}
                colors={colors}
              />
              <Row
                label="Registry code"
                value={profile?.registryCode || "Not provided"}
                colors={colors}
              />
              <Row
                label="Workspace role"
                value={seatRoleLabel(profile?.role) || "Not confirmed"}
                colors={colors}
              />
              <Row
                label="Verification method"
                value={
                  profile?.verificationMethod
                    ? profile.verificationMethod.replace(/_/g, " ")
                    : "Not submitted"
                }
                colors={colors}
              />
              <Row
                label="Proof document"
                value={proof?.fileName || (profile?.verificationProofSubmittedAt ? "Submitted" : "Not submitted")}
                colors={colors}
              />
              <Text style={[styles.proofHint, { color: colors.textMuted }]}>{proofGuidance}</Text>
              <View style={[styles.outlook, { backgroundColor: colors.bgSecondary, borderColor: colors.border }]}>
                <Text style={[styles.outlookLabel, CompassFonts.bodyBold, { color: colors.textMuted }]}>WORKSPACE OUTLOOK</Text>
                <Text style={[styles.outlookText, { color: colors.textSoft }]}>{roleOutlookFor(profile)}</Text>
              </View>
              <LocalLegalNotice audience="institution" />
            </View>

            {/* Tiers */}
            {tiers.length ? <View style={styles.section}>
              <Text style={[styles.sectionTitle, CompassFonts.displayBold, { color: colors.text }]}>
                Verification tiers
              </Text>
              <Text style={[styles.lede, { color: colors.textMuted }]}>
                Assurance is tiered - higher tiers unlock more scoped
                intelligence. Other universities are for verified institutions.
                School and tutorial owners compare external schools as public
                guidance, not their own school against a peer set. Individual
                student data is never unlocked by verification alone; it always
                also requires consent.
              </Text>
              <View style={styles.tiers}>
                {tiers.map((t, i) => (<StaggerReveal key={t.tier} index={i}>
                  <View
                    style={[
                      styles.tierCard,
                      {
                        backgroundColor: colors.card,
                        borderColor: colors.border,
                      },
                    ]}
                  >
                    <Text style={[styles.tierBadge, CompassFonts.displayBold, { color: colors.text }]}>
                      {t.tier}
                    </Text>
                    <Text style={[styles.tierTitle, CompassFonts.bodyBold, { color: colors.text }]}>
                      {t.title}
                    </Text>
                    <Text style={[styles.tierBody, { color: colors.textMuted }]}>
                      {t.body}
                    </Text>
                  </View>
                </StaggerReveal>))}
              </View>
            </View> : null}

            {/* Proof submission */}
            <View style={styles.section}>
              {maySendDocument ? <><TouchableOpacity
                onPress={chooseProof}
                activeOpacity={0.85}
                disabled={uploading}
                accessibilityRole="button"
                {...a11yState({ disabled: uploading, busy: uploading })}
                style={[
                  styles.cta,
                  {
                    backgroundColor: colors.navy,
                    opacity: uploading ? 0.6 : 1,
                  },
                ]}
              >
                <Text style={[styles.ctaText, CompassFonts.bodyBold, { color: colors.textInverse }]}>
                  {uploading ? "Uploading proof..." : proof ? "Send another document" : "Upload proof document"}
                </Text>
              </TouchableOpacity>
              <Text style={[styles.uploadHint, { color: colors.textMuted }]}>
                Accepted formats: PDF, JPG, PNG, or WEBP; maximum 10 MB.{" "}
                {profile
                  ? `${NEXT_DOCUMENT[status] ?? "A successful upload starts a review."}${
                      status === "verified" && profile.organizationType === "secondary_school"
                        ? ` ${ADMIN_NAV_LABELS.classSubjects} are unavailable to your students during the review.`
                        : ""
                    }`
                  : "A document you send is kept for the Sifter team to review."}
              </Text></> : (
                <Text style={[styles.uploadHint, { color: colors.textMuted }]}>
                  Your organisation’s owner or an administrator can send its proof document here.
                </Text>
              )}
              {feedback ? (
                <View
                  style={[
                    styles.feedback,
                    {
                      backgroundColor: colors.bgSecondary,
                      borderColor: colors.border,
                    },
                  ]}
                >
                  <Text style={[styles.feedbackText, { color: colors.textSoft }]}>
                    {feedback}
                  </Text>
                </View>
              ) : null}
            </View>
          </>
        )}
      </ScrollView>
    </AdminShell>
  );
}

function Row({
  label,
  value,
  colors,
}: {
  label: string;
  value: string;
  colors: ReturnType<typeof useTheme>["colors"];
}) {
  return (
    <View style={styles.row}>
      <Text style={[styles.rowLabel, CompassFonts.bodySemibold, { color: colors.textMuted }]}>{label}</Text>
      <Text
        style={[styles.rowValue, CompassFonts.bodyBold, { color: colors.text }]}
      >
        {value}
      </Text>
    </View>
  );
}

export default VerificationScreen;

const styles = StyleSheet.create({
  scroll: {
    paddingVertical: Spacing.lg,
    paddingHorizontal: Spacing.lg,
    gap: Spacing.xl,
    flexGrow: 1,
  },
  statusCard: {
    borderWidth: 1,
    borderRadius: Radius.xl,
    padding: Spacing.xl,
    gap: Spacing.md,
  },
  statusHead: { flexDirection: "row", alignItems: "center", gap: Spacing.md },
  statusDot: { fontSize: 26 },
  statusLabel: {
    fontSize: FontSize.xs,
    letterSpacing: 1,
  },
  statusValue: { fontSize: FontSize.xl },
  divider: { height: 1, marginVertical: Spacing.xs },
  row: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    gap: Spacing.md,
  },
  rowLabel: { fontSize: FontSize.sm },
  rowValue: {
    flex: 1,
    textAlign: "right",
    fontSize: FontSize.sm,
    textTransform: "capitalize",
  },
  proofHint: { fontSize: FontSize.xs, lineHeight: FontSize.xs * 1.5 },
  outlook: { borderWidth: 1, borderRadius: Radius.md, padding: Spacing.md, gap: Spacing.xs },
  outlookLabel: { fontSize: FontSize.xs, letterSpacing: 1 },
  outlookText: { fontSize: FontSize.sm, lineHeight: FontSize.sm * 1.5 },
  section: { gap: Spacing.md },
  sectionTitle: { fontSize: FontSize.lg },
  lede: {
    fontSize: FontSize.sm,
    lineHeight: FontSize.sm * 1.5,
    marginTop: -Spacing.xs,
  },
  tiers: { gap: Spacing.sm },
  tierCard: {
    borderWidth: 1,
    borderRadius: Radius.lg,
    padding: Spacing.lg,
    gap: 2,
  },
  tierBadge: {
    fontSize: FontSize.xs,
    letterSpacing: 1,
  },
  tierTitle: { fontSize: FontSize.md },
  tierBody: { fontSize: FontSize.sm, lineHeight: FontSize.sm * 1.5 },
  cta: {
    borderRadius: Radius.full,
    paddingVertical: Spacing.lg,
    alignItems: "center",
  },
  ctaText: { fontSize: FontSize.md },
  uploadHint: { fontSize: FontSize.xs, lineHeight: FontSize.xs * 1.5 },
  feedback: {
    borderWidth: 1,
    borderRadius: Radius.lg,
    padding: Spacing.md,
  },
  feedbackText: { fontSize: FontSize.sm, lineHeight: FontSize.sm * 1.5 },
});
