/**
 * Sign-out, account deletion and forced logout must clear the device's user
 * data; "continue later" must not. Sign-in must reconcile the device owner and
 * store the profile before the token (queued writes are owned by the profile).
 */
import React from 'react';
import { Text } from 'react-native';
import { render, waitFor, act, cleanup } from '@testing-library/react-native';

import { AuthProvider, useAuth } from '../src/hooks/useAuth';
import { API } from '../src/lib/api';
import { peekSignInNotice } from '../src/lib/signInNotice';
import * as careerCache from '../src/lib/careerCache';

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

async function signedInUser() {
  mockAuthLogin.mockResolvedValue({ token: 't', user: { id: 'u1', email: 'a@b.c', auth_provider: 'email' } });
  render(<AuthProvider><Probe /></AuthProvider>);
  await waitFor(() => expect(auth).toBeTruthy());
  await act(async () => { await auth.signInEmail('a@b.c', 'pw'); });
  await waitFor(() => expect(auth.user?.id).toBe('u1'));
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
  auth = null;
});

describe('sign-in', () => {
  it('reconciles the device owner and saves the profile before the token', async () => {
    await signedInUser();
    expect(mockReconcile).toHaveBeenCalledWith('u1', { guest: false });
    expect(mockCalls.indexOf('saveProfile')).toBeGreaterThanOrEqual(0);
    expect(mockCalls.indexOf('saveProfile')).toBeLessThan(mockCalls.indexOf('saveToken'));
  });
});

describe('device data clearing', () => {
  it('nothing that is still being sent is kept for a deleted account, only after a sign-out', async () => {
    const cleared = jest.spyOn(careerCache, 'setCareerCacheIdentity');
    await signedInUser();
    await act(async () => { await auth.signOut(); });
    expect(cleared.mock.calls.at(-1)).toMatchObject([null, { deleted: undefined }]);
    await act(async () => { await auth.signInEmail('a@b.c', 'pw'); });
    await act(async () => { await auth.deleteAccount(); });
    expect(cleared.mock.calls.at(-1)).toMatchObject([null, { deleted: true }]);
    // The answer to the deletion was lost, and the account is gone.
    await act(async () => { await auth.signInEmail('a@b.c', 'pw'); });
    (API.deleteMe as jest.Mock).mockRejectedValueOnce(new Error('timeout'))
      .mockRejectedValueOnce(Object.assign(new Error('User not found'), { status: 401 }));
    for (let i = 0; i < 2; i += 1) await act(async () => { await auth.deleteAccount().catch(() => {}); });
    expect(cleared.mock.calls.at(-1)).toMatchObject([null, { deleted: true }]);
    expect(peekSignInNotice()).toBe('maybe-deleted');
    cleared.mockRestore();
  });

  it('signOut clears all device user data', async () => {
    await signedInUser();
    await act(async () => { await auth.signOut(); });
    expect(mockClearAll).toHaveBeenCalledWith('u1');
  });

  it('signOut with preserveLocalUserState ("continue later") does not clear it', async () => {
    await signedInUser();
    await act(async () => { await auth.signOut({ preserveLocalUserState: true }); });
    expect(mockClearAll).not.toHaveBeenCalled();
  });

  it('deleteAccount clears all device user data', async () => {
    await signedInUser();
    await act(async () => { await auth.deleteAccount(); });
    expect(mockClearAll).toHaveBeenCalledWith('u1');
  });

  describe('deleteAccount when DELETE /api/users/me fails', () => {
    const apiError = (message: string, status: number) => Object.assign(new Error(message), { status });

    it('keeps the user signed in, clears nothing locally and rejects with the original error', async () => {
      await signedInUser();
      (API.clearToken as jest.Mock).mockClear();
      (API.deleteMe as jest.Mock).mockRejectedValueOnce(apiError('boom', 500));
      let caught: unknown;
      await act(async () => { await auth.deleteAccount().catch((e: unknown) => { caught = e; }); });
      expect(caught).toMatchObject({ message: 'boom', status: 500 });
      expect(auth.user?.id).toBe('u1');
      expect(API.clearToken).not.toHaveBeenCalled();
      expect(mockClearAll).not.toHaveBeenCalled();
    });

    it('also keeps the session on a network failure, and a retry that succeeds then signs out', async () => {
      await signedInUser();
      (API.deleteMe as jest.Mock).mockRejectedValueOnce(new TypeError('Failed to fetch'));
      await act(async () => { await auth.deleteAccount().catch(() => {}); });
      expect(auth.user?.id).toBe('u1');
      expect(mockClearAll).not.toHaveBeenCalled();
      await act(async () => { await auth.deleteAccount(); });
      expect(mockClearAll).toHaveBeenCalledWith('u1');
      expect(auth.user).toBeNull();
    });

    it('a 401 right after a failed attempt (lost response) cleans up like a real deletion', async () => {
      await signedInUser();
      (API.deleteMe as jest.Mock).mockRejectedValueOnce(new Error('The request took too long. Please try again.'));
      await act(async () => { await auth.deleteAccount().catch(() => {}); });
      expect(auth.user?.id).toBe('u1');
      (API.deleteMe as jest.Mock).mockRejectedValueOnce(apiError('User not found', 401));
      await act(async () => { await auth.deleteAccount().catch(() => {}); });
      expect(auth.user).toBeNull();
      expect(mockClearAll).toHaveBeenCalledWith('u1');
    });

    const failThenUserNotFound = async () => {
      (API.deleteMe as jest.Mock).mockRejectedValueOnce(new Error('The request took too long. Please try again.'));
      await act(async () => { await auth.deleteAccount().catch(() => {}); });
    };
    const userNotFound401 = async () => {
      (API.deleteMe as jest.Mock).mockRejectedValueOnce(apiError('User not found', 401));
      await act(async () => { await auth.deleteAccount().catch(() => {}); });
    };

    it("another user's 401 after the first user's failed attempt is an expired session: local data kept", async () => {
      await signedInUser();
      await failThenUserNotFound();
      await act(async () => { await auth.signOut({ preserveLocalUserState: true }); });
      mockClearAll.mockClear();
      mockAuthLogin.mockResolvedValue({ token: 't2', user: { id: 'u2', email: 'b@b.c', auth_provider: 'email' } });
      await act(async () => { await auth.signInEmail('b@b.c', 'pw'); });
      await waitFor(() => expect(auth.user?.id).toBe('u2'));
      await userNotFound401();
      expect(auth.user).toBeNull();
      expect(mockClearAll).not.toHaveBeenCalled();
    });

    it('the failed-attempt flag is forgotten after sign-out and sign-in of the same user', async () => {
      await signedInUser();
      await failThenUserNotFound();
      await act(async () => { await auth.signOut({ preserveLocalUserState: true }); });
      await act(async () => { await auth.signInEmail('a@b.c', 'pw'); });
      await waitFor(() => expect(auth.user?.id).toBe('u1'));
      mockClearAll.mockClear();
      await userNotFound401();
      expect(mockClearAll).not.toHaveBeenCalled();
    });

    it('the flag is forgotten when the delete dialog is closed or reopened (clearDeleteAttempt)', async () => {
      await signedInUser();
      await failThenUserNotFound();
      act(() => { auth.clearDeleteAttempt(); });
      await userNotFound401();
      expect(mockClearAll).not.toHaveBeenCalled();
    });

    it('a device_mismatch 401 after a failed attempt is not read as a deletion', async () => {
      await signedInUser();
      await failThenUserNotFound();
      (API.deleteMe as jest.Mock).mockRejectedValueOnce(apiError('device_mismatch', 401));
      await act(async () => { await auth.deleteAccount().catch(() => {}); });
      expect(auth.user).toBeNull();
      expect(mockClearAll).not.toHaveBeenCalled();
    });

    it('ends the dead session on a 401 but keeps the local learner state, and still rejects', async () => {
      await signedInUser();
      (API.clearToken as jest.Mock).mockClear();
      (API.deleteMe as jest.Mock).mockRejectedValueOnce(apiError('Unauthorized', 401));
      let caught: unknown;
      await act(async () => { await auth.deleteAccount().catch((e: unknown) => { caught = e; }); });
      expect(caught).toMatchObject({ status: 401 });
      expect(API.clearToken).toHaveBeenCalledTimes(1);
      expect(mockClearAll).not.toHaveBeenCalled();
      expect(auth.user).toBeNull();
    });
  });

  it('a forced logout (token removed elsewhere) clears all device user data', async () => {
    const handlers: Record<string, () => void> = {};
    // The RN jest environment has no DOM: provide just what the web-only
    // browser-restore reconciliation feature-detects.
    const w = window as any;
    const g = globalThis as any;
    const hadDocument = 'document' in g;
    const prevDocument = g.document;
    const prev = { wa: w.addEventListener, wr: w.removeEventListener };
    g.document = { addEventListener: jest.fn(), removeEventListener: jest.fn(), visibilityState: 'visible' };
    w.addEventListener = (n: string, h: () => void) => { handlers[n] = h; };
    w.removeEventListener = jest.fn();
    try {
      await signedInUser();
      mockHasStoredToken.mockReturnValue(false);
      await act(async () => { handlers.pageshow(); });
      await waitFor(() => expect(mockClearAll).toHaveBeenCalledWith('u1'));
      await waitFor(() => expect(auth.user).toBeNull());
    } finally {
      await act(async () => { cleanup(); }); // unmount while the listener stubs still exist
      w.addEventListener = prev.wa; w.removeEventListener = prev.wr;
      if (hadDocument) g.document = prevDocument; else delete g.document;
    }
  });
});


describe('continue later', () => {
  it('keeps the offline-storage progress queue (only the next different account replaces it)', async () => {
    await signedInUser();
    mockSwitchLocalUser.mockClear();
    await act(async () => { await auth.signOut({ preserveLocalUserState: true }); });
    expect(mockSwitchLocalUser).not.toHaveBeenCalledWith('__signed_out__');
  });

  it('a full sign-out resets it', async () => {
    await signedInUser();
    mockSwitchLocalUser.mockClear();
    await act(async () => { await auth.signOut(); });
    expect(mockSwitchLocalUser).toHaveBeenCalledWith('__signed_out__');
  });
});

describe('forced logouts', () => {
  it.each(['device_mismatch', 'device_required'])("%s on restore ends the session like an expired one, without wiping the learner's work", async (message) => {
    const { API } = jest.requireMock('../src/lib/api');
    API.getToken.mockResolvedValue('stale-token');
    mockGetMe.mockRejectedValue(new Error(message));
    mockSavedProfile.mockResolvedValue({ id: 'u-old' });
    render(<AuthProvider><Probe /></AuthProvider>);
    await waitFor(() => expect(API.clearToken).toHaveBeenCalled());
    await waitFor(() => expect(peekSignInNotice()).toBe('session-ended'));
    API.getToken.mockResolvedValue(null);
    expect(mockClearAll).not.toHaveBeenCalled();
  });

  it('does not wipe data another tab wrote when a different account is signing in there', async () => {
    const handlers: Record<string, () => void> = {};
    const w = window as any;
    const g = globalThis as any;
    const hadDocument = 'document' in g;
    const prevDocument = g.document;
    const prev = { wa: w.addEventListener, wr: w.removeEventListener };
    g.document = { addEventListener: jest.fn(), removeEventListener: jest.fn(), visibilityState: 'visible' };
    w.addEventListener = (n: string, h: () => void) => { handlers[n] = h; };
    w.removeEventListener = jest.fn();
    try {
      await signedInUser();
      mockHasStoredToken.mockReturnValue(false);
      // The other tab already saved its profile (profile is written before the token).
      mockSavedProfile.mockResolvedValue({ id: 'u2' });
      await act(async () => { handlers.pageshow(); });
      await waitFor(() => expect(auth.user).toBeNull());
      expect(mockClearAll).not.toHaveBeenCalled();
    } finally {
      await act(async () => { cleanup(); }); // unmount while the listener stubs still exist
      w.addEventListener = prev.wa; w.removeEventListener = prev.wr;
      if (hadDocument) g.document = prevDocument; else delete g.document;
    }
  });
});

describe('stale in-flight restores (epoch)', () => {
  it('a refreshUser still waiting on getMe cannot re-save or re-publish the user after sign-out', async () => {
    await signedInUser();
    let release!: (p: unknown) => void;
    mockGetMe.mockImplementationOnce(() => new Promise((r) => { release = r; }));
    let refresh!: Promise<void>;
    await act(async () => { refresh = auth.refreshUser(); });
    await act(async () => { await auth.signOut(); });
    mockSaveProfileSpy.mockClear();
    await act(async () => {
      release({ id: 'u1', email: 'a@b.c', auth_provider: 'email' });
      await refresh;
    });
    expect(mockSaveProfileSpy).not.toHaveBeenCalled();
    expect(auth.user).toBeNull();
  });
});

describe('sign-up', () => {
  it('stores the profile before the token, like every other sign-in', async () => {
    mockAuthSignup.mockResolvedValue({ token: 't', user: { id: 'u9', email: 'n@b.c', auth_provider: 'email' } });
    render(<AuthProvider><Probe /></AuthProvider>);
    await waitFor(() => expect(auth).toBeTruthy());
    mockCalls.length = 0;
    await act(async () => { await auth.signUpEmail('n@b.c', 'pw', { first_name: 'N' }); });
    expect(mockCalls.indexOf('saveProfile')).toBeGreaterThanOrEqual(0);
    expect(mockCalls.indexOf('saveProfile')).toBeLessThan(mockCalls.indexOf('saveToken'));
    expect(mockReconcile).toHaveBeenCalledWith('u9', { guest: false });
  });
});
