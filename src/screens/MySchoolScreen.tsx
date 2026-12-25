/**
 * MySchoolScreen — the student-side surface for the provisioning feature.
 *
 * Two independent actions:
 *   1. Redeem a claim code — a school created your account and gave you a
 *      printed/shared code. Redeeming makes the account yours (phone-first
 *      identity; email optional). If you already had an account, the server
 *      merges the two automatically.
 *   2. Link your school by code — self-affiliate. This is aggregate-only by
 *      default; you then explicitly CHOOSE whether to share your individual
 *      progress. Sharing is per-school and can be turned off anytime, so the
 *      linked schools are read from the server every time this page opens.
 */
import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TextInput,
  TouchableOpacity,
  ActivityIndicator,
  type TextInputProps,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useFocusEffect, useLocalSearchParams, useRouter } from "expo-router";
import {
  useTheme,
  CompassFonts,
  Spacing,
  Radius,
  FontSize,
  Shadow,
  webContainer,
} from "@/theme";
import { careerData } from "@/lib/careerData";
import { studentAccountApi } from "@/lib/provisioningData";
import { normaliseClaimCode } from "@/lib/claimLink";
import { checkedWriteHeaders } from "@/lib/onboardingDraft";
import { isJsUserType } from "@/lib/juniorSecondary";
import { readStartingPoint } from "@/lib/startingPoint";
import { useAuth } from "@/hooks/useAuth";
import type { StudentConsentRequest } from "@/types/institution";
import { a11yToggle } from "@/components/onboarding/a11y";

// What sharing opens. It is one saved path, so another school's guidance is in it.
const WHAT_SHARING_SHOWS =
  "your whole saved path and your career report: your current route, your saved versions and the routes kept automatically, including guidance kept from another school.";

// The same for a JS student: one line of the list. The recorded class decides, as on the server.
const WHAT_JS_SHARING_SHOWS =
  "you on its student list: your name, the class a school recorded for you and whether career guidance is saved for you. It can open your saved path and career report only once a school records you in SS1, SS2 or SS3.";

// The server names a JS student to no other organisation, whatever was shared.
const JS_RULE = "Only a secondary school can see a JS1, JS2 or JS3 student by name, and only on its student list.";

/** `institutionType` is null when none is recorded, and undefined until the list is read. */
type LinkedSchool = { schoolId: string; schoolName?: string; institutionType?: string | null };
type Sharing = "shared" | "private";

const withSchool = (schools: LinkedSchool[], school: LinkedSchool) =>
  [...schools.filter((s) => s.schoolId !== school.schoolId), school];

function ClearableInput({ value, onChangeText, ...props }: TextInputProps) {
  const { colors } = useTheme();
  return (
    <View style={styles.inputWrap}>
      <TextInput
        {...props}
        value={value}
        onChangeText={onChangeText}
        style={[styles.input, { color: colors.textRole.primary, borderColor: colors.borderRole.subtle, backgroundColor: colors.surface.base }, props.style]}
      />
      {value ? (
        <TouchableOpacity
          onPress={() => onChangeText?.("")}
          accessibilityRole="button"
          accessibilityLabel="Clear input"
          style={styles.clearInput}
          hitSlop={8}
        >
          <Text style={{ color: colors.textRole.muted, fontSize: FontSize.md }}>×</Text>
        </TouchableOpacity>
      ) : null}
    </View>
  );
}

export default function MySchoolScreen() {
  const { colors } = useTheme();
  const router = useRouter();
  const params = useLocalSearchParams<{ claim?: string | string[]; from?: string | string[] }>();
  const { refreshUser, user } = useAuth();
  const fromGuest = (Array.isArray(params.from) ? params.from[0] : params.from) === "guest";

  // Claim
  const linkClaim = normaliseClaimCode(params.claim);
  const [claimCode, setClaimCode] = useState(linkClaim);
  const [claimMsg, setClaimMsg] = useState<string | null>(null);
  // This screen stays mounted: a second card's link brings its own code.
  useEffect(() => {
    if (!linkClaim) return;
    setClaimCode(linkClaim);
    setClaimMsg(null);
  }, [linkClaim]);
  const [claimBusy, setClaimBusy] = useState(false);
  const [claimErr, setClaimErr] = useState<string | null>(null);

  // Affiliate + consent
  const [schoolCode, setSchoolCode] = useState("");
  const [affBusy, setAffBusy] = useState(false);
  const [affErr, setAffErr] = useState<string | null>(null);
  const [schools, setSchools] = useState<LinkedSchool[]>([]);
  const [schoolsErr, setSchoolsErr] = useState(false);
  // What was chosen on this visit. The server does not tell us an earlier
  // choice, so a school that is missing here is shown as unknown, never guessed.
  const [sharing, setSharing] = useState<Record<string, Sharing | undefined>>({});
  const [consentBusy, setConsentBusy] = useState<string | null>(null);
  const [consentErr, setConsentErr] = useState<string | null>(null);
  const [consentRequests, setConsentRequests] = useState<StudentConsentRequest[]>([]);
  const [requestBusy, setRequestBusy] = useState<string | null>(null);
  const [requestErr, setRequestErr] = useState<string | null>(null);

  const guestAuthPath = useCallback((route: "signup" | "sign-in") => {
    const query = [
      normaliseClaimCode(claimCode) ? `claim=${encodeURIComponent(normaliseClaimCode(claimCode))}` : "",
      schoolCode.trim() ? `school_code=${encodeURIComponent(schoolCode.trim())}` : "",
    ].filter(Boolean).join("&");
    return `/(auth)/${route}${query ? `?${query}` : ""}` as any;
  }, [claimCode, schoolCode]);

  const userId = user?.id;
  const isGuest = user?.auth_provider === "guest";
  const currentUserId = useRef(userId);
  currentUserId.current = userId;
  /** False once someone else is signed in: a late answer is not theirs. */
  const stillHere = useCallback(() => currentUserId.current === userId, [userId]);

  // Whether this is a JS student; undefined while that is not known.
  const [reader, setReader] = useState<{ userId?: string; js?: boolean }>({});
  const isJs = reader.userId === userId ? reader.js : undefined;
  const loadReader = useCallback(async () => {
    if (!userId || isGuest) return;
    const { profile, answered, schoolRecord } = await readStartingPoint(userId);
    const stage = profile?.userType ?? schoolRecord?.stage;
    if (stillHere()) setReader({ userId, js: stage || answered ? isJsUserType(stage) : undefined });
  }, [userId, isGuest, stillHere]);
  /** What sharing gives this school, and what the page says once it is on. `shares` is false when that is nothing. */
  const sharingWith = (school?: LinkedSchool): { shares: boolean; shows: string; on: string } => {
    const type = school?.institutionType;
    if (isJs === false) return { shares: true, shows: WHAT_SHARING_SHOWS, on: "Sharing is on. Your school can see your progress." };
    if (!isJs) return { shares: true, shows: `${WHAT_SHARING_SHOWS} ${JS_RULE}`, on: "Sharing is on." };
    if (type === undefined) return { shares: true, shows: `${WHAT_JS_SHARING_SHOWS} ${JS_RULE}`, on: "Sharing is on." };
    return { shares: type === "secondary_school", shows: WHAT_JS_SHARING_SHOWS, on: "Sharing is on. Your school can see you on its student list." };
  };

  const loadConsentRequests = useCallback(async () => {
    // The privacy migration may not be deployed yet; other school actions
    // remain available while the invitation list is empty.
    const requests = await studentAccountApi.listConsentRequests().catch(() => []);
    if (stillHere()) setConsentRequests(requests);
  }, [stillHere]);

  // Only the newest read counts: an older one may predate a school linked since.
  const newestLoad = useRef(0);
  const loadSchools = useCallback(async () => {
    if (!userId || isGuest) return;
    const load = ++newestLoad.current;
    const state = await careerData.getMyAffiliations();
    if (!stillHere() || load !== newestLoad.current) return;
    const linked = state?.status === "real" ? state.data : null;
    setSchoolsErr(!linked);
    if (linked) setSchools(linked.filter((s) => s.schoolId).map((s) => ({ schoolId: s.schoolId, schoolName: s.schoolName ?? undefined, institutionType: s.institutionType ?? null })));
  }, [userId, isGuest, stillHere]);

  // This page stays mounted when someone else signs in: start from nothing.
  // The code stays: a guest's card is still in the box after they sign up.
  useEffect(() => {
    setClaimMsg(null);
    setClaimErr(null);
    setSchools([]);
    setSchoolsErr(false);
    setSharing({});
    setConsentErr(null);
    setConsentRequests([]);
  }, [userId]);

  // It also stays mounted behind other pages: read again on every return.
  useFocusEffect(
    useCallback(() => {
      void loadConsentRequests();
      void loadSchools();
      void loadReader();
    }, [loadConsentRequests, loadSchools, loadReader]),
  );

  const doClaim = useCallback(async () => {
    setClaimErr(null);
    setClaimMsg(null);
    const code = claimCode.trim();
    if (!code) {
      setClaimErr("Enter the claim code from your card.");
      return;
    }
    if (user?.auth_provider === "guest") {
      router.replace(guestAuthPath("signup"));
      return;
    }
    setClaimBusy(true);
    try {
      await studentAccountApi.claim({ code });
      // Used: take it out of the address too, so a refresh does not offer it again.
      setClaimCode("");
      if (linkClaim) router.setParams({ claim: undefined });
      await refreshUser?.();
      await loadConsentRequests();
      await loadSchools();
      await loadReader(); // the card may have changed the recorded class
      if (stillHere()) setClaimMsg("Your account is now yours. You're all set.");
    } catch (e) {
      if (stillHere()) setClaimErr((e as Error)?.message ?? "Could not claim the account.");
    } finally {
      setClaimBusy(false);
    }
  }, [claimCode, refreshUser, loadConsentRequests, loadSchools, loadReader, router, guestAuthPath, linkClaim, stillHere, user?.auth_provider]);

  const doAffiliate = useCallback(async () => {
    setAffErr(null);
    const code = schoolCode.trim();
    if (!code) {
      setAffErr("Enter your school's code.");
      return;
    }
    if (user?.auth_provider === "guest") {
      router.replace(guestAuthPath("signup"));
      return;
    }
    setAffBusy(true);
    try {
      const r = await studentAccountApi.affiliate(code);
      if (!stillHere()) return;
      setSchools((now) => withSchool(now, { schoolId: r.schoolId, schoolName: r.schoolName }));
      setSchoolCode("");
      void loadSchools();
    } catch (e) {
      setAffErr((e as Error)?.message ?? "Could not find that school.");
    } finally {
      setAffBusy(false);
    }
  }, [guestAuthPath, loadSchools, router, schoolCode, stillHere, user?.auth_provider]);

  const setConsent = useCallback(
    async (schoolId: string, share: boolean) => {
      if (consentBusy) return;
      setConsentBusy(schoolId);
      setConsentErr(null);
      try {
        // One sign-in for the whole change: each request would otherwise read
        // it again, and could act for someone who signed in meanwhile.
        const headers = await checkedWriteHeaders(userId);
        if (!headers) throw new Error("signed out");
        if (share) {
          await studentAccountApi.grantConsent(schoolId, "progress", headers);
        } else {
          // A school can have been given more than progress through a request.
          for (const scope of ["full", "progress", "contact"] as const) {
            await studentAccountApi.revokeConsent(schoolId, scope, headers);
          }
        }
        if (stillHere()) setSharing((now) => ({ ...now, [schoolId]: share ? "shared" : "private" }));
      } catch {
        if (!stillHere()) return;
        // Part of it may have gone through, so the old answer is no longer certain.
        setSharing((now) => ({ ...now, [schoolId]: undefined }));
        setConsentErr(schoolId);
      } finally {
        setConsentBusy(null);
      }
    },
    [consentBusy, stillHere, userId],
  );

  const respondToRequest = useCallback(async (item: StudentConsentRequest, decision: "grant" | "decline") => {
    if (requestBusy) return;
    setRequestBusy(item.id);
    setRequestErr(null);
    try {
      await studentAccountApi.respondToConsentRequest(item.id, decision);
      await loadConsentRequests();
      if (decision === "grant" && stillHere()) {
        setSchools((now) => withSchool(now, { schoolId: item.schoolId, schoolName: item.schoolName ?? undefined }));
        setSharing((now) => ({ ...now, [item.schoolId]: "shared" }));
        void loadSchools();
      }
    } catch (e) {
      setRequestErr((e as Error)?.message ?? "Could not update that consent request.");
    } finally {
      setRequestBusy(null);
    }
  }, [loadConsentRequests, loadSchools, requestBusy, stillHere]);

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.surface.base }} edges={["top"]}>
      <ScrollView
        contentContainerStyle={[styles.scroll, webContainer as object]}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
      >
        <TouchableOpacity
          // Always Settings, its only parent. Not router.back(): the tab history
          // starts at Explore, so after a link or refresh back() lands there.
          onPress={() => router.replace("/(tabs)/settings" as any)}
          accessibilityRole="button"
          accessibilityLabel="Back"
          style={styles.back}
        >
          <Text style={[styles.backText, { color: colors.textRole.muted }, CompassFonts.bodyBold]}>‹ Back</Text>
        </TouchableOpacity>

        <Text accessibilityRole="header" style={[styles.h1, { color: colors.textRole.primary }, CompassFonts.displayBold]}>My school</Text>
        {fromGuest ? (
          <View style={[styles.card, { backgroundColor: colors.surface.subtle, borderColor: colors.borderRole.subtle }]}>
            <Text style={[styles.cardBody, { color: colors.textRole.primary }, CompassFonts.body]}>You are browsing as a guest. Link a school code now, or create/log in to keep your school connection.</Text>
            <View style={{ flexDirection: "row", gap: Spacing.sm }}>
              <TouchableOpacity accessibilityRole="button" onPress={() => router.replace(guestAuthPath("signup"))} style={[styles.choice, { borderColor: colors.borderRole.subtle }]}><Text style={{ color: colors.textRole.primary }}>Create account</Text></TouchableOpacity>
              <TouchableOpacity accessibilityRole="button" onPress={() => router.replace(guestAuthPath("sign-in"))} style={[styles.choice, { borderColor: colors.borderRole.subtle }]}><Text style={{ color: colors.textRole.primary }}>Log in</Text></TouchableOpacity>
            </View>
          </View>
        ) : null}

        {consentRequests.length ? (
          <View style={[styles.card, { backgroundColor: colors.surface.raised, borderColor: colors.borderRole.subtle }, Shadow.sm]}>
            <Text style={[styles.cardTitle, { color: colors.textRole.primary }, CompassFonts.bodyBold]}>School permission requests</Text>
            <Text style={[styles.cardBody, { color: colors.textRole.muted }, CompassFonts.body]}>
              A school can ask to follow your progress, but it cannot see your individual account until you choose. Your account stays available even when you keep it private.
            </Text>
            {consentRequests.map((item) => {
              const { shares, shows } = sharingWith(schools.find((s) => s.schoolId === item.schoolId));
              return (
              <View key={item.id} style={[styles.consentBox, { borderColor: colors.borderRole.subtle, backgroundColor: colors.surface.subtle }]}>
                <Text style={[styles.consentTitle, { color: colors.textRole.primary }, CompassFonts.bodyBold]}>{item.schoolName ?? "Your school"}</Text>
                {item.schoolAddress ? <Text style={[styles.cardBody, { color: colors.textRole.muted }, CompassFonts.body]}>{item.schoolAddress}</Text> : null}
                <Text style={[styles.cardBody, { color: colors.textRole.muted }, CompassFonts.body]}>
                  Requested access: {item.scope === "progress" ? "career progress" : item.scope === "full" ? "progress and contact" : "contact"}.
                </Text>
                {item.scope !== "contact" ? <Text style={[styles.cardBody, { color: colors.textRole.muted }, CompassFonts.body]}>
                  {shares ? `Share lets it see ${shows}` : JS_RULE}
                </Text> : null}
                {item.message ? <Text style={[styles.cardBody, { color: colors.textRole.primary }, CompassFonts.body]}>{item.message}</Text> : null}
                <View style={{ flexDirection: "row", gap: Spacing.sm }}>
                  {!shares ? null : <TouchableOpacity accessibilityRole="button" onPress={() => void respondToRequest(item, "grant")} disabled={requestBusy === item.id} style={[styles.choice, { borderColor: colors.borderRole.subtle, backgroundColor: colors.textRole.primary, opacity: requestBusy === item.id ? 0.6 : 1 }]}>
                    <Text style={[styles.choiceText, { color: colors.textRole.inverse }, CompassFonts.bodyBold]}>Share</Text>
                  </TouchableOpacity>}
                  <TouchableOpacity accessibilityRole="button" onPress={() => void respondToRequest(item, "decline")} disabled={requestBusy === item.id} style={[styles.choice, { borderColor: colors.borderRole.subtle, opacity: requestBusy === item.id ? 0.6 : 1 }]}>
                    <Text style={[styles.choiceText, { color: colors.textRole.primary }, CompassFonts.bodyBold]}>Keep private</Text>
                  </TouchableOpacity>
                </View>
              </View>
              );
            })}
            {requestErr ? <Text style={[styles.err, { color: colors.accentRole.danger }]}>{requestErr}</Text> : null}
          </View>
        ) : null}

        {/* Claim card */}
        <View style={[styles.card, { backgroundColor: colors.surface.raised, borderColor: colors.borderRole.subtle }, Shadow.sm]}>
          <Text style={[styles.cardTitle, { color: colors.textRole.primary }, CompassFonts.bodyBold]}>
            Have a claim code?
          </Text>
          {claimMsg ? <Text accessibilityRole="alert" style={[styles.ok, { color: colors.accentRole.success }]}>{claimMsg}</Text> : null}
          {claimMsg ? <Text style={[styles.cardBody, { color: colors.textRole.muted }, CompassFonts.body]}>Have another card? Enter its code here.</Text> : <Text style={[styles.cardBody, { color: colors.textRole.muted }, CompassFonts.body]}>
            If your school set up an account for you, enter the code from your
            card to make it yours.{" "}
            {isGuest ? "You will create an account first." : "You keep signing in the way you do now."}
          </Text>}
          <ClearableInput
            value={claimCode}
            onChangeText={setClaimCode}
            autoCapitalize="characters"
            placeholder="Claim code"
            placeholderTextColor={colors.textRole.muted}
          />
          {claimErr && <Text style={[styles.err, { color: colors.accentRole.danger }]}>{claimErr}</Text>}
          {/* After a claim the button waits for the next code. */}
          {claimMsg && !claimCode.trim() ? null : <TouchableOpacity
            accessibilityRole="button"
            onPress={doClaim}
            disabled={claimBusy}
            style={[styles.btnPrimary, { backgroundColor: colors.textRole.primary, opacity: claimBusy ? 0.6 : 1 }]}
          >
            {claimBusy ? (
              <ActivityIndicator color={colors.textRole.inverse} />
            ) : (
              <Text style={[styles.btnPrimaryText, { color: colors.textRole.inverse }, CompassFonts.bodyBold]}>Claim my account</Text>
            )}
          </TouchableOpacity>}
        </View>

        {/* Affiliate + consent card */}
        <View style={[styles.card, { backgroundColor: colors.surface.raised, borderColor: colors.borderRole.subtle }, Shadow.sm]}>
          <Text style={[styles.cardTitle, { color: colors.textRole.primary }, CompassFonts.bodyBold]}>
            Link your school
          </Text>
          <Text style={[styles.cardBody, { color: colors.textRole.muted }, CompassFonts.body]}>
            Enter your school&apos;s code to link your account. By default your school
            only sees anonymous totals — never your individual progress — unless
            you choose to share it below.
          </Text>

          <ClearableInput
            value={schoolCode}
            onChangeText={setSchoolCode}
            autoCapitalize="characters"
            placeholder="School code"
            placeholderTextColor={colors.textRole.muted}
          />
          {affErr && <Text style={[styles.err, { color: colors.accentRole.danger }]}>{affErr}</Text>}
          <TouchableOpacity
            accessibilityRole="button"
            onPress={doAffiliate}
            disabled={affBusy}
            style={[styles.btnPrimary, { backgroundColor: colors.textRole.primary, opacity: affBusy ? 0.6 : 1 }]}
          >
            {affBusy ? (
              <ActivityIndicator color={colors.textRole.inverse} />
            ) : (
              <Text style={[styles.btnPrimaryText, { color: colors.textRole.inverse }, CompassFonts.bodyBold]}>Link school</Text>
            )}
          </TouchableOpacity>

          {schoolsErr ? (
            <View style={{ gap: Spacing.sm }}>
              <Text accessibilityRole="alert" style={[styles.err, { color: colors.accentRole.danger }]}>We could not check your linked schools.</Text>
              <TouchableOpacity onPress={() => void loadSchools()} accessibilityRole="button" style={[styles.retry, { borderColor: colors.borderRole.subtle }]}>
                <Text style={[styles.choiceText, { color: colors.textRole.primary }, CompassFonts.bodyBold]}>Try again</Text>
              </TouchableOpacity>
            </View>
          ) : null}

          {schools.map((school) => {
            const name = school.schoolName ?? "your school";
            const choice = sharing[school.schoolId];
            const { shares, shows, on } = sharingWith(school);
            return (
              <View key={school.schoolId} style={{ gap: Spacing.md }}>
                <Text style={[styles.cardBody, { color: colors.textRole.primary }, CompassFonts.body]}>
                  Linked to {name}.
                </Text>
                <View style={[styles.consentBox, { borderColor: colors.borderRole.subtle, backgroundColor: colors.surface.subtle }]}>
                  <Text style={[styles.consentTitle, { color: colors.textRole.primary }, CompassFonts.bodyBold]}>
                    {!shares ? `Your progress and ${name}` : isJs ? `Let ${name} see you on its student list?` : `Share your individual progress with ${name}?`}
                  </Text>
                  <Text style={[styles.cardBody, { color: colors.textRole.muted }, CompassFonts.body]}>
                    {shares ? `This lets ${name} see ${shows} You can turn it off anytime.` : JS_RULE}
                  </Text>
                  <View style={{ flexDirection: "row", gap: Spacing.sm }}>
                    {([[true, "shared", "Share"], [false, "private", "Keep private"]] as const).filter(([share]) => !share || shares).map(([share, value, label]) => (
                      <TouchableOpacity
                        key={value}
                        onPress={() => void setConsent(school.schoolId, share)}
                        disabled={consentBusy !== null}
                        accessibilityRole="button"
                        accessibilityLabel={share ? `Share ${isJs ? "" : "my progress "}with ${name}` : `Keep private from ${name}`}
                        {...a11yToggle(choice === value)}
                        style={[
                          styles.choice,
                          {
                            borderColor: colors.borderRole.subtle,
                            backgroundColor: choice === value ? colors.textRole.primary : "transparent",
                            opacity: consentBusy ? 0.6 : 1,
                          },
                        ]}
                      >
                        <Text style={[styles.choiceText, { color: choice === value ? colors.textRole.inverse : colors.textRole.primary }, CompassFonts.bodyBold]}>
                          {label}
                        </Text>
                      </TouchableOpacity>
                    ))}
                  </View>
                  {consentErr === school.schoolId ? (
                    <Text accessibilityRole="alert" style={[styles.err, { color: colors.accentRole.danger }]}>That did not go through. Please try again.</Text>
                  ) : null}
                  <Text style={[styles.consentStatus, { color: colors.textRole.muted }, CompassFonts.bodyMedium]}>
                    {!shares && choice !== "private"
                      ? `${name} only sees anonymous totals. If you shared before, press Keep private to end that.`
                      : choice === "shared"
                      ? on
                      : choice === "private"
                        ? "Private. Your school only sees anonymous totals."
                        : "If you shared before, it stays on until you press Keep private. If you never shared, your school only sees anonymous totals."}
                  </Text>
                  <Text style={[styles.consentStatus, { color: colors.textRole.muted }, CompassFonts.body]}>
                    If you are under 18, discuss this choice with a parent or guardian. School staff must follow the safeguarding and data-protection rules applicable to your location in Nigeria.
                  </Text>
                </View>
              </View>
            );
          })}
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  scroll: {
    paddingVertical: Spacing.lg,
    paddingHorizontal: Spacing.lg,
    gap: Spacing.lg,
    flexGrow: 1,
  },
  back: { paddingVertical: Spacing.xs },
  backText: { fontSize: FontSize.md, fontWeight: '700' },
  h1: { fontSize: FontSize.xxl, fontWeight: '900' },
  card: {
    borderWidth: 1,
    borderRadius: Radius.xl,
    padding: Spacing.lg,
    gap: Spacing.sm,
  },
  cardTitle: { fontSize: FontSize.lg, fontWeight: '900' },
  cardBody: { fontSize: FontSize.sm, lineHeight: FontSize.sm * 1.5 },
  input: {
    borderWidth: 1,
    borderRadius: Radius.md,
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.sm,
    fontSize: FontSize.md,
    marginTop: Spacing.xs,
  },
  inputWrap: { position: "relative" },
  clearInput: { position: "absolute", right: Spacing.md, top: Spacing.sm + 1, zIndex: 1 },
  err: { fontSize: FontSize.sm, fontWeight: '700' },
  ok: { fontSize: FontSize.sm, fontWeight: '700' },
  btnPrimary: {
    borderRadius: Radius.full,
    paddingVertical: Spacing.md,
    alignItems: "center",
    justifyContent: "center",
    marginTop: Spacing.xs,
  },
  btnPrimaryText: { fontSize: FontSize.md, fontWeight: '700' },
  consentBox: {
    borderWidth: 1,
    borderRadius: Radius.lg,
    padding: Spacing.md,
    gap: Spacing.sm,
  },
  consentTitle: { fontSize: FontSize.md, fontWeight: '700' },
  choice: {
    flex: 1,
    borderWidth: 1,
    borderRadius: Radius.full,
    paddingVertical: Spacing.sm,
    alignItems: "center",
  },
  retry: {
    borderWidth: 1,
    borderRadius: Radius.full,
    paddingVertical: Spacing.sm,
    alignItems: "center",
  },
  choiceText: { fontSize: FontSize.sm, fontWeight: '700' },
  consentStatus: { fontSize: FontSize.xs, lineHeight: FontSize.xs * 1.5 },
});
