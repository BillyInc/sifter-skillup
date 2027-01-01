/**
 * SignUpScreen - create a Sifter LevelUp account.
 * Email/password live via useAuth.signUpEmail.
 * On success -> onboarding (AccountTypeGate -> persona setup).
 *
 * Semantic tokens + CompassFonts (BRIEF chrome).
 */
import React, { useCallback, useState } from "react";
import { View, Text, StyleSheet, TouchableOpacity, Modal, ScrollView, TextInput } from "react-native";
import { useFocusEffect, useLocalSearchParams, useRouter } from "expo-router";
import { useAuth } from "@/hooks/useAuth";
import { API } from "@/lib/api";
import { studentAccountApi } from "@/lib/provisioningData";
import { CLAIM_SIGN_UP_NOTE, normaliseClaimCode, withClaimCode } from "@/lib/claimLink";
import { useResponsive } from "@/hooks/useResponsive";
import { useTheme, Brand, CompassFonts } from "@/theme";
import { a11yState, SpacePressable } from "@/components/onboarding/a11y";
import { SifterButton } from "@/components/ui";
import {
  AuthScaffold,
  AuthDisclosure,
  AuthField,
  AuthHeading,
  AuthNote,
  AuthSwitch,
  LegalFooter,
  NOT_A_TAB_STOP,
  submitOnEnter,
  ErrorNote,
  TermsModal,
  PrivacyModal,
} from "./auth/authShared";

function toIsoDate(value: string): string | null {
  const trimmed = value.trim();
  const slash = trimmed.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  if (slash) {
    const [, dd, mm, yyyy] = slash;
    const day = Number(dd);
    const month = Number(mm);
    const year = Number(yyyy);
    const date = new Date(Date.UTC(year, month - 1, day));
    if (
      date.getUTCFullYear() === year &&
      date.getUTCMonth() === month - 1 &&
      date.getUTCDate() === day
    ) {
      return withinDobBounds(date)
        ? `${yyyy}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`
        : null;
    }
    return null;
  }
  const iso = trimmed.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!iso) return null;
  const date = new Date(Date.UTC(Number(iso[1]), Number(iso[2]) - 1, Number(iso[3])));
  return date.getUTCFullYear() === Number(iso[1]) &&
    date.getUTCMonth() === Number(iso[2]) - 1 &&
    date.getUTCDate() === Number(iso[3]) &&
    withinDobBounds(date)
    ? trimmed
    : null;
}

/** Puts the slashes in as someone types the digits of a date; anything else is left as typed. */
function formatDob(next: string, previous: string): string {
  // A slash typed right after the one already put in.
  if (next === `${previous}/` && previous.endsWith("/")) return previous;
  if (next.length < previous.length || !/^[\d/]*$/.test(next)) return next;
  const digits = next.replace(/\//g, "");
  if (next.includes("/") && !/^\d{2}\/(\d{0,2}|\d{2}\/\d*)$/.test(next)) return next;
  if (digits.length < 2) return digits;
  if (digits.length < 4) return `${digits.slice(0, 2)}/${digits.slice(2)}`;
  return `${digits.slice(0, 2)}/${digits.slice(2, 4)}/${digits.slice(4, 8)}`;
}

function withinDobBounds(date: Date): boolean {
  const earliest = new Date(Date.UTC(1900, 0, 1));
  const today = new Date();
  const latest = new Date(Date.UTC(today.getFullYear(), today.getMonth(), today.getDate()));
  return date >= earliest && date <= latest;
}

function friendlySignupError(error: unknown, fallback: string) {
  const message = error instanceof Error ? error.message : String(error || "");
  if (!message) return fallback;
  if (/already registered|already exists/i.test(message)) {
    return "An account already exists for this email. Please log in instead.";
  }
  if (/invalid verification code/i.test(message)) {
    return "That code is not correct. Check the email and try again.";
  }
  if (/expired/i.test(message)) {
    return "That code has expired. Please request a new one.";
  }
  if (/request a verification code/i.test(message)) {
    return "Please request a new verification code before creating your account.";
  }
  if (/too many attempts/i.test(message)) {
    return "Too many attempts. Please request a new verification code.";
  }
  if (/bad request|internal server error|schema|column|relation|violates|null value/i.test(message)) {
    return fallback;
  }
  return message;
}

const DEV_SIGNUP_PRESETS = [
  {
    label: "SS Student",
    firstName: "Dev",
    lastName: "Senior",
    email: "levelup.dev+ss@student.test",
  },
  {
    label: "JAMB",
    firstName: "Dev",
    lastName: "Jamb",
    email: "levelup.dev+jamb@student.test",
  },
  {
    label: "University",
    firstName: "Dev",
    lastName: "University",
    email: "levelup.dev+university@student.test",
  },
  {
    label: "Graduate",
    firstName: "Dev",
    lastName: "Graduate",
    email: "levelup.dev+graduate@student.test",
  },
  {
    label: "Skilled",
    firstName: "Dev",
    lastName: "Skilled",
    email: "levelup.dev+skilled@student.test",
  },
  {
    label: "Professional",
    firstName: "Dev",
    lastName: "Professional",
    email: "levelup.dev+professional@student.test",
  },
  {
    label: "School Admin",
    firstName: "Dev",
    lastName: "SchoolAdmin",
    email: "levelup.dev+school-admin@educator.test",
  },
  {
    label: "University Admin",
    firstName: "Dev",
    lastName: "UniversityAdmin",
    email: "levelup.dev+university-admin@educator.test",
  },
] as const;

const DEV_PASSWORD = "Password123!";
const DEV_EMAIL_CODE = "000000";

export default function SignUpScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{ claim?: string | string[]; school_code?: string | string[] }>();
  const { colors } = useTheme();
  const { signInEmail, signUpEmail } = useAuth();

  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [middleName, setMiddleName] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [dateOfBirth, setDateOfBirth] = useState("");
  const [datePickerOpen, setDatePickerOpen] = useState(false);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [schoolCode, setSchoolCode] = useState(() => {
    const value = params.school_code;
    return (Array.isArray(value) ? value[0] : value) ?? "";
  });
  // From a school's login card. It stays in the address until it is used or cleared.
  const linkClaim = normaliseClaimCode(params.claim);
  const [claimCode, setClaimCode] = useState(linkClaim);
  const [confirmPassword, setConfirmPassword] = useState("");
  const [emailCode, setEmailCode] = useState("");
  const [codeSent, setCodeSent] = useState(false);
  // Once the code is sent the page is about the code; the details can be opened again.
  const [editing, setEditing] = useState(false);
  const [namesOpen, setNamesOpen] = useState(false);
  // Until it is opened or closed by hand, the section opens when there is a code in it.
  const [codesChoice, setCodesOpen] = useState<boolean | null>(null);
  const [devCode, setDevCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [showTerms, setShowTerms] = useState(false);
  const [showPrivacy, setShowPrivacy] = useState(false);
  const passwordMismatch = Boolean(confirmPassword && password !== confirmPassword);
  const isDevAccount = DEV_SIGNUP_PRESETS.some(
    (preset) => preset.email === email.trim().toLowerCase(),
  );

  useFocusEffect(
    useCallback(() => {
      return () => {
        // Never retain signup data when this route loses focus. In particular,
        // do not let browser/native credential autofill look like app state.
        setFirstName("");
        setLastName("");
        setMiddleName("");
        setDisplayName("");
        setDateOfBirth("");
        setEmail("");
        setPassword("");
        setSchoolCode("");
        setClaimCode("");
        setConfirmPassword("");
        setEmailCode("");
        setCodeSent(false);
        setEditing(false);
        setDevCode("");
        setError("");
      };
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

  const handleEmailChange = (value: string) => {
    setEmail(value);
    setCodeSent(false);
    setDevCode("");
    setEmailCode("");
    setError("");
  };

  const validateBaseFields = () => {
    setError("");
    if (!firstName || !lastName || !email || !password || !dateOfBirth) {
      setError("Complete your name, date of birth, email and password.");
      return false;
    }
    if (!toIsoDate(dateOfBirth)) {
      setError("Enter a real date of birth as DD/MM/YYYY (from 01/01/1900 to today).");
      return false;
    }
    if (password.length < 8) {
      setError("Password must be at least 8 characters.");
      return false;
    }
    if (password !== confirmPassword) {
      setError("Passwords do not match.");
      return false;
    }
    return true;
  };

  const applyDevPreset = (preset: (typeof DEV_SIGNUP_PRESETS)[number]) => {
    setFirstName(preset.firstName);
    setMiddleName("");
    setDisplayName("");
    setLastName(preset.lastName);
    setDateOfBirth("01/01/2000");
    setEmail(preset.email);
    setPassword(DEV_PASSWORD);
    setConfirmPassword(DEV_PASSWORD);
    setEmailCode(DEV_EMAIL_CODE);
    setCodeSent(true);
    setDevCode(DEV_EMAIL_CODE);
    setError("");
  };

  const handleSendCode = async () => {
    if (!validateBaseFields()) return;
    setBusy(true);
    try {
      const result = await API.requestEmailVerificationCode(email.trim());
      setCodeSent(true);
      setEditing(false);
      setDevCode(result.devCode ?? "");
      setError("");
    } catch (e: any) {
      setError(friendlySignupError(e, "We could not send your code. Please try again."));
    } finally {
      setBusy(false);
    }
  };

  const handleCreate = async () => {
    if (!validateBaseFields()) {
      return;
    }
    if (!emailCode.trim()) {
      setError("Enter the verification code sent to your email.");
      return;
    }
    setBusy(true);
    try {
      const isoDob = toIsoDate(dateOfBirth);
      if (!isoDob) {
        setError("Enter a real date of birth as DD/MM/YYYY (from 01/01/1900 to today).");
        return;
      }
      const profile = {
          first_name: firstName,
          middle_name: middleName || undefined,
          last_name: lastName,
          display_name: displayName.trim() || undefined,
          date_of_birth: isoDob,
          email_code: emailCode.trim(),
      };
      let needsOnboarding = true;
      if (isDevAccount) {
        // Dev presets normally authenticate seeded accounts. If a fixture is
        // absent from a fresh database, fall back to creating that fixture.
        try {
          await signInEmail(email.trim(), password);
          // This is a login to an existing fixture, not account creation.
          // AuthLayout will send a completed fixture to its own destination.
          needsOnboarding = false;
        } catch {
          await signUpEmail(email.trim(), password, profile);
        }
      } else {
        await signUpEmail(email.trim(), password, profile);
      }
      if (schoolCode.trim()) {
        try { await studentAccountApi.affiliate(schoolCode.trim()); } catch { /* can be linked later from onboarding */ }
      }
      let unusedClaim = "";
      if (claimCode.trim()) {
        try {
          await studentAccountApi.claim({ code: claimCode.trim() });
        } catch {
          // The account is already created. The code stays with the student
          // through onboarding, which ends on My school to try it again.
          unusedClaim = claimCode;
        }
      }
      if (needsOnboarding) {
        router.replace(withClaimCode("/(auth)/onboarding", unusedClaim) as any);
      }
    } catch (e: any) {
      setError(friendlySignupError(e, "We could not create your account. Please try again."));
    } finally {
      setBusy(false);
    }
  };

  const submit = () => {
    if (!busy) void (codeSent ? handleCreate() : handleSendCode());
  };

  const showDetails = !codeSent || editing;
  const codesOpen = codesChoice ?? Boolean(schoolCode || claimCode);

  return (
    <AuthScaffold>
      <AuthHeading
        title={isDevAccount ? "Use a dev account" : codeSent ? "Check your email" : "Create your account"}
        body={codeSent ? `Enter the 6-digit code we sent to ${email.trim()}.` : "We will email you a code to confirm it is you."}
        onBack={() => router.replace(withClaimCode("/", claimCode) as any)}
      />

      {linkClaim && normaliseClaimCode(claimCode) === linkClaim ? <AuthNote>{CLAIM_SIGN_UP_NOTE}</AuthNote> : null}

      {typeof __DEV__ !== "undefined" && __DEV__ && !codeSent ? (
        <View style={[styles.devPanel, { borderColor: colors.borderRole.subtle, backgroundColor: colors.surface.subtle }]}>
          <Text style={[styles.devTitle, { color: colors.textRole.secondary }, CompassFonts.bodyBold]}>
            Dev test accounts
          </Text>
          <View style={styles.devGrid}>
            {DEV_SIGNUP_PRESETS.map((preset) => (
              <TouchableOpacity
                key={preset.email}
                onPress={() => applyDevPreset(preset)}
                style={[styles.devChip, { borderColor: colors.borderRole.subtle }]}
              >
                <Text style={[styles.devChipText, { color: colors.accentRole.action }, CompassFonts.bodyBold]}>
                  {preset.label}
                </Text>
              </TouchableOpacity>
            ))}
          </View>
          <Text style={[styles.devHint, { color: colors.textRole.muted }, CompassFonts.body]}>
            Presets sign in to existing dev accounts. Password: {DEV_PASSWORD} / code: {DEV_EMAIL_CODE}
          </Text>
        </View>
      ) : null}

      {showDetails ? (
        <>
          <View style={styles.nameRow}>
            <View style={styles.half}>
              <AuthField label="First name" value={firstName} onChangeText={setFirstName} autoFocus={!editing} onSubmit={submit} />
            </View>
            <View style={styles.half}>
              <AuthField label="Last name" value={lastName} onChangeText={setLastName} onSubmit={submit} />
            </View>
          </View>

          <View style={styles.fieldGroup}>
            <Text style={[styles.label, { color: colors.textRole.primary }, CompassFonts.bodyMedium]}>Date of birth</Text>
            <View style={styles.dateRow}>
              <View style={styles.dateInputWrap}>
                <TextInput
                  value={dateOfBirth}
                  onChangeText={(value) => setDateOfBirth(formatDob(value, dateOfBirth))}
                  accessibilityLabel="Date of birth"
                  placeholder="DD/MM/YYYY"
                  placeholderTextColor={colors.textRole.placeholder}
                  keyboardType="numbers-and-punctuation"
                  {...submitOnEnter(submit)}
                  style={[styles.dateInput, { color: colors.textRole.primary, backgroundColor: colors.surface.raised, borderColor: colors.borderRole.control }, CompassFonts.body]}
                />
                {dateOfBirth ? (
                  <TouchableOpacity
                    onPress={() => setDateOfBirth("")}
                    style={styles.dateClearButton}
                    accessibilityRole="button"
                    accessibilityLabel="Clear date of birth"
                    {...NOT_A_TAB_STOP}
                  >
                    <Text style={[styles.dateClearText, { color: colors.textRole.muted }, CompassFonts.bodyMedium]}>Clear</Text>
                  </TouchableOpacity>
                ) : null}
              </View>
              <TouchableOpacity
                accessibilityRole="button"
                accessibilityLabel="Choose date of birth"
                onPress={() => setDatePickerOpen(true)}
                style={[styles.dateButton, { borderColor: colors.borderRole.control }]}
              >
                <Text style={[styles.dateButtonText, { color: colors.textRole.primary }, CompassFonts.bodyMedium]}>Choose</Text>
              </TouchableOpacity>
            </View>
          </View>

          <AuthField
            label="Email address"
            value={email}
            onChangeText={handleEmailChange}
            keyboardType="email-address"
            placeholder="you@example.com"
            autoComplete="off"
            onSubmit={submit}
          />
          <AuthField
            label="Password"
            value={password}
            onChangeText={setPassword}
            secure
            hint="At least 8 characters"
            autoComplete="new-password"
            onSubmit={submit}
          />
          <View style={styles.fieldGroup}>
            <AuthField
              label="Confirm password"
              value={confirmPassword}
              onChangeText={setConfirmPassword}
              secure
              autoComplete="new-password"
              onSubmit={submit}
            />
            {passwordMismatch ? (
              <Text style={[styles.inlineError, { color: colors.accentRole.danger }, CompassFonts.bodyMedium]}>
                Passwords do not match.
              </Text>
            ) : null}
          </View>

          <View>
            <AuthDisclosure label="Add a middle name or nickname" open={namesOpen} onToggle={() => setNamesOpen((open) => !open)}>
              <AuthField label="Middle name (optional)" value={middleName} onChangeText={setMiddleName} onSubmit={submit} />
              <AuthField
                label="Name to show (optional)"
                value={displayName}
                onChangeText={setDisplayName}
                hint="The name you will see in the app, such as a nickname. Do not use an email address or phone number. You can change it later in Settings."
                onSubmit={submit}
              />
            </AuthDisclosure>
            <View style={styles.joined}>
              <AuthDisclosure label="My school gave me a code" open={codesOpen} onToggle={() => setCodesOpen(!codesOpen)}>
                <AuthField
                  label="School code (optional)"
                  value={schoolCode}
                  onChangeText={(value) => { setCodesOpen(true); setSchoolCode(value.toUpperCase()); }}
                  placeholder="SCHOOL-XXXXXXXX"
                  hint="You can also add this later."
                  onSubmit={submit}
                />
                <AuthField
                  label="Student claim code (optional)"
                  value={claimCode}
                  onChangeText={(value) => { setCodesOpen(true); handleClaimChange(value); }}
                  placeholder="SCHOOL-SS1-XXXXXXXX"
                  hint="Use this if your school already created your student account."
                  onSubmit={submit}
                />
              </AuthDisclosure>
            </View>
          </View>
        </>
      ) : null}

      {codeSent ? (
        <AuthField
          label="Email verification code"
          value={emailCode}
          onChangeText={setEmailCode}
          keyboardType="number-pad"
          placeholder="123456"
          autoFocus
          hint={devCode ? `Development code: ${devCode} or 000000` : "It can take a minute. Check your spam folder too."}
          onSubmit={submit}
        />
      ) : null}

      <ErrorNote message={error} />
      <SifterButton
        label={codeSent ? (isDevAccount ? "Use dev account" : "Verify & create account") : "Send email code"}
        onPress={submit}
        loading={busy}
        variant="track"
        color={Brand.primary}
        size="lg"
        fullWidth
      />

      {codeSent ? (
        <View style={styles.codeActions}>
          <TouchableOpacity accessibilityRole="button" onPress={() => { if (!busy) void handleSendCode(); }} style={styles.textButton}>
            <Text style={[styles.textButtonLabel, { color: colors.accentRole.action }, CompassFonts.bodyBold]}>Send a new code</Text>
          </TouchableOpacity>
          {editing ? null : (
            <TouchableOpacity accessibilityRole="button" onPress={() => setEditing(true)} style={styles.textButton}>
              <Text style={[styles.textButtonLabel, { color: colors.accentRole.action }, CompassFonts.bodyBold]}>Change my details</Text>
            </TouchableOpacity>
          )}
        </View>
      ) : null}

      <AuthSwitch
        question="Already have an account?"
        action="Log in"
        onPress={() => router.replace(withClaimCode("/(auth)/sign-in", claimCode) as any)}
      />

      <LegalFooter
        action="creating an account"
        onShowTerms={() => setShowTerms(true)}
        onShowPrivacy={() => setShowPrivacy(true)}
      />

      <TermsModal visible={showTerms} onClose={() => setShowTerms(false)} />
      <PrivacyModal visible={showPrivacy} onClose={() => setShowPrivacy(false)} />
      <DatePickerModal
        key={datePickerOpen ? "open" : "closed"}
        visible={datePickerOpen}
        value={dateOfBirth}
        onClose={() => setDatePickerOpen(false)}
        onSelect={(value) => { setDateOfBirth(value); setDatePickerOpen(false); }}
      />
    </AuthScaffold>
  );
}

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const two = (value: number) => String(value).padStart(2, "0");

function DatePickerModal({ visible, value, onClose, onSelect }: { visible: boolean; value: string; onClose: () => void; onSelect: (value: string) => void }) {
  const { colors } = useTheme();
  const { isMobile } = useResponsive();
  const [day, setDay] = useState(value.split("/")[0] || "");
  const [month, setMonth] = useState(value.split("/")[1] || "");
  const [year, setYear] = useState(value.split("/")[2] || "");
  const daysIn = (m: string, y: string) => new Date(y.length === 4 ? Number(y) : 2000, Number(m) || 1, 0).getDate();
  const keepDay = (m: string, y: string) => { if (Number(day) > daysIn(m, y)) setDay(two(daysIn(m, y))); };
  const candidate = day && month && year.length === 4 ? `${day.padStart(2, "0")}/${month}/${year}` : "";
  const valid = Boolean(candidate && toIsoDate(candidate));

  const choice = (label: string, name: string, selected: boolean, onPress: () => void, width: "14.28%" | "25%") => (
    <View key={name} style={[styles.choiceCell, { width }]}>
      <SpacePressable
        accessibilityRole="button"
        accessibilityLabel={name}
        {...a11yState({ selected })}
        onPress={onPress}
        style={[styles.choice, selected && { backgroundColor: Brand.primary }]}
      >
        <Text style={[styles.choiceText, { color: selected ? Brand.onPrimary : colors.textRole.primary }, CompassFonts.bodyMedium]}>{label}</Text>
      </SpacePressable>
    </View>
  );

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <View style={[styles.modalBackdrop, isMobile ? null : styles.modalCentred]}>
        <ScrollView style={[styles.modalCard, isMobile ? null : styles.modalCardCentred, { backgroundColor: colors.surface.raised }]} contentContainerStyle={styles.modalContent} keyboardShouldPersistTaps="handled">
          <Text accessibilityRole="header" style={[styles.modalTitle, { color: colors.textRole.primary }, CompassFonts.displayBold]}>Date of birth</Text>
          <AuthField label="Year" value={year} onChangeText={(next) => { const clean = next.replace(/\D/g, "").slice(0, 4); setYear(clean); keepDay(month, clean); }} keyboardType="number-pad" placeholder="2008" />
          <Text style={[styles.label, { color: colors.textRole.primary }, CompassFonts.bodyMedium]}>Month</Text>
          <View style={styles.choiceGrid}>
            {MONTHS.map((name, i) => choice(name, name, month === two(i + 1), () => { setMonth(two(i + 1)); keepDay(two(i + 1), year); }, "25%"))}
          </View>
          <Text style={[styles.label, { color: colors.textRole.primary }, CompassFonts.bodyMedium]}>Day</Text>
          <View style={styles.choiceGrid}>
            {Array.from({ length: month ? daysIn(month, year) : 31 }, (_, i) => choice(String(i + 1), `Day ${i + 1}`, Number(day) === i + 1, () => setDay(two(i + 1)), "14.28%"))}
          </View>
          <View style={styles.modalActions}>
            <View style={styles.half}><SifterButton label="Cancel" onPress={onClose} variant="ghost" size="lg" fullWidth /></View>
            <View style={styles.half}><SifterButton label="Use date" onPress={() => { if (valid) onSelect(candidate); }} variant="track" color={Brand.primary} size="lg" fullWidth disabled={!valid} /></View>
          </View>
        </ScrollView>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  nameRow: { flexDirection: "row", gap: 12 },
  half: { flex: 1, minWidth: 0 },
  fieldGroup: { gap: 6 },
  label: { fontSize: 15, lineHeight: 22 },
  dateRow: { flexDirection: "row", gap: 8, alignItems: "center" },
  dateInputWrap: { flex: 1, minWidth: 0, position: "relative" },
  dateInput: { width: "100%", minHeight: 50, borderWidth: 1, borderRadius: 10, paddingLeft: 14, paddingRight: 58, fontSize: 16 },
  dateClearButton: { position: "absolute", right: 4, top: 3, minHeight: 44, minWidth: 44, alignItems: "center", justifyContent: "center" },
  dateClearText: { fontSize: 15 },
  dateButton: { minHeight: 50, borderWidth: 1, borderRadius: 10, paddingHorizontal: 16, justifyContent: "center" },
  dateButtonText: { fontSize: 16 },
  inlineError: { fontSize: 15, lineHeight: 22 },
  // Two closed sections share one line between them.
  joined: { marginTop: -1 },
  codeActions: { flexDirection: "row", flexWrap: "wrap", justifyContent: "space-between", columnGap: 16 },
  textButton: { minHeight: 44, justifyContent: "center" },
  textButtonLabel: { fontSize: 16 },
  modalBackdrop: { flex: 1, justifyContent: "flex-end", alignItems: "center", backgroundColor: "rgba(0,0,0,0.45)" },
  modalCentred: { justifyContent: "center" },
  modalCardCentred: { borderRadius: 18 },
  modalCard: { width: "100%", maxWidth: 460, flexGrow: 0, maxHeight: "92%", borderTopLeftRadius: 18, borderTopRightRadius: 18 },
  modalContent: { padding: 20, gap: 10 },
  modalTitle: { fontSize: 22, lineHeight: 28 },
  choiceGrid: { flexDirection: "row", flexWrap: "wrap" },
  choiceCell: { padding: 1 },
  choice: { minHeight: 44, borderRadius: 10, alignItems: "center", justifyContent: "center" },
  choiceText: { fontSize: 16 },
  modalActions: { flexDirection: "row", justifyContent: "flex-end", alignItems: "center", gap: 10, paddingTop: 8 },
  devPanel: { borderWidth: 1, borderRadius: 10, padding: 12, gap: 8 },
  devTitle: { fontSize: 15 },
  devGrid: { flexDirection: "row", flexWrap: "wrap", gap: 6 },
  devChip: { borderWidth: 1, borderRadius: 999, paddingHorizontal: 10, paddingVertical: 8 },
  devChipText: { fontSize: 14 },
  devHint: { fontSize: 14 },
});
