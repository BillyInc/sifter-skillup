import React, { useEffect, useState } from 'react';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Linking, Modal, ScrollView, StyleSheet, Text, TextInput, TouchableOpacity, View } from 'react-native';
import { useRouter } from 'expo-router';
import { CompassFonts, FontSize, Radius, Shadow, Spacing, useTheme, webContainer } from '@/theme';
import { TEXT_MIN, TOUCH_TARGET_MIN } from '@/theme/touchTarget';
import { useAdminLanding } from '@/hooks/useAdminLanding';
import { useAuth } from '@/hooks/useAuth';
import { useSignOutWarning } from '@/hooks/useSignOutWarning';
import { AccountActionError } from "@/components/account/AccountActionError";
import { deleteAccountFailureMessage, isSessionExpiredError } from "@/lib/accountDeletion";
import { API } from '@/lib/api';
import { isAdminAccount } from '@/lib/accountType';
import { ADMIN_NAV_LABELS } from '@/lib/adminNav';
import AvatarPicker from '@/components/account/AvatarPicker';
import NameToShowField from '@/components/account/NameToShowField';
import TermsScreen from '@/screens/TermsScreen';
import PrivacyScreen from '@/screens/PrivacyScreen';

function SettingsCard({
  title,
  children,
}: {
  title: string;
  children: React.ReactNode;
}) {
  const { colors } = useTheme();

  return (
    <View style={[styles.card, { backgroundColor: colors.surface.raised, borderColor: colors.borderRole.subtle }, Shadow.sm]}>
      <Text style={[styles.cardTitle, { color: colors.textRole.muted }, CompassFonts.bodyMedium]}>{title}</Text>
      {children}
    </View>
  );
}

function Row({
  label,
  value,
}: {
  label: string;
  value: string;
}) {
  const { colors } = useTheme();

  return (
    <View style={[styles.row, { borderTopColor: colors.borderRole.subtle }]}>
      <Text style={[styles.rowLabel, { color: colors.textRole.secondary }, CompassFonts.bodyMedium]}>{label}</Text>
      <Text style={[styles.rowValue, { color: colors.textRole.primary }, CompassFonts.body]}>{value}</Text>
    </View>
  );
}

export default function SettingsScreen() {
  const router = useRouter();
  const { colors, isDark, toggle } = useTheme();
  const { user, signOut, deleteAccount, clearDeleteAttempt, refreshUser } = useAuth();
  const [accountAction, setAccountAction] = useState<'sign-out' | 'delete' | null>(null);
  const [actionBusy, setActionBusy] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [legalPage, setLegalPage] = useState<'terms' | 'privacy' | null>(null);
  const [mfaStatus, setMfaStatus] = useState('recommended');
  const [mfaCode, setMfaCode] = useState('');
  const [deferPassword, setDeferPassword] = useState('');
  const [mfaMessage, setMfaMessage] = useState<string | null>(null);
  const [mfaBusy, setMfaBusy] = useState(false);
  const isGuest = user?.auth_provider === 'guest';
  const isAdmin = isAdminAccount(user?.account_type);
  // Administrators come here from their workspace menu, so Back returns there.
  const hasWorkspace = isAdmin || user?.is_internal_staff === true;
  const { ready: backReady, adminHref } = useAdminLanding(hasWorkspace ? user?.id : null);
  const { warning, mayLeave } = useSignOutWarning(accountAction === 'sign-out');
  // Opening, cancelling or closing the dialog starts a fresh deletion attempt.
  useEffect(() => { setActionError(null); clearDeleteAttempt(); }, [accountAction, clearDeleteAttempt]);
  useEffect(() => {
    if (!isAdmin) return;
    API.getAdminMfa().then((state) => setMfaStatus(state.status)).catch(() => {});
  }, [isAdmin]);

  const handleAccountAction = async () => {
    if (!accountAction || actionBusy) return;
    setActionBusy(true);
    setActionError(null);
    try {
      if (accountAction === 'delete') await deleteAccount();
      else if (!(await mayLeave())) return;
      else await signOut();
      setAccountAction(null);
      router.replace('/(auth)/sign-in');
    } catch (error) {
      if (accountAction !== 'delete') throw error;
      if (isSessionExpiredError(error)) {
        // The session is already gone; deleteAccount ended it. Sign in again to retry.
        setAccountAction(null);
        router.replace('/(auth)/sign-in');
      } else {
        // Nothing was deleted and the user is still signed in: say so and allow a retry.
        setActionError(deleteAccountFailureMessage(error));
      }
    } finally {
      setActionBusy(false);
    }
  };

  const startMfa = async () => {
    if (mfaBusy) return;
    setMfaBusy(true);
    setMfaMessage(null);
    try {
      const result = await API.requestAdminMfa();
      setMfaStatus('pending_setup');
      if (result.devCode) setMfaCode(result.devCode);
      setMfaMessage(result.devCode ? `Development code: ${result.devCode}` : 'A security code was sent to your account email.');
    } catch (error) {
      setMfaMessage(error instanceof Error ? error.message : 'Could not send the security code.');
    } finally {
      setMfaBusy(false);
    }
  };

  const verifyMfa = async () => {
    if (mfaBusy || !mfaCode.trim()) return;
    setMfaBusy(true);
    try {
      const result = await API.verifyAdminMfa(mfaCode.trim());
      await API.saveToken(result.token);
      setMfaStatus(result.status);
      setMfaMessage('Admin security is enabled.');
      await refreshUser();
    } catch (error) {
      setMfaMessage(error instanceof Error ? error.message : 'Could not verify the security code.');
    } finally {
      setMfaBusy(false);
    }
  };

  const deferMfa = async () => {
    if (mfaBusy) return;
    setMfaBusy(true);
    try {
      const result = await API.deferAdminMfa(deferPassword);
      setDeferPassword('');
      setMfaStatus(result.status);
      setMfaMessage('Admin security setup deferred for 30 days.');
    } catch (error) {
      setMfaMessage(error instanceof Error ? error.message : 'Could not defer admin security.');
    } finally {
      setMfaBusy(false);
    }
  };

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: colors.surface.base }]}>
      <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
        <TouchableOpacity
          activeOpacity={0.8}
          // Until the page they were on is read, Back would open the fallback page.
          disabled={!backReady}
          onPress={() => router.replace((hasWorkspace ? adminHref : '/(tabs)/profile') as any)}
          accessibilityRole="button"
          accessibilityLabel={hasWorkspace ? 'Back to my workspace' : 'Back to profile'}
          style={[styles.backButton, { opacity: backReady ? 1 : 0.5 }]}
        >
          <Text style={[styles.backButtonText, { color: colors.accentRole.action }, CompassFonts.bodyBold]}>{hasWorkspace ? '‹ Back to my workspace' : '‹ Back to Profile'}</Text>
        </TouchableOpacity>
        <View style={[styles.hero, { backgroundColor: colors.surface.raised, borderColor: colors.borderRole.subtle }, Shadow.sm]}>
          <Text accessibilityRole="header" style={[styles.heroTitle, { color: colors.textRole.primary }, CompassFonts.displayBold]}>{hasWorkspace ? ADMIN_NAV_LABELS.accountSettings : 'Settings'}</Text>
          {/* Guests only get appearance and policies; the guest card below says so. */}
          {!isGuest ? <Text style={[styles.heroBody, { color: colors.textRole.secondary }, CompassFonts.body]}>
            Change how the app looks, your picture, your name and your school link, or read our policies.
          </Text> : null}
        </View>

        {isGuest ? (
          <View style={[styles.card, { backgroundColor: colors.surface.subtle, borderColor: colors.borderRole.subtle }]}>
            <Text style={[styles.cardHeadline, { color: colors.textRole.primary }, CompassFonts.bodyBold]}>Guest settings</Text>
            <Text style={[styles.cardBody, { color: colors.textRole.secondary }, CompassFonts.body]}>
              You can change appearance and read our policies here. Create an account to save guidance, notes, and your place.
            </Text>
            <TouchableOpacity
              accessibilityRole="button"
              activeOpacity={0.85}
              onPress={() => router.replace('/(auth)/signup' as any)}
              style={[styles.linkBtn, { backgroundColor: colors.accentRole.action, borderColor: colors.accentRole.action }]}
            >
              <Text style={[styles.linkBtnText, { color: colors.textRole.inverse }, CompassFonts.bodyBold]}>Create account</Text>
            </TouchableOpacity>
          </View>
        ) : null}

        <SettingsCard title="APPEARANCE">
          <Text style={[styles.cardHeadline, { color: colors.textRole.primary }, CompassFonts.bodyBold]}>Theme</Text>
          <Text style={[styles.cardBody, { color: colors.textRole.secondary }, CompassFonts.body]}>
            The app uses light mode unless you switch to dark mode.
          </Text>
          <TouchableOpacity
            accessibilityRole="button"
            activeOpacity={0.85}
            onPress={toggle}
            style={[styles.toggleBtn, { backgroundColor: colors.surface.subtle, borderColor: colors.borderRole.subtle }]}
          >
            <Text style={[styles.toggleBtnText, { color: colors.textRole.primary }, CompassFonts.bodyBold]}>
              Switch to {isDark ? 'Light' : 'Dark'} Mode
            </Text>
          </TouchableOpacity>
        </SettingsCard>

        {!isGuest ? <SettingsCard title="ACCOUNT">
          <AvatarPicker user={user} onSaved={refreshUser} />
          <NameToShowField user={user} onSaved={refreshUser} />
          <Row label="Email" value={user?.email || 'Not set'} />
        </SettingsCard> : null}

        {!isGuest ? <SettingsCard title="MY SCHOOL">
          <Text style={[styles.cardHeadline, { color: colors.textRole.primary }, CompassFonts.bodyBold]}>Claim or link your school</Text>
          <Text style={[styles.cardBody, { color: colors.textRole.secondary }, CompassFonts.body]}>
            Redeem a claim code from your school, or link your school by its code.
            Your individual progress stays private unless you choose to share it.
          </Text>
          <TouchableOpacity
            accessibilityRole="button"
            activeOpacity={0.85}
            onPress={() => router.push('/(tabs)/settings/my-school' as any)}
            style={[styles.linkBtn, { borderColor: colors.borderRole.subtle }]}
          >
            <Text style={[styles.linkBtnText, { color: colors.textRole.primary }, CompassFonts.bodyBold]}>Open My School</Text>
          </TouchableOpacity>
        </SettingsCard> : null}

        {isAdmin ? (
          <SettingsCard title="ADMIN SECURITY">
            <Text style={[styles.cardHeadline, { color: colors.textRole.primary }, CompassFonts.bodyBold]}>
              Two-factor authentication
            </Text>
            <Text style={[styles.cardBody, { color: colors.textRole.secondary }, CompassFonts.body]}>
              Admin accounts can manage students and institution data, so 2FA is recommended after onboarding. You can defer this, but it will remain visible here.
            </Text>
            <Row
              label="Status"
              value={mfaStatus === 'enabled' ? 'Enabled' : mfaStatus === 'pending_setup' ? 'Code requested' : mfaStatus === 'deferred' ? 'Deferred' : 'Recommended'}
            />
            <TouchableOpacity
              accessibilityRole="button"
              activeOpacity={0.85}
              onPress={() => void startMfa()}
              style={[styles.linkBtn, { borderColor: colors.borderRole.subtle }]}
            >
              <Text style={[styles.linkBtnText, { color: colors.textRole.primary }, CompassFonts.bodyBold]}>
                {mfaStatus === 'enabled' ? 'Send a new security code' : 'Start 2FA setup'}
              </Text>
            </TouchableOpacity>
            {mfaStatus !== 'enabled' ? (
              <View style={styles.mfaVerifyBox}>
                <TextInput
                  value={deferPassword}
                  onChangeText={setDeferPassword}
                  placeholder="Your password, to remind me later"
                  accessibilityLabel="Your password, to defer admin security"
                  secureTextEntry
                  autoCapitalize="none"
                  autoCorrect={false}
                  style={[styles.mfaInput, { color: colors.textRole.primary, borderColor: colors.borderRole.subtle }]}
                />
                <TouchableOpacity
                  accessibilityRole="button"
                  activeOpacity={0.85}
                  onPress={() => void deferMfa()}
                  disabled={mfaBusy}
                  style={[styles.linkBtn, { borderColor: colors.borderRole.subtle, opacity: mfaBusy ? 0.5 : 1 }]}
                >
                  <Text style={[styles.linkBtnText, { color: colors.textRole.primary }, CompassFonts.bodyBold]}>
                    Remind me later
                  </Text>
                </TouchableOpacity>
              </View>
            ) : null}
            {mfaStatus === 'pending_setup' ? (
              <View style={styles.mfaVerifyBox}>
                <TextInput
                  value={mfaCode}
                  onChangeText={setMfaCode}
                  placeholder="6-digit code"
                  keyboardType="number-pad"
                  maxLength={6}
                  style={[styles.mfaInput, { color: colors.textRole.primary, borderColor: colors.borderRole.subtle }]}
                />
                <TouchableOpacity
                  accessibilityRole="button"
                  activeOpacity={0.85}
                  onPress={() => void verifyMfa()}
                  disabled={mfaBusy || mfaCode.trim().length < 6}
                  style={[styles.linkBtn, { borderColor: colors.borderRole.subtle, opacity: mfaBusy || mfaCode.trim().length < 6 ? 0.5 : 1 }]}
                >
                  <Text style={[styles.linkBtnText, { color: colors.textRole.primary }, CompassFonts.bodyBold]}>Verify code</Text>
                </TouchableOpacity>
              </View>
            ) : null}
            {mfaMessage ? <Text style={[styles.cardBody, { color: colors.textRole.secondary }, CompassFonts.body]}>{mfaMessage}</Text> : null}
          </SettingsCard>
        ) : null}

        <SettingsCard title="LEGAL">
          <Text style={[styles.cardHeadline, { color: colors.textRole.primary }, CompassFonts.bodyBold]}>Privacy and terms</Text>
          <Text style={[styles.cardBody, { color: colors.textRole.secondary }, CompassFonts.body]}>
            Nigeria-first privacy and consumer safeguards apply. Review the current terms, privacy policy, and your rights before sharing student or school data.
          </Text>
          <TouchableOpacity
            accessibilityRole="button"
            activeOpacity={0.85}
            onPress={() => Linking.openURL('mailto:privacy@sifter.app')}
            style={[styles.linkBtn, { borderColor: colors.borderRole.subtle }]}
          >
            <Text style={[styles.linkBtnText, { color: colors.textRole.primary }, CompassFonts.bodyBold]}>Email privacy team</Text>
          </TouchableOpacity>
          <View style={styles.legalActions}>
            <TouchableOpacity accessibilityRole="button" onPress={() => setLegalPage('terms')} style={[styles.linkBtn, { borderColor: colors.borderRole.subtle, flex: 1 }]}>
              <Text style={[styles.linkBtnText, { color: colors.textRole.primary }, CompassFonts.bodyBold]}>View terms</Text>
            </TouchableOpacity>
            <TouchableOpacity accessibilityRole="button" onPress={() => setLegalPage('privacy')} style={[styles.linkBtn, { borderColor: colors.borderRole.subtle, flex: 1 }]}>
              <Text style={[styles.linkBtnText, { color: colors.textRole.primary }, CompassFonts.bodyBold]}>View privacy</Text>
            </TouchableOpacity>
          </View>
        </SettingsCard>

        {!isGuest ? <TouchableOpacity
          accessibilityRole="button"
          activeOpacity={0.85}
          onPress={() => setAccountAction('sign-out')}
          style={[styles.signOutBtn, { backgroundColor: colors.accentRole.danger }]}
        >
          <Text style={[styles.signOutBtnText, CompassFonts.bodyBold]}>Sign Out</Text>
        </TouchableOpacity> : null}
        {!isGuest ? <TouchableOpacity
          accessibilityRole="button"
          activeOpacity={0.85}
          onPress={() => setAccountAction('delete')}
          style={[styles.deleteAccountBtn, { borderColor: colors.accentRole.danger }]}
        >
          <Text style={[styles.deleteAccountBtnText, { color: colors.accentRole.danger }, CompassFonts.bodyBold]}>Delete account</Text>
        </TouchableOpacity> : null}
      </ScrollView>
      <Modal visible={accountAction !== null} transparent animationType="fade" onRequestClose={() => setAccountAction(null)}>
        <View style={styles.modalOverlay}>
          <View style={[styles.modalCard, { backgroundColor: colors.surface.raised, borderColor: colors.borderRole.subtle }]}>
            <Text style={[styles.modalTitle, { color: colors.textRole.primary }, CompassFonts.displayBold]}>
              {accountAction === 'delete' ? 'Delete your account?' : 'Sign out?'}
            </Text>
            <Text style={[styles.cardBody, { color: colors.textRole.secondary }, CompassFonts.body]}>
              {accountAction === 'delete'
                ? 'Your account will be marked for deletion. A 24-hour recovery cooldown starts immediately, so another account cannot be created from this device until it ends.'
                : 'You will need to log in again to continue.'}
            </Text>
            {warning ? <AccountActionError message={warning} testID="sign-out-warning" /> : null}
            {actionError ? <AccountActionError message={actionError} /> : null}
            <View style={styles.modalActions}>
              <TouchableOpacity accessibilityRole="button" onPress={() => setAccountAction(null)} disabled={actionBusy} style={[styles.linkBtn, { borderColor: colors.borderRole.subtle, flex: 1 }]}>
                <Text style={[styles.linkBtnText, { color: colors.textRole.primary }, CompassFonts.bodyBold]}>{warning ? 'Stay signed in' : 'Cancel'}</Text>
              </TouchableOpacity>
              <TouchableOpacity accessibilityRole="button" onPress={handleAccountAction} disabled={actionBusy} style={[styles.linkBtn, { borderColor: colors.accentRole.danger, backgroundColor: colors.accentRole.danger, flex: 1, opacity: actionBusy ? 0.6 : 1 }]}>
                <Text style={[styles.linkBtnText, { color: '#fff' }, CompassFonts.bodyBold]}>{accountAction === 'delete' ? (actionError ? 'Try again' : 'Delete account') : warning ? 'Sign out anyway' : 'Sign out'}</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
      <Modal visible={legalPage !== null} animationType="slide" onRequestClose={() => setLegalPage(null)}>
        {legalPage === 'terms' ? <TermsScreen onClose={() => setLegalPage(null)} /> : <PrivacyScreen onClose={() => setLegalPage(null)} />}
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  backButton: {
    minHeight: TOUCH_TARGET_MIN,
    justifyContent: 'center',
    alignSelf: 'flex-start',
    paddingHorizontal: Spacing.xs,
    marginBottom: Spacing.xs,
  },
  backButtonText: {
    fontSize: FontSize.md,
  },
  safe: { flex: 1 },
  scroll: {
    ...webContainer,
    paddingBottom: Spacing.xxxl,
    gap: Spacing.md,
  },
  hero: {
    borderRadius: Radius.xl,
    borderWidth: 1,
    padding: Spacing.lg,
    gap: Spacing.sm,
  },
  heroTitle: {
    fontSize: FontSize.xl,
    fontWeight: '900',
  },
  heroBody: {
    fontSize: FontSize.md,
    lineHeight: 20,
  },
  card: {
    borderRadius: Radius.xl,
    borderWidth: 1,
    padding: Spacing.md,
    gap: Spacing.sm,
  },
  cardTitle: {
    fontSize: TEXT_MIN,
    fontWeight: '900',
    letterSpacing: 0.8,
    textTransform: 'uppercase',
  },
  cardHeadline: {
    fontSize: FontSize.md,
    fontWeight: '900',
  },
  cardBody: {
    fontSize: FontSize.md,
    lineHeight: 20,
  },
  row: {
    paddingTop: Spacing.sm,
    borderTopWidth: 1,
    gap: 4,
  },
  rowLabel: {
    fontSize: TEXT_MIN,
    fontWeight: '900',
    letterSpacing: 0.4,
    textTransform: 'uppercase',
  },
  rowValue: {
    fontSize: FontSize.md,
    fontWeight: '700',
  },
  toggleBtn: {
    borderRadius: Radius.xl,
    borderWidth: 1,
    paddingVertical: 12,
    minHeight: TOUCH_TARGET_MIN,
    alignItems: 'center',
    justifyContent: 'center',
  },
  toggleBtnText: {
    fontSize: FontSize.md,
    fontWeight: '700',
  },
  linkBtn: {
    borderRadius: Radius.xl,
    borderWidth: 1,
    paddingVertical: 12,
    minHeight: TOUCH_TARGET_MIN,
    alignItems: 'center',
    justifyContent: 'center',
  },
  linkBtnText: {
    fontSize: FontSize.md,
    fontWeight: '700',
  },
  signOutBtn: {
    borderRadius: Radius.xl,
    paddingVertical: Spacing.md,
    minHeight: TOUCH_TARGET_MIN,
    alignItems: 'center',
    justifyContent: 'center',
  },
  signOutBtnText: {
    color: '#fff',
    fontSize: FontSize.md,
    fontWeight: '900',
  },
  deleteAccountBtn: { borderRadius: Radius.xl, borderWidth: 1, paddingVertical: Spacing.md, minHeight: TOUCH_TARGET_MIN, alignItems: 'center', justifyContent: 'center' },
  deleteAccountBtnText: { fontSize: FontSize.md, fontWeight: '900' },
  mfaVerifyBox: { gap: Spacing.sm },
  mfaInput: { minHeight: TOUCH_TARGET_MIN, borderWidth: 1, borderRadius: Radius.md, paddingHorizontal: Spacing.md, paddingVertical: Spacing.sm, fontSize: FontSize.md, letterSpacing: 3 },
  modalOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.45)', alignItems: 'center', justifyContent: 'center', padding: Spacing.xl },
  modalCard: { width: '100%', maxWidth: 420, borderRadius: Radius.xl, borderWidth: 1, padding: Spacing.xl, gap: Spacing.md },
  modalTitle: { fontSize: FontSize.xl },
  modalActions: { flexDirection: 'row', gap: Spacing.sm },
  legalActions: { flexDirection: 'row', gap: Spacing.sm },
});
