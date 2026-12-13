/**
 * The learning-interest capture owner follows the signed-in user: set on
 * sign-in, cleared on sign-out, so no event goes out under no/another owner.
 */
import React from 'react';
import { Text } from 'react-native';
import { render, waitFor, act, cleanup } from '@testing-library/react-native';

import { AuthProvider, useAuth } from '../src/hooks/useAuth';
import { API } from '../src/lib/api';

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
const mockSetOwner = jest.fn();
jest.mock('../src/lib/learningInterest', () => ({ setLearningInterestOwner: (...a: unknown[]) => mockSetOwner(...a) }));


let auth: any;
function Probe() {
  auth = useAuth();
  return <Text>{auth.user ? auth.user.id : 'anon'}</Text>;
}
const lastOwner = () => mockSetOwner.mock.calls[mockSetOwner.mock.calls.length - 1]?.[0];

beforeEach(() => {
  jest.clearAllMocks();
  mockCalls.length = 0;
  mockClearAll.mockResolvedValue(undefined);
  mockReconcile.mockResolvedValue(undefined);
  mockHasStoredToken.mockReturnValue(true);
  mockGetMe.mockRejectedValue(new Error('Unauthorized'));
  mockSwitchLocalUser.mockResolvedValue(undefined);
  mockSavedProfile.mockResolvedValue(null);
  auth = null;
});

describe('learning-interest owner', () => {
  it('is the signed-in user once sign-in completes, and is cleared on sign-out', async () => {
    mockAuthLogin.mockResolvedValue({ token: 't', user: { id: 'u1', email: 'a@b.c', auth_provider: 'email' } });
    render(<AuthProvider><Probe /></AuthProvider>);
    await waitFor(() => expect(auth).toBeTruthy());
    await act(async () => { await auth.signInEmail('a@b.c', 'pw'); });
    await waitFor(() => expect(auth.user?.id).toBe('u1'));
    expect(lastOwner()).toBe('u1');
    await act(async () => { await auth.signOut(); });
    await waitFor(() => expect(auth.user).toBeNull());
    expect(lastOwner()).toBeFalsy();
  });

  it('switches to the next user and never keeps the previous one', async () => {
    mockAuthLogin.mockResolvedValue({ token: 't', user: { id: 'u1', email: 'a@b.c', auth_provider: 'email' } });
    render(<AuthProvider><Probe /></AuthProvider>);
    await waitFor(() => expect(auth).toBeTruthy());
    await act(async () => { await auth.signInEmail('a@b.c', 'pw'); });
    await waitFor(() => expect(lastOwner()).toBe('u1'));
    await act(async () => { await auth.signOut(); });
    mockAuthLogin.mockResolvedValue({ token: 't2', user: { id: 'u2', email: 'b@b.c', auth_provider: 'email' } });
    await act(async () => { await auth.signInEmail('b@b.c', 'pw'); });
    await waitFor(() => expect(lastOwner()).toBe('u2'));
  });
});
