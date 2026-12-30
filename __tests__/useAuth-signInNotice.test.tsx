/**
 * Native AuthProvider and the one-time sign-in notice: it is left by a dead
 * session or a lost-response delete, shown once, cleared by any sign-in or
 * sign-out, and never carried to a different person on a shared device.
 */
import React from 'react';
import { Text } from 'react-native';
import { render, waitFor, act, cleanup } from '@testing-library/react-native';

import { AuthProvider, useAuth } from '../src/hooks/useAuth';
import { API } from '../src/lib/api';
import { SIGN_IN_NOTICE_SHOWN_MS, SIGN_IN_NOTICE_TEXT, SIGN_IN_NOTICE_TTL_MS, peekSignInNotice, setSignInNotice, clearSignInNotice, useSignInNotice } from '../src/lib/signInNotice';

const mockCalls: string[] = [];
const mockAuthLogin = jest.fn();
const mockHasStoredToken = jest.fn();
const mockClearAll = jest.fn();
const mockReconcile = jest.fn();
const mockGetMe = jest.fn();
const mockSwitchLocalUser = jest.fn();
const mockSavedProfile = jest.fn();
const mockSaveProfileSpy = jest.fn();
const mockAuthSignup = jest.fn();

jest.mock('../src/lib/api', () => ({
  API_BASE: 'http://test',
  API: {
    authLogin: (...a: unknown[]) => mockAuthLogin(...a),
    saveToken: jest.fn(async () => { mockCalls.push('saveToken'); }),
    clearToken: jest.fn().mockResolvedValue(undefined),
    getMe: (...a: unknown[]) => mockGetMe(...a),
    authSignup: (...a: unknown[]) => mockAuthSignup(...a),
    recordLegalAcceptance: jest.fn().mockResolvedValue(undefined),
    getToken: jest.fn().mockResolvedValue(null),
    hasStoredToken: (...a: unknown[]) => mockHasStoredToken(...a),
    deleteMe: jest.fn().mockResolvedValue(undefined),
    checkStreak: jest.fn().mockResolvedValue(undefined),
    updateMe: jest.fn().mockResolvedValue(undefined),
  },
}));
jest.mock('../src/lib/offlineStorage', () => ({
  getOrCreateDeviceId: jest.fn().mockResolvedValue('device'),
  onLoginSync: jest.fn().mockResolvedValue(undefined),
  switchLocalUser: (...a: unknown[]) => mockSwitchLocalUser(...a),
}));
jest.mock('../src/lib/legal', () => ({
  getLegalAcceptance: jest.fn().mockResolvedValue({ termsVersion: 't', privacyVersion: 'p', analyticsConsent: false }),
  LEGAL_ACCEPTANCE_KEY: 'legal-key',
}));
jest.mock('../src/lib/offlineQueue', () => ({
  OfflineQueue: { init: jest.fn().mockResolvedValue(undefined) },
}));
jest.mock('../src/lib/postAuthRedirect', () => ({ setPendingPostAuthRedirect: jest.fn() }));
jest.mock('../src/lib/resumeNavigation', () => ({ resolvePostAuthHref: jest.fn().mockReturnValue('/') }));
jest.mock('../src/lib/logoutState', () => ({
  clearExplicitLogout: jest.fn().mockResolvedValue(undefined),
  markExplicitLogout: jest.fn().mockResolvedValue(undefined),
  markPreserveLocalState: jest.fn().mockResolvedValue(undefined),
  hasPreserveLocalState: jest.fn().mockResolvedValue(false),
  hasExplicitLogout: jest.fn().mockResolvedValue(true),
}));
jest.mock('../src/lib/localUserState', () => ({
  clearLocalUserState: jest.fn().mockResolvedValue(undefined),
  clearAllDeviceUserData: (...a: unknown[]) => mockClearAll(...a),
  clearTextOnSessionExpiry: jest.fn().mockResolvedValue(false),
  reconcileDeviceOwner: (...a: unknown[]) => mockReconcile(...a),
}));
jest.mock('../src/lib/sessionProfile', () => ({
  clearSessionProfile: jest.fn().mockResolvedValue(undefined),
  getSavedSessionProfile: (...a: unknown[]) => mockSavedProfile(...a),
  saveSessionProfile: jest.fn(async (p: unknown) => { mockCalls.push('saveProfile'); mockSaveProfileSpy(p); }),
}));
jest.mock('../src/components/auth/StarknetWalletBridge', () => ({
  StarknetWalletBridgeProvider: ({ children }: { children: React.ReactNode }) => children,
  useStarknetWalletBridge: () => ({ wallet: null, address: null, status: 'unavailable', connectionMode: null, ready: false }),
}));
jest.mock('../src/components/auth/PrivyStarknetBootstrap', () => ({ PrivyStarknetBootstrap: () => null }));
jest.mock('../src/lib/config', () => ({ PRIVY_ENABLED: false }));


let auth: any;
function Probe() {
  auth = useAuth();
  return <Text>{auth.user ? auth.user.id : 'anon'}</Text>;
}

const apiError = (message: string, status: number) => Object.assign(new Error(message), { status });

function NoticeProbe() {
  const text = useSignInNotice();
  return <Text testID="notice">{text ?? 'none'}</Text>;
}

async function mountProvider() {
  const view = render(<AuthProvider><Probe /></AuthProvider>);
  await waitFor(() => expect(auth).toBeTruthy());
  await waitFor(() => expect(auth.loading).toBe(false));
  return view;
}

async function signIn(id: string) {
  mockAuthLogin.mockResolvedValue({ token: 't-' + id, user: { id, email: id + '@b.c', auth_provider: 'email' } });
  await act(async () => { await auth.signInEmail(id + '@b.c', 'pw'); });
  await waitFor(() => expect(auth.user?.id).toBe(id));
}

beforeEach(() => {
  jest.clearAllMocks();
  mockCalls.length = 0;
  mockClearAll.mockResolvedValue(undefined);
  mockReconcile.mockResolvedValue(undefined);
  mockHasStoredToken.mockReturnValue(true);
  mockGetMe.mockRejectedValue(new Error('Unauthorized'));
  mockSwitchLocalUser.mockResolvedValue(undefined);
  mockSavedProfile.mockResolvedValue(null);
  (API.getToken as jest.Mock).mockResolvedValue(null);
  auth = null;
  clearSignInNotice();
});
afterEach(() => { cleanup(); jest.useRealTimers(); });

describe('native sign-in notice', () => {
  it('a 401 on restore leaves a session-ended notice that renders once and is consumed', async () => {
    (API.getToken as jest.Mock).mockResolvedValue('stored');
    mockGetMe.mockRejectedValue(apiError('Unauthorized', 401));
    await mountProvider();
    expect(peekSignInNotice()).toBe('session-ended');
    const first = render(<NoticeProbe />);
    expect(first.getByTestId('notice').props.children).toBe(SIGN_IN_NOTICE_TEXT['session-ended']);
    jest.useFakeTimers({ doNotFake: ['setImmediate'] });
    first.rerender(<NoticeProbe key="shown" />);
    act(() => { jest.advanceTimersByTime(SIGN_IN_NOTICE_SHOWN_MS); });
    jest.useRealTimers();
    expect(peekSignInNotice()).toBeNull();
    first.unmount();
    expect(render(<NoticeProbe />).getByTestId('notice').props.children).toBe('none');
  });

  it('a transient 5xx on restore leaves no notice', async () => {
    (API.getToken as jest.Mock).mockResolvedValue('stored');
    mockGetMe.mockRejectedValue(apiError('Service unavailable', 503));
    await mountProvider();
    expect(peekSignInNotice()).toBeNull();
  });

  it('a lost-response delete followed by a 401 leaves the hedged maybe-deleted notice', async () => {
    await mountProvider();
    await signIn('u1');
    (API.deleteMe as jest.Mock).mockRejectedValueOnce(new Error('timeout'));
    await act(async () => { await auth.deleteAccount().catch(() => {}); });
    (API.deleteMe as jest.Mock).mockRejectedValueOnce(apiError('User not found', 401));
    await act(async () => { await auth.deleteAccount().catch(() => {}); });
    expect(peekSignInNotice()).toBe('maybe-deleted');
  });

  it('sign-in by a different user clears the notice, so it is not shown to them', async () => {
    await mountProvider();
    setSignInNotice('maybe-deleted');
    await signIn('u2');
    expect(peekSignInNotice()).toBeNull();
    expect(render(<NoticeProbe />).getByTestId('notice').props.children).toBe('none');
  });

  it('sign-in by the same user also clears it', async () => {
    await mountProvider();
    await signIn('u1');
    await act(async () => { await auth.signOut(); });
    setSignInNotice('session-ended');
    await signIn('u1');
    expect(peekSignInNotice()).toBeNull();
  });

  it('an explicit sign-out by the user clears a pending notice', async () => {
    await mountProvider();
    await signIn('u1');
    setSignInNotice('maybe-deleted');
    await act(async () => { await auth.signOut(); });
    expect(peekSignInNotice()).toBeNull();
  });

  it('a successful account deletion clears a pending notice', async () => {
    await mountProvider();
    await signIn('u1');
    setSignInNotice('maybe-deleted');
    await act(async () => { await auth.deleteAccount(); });
    expect(peekSignInNotice()).toBeNull();
  });

  it('a maybe-deleted notice nobody saw is not shown to the next person after the TTL', async () => {
    jest.useFakeTimers();
    await mountProvider();
    await signIn('u1');
    (API.deleteMe as jest.Mock).mockRejectedValueOnce(new Error('timeout'));
    await act(async () => { await auth.deleteAccount().catch(() => {}); });
    (API.deleteMe as jest.Mock).mockRejectedValueOnce(apiError('User not found', 401));
    await act(async () => { await auth.deleteAccount().catch(() => {}); });
    expect(peekSignInNotice()).toBe('maybe-deleted');
    await act(async () => { jest.advanceTimersByTime(SIGN_IN_NOTICE_TTL_MS); });
    expect(render(<NoticeProbe />).getByTestId('notice').props.children).toBe('none');
  });
});
