/**
 * Guest sign-in must create a REAL backend session.
 *
 * authGuest() used to fabricate a profile client-side and return without ever
 * calling the API, so no JWT was issued and every subsequent request went out
 * unauthenticated. Guest is the web app's main entry point, so that silently
 * disabled everything behind auth. These tests pin both halves of the
 * behaviour: the network call on the happy path, and the offline fallback.
 *
 * AuthProvider is not rendered here — it pulls in the Starknet/Privy bridge and
 * the whole offline sync stack. The module is loaded with those dependencies
 * mocked and the hook driven through a bare consumer.
 */
import React from 'react';
import { Text } from 'react-native';
import { render, waitFor, act } from '@testing-library/react-native';

const mockAuthGuest = jest.fn();
const mockSaveToken = jest.fn();
const mockGetMe = jest.fn();
const mockClearToken = jest.fn().mockResolvedValue(undefined);
const mockReconcile = jest.fn().mockResolvedValue(undefined);
const mockSaveProfile = jest.fn().mockResolvedValue(undefined);
const mockClearProfile = jest.fn().mockResolvedValue(undefined);

jest.mock('../src/lib/api', () => ({
  API_BASE: 'http://test',
  API: {
    authGuest: (...a: unknown[]) => mockAuthGuest(...a),
    saveToken: (...a: unknown[]) => mockSaveToken(...a),
    getMe: (...a: unknown[]) => mockGetMe(...a),
    getToken: jest.fn().mockResolvedValue('tok'),
    clearToken: (...a: unknown[]) => mockClearToken(...a),
    checkStreak: jest.fn().mockResolvedValue(undefined),
    updateMe: jest.fn().mockResolvedValue(undefined),
  },
}));

jest.mock('../src/lib/offlineStorage', () => ({
  getOrCreateDeviceId: jest.fn().mockResolvedValue('web_test_device'),
  onLoginSync: jest.fn().mockResolvedValue(undefined),
  switchLocalUser: jest.fn().mockResolvedValue(undefined),
}));

// _handleAuthResponse grew these post-token steps. They must be mocked, not
// left undefined: authGuest wraps the whole call in try/catch, so an
// unmocked import throws AFTER the token is saved and the test lands in the
// offline-guest branch -- which looks exactly like the network failure this
// suite is meant to distinguish from success.
jest.mock('../src/lib/postAuthRedirect', () => ({
  setPendingPostAuthRedirect: jest.fn(),
}));

jest.mock('../src/lib/resumeNavigation', () => ({
  resolvePostAuthHref: jest.fn().mockReturnValue('/'),
}));

jest.mock('../src/lib/logoutState', () => ({
  clearExplicitLogout: jest.fn().mockResolvedValue(undefined),
  markExplicitLogout: jest.fn().mockResolvedValue(undefined),
  markPreserveLocalState: jest.fn().mockResolvedValue(undefined),
  hasPreserveLocalState: jest.fn().mockResolvedValue(false),
  hasExplicitLogout: jest.fn().mockResolvedValue(false),
}));

const mockClearLocalUserState = jest.fn().mockResolvedValue(undefined);
jest.mock('../src/lib/localUserState', () => ({
  clearLocalUserState: (...a: unknown[]) => mockClearLocalUserState(...a),
  clearAllDeviceUserData: jest.fn().mockResolvedValue(undefined),
  reconcileDeviceOwner: (...a: unknown[]) => mockReconcile(...a),
}));

jest.mock('../src/lib/sessionProfile', () => ({
  clearSessionProfile: (...a: unknown[]) => mockClearProfile(...a),
  getSavedSessionProfile: jest.fn().mockResolvedValue(null),
  saveSessionProfile: (...a: unknown[]) => mockSaveProfile(...a),
}));

jest.mock('../src/components/auth/StarknetWalletBridge', () => ({
  StarknetWalletBridgeProvider: ({ children }: { children: React.ReactNode }) => children,
  useStarknetWalletBridge: () => ({
    wallet: null,
    address: null,
    status: 'unavailable',
    connectionMode: null,
    ready: false,
  }),
}));

jest.mock('../src/components/auth/PrivyStarknetBootstrap', () => ({
  PrivyStarknetBootstrap: () => null,
}));

jest.mock('../src/lib/config', () => ({ PRIVY_ENABLED: false }));

// eslint-disable-next-line @typescript-eslint/no-var-requires
const { AuthProvider, useAuth } = require('../src/hooks/useAuth');

const { ApiError } = require('../src/lib/errors');
const { RateLimitedError } = require('../src/lib/rateLimit');

let signInGuest: () => Promise<void>;
let currentUser: { id: string; auth_provider: string } | null;

function Probe() {
  const auth = useAuth();
  signInGuest = auth.signInGuest;
  currentUser = auth.user;
  return <Text>{auth.user ? auth.user.id : 'anon'}</Text>;
}

const renderAuth = () =>
  render(
    <AuthProvider>
      <Probe />
    </AuthProvider>,
  );

describe('authGuest', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    currentUser = null;
    mockGetMe.mockRejectedValue(new Error('Unauthorized')); // no saved session
  });

  it('creates a server-side session and persists the token', async () => {
    mockAuthGuest.mockResolvedValue({
      token: 'jwt-from-server',
      user: { id: 'srv-guest-1', username: 'Guest_ab12', auth_provider: 'guest' },
    });

    renderAuth();
    await waitFor(() => expect(mockGetMe).toHaveBeenCalled());
    await act(async () => {
      await signInGuest();
    });

    expect(mockAuthGuest).toHaveBeenCalledTimes(1);
    expect(mockSaveToken).toHaveBeenCalledWith('jwt-from-server');
    expect(currentUser?.id).toBe('srv-guest-1');
  });

  it('falls back to a local profile when the server is unreachable', async () => {
    mockAuthGuest.mockRejectedValue(new Error('Network request failed'));

    renderAuth();
    await waitFor(() => expect(mockGetMe).toHaveBeenCalled());
    await act(async () => {
      await signInGuest();
    });

    expect(mockSaveToken).not.toHaveBeenCalled();
    expect(currentUser?.auth_provider).toBe('guest');
    expect(currentUser?.id).toMatch(/^guest_/);
  });

  it('offline guest does not inherit the previous account: it reconciles as a guest, drops the old session and owns no profile', async () => {
    mockAuthGuest.mockRejectedValue(new Error('Network request failed'));

    renderAuth();
    await waitFor(() => expect(mockGetMe).toHaveBeenCalled());
    await act(async () => {
      await signInGuest();
    });

    // Previous owner's unscoped data goes, but their unsent writes are kept.
    expect(mockReconcile).toHaveBeenCalledWith(expect.stringMatching(/^guest_/), { guest: true });
    // The old token/profile no longer stand in for the guest...
    expect(mockClearToken).toHaveBeenCalled();
    expect(mockClearProfile).toHaveBeenCalled();
    // Profile first: a tab still showing that account must not take this for a lost session.
    expect(mockClearProfile.mock.invocationCallOrder[0]).toBeLessThan(mockClearToken.mock.invocationCallOrder[0]);
    // ...and the guest has no owner, so its writes are refused rather than
    // queued under (and later sent as) the previous account.
    expect(mockSaveProfile).not.toHaveBeenCalled();
  });

  describe('429 handling', () => {
    beforeEach(() => jest.useFakeTimers({ doNotFake: ['nextTick', 'setImmediate'] }));
    afterEach(() => jest.useRealTimers());

    const boot = async () => {
      renderAuth();
      await waitFor(() => expect(mockGetMe).toHaveBeenCalled());
    };
    const attempt = async () => {
      let err: unknown;
      await act(async () => {
        try {
          await signInGuest();
        } catch (e) {
          err = e;
        }
      });
      return err;
    };

    it('surfaces a RateLimitedError honouring Retry-After and does not fall back offline', async () => {
      mockAuthGuest.mockRejectedValue(new ApiError('Too many requests', 429, 45));
      await boot();
      const err = await attempt();
      expect(err).toBeInstanceOf(RateLimitedError);
      expect((err as InstanceType<typeof RateLimitedError>).retryAfterSeconds).toBe(45);
      expect(currentUser).toBeNull();
      expect(mockSaveToken).not.toHaveBeenCalled();
      // A throttle is not a sign-out: nothing about the existing device/session
      // state may be reconciled, cleared or replaced.
      expect(mockReconcile).not.toHaveBeenCalled();
      expect(mockClearLocalUserState).not.toHaveBeenCalled();
      expect(mockClearToken).not.toHaveBeenCalled();
      expect(mockClearProfile).not.toHaveBeenCalled();
      expect(mockSaveProfile).not.toHaveBeenCalled();
    });

    it('does not call the endpoint again during the cooldown, then allows a retry', async () => {
      mockAuthGuest.mockRejectedValueOnce(new ApiError('Too many requests', 429, 30));
      await boot();
      await attempt();
      expect(mockAuthGuest).toHaveBeenCalledTimes(1);

      const early = await attempt();
      expect(early).toBeInstanceOf(RateLimitedError);
      expect(mockAuthGuest).toHaveBeenCalledTimes(1);

      act(() => {
        jest.advanceTimersByTime(30_000);
      });
      mockAuthGuest.mockResolvedValueOnce({
        token: 'jwt',
        user: { id: 'srv-guest-2', username: 'Guest_x', auth_provider: 'guest' },
      });
      expect(await attempt()).toBeUndefined();
      expect(mockAuthGuest).toHaveBeenCalledTimes(2);
      expect(currentUser?.id).toBe('srv-guest-2');
    });

    it('floors and caps the server hint, and backs off when it is missing', async () => {
      mockAuthGuest.mockRejectedValue(new ApiError('Too many requests', 429, 99999));
      await boot();
      let err = await attempt();
      expect((err as InstanceType<typeof RateLimitedError>).retryAfterSeconds).toBe(120);

      act(() => {
        jest.advanceTimersByTime(120_000);
      });
      mockAuthGuest.mockRejectedValue(new ApiError('Too many requests', 429));
      err = await attempt();
      // second consecutive 429 without a header: default 15s doubled once
      expect((err as InstanceType<typeof RateLimitedError>).retryAfterSeconds).toBe(30);
    });

    it('keeps a single request in flight for concurrent calls', async () => {
      let resolve!: (v: unknown) => void;
      mockAuthGuest.mockReturnValue(new Promise((r) => (resolve = r)));
      await boot();
      await act(async () => {
        const a = signInGuest();
        const b = signInGuest();
        resolve({
          token: 'jwt',
          user: { id: 'srv-guest-3', username: 'Guest_y', auth_provider: 'guest' },
        });
        await Promise.all([a, b]);
      });
      expect(mockAuthGuest).toHaveBeenCalledTimes(1);
    });

    it('still falls back to an offline guest for non-429 errors', async () => {
      mockAuthGuest.mockRejectedValue(new ApiError('Server error', 500));
      await boot();
      expect(await attempt()).toBeUndefined();
      expect(currentUser?.id).toMatch(/^guest_/);
    });

    it('clamps a cooldown that is far in the future (clock moved backwards)', async () => {
      mockAuthGuest.mockRejectedValue(new ApiError('Too many requests', 429, 120));
      await boot();
      await attempt();
      // The wall clock jumps back 5 hours: the stored deadline is now ~5h away.
      const real = Date.now();
      const spy = jest.spyOn(Date, 'now').mockReturnValue(real - 5 * 3600 * 1000);
      const err = await attempt();
      expect(err).toBeInstanceOf(RateLimitedError);
      expect((err as InstanceType<typeof RateLimitedError>).retryAfterSeconds).toBeLessThanOrEqual(120);
      // Time resumes from the (rewound) clock: the clamped deadline passes after 120s.
      spy.mockReturnValue(real - 5 * 3600 * 1000 + 121_000);
      mockAuthGuest.mockResolvedValueOnce({
        token: 'jwt',
        user: { id: 'srv-guest-4', username: 'Guest_z', auth_provider: 'guest' },
      });
      expect(await attempt()).toBeUndefined();
      spy.mockRestore();
    });

    it('decays the consecutive-429 counter once the cooldown expired long ago', async () => {
      mockAuthGuest.mockRejectedValue(new ApiError('Too many requests', 429));
      await boot();
      let err = await attempt();
      expect((err as InstanceType<typeof RateLimitedError>).retryAfterSeconds).toBe(15);
      act(() => {
        jest.advanceTimersByTime(15_000);
      });
      err = await attempt();
      expect((err as InstanceType<typeof RateLimitedError>).retryAfterSeconds).toBe(30);

      // 30 min later the streak is forgotten: back to the base delay, not 60s.
      act(() => {
        jest.advanceTimersByTime(30 * 60 * 1000);
      });
      err = await attempt();
      expect((err as InstanceType<typeof RateLimitedError>).retryAfterSeconds).toBe(15);
    });

    it('resets the counter after an un-throttled failure', async () => {
      mockAuthGuest.mockRejectedValueOnce(new ApiError('Too many requests', 429));
      await boot();
      await attempt();
      act(() => {
        jest.advanceTimersByTime(15_000);
      });
      mockAuthGuest.mockRejectedValueOnce(new ApiError('Server error', 500));
      expect(await attempt()).toBeUndefined(); // offline guest
      mockAuthGuest.mockRejectedValueOnce(new ApiError('Too many requests', 429));
      const err = await attempt();
      expect((err as InstanceType<typeof RateLimitedError>).retryAfterSeconds).toBe(15);
    });
  });
});
