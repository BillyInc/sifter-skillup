/**
 * SignUpScreen - create a Sifter LevelUp account.
 * Email/password live via useAuth.signUpEmail.
 * On success -> onboarding (AccountTypeGate -> persona setup).
 *
 * Semantic tokens + CompassFonts (BRIEF chrome).
 */
import React, { useCallback, useState } from "react";
import { View, Text, StyleSheet, TouchableOpacity, Modal, ScrollView, TextInput, Pressable } from "react-native";
import { useFocusEffect, useLocalSearchParams, useRouter } from "expo-router";
import { useAuth } from "@/hooks/useAuth";
import { API } from "@/lib/api";
import { studentAccountApi } from "@/lib/provisioningData";
import { CLAIM_SIGN_UP_NOTE, normaliseClaimCode, withClaimCode } from "@/lib/claimLink";
import { useTheme, Spacing, FontSize, Brand, CompassFonts } from "@/theme";
import { SifterButton } from "@/components/ui";
import {
  AuthScaffold,
  AuthField,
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

  return (
    <AuthScaffold>
      <TouchableOpacity
        style={styles.back}
        onPress={() => router.replace(withClaimCode("/", claimCode) as any)}
        hitSlop={8}
      >
        <Text style={[styles.backText, { color: colors.accentRole.action }, CompassFonts.bodyBold]}>
          {"<- Back"}
        </Text>
      </TouchableOpacity>

      <Text accessibilityRole="header" style={[styles.title, { color: colors.textRole.primary }, CompassFonts.displayBold]}>
        {isDevAccount ? "Use a dev account" : "Create your account"}
      </Text>

      {linkClaim && normaliseClaimCode(claimCode) === linkClaim ? (
        <Text style={[{ color: colors.textRole.secondary, fontSize: FontSize.sm, lineHeight: FontSize.sm * 1.5 }, CompassFonts.body]}>
          {CLAIM_SIGN_UP_NOTE}
        </Text>
      ) : null}

      <ErrorNote message={error} />

      {typeof __DEV__ !== "undefined" && __DEV__ ? (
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

      <View style={styles.nameRow}>
        <View style={{ flex: 1 }}>
          <AuthField
            label="First name"
            value={firstName}
            onChangeText={setFirstName}
            autoFocus
            onSubmit={submit}
          />
        </View>
        <View style={{ flex: 1 }}>
          <AuthField
            label="Last name"
            value={lastName}
            onChangeText={setLastName}
            onSubmit={submit}
          />
        </View>
      </View>

      <AuthField
        label="Middle name (optional)"
        value={middleName}
        onChangeText={setMiddleName}
        onSubmit={submit}
      />

      <AuthField
        label="Name to show (optional)"
        value={displayName}
        onChangeText={setDisplayName}
        onSubmit={submit}
      />
      <Text style={{ color: colors.textRole.muted, fontSize: FontSize.xs, lineHeight: 17 }}>
        This is the name you will see in the app. It is not your legal name, so you can use a nickname or just your first name. Do not use an email address or phone number. You can skip this and change it later in Settings.
      </Text>

      <View style={styles.fieldGroup}>
        <Text style={[styles.label, { color: colors.textRole.secondary }, CompassFonts.bodyBold]}>Date of birth</Text>
        <View style={styles.dateRow}>
          <View style={styles.dateInputWrap}>
            <TextInput
              value={dateOfBirth}
              onChangeText={setDateOfBirth}
              placeholder="DD/MM/YYYY"
              placeholderTextColor={colors.textRole.placeholder}
              keyboardType="numbers-and-punctuation"
              {...submitOnEnter(submit)}
              style={[styles.dateInput, { color: colors.textRole.primary, backgroundColor: colors.surface.subtle, borderColor: colors.borderRole.subtle }, CompassFonts.body]}
            />
            {dateOfBirth ? (
              <TouchableOpacity
                onPress={() => setDateOfBirth("")}
                style={styles.dateClearButton}
                accessibilityRole="button"
                accessibilityLabel="Clear date of birth"
                {...NOT_A_TAB_STOP}
              >
                <Text style={[styles.dateClearText, { color: colors.textRole.muted }]}>Clear</Text>
              </TouchableOpacity>
            ) : null}
          </View>
          <TouchableOpacity
            onPress={() => setDatePickerOpen(true)}
            style={[styles.dateButton, { borderColor: colors.borderRole.subtle }]}
          >
            <Text style={[{ color: colors.accentRole.action }, CompassFonts.bodyBold]}>Choose</Text>
          </TouchableOpacity>
        </View>
        <Text style={[styles.hint, { color: colors.textRole.muted }, CompassFonts.body]}>Type it or choose day, month and year.</Text>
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
        placeholder="********"
        hint="At least 8 characters"
        autoComplete="new-password"
        onSubmit={submit}
      />
      <AuthField
        label="Confirm password"
        value={confirmPassword}
        onChangeText={setConfirmPassword}
        secure
        placeholder="********"
        autoComplete="new-password"
        onSubmit={submit}
      />
      <AuthField
        label="School code (optional)"
        value={schoolCode}
         onChangeText={(value) => setSchoolCode(value.toUpperCase())}
         placeholder="SCHOOL-XXXXXXXX"
         hint="You can also add this during onboarding."
        onSubmit={submit}
      />
      <AuthField
        label="Student claim code (optional)"
        value={claimCode}
        onChangeText={handleClaimChange}
        placeholder="SCHOOL-SS1-XXXXXXXX"
        hint="Use this if your school already created your student account."
        onSubmit={submit}
      />
      {passwordMismatch ? (
        <Text style={[styles.inlineError, { color: colors.accentRole.danger }, CompassFonts.bodyMedium]}>
          Passwords do not match.
        </Text>
      ) : null}

      {codeSent ? (
        <AuthField
          label="Email verification code"
          value={emailCode}
          onChangeText={setEmailCode}
          keyboardType="number-pad"
          placeholder="123456"
          autoFocus
          hint={devCode ? `Development code: ${devCode} or 000000` : "Enter the 6-digit code sent to your email"}
          onSubmit={submit}
        />
      ) : null}

      <SifterButton
        label={codeSent ? (isDevAccount ? "Use dev account ->" : "Verify & create account ->") : "Send email code ->"}
        onPress={submit}
        loading={busy}
        variant="track"
        color={Brand.primary}
        size="lg"
        fullWidth
      />
      <ErrorNote message={error} />

      <View style={styles.row}>
        <Text style={[styles.muted, { color: colors.textRole.muted }, CompassFonts.body]}>
          Already have an account?
        </Text>
        <TouchableOpacity onPress={() => router.replace(withClaimCode("/(auth)/sign-in", claimCode) as any)} hitSlop={8}>
          <Text style={[styles.link, { color: colors.accentRole.action }, CompassFonts.bodyBold]}>
            Sign in
          </Text>
        </TouchableOpacity>
      </View>

      <LegalFooter
        action="creating an account"
        onShowTerms={() => setShowTerms(true)}
        onShowPrivacy={() => setShowPrivacy(true)}
      />

      <TermsModal visible={showTerms} onClose={() => setShowTerms(false)} />
      <PrivacyModal visible={showPrivacy} onClose={() => setShowPrivacy(false)} />
      <DatePickerModal
        visible={datePickerOpen}
        value={dateOfBirth}
        onClose={() => setDatePickerOpen(false)}
        onSelect={(value) => { setDateOfBirth(value); setDatePickerOpen(false); }}
      />
    </AuthScaffold>
  );
}

function DatePickerModal({ visible, value, onClose, onSelect }: { visible: boolean; value: string; onClose: () => void; onSelect: (value: string) => void }) {
  const { colors } = useTheme();
  const now = new Date();
  const [search, setSearch] = useState("");
  const [day, setDay] = useState(value.split("/")[0] || "");
  const [month, setMonth] = useState(value.split("/")[1] || "");
  const [year, setYear] = useState(value.split("/")[2] || "");
  const months = ["01", "02", "03", "04", "05", "06", "07", "08", "09", "10", "11", "12"];
  const years = Array.from({ length: now.getFullYear() - 1899 }, (_, i) => String(now.getFullYear() - i)).filter((item) => item.includes(search));
  const maxDay = day && month && year ? new Date(Number(year), Number(month), 0).getDate() : 31;
  const days = Array.from({ length: maxDay }, (_, i) => String(i + 1).padStart(2, "0"));
  const choose = () => {
    const candidate = day && month && year ? `${day.padStart(2, "0")}/${month}/${year}` : "";
    if (candidate && toIsoDate(candidate)) onSelect(candidate);
  };
  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <View style={styles.modalBackdrop}>
        <View style={[styles.modalCard, { backgroundColor: colors.surface.raised }]}>
          <Text style={[styles.modalTitle, { color: colors.textRole.primary }, CompassFonts.displayBold]}>Date of birth</Text>
          <Text style={[styles.hint, { color: colors.textRole.muted }, CompassFonts.body]}>Choose a value or search for a year.</Text>
          <View style={styles.pickerRow}>{["Day", "Month"].map((label) => <Text key={label} style={[styles.pickerLabel, { color: colors.textRole.muted }, CompassFonts.bodyBold]}>{label}</Text>)}</View>
          <View style={styles.choiceRow}>
            <ScrollView horizontal showsHorizontalScrollIndicator={false}>{days.map((item) => <Pressable key={item} onPress={() => setDay(item)} style={[styles.choice, day === item && { backgroundColor: Brand.primary }]}><Text style={{ color: day === item ? colors.accentRole.onFill : colors.textRole.primary }}>{item}</Text></Pressable>)}</ScrollView>
          </View>
          <View style={styles.choiceRow}><ScrollView horizontal showsHorizontalScrollIndicator={false}>{months.map((item) => <Pressable key={item} onPress={() => { setMonth(item); const nextMax = year ? new Date(Number(year), Number(item), 0).getDate() : 31; if (Number(day) > nextMax) setDay(String(nextMax).padStart(2, "0")); }} style={[styles.choice, month === item && { backgroundColor: Brand.primary }]}><Text style={{ color: month === item ? colors.accentRole.onFill : colors.textRole.primary }}>{item}</Text></Pressable>)}</ScrollView></View>
          <TextInput value={search} onChangeText={setSearch} placeholder="Search year" placeholderTextColor={colors.textRole.placeholder} keyboardType="number-pad" style={[styles.yearSearch, { color: colors.textRole.primary, backgroundColor: colors.surface.subtle, borderColor: colors.borderRole.subtle }]} />
          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ maxHeight: 44 }}>{years.map((item) => <Pressable key={item} onPress={() => { setYear(item); if (month && Number(day) > new Date(Number(item), Number(month), 0).getDate()) setDay(String(new Date(Number(item), Number(month), 0).getDate()).padStart(2, "0")); }} style={[styles.choice, year === item && { backgroundColor: Brand.primary }]}><Text style={{ color: year === item ? colors.accentRole.onFill : colors.textRole.primary }}>{item}</Text></Pressable>)}</ScrollView>
          <View style={styles.modalActions}><TouchableOpacity onPress={onClose}><Text style={[{ color: colors.textRole.secondary }, CompassFonts.bodyBold]}>Cancel</Text></TouchableOpacity><SifterButton label="Use date" onPress={choose} variant="track" color={Brand.primary} size="md" disabled={!day || !month || !year} /></View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  back: { alignSelf: "flex-start", paddingVertical: 4 },
  backText: { fontSize: FontSize.md },
  title: {
    fontSize: FontSize.xxl,
    textAlign: "center",
    marginBottom: Spacing.xs,
  },
  nameRow: { flexDirection: "row", gap: Spacing.md },
  fieldGroup: { gap: 6 },
  label: { fontSize: FontSize.sm },
  hint: { fontSize: FontSize.xs, lineHeight: 17 },
  dateRow: { flexDirection: "row", gap: Spacing.sm, alignItems: "center" },
  dateInputWrap: { flex: 1, position: "relative" },
  dateInput: { width: "100%", minHeight: 48, borderWidth: 1, borderRadius: 12, paddingHorizontal: 14, paddingRight: 58, fontSize: FontSize.md },
  dateClearButton: { position: "absolute", right: 8, top: 7, minHeight: 34, justifyContent: "center", paddingHorizontal: 4 },
  dateClearText: { fontSize: FontSize.xs, fontWeight: "700" },
  dateButton: { minHeight: 48, borderWidth: 1, borderRadius: 12, paddingHorizontal: 14, justifyContent: "center" },
  modalBackdrop: { flex: 1, justifyContent: "flex-end", backgroundColor: "rgba(0,0,0,0.35)" },
  modalCard: { borderTopLeftRadius: 24, borderTopRightRadius: 24, padding: Spacing.lg, gap: Spacing.sm },
  modalTitle: { fontSize: FontSize.xl },
  pickerRow: { flexDirection: "row", justifyContent: "space-around" },
  pickerLabel: { fontSize: FontSize.xs },
  choiceRow: { minHeight: 42 },
  choice: { minWidth: 42, height: 38, borderRadius: 19, alignItems: "center", justifyContent: "center", marginRight: 6, paddingHorizontal: 10 },
  yearSearch: { minHeight: 44, borderWidth: 1, borderRadius: 12, paddingHorizontal: 14 },
  modalActions: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", paddingTop: Spacing.sm },
  row: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    marginTop: Spacing.xs,
  },
  muted: { fontSize: FontSize.sm },
  link: { fontSize: FontSize.sm },
  inlineError: { fontSize: FontSize.sm, marginTop: -Spacing.xs },
  devPanel: { borderWidth: 1, borderRadius: 12, padding: Spacing.md, gap: Spacing.sm },
  devTitle: { fontSize: FontSize.sm },
  devGrid: { flexDirection: "row", flexWrap: "wrap", gap: Spacing.xs },
  devChip: { borderWidth: 1, borderRadius: 999, paddingHorizontal: 10, paddingVertical: 8 },
  devChipText: { fontSize: FontSize.xs },
  devHint: { fontSize: FontSize.xs },
});
