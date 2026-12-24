/**
 * Retired learning, referral, leaderboard and merchandise pages are closed on web and native
 * while EXPO_PUBLIC_LEARNING_GAME_ENABLED is off, and untouched when it is on.
 */
import AsyncStorage from '@react-native-async-storage/async-storage';
import { act, render, renderHook, waitFor } from '@testing-library/react-native';
import React from 'react';

import { RouteIntegrityGuard } from '../src/components/RouteIntegrityGuard';
import * as educatorProfile from '../src/lib/educatorProfile';
import { featureFlags } from '../src/lib/featureFlags';
import { isLegacyLearningPath, isRetiredPath, LEGACY_LEARNING_PREFIXES } from '../src/lib/learningGate';
import { useWebRouteGate } from '../web/src/adminRouteGate';
import type { EducatorProfile } from '../src/types/institution';
import type { WebUser } from '../web/src/webAuth';

const mockReplace = jest.fn();
let mockPath = '/explore';
let mockParams: { from?: string } = {};
let mockUser: Record<string, unknown> | null = null;
jest.mock('expo-router', () => {
  const router = { replace: (href: string) => mockReplace(href) };
  return { usePathname: () => mockPath, useGlobalSearchParams: () => mockParams, useRouter: () => router };
});
jest.mock('@/hooks/useAuth', () => ({
  useAuth: () => ({ user: mockUser, loading: false, signOut: jest.fn() }),
}));
jest.mock('../src/lib/featureFlags', () => ({
  featureFlags: { learningGameEnabled: false, myWorldLive: false, jsUserTypes: false },
}));

const flags = featureFlags as { learningGameEnabled: boolean };
const base = { auth_provider: 'email', onboarding_completed: true, account_type_selected_at: '2026-11-01' };
const student = { id: 's1', ...base, account_type: 'student' } as WebUser;
const guest = { ...student, id: 'g1', auth_provider: 'guest' } as WebUser;
const school = { id: 'a1', ...base, account_type: 'institution_admin' } as WebUser;

// Every retired page the web shell can render, written out rather than derived
// from the shared list, so removing a prefix from that list fails here.
const RETIRED_WEB_PAGES = [
  '/feed', '/skills', '/skills/quant-map', '/skills/interview', '/skills/lesson', '/streaks', '/guild',
  '/fields', '/portfolio', '/portfolio/hub', '/profile/diary', '/profile/github', '/world', '/map',
  '/map/island', '/map/lesson', '/track-room', '/ecosystem-track', '/starknet-track',
  '/cairo-builder-track', '/referral', '/leaderboard', '/merchandise', '/myworld/game-profile',
];
const LIVE_PAGES = [
  '/home', '/explore', '/explore/skills-matcher', '/explore/pathways', '/build', '/opportunities',
  '/myworld', '/profile', '/settings', '/settings/my-school',
  '/admin/affiliation', '/admin/skills-gap',
];

beforeEach(async () => {
  await AsyncStorage.clear();
  flags.learningGameEnabled = false;
  mockReplace.mockClear();
  mockPath = '/explore';
  mockParams = {};
  mockUser = student;
});

describe('isRetiredPath', () => {
  it('closes every retired page, including sub-pages, queries and native group names', () => {
    for (const path of [...RETIRED_WEB_PAGES, ...LEGACY_LEARNING_PREFIXES]) expect([path, isRetiredPath(path)]).toEqual([path, true]);
    expect(isRetiredPath('/(tabs)/referral')).toBe(true);
    expect(isRetiredPath('/leaderboard/weekly')).toBe(true);
    expect(isRetiredPath('/feed?from=myworld')).toBe(true);
  });
  it('leaves live pages open, including Skills Matcher and admin Referrals', () => {
    for (const path of LIVE_PAGES) expect([path, isRetiredPath(path)]).toEqual([path, false]);
    expect(isRetiredPath('/referrals-info')).toBe(false);
    expect(isRetiredPath(null)).toBe(false);
  });
  it('closes nothing when the learning game is on', () => {
    flags.learningGameEnabled = true;
    for (const path of RETIRED_WEB_PAGES) expect([path, isRetiredPath(path)]).toEqual([path, false]);
  });
  it('does not add referral, leaderboard, merchandise and game profile to the My World origin rule', () => {
    expect(isLegacyLearningPath('/merchandise')).toBe(false);
    expect(isLegacyLearningPath('/myworld/game-profile')).toBe(false);
    expect(isLegacyLearningPath('/referral')).toBe(false);
    expect(isLegacyLearningPath('/leaderboard')).toBe(false);
  });
});

describe('web route gate', () => {
  const gate = (user: WebUser, path: string) => renderHook(() => useWebRouteGate(user, path));
  it.each(RETIRED_WEB_PAGES)('sends %s to My World on the first render', async (path) => {
    for (const user of [student, guest, school]) {
      const { result, unmount } = gate(user, path);
      // First render: the retired screen must never mount, even for a moment.
      expect(result.current).toEqual({ status: 'redirect', href: '/myworld' });
      await act(async () => {});
      unmount();
    }
  });
  it('lets the redirect target and live student pages through', async () => {
    for (const path of LIVE_PAGES.filter((p) => !p.startsWith('/admin'))) {
      const { result, unmount } = gate(student, path);
      await waitFor(() => expect(result.current).toEqual({ status: 'allow' }));
      unmount();
    }
  });
  it('keeps admin Referrals open for admins', async () => {
    const { result } = gate(school, '/admin/affiliation');
    await waitFor(() => expect(result.current).toEqual({ status: 'allow' }));
  });
  it('allows the pages when the learning game is on', async () => {
    flags.learningGameEnabled = true;
    for (const path of ['/feed', '/referral', '/leaderboard']) {
      const { result, unmount } = gate(student, path);
      await waitFor(() => expect(result.current).toEqual({ status: 'allow' }));
      unmount();
    }
  });
});

describe('native RouteIntegrityGuard', () => {
  // The guard listens for browser history events; the jest-expo window has no listeners.
  const win = window as unknown as Record<string, unknown>;
  const original = { add: win.addEventListener, remove: win.removeEventListener };
  beforeAll(() => { win.addEventListener = jest.fn(); win.removeEventListener = jest.fn(); });
  afterAll(() => { win.addEventListener = original.add; win.removeEventListener = original.remove; });
  const visit = async (path: string) => {
    mockPath = path;
    render(<RouteIntegrityGuard />);
    await act(async () => {});
  };
  it.each(['/feed', '/streaks', '/referral', '/leaderboard', '/merchandise', '/myworld/game-profile', '/community'])('sends signed-in %s to My World', async (path) => {
    await visit(path);
    await waitFor(() => expect(mockReplace).toHaveBeenCalledWith('/(tabs)/myworld'));
  });
  it.each(['/feed', '/streaks', '/referral', '/leaderboard', '/merchandise', '/myworld/game-profile', '/community'])('sends an administrator on %s to their own home', async (path) => {
    mockUser = school;
    // The organisation type is read after the account is known, as in a browser.
    const profile = { accountType: 'institution_admin', organizationType: 'university' } as EducatorProfile;
    const slow = jest.spyOn(educatorProfile, 'getEducatorProfile')
      .mockImplementation(() => new Promise((done) => { setTimeout(() => done(profile), 30); }));
    await visit(path);
    await waitFor(() => expect(mockReplace).toHaveBeenCalledWith('/(admin)/dashboard'));
    // The first redirect is final: the page is left before a second one could correct it.
    expect(new Set(mockReplace.mock.calls.map(([href]) => href))).toEqual(new Set(['/(admin)/dashboard']));
    slow.mockRestore();
  });
  it.each(['/feed', '/streaks', '/referral', '/leaderboard', '/merchandise', '/myworld/game-profile', '/community'])('sends signed-out %s to sign-in', async (path) => {
    mockUser = null;
    await visit(path);
    await waitFor(() => expect(mockReplace).toHaveBeenCalledWith('/(auth)/sign-in'));
  });
  it('leaves Skills Matcher alone', async () => {
    await visit('/explore/skills-matcher');
    expect(mockReplace).not.toHaveBeenCalled();
  });
  it('with the learning game on, keeps the My World origin rule and leaves referral open', async () => {
    flags.learningGameEnabled = true;
    await visit('/referral');
    await visit('/merchandise');
    expect(mockReplace).not.toHaveBeenCalled();
    mockParams = { from: 'myworld' };
    await visit('/feed');
    expect(mockReplace).not.toHaveBeenCalled();
    mockParams = {};
    await visit('/feed');
    await waitFor(() => expect(mockReplace).toHaveBeenCalledWith('/(tabs)/myworld'));
  });
});
