/**
 * Streaks are paused while EXPO_PUBLIC_LEARNING_GAME_ENABLED is off: nothing
 * shows, records, schedules, queues or sends one. Turning it on brings them
 * back, and what was stored before the pause is not altered meanwhile.
 */
import AsyncStorage from '@react-native-async-storage/async-storage';
import NetInfo from '@react-native-community/netinfo';
import { act, fireEvent, render } from '@testing-library/react-native';
import * as Notifications from 'expo-notifications';
import React from 'react';
import { Animated, Platform } from 'react-native';

import StreaksRoute from '../app/(tabs)/streaks/index';
import CelebrationOverlay from '../src/components/CelebrationOverlay';
import MascotLayer from '../src/components/MascotLayer';
import Sidebar from '../src/components/Sidebar';
import StreakUrgencyBanner from '../src/components/StreakUrgencyBanner';
import { StreakBadge } from '../src/components/ui';
import { API } from '../src/lib/api';
import { featureFlags } from '../src/lib/featureFlags';
import { Toast, ToastProvider } from '../src/lib/inAppNotifications';
import { notificationEngine } from '../src/lib/notificationEngine';
import { notificationEngine as notificationEngineV2 } from '../src/lib/notificationEngineV2';
import { OfflineQueue, OfflineQueueManager, offlineWrite } from '../src/lib/offlineQueue';
import { drainSyncQueue, enqueueWrite, saveProgressLocally } from '../src/lib/offlineStorage';
import { DEFAULT_POST_AUTH_HREF, resolvePostAuthHref } from '../src/lib/resumeNavigation';
import { rewardsEngine } from '../src/lib/rewardsEngine';
import { streakEngine, type StreakStatus } from '../src/lib/StreakEngine';
import { resolveTrackContext } from '../src/lib/trackContext';
import GuildScreen from '../src/screens/GuildScreen';
import NotificationSettingsScreen from '../src/screens/NotificationSettingsScreen';
import PortfolioHubScreen from '../src/screens/PortfolioHubScreen';
import PortfolioScreen from '../src/screens/PortfolioScreen';
import { useAuthStore } from '../src/stores/authStore';
import { ThemeProvider } from '../src/theme';

jest.mock('../src/lib/featureFlags', () => ({
  featureFlags: { learningGameEnabled: false, myWorldLive: false, jsUserTypes: false },
}));
jest.mock('@react-native-community/netinfo', () => ({
  __esModule: true,
  default: { fetch: jest.fn(), addEventListener: jest.fn(() => () => undefined) },
}));
jest.mock('expo-router', () => ({
  usePathname: () => '/home', useRouter: () => ({ push: jest.fn(), replace: jest.fn(), back: jest.fn() }),
  useLocalSearchParams: () => ({}), useGlobalSearchParams: () => ({}),
  useFocusEffect: (run: () => void) => jest.requireActual('react').useEffect(run, []),
}));
jest.mock('expo-notifications', () => ({
  setNotificationHandler: jest.fn(), scheduleNotificationAsync: jest.fn(async () => 'id'),
}));
jest.mock('react-native-safe-area-context', () => ({
  ...jest.requireActual('react-native-safe-area-context'),
  SafeAreaView: ({ children }: { children: React.ReactNode }) => children,
}));
const mockUser = { id: 'u1', username: 'ada', points: 100, streak: 9, guild_id: 'g1', completed_levels: [], achievements: [] };
jest.mock('@/hooks/useAuth', () => ({ useAuth: () => ({ user: mockUser, refreshUser: jest.fn() }) }));
jest.mock('../src/lib/sessionProfile', () => ({ getSavedSessionProfile: jest.fn(async () => ({ id: 'u1' })) }));
jest.mock('../src/lib/deviceId', () => ({ DEVICE_ID_KEY: 'k', getOrCreateDeviceId: jest.fn(async () => 'device-1') }));

let mockWide = false;
jest.mock('@/components/web/WebGrid', () => ({
  ...jest.requireActual('@/components/web/WebGrid'),
  useIsWebWide: () => mockWide,
}));

const flags = featureFlags as { learningGameEnabled: boolean };
const STREAK = '/api/users/streak';
const token = `x.${Buffer.from(JSON.stringify({ sub: 'u1' })).toString('base64')}.y`;
const isoDay = (offset: number) => {
  const d = new Date();
  d.setDate(d.getDate() + offset);
  return d.toISOString().slice(0, 10);
};
const atRisk: StreakStatus = {
  streak: 9, longestStreak: 9, isAtRisk: true, atRisk: true, isLost: false, hoursLeft: 2, hoursUntilLoss: 2,
  minutesLeft: 120, freezesAvailable: 0, completedToday: false, totalDaysActive: 9,
};
const fetchMock = jest.fn();
const answer = (body: unknown) => ({
  ok: true, status: 200, headers: { get: () => 'application/json' }, json: async () => body, text: async () => JSON.stringify(body),
});
const sentTo = () => fetchMock.mock.calls.map(([url]) => String(url));
/** Animations would keep running after the test has ended. */
const stopMotion = (...kinds: ('loop' | 'timing' | 'spring' | 'sequence' | 'parallel')[]) => kinds.forEach((kind) =>
  jest.spyOn(Animated, kind).mockReturnValue({ start: () => undefined, stop: () => undefined, reset: () => undefined } as never));
const online = (on: boolean) => (NetInfo.fetch as jest.Mock).mockResolvedValue({ isConnected: on, isInternetReachable: on });
const settle = () => act(async () => { await new Promise((r) => setTimeout(r, 20)); });
const words = (node: unknown): string => {
  if (typeof node === 'string') return node;
  if (Array.isArray(node)) return node.map(words).join(' ');
  return node ? words((node as { children: unknown }).children) : '';
};
const show = async (ui: React.ReactElement, tab?: string) => {
  const view = render(<ThemeProvider>{ui}</ThemeProvider>);
  await settle();
  if (tab) fireEvent.press(view.getAllByText(tab)[0]);
  const text = words(view.toJSON());
  view.unmount();
  return text;
};

beforeEach(async () => {
  flags.learningGameEnabled = false;
  mockWide = false;
  await AsyncStorage.clear();
  await OfflineQueue.clear();
  jest.clearAllMocks();
  online(true);
  stopMotion('loop');
  jest.spyOn(API, 'getToken').mockResolvedValue(token);
  fetchMock.mockReset().mockImplementation(async (url: string) => {
    const member = { id: 'u2', public_name: 'Bee', points: 5, streak: 3, rank: 1 };
    const data = url.endsWith('/guilds/my') ? { id: 'g1', name: 'Bees', accent: '#111111', tier: 'gold', top_members: [member] }
      : url.endsWith('/g1/leaderboard') ? [member] : [];
    return answer({ success: true, data });
  });
  global.fetch = fetchMock as unknown as typeof fetch;
});
afterEach(() => jest.restoreAllMocks());

describe('nothing shows a streak while paused, and it is back when turned on', () => {
  const status = atRisk;
  it.each<[string, React.ReactElement]>([
    ['urgency banner', <StreakUrgencyBanner key="1" status={status} />],
    ['compact urgency banner', <StreakUrgencyBanner key="2" status={status} variant="compact" />],
    ['badge', <StreakBadge key="3" streak={9} />],
    ['milestone mascot', <MascotLayer key="5" trackId="crypto" visible event="streak_milestone" streakDays={9} onDismiss={() => undefined} />],
  ])('%s', async (_name, ui) => {
    expect(await show(ui)).toBe('');
    flags.learningGameEnabled = true;
    expect(await show(ui)).toMatch(/9|streak/i);
  });

  it.each<[string, React.ReactElement, string?, boolean?]>([
    ['guild rankings', <GuildScreen key="3" />, 'Rankings'],
    ['wide guild', <GuildScreen key="3w" />, undefined, true],
    ['portfolio', <PortfolioScreen key="4" />],
    ['wide portfolio', <PortfolioScreen key="4w" />, undefined, true],
    ['portfolio hub', <PortfolioHubScreen key="5" />],
    ['wide portfolio hub', <PortfolioHubScreen key="5w" />, undefined, true],
    ['notification settings', <NotificationSettingsScreen key="6" />],
  ])('%s keeps the rest', async (...[, ui, tab, wide = false]) => {
    mockWide = wide;
    const paused = await show(ui, tab);
    expect(paused).not.toMatch(/streak/i);
    expect(paused).not.toContain('🔥');
    expect(paused.length).toBeGreaterThan(10);
    flags.learningGameEnabled = true;
    const on = await show(ui, tab);
    expect(on).toMatch(/streak/i);
    if (on.includes('Bee')) expect(paused).toContain('Bee');
  });

  it('the /streaks address opens the page only when streaks are on', async () => {
    const paused = await show(<StreaksRoute key="7" />);
    expect(paused).toContain('Learning experiences are paused');
    expect(paused).not.toMatch(/streak/i);
    flags.learningGameEnabled = true;
    const on = await show(<StreaksRoute key="8" />);
    expect(on).not.toContain('Learning experiences are paused');
    expect(on).toContain('Available freezes');
  });

  it('celebrates a lesson without a streak, and no milestone', async () => {
    stopMotion('timing', 'spring', 'sequence', 'parallel');
    const celebrate = (type: 'lesson' | 'streak') => show(<CelebrationOverlay visible type={type} streak={9} onDismiss={() => undefined} />);
    expect(await celebrate('streak')).toBe('');
    const lesson = await celebrate('lesson');
    expect(lesson).toContain('Lesson complete!');
    expect(lesson).not.toMatch(/streak/i);
    flags.learningGameEnabled = true;
    expect(await celebrate('streak')).toContain('Streak milestone!');
    expect(await celebrate('lesson')).toMatch(/9\s*-day streak/);
  });

  it('has no streak in the sidebar', async () => {
    stopMotion('timing', 'spring', 'sequence', 'parallel');
    const paused = await show(<Sidebar />);
    expect(paused).toMatch(/XP/);
    expect(paused).not.toMatch(/streak|🔥/i);
    flags.learningGameEnabled = true;
    expect(await show(<Sidebar />)).toMatch(/streak/i);
  });

  it('says no "Day N" on return and none in the dashboard description', async () => {
    jest.spyOn(Math, 'random').mockReturnValue(0.5);
    const mascot = <MascotLayer trackId="crypto" visible event="daily_return" userName="Ada" streakDays={9} onDismiss={() => undefined} />;
    expect(await show(mascot)).not.toContain('Day 9');
    expect(resolveTrackContext(null).description).not.toMatch(/streak/i);
    flags.learningGameEnabled = true;
    expect(await show(mascot)).toContain('Day 9');
    expect(resolveTrackContext(null).description).toMatch(/streak/i);
  });

  it('does not open a saved streaks address after sign-in', () => {
    const saved = { onboarding_completed: true, resume_state: { deep_link: '/(tabs)/streaks' } };
    expect(resolvePostAuthHref(saved as never)).toBe(DEFAULT_POST_AUTH_HREF);
  });

  it('shows no streak toast, and other toasts still appear', async () => {
    const view = render(<ThemeProvider><ToastProvider>{null}</ToastProvider></ThemeProvider>);
    act(() => { Toast.streakMaintained(9); Toast.streakAtRisk(); });
    expect(view.toJSON()).toBeNull();
    act(() => { Toast.portfolioPushed('GitHub'); });
    expect(JSON.stringify(view.toJSON())).toContain('Portfolio updated');
    flags.learningGameEnabled = true;
    act(() => { Toast.streakMaintained(9); });
    expect(JSON.stringify(view.toJSON())).toContain('9-day streak');
    view.unmount();
  });
});

describe('nothing is recorded, scheduled or awarded while paused', () => {
  const stored = { currentStreak: 9, longestStreak: 12, lastActivityDate: isoDay(-1), lastActivityTs: 1, freezesAvailable: 1, totalDaysActive: 20 };
  const seed = async (over = {}) => {
    await AsyncStorage.setItem('@sifter_streak_v1', JSON.stringify({ ...stored, ...over }));
    (streakEngine as unknown as { state: unknown }).state = null;
  };

  it('leaves the stored streak as it was and reports none', async () => {
    await seed();
    await streakEngine.recordActivity();
    expect(await streakEngine.status()).toMatchObject({ streak: 0, isAtRisk: false, isLost: false });
    expect(JSON.parse((await AsyncStorage.getItem('@sifter_streak_v1'))!)).toEqual(stored);
  });

  it('starts again at one after a long pause, even with a freeze, which covers one missed day only', async () => {
    flags.learningGameEnabled = true;
    await seed({ lastActivityDate: isoDay(-60) });
    expect((await streakEngine.recordActivity()).streak).toBe(1);
    expect((await streakEngine.status())).toMatchObject({ streak: 1, longestStreak: 12, freezesAvailable: 1 });
    await seed({ lastActivityDate: isoDay(-2) });
    await streakEngine.recordActivity();
    expect((await streakEngine.status())).toMatchObject({ streak: 9, freezesAvailable: 0 });
  });

  it.each([['v1', notificationEngine], ['v2', notificationEngineV2]])('schedules no streak reminder (%s)', async (_n, engine) => {
    const schedule = Notifications.scheduleNotificationAsync as jest.Mock;
    const original = Platform.OS;
    (Platform as { OS: string }).OS = 'ios';
    (engine as unknown as { state: unknown }).state = { lastSentAt: {}, scheduledIds: [], emailOptIn: true, pushOptIn: true };
    const all = async () => {
      await engine.scheduleStreakWarning(2, 9);
      await engine.sendStreakLost(9);
      await engine.sendMilestone(9);
      await engine.sendEmail('streakLost', { email: 'a@example.test', name: 'A', streak: 9 }, 'https://x.invalid');
    };
    try {
      await all();
      expect(schedule).not.toHaveBeenCalled();
      expect(fetchMock).not.toHaveBeenCalled();
      await engine.scheduleLocal('daily_reminder', 5);
      await engine.sendEmail('weeklyDigest', { email: 'a@example.test', name: 'A', streak: 9 }, 'https://x.invalid');
      expect(schedule).toHaveBeenCalledTimes(1);
      expect(JSON.stringify([schedule.mock.calls, fetchMock.mock.calls])).not.toMatch(/streak/i);
      flags.learningGameEnabled = true;
      await all();
      expect(schedule).toHaveBeenCalledTimes(4);
      expect(fetchMock).toHaveBeenCalledTimes(2);
    } finally {
      (Platform as { OS: string }).OS = original;
    }
  });

  it('awards no streak milestone or badge', async () => {
    const award = jest.spyOn(API, 'rewardsAward').mockResolvedValue({} as never);
    const profile = { badges: [], streak: 40, xp_stage: 0 } as never;
    const milestone = () => rewardsEngine.award('u1', 'streak_milestone', { streakDays: 30 });
    const streakBadges = async () => (await rewardsEngine.checkBadgeUnlocks('u1', profile)).filter((b) => b.category === 'streak');
    expect(await milestone()).toMatchObject({ xp: 0, merch_credits: 0, notifications: [], badges: [] });
    expect(await streakBadges()).toEqual([]);
    expect(award).not.toHaveBeenCalled();
    flags.learningGameEnabled = true;
    expect(await milestone()).toMatchObject({ xp: 100 });
    expect((await streakBadges()).map((b) => b.id)).toEqual(['streak_7', 'streak_30']);
  });

  it('does not ask the server for a streak when a session opens', async () => {
    jest.spyOn(API, 'getMe').mockResolvedValue({ id: 'u1' } as never);
    const check = jest.spyOn(API, 'checkStreak').mockResolvedValue({} as never);
    await useAuthStore.getState().loadSession();
    expect(check).not.toHaveBeenCalled();
    flags.learningGameEnabled = true;
    await useAuthStore.getState().loadSession();
    expect(check).toHaveBeenCalledTimes(1);
  });
});

describe('queued streak changes', () => {
  const direct = (id: string, endpoint: string, priority = 'normal') => ({
    id, endpoint, method: 'POST', body: { id }, priority, createdAt: new Date().toISOString(), attempts: 0, maxAttempts: 5, ownerId: 'u1',
  });
  const directKey = 'sifter_offline_queue';
  const syncKey = 'ss_sync_queue_v2';
  const saved = async (key: string) => JSON.parse((await AsyncStorage.getItem(key)) ?? '[]').map((i: { id: string }) => i.id);

  it('are not queued', async () => {
    online(false);
    await saveProgressLocally({ userId: 'u1' });
    expect(await offlineWrite(STREAK, 'POST', {})).toEqual({ queued: false, reason: 'paused' });
    expect(await enqueueWrite(STREAK, 'POST', {})).toBe('paused');
    expect([await saved(directKey), await saved(syncKey)]).toEqual([[], []]);
    expect((await offlineWrite('/api/flags', 'POST', {})).queued).toBe(true);
    flags.learningGameEnabled = true;
    expect((await offlineWrite(STREAK, 'POST', {})).queued).toBe(true);
    expect(await enqueueWrite(STREAK, 'POST', {})).toBe('queued');
  });

  it.each([false, true])('from before the pause are dropped without holding up the rest (streaks on: %s)', async (on) => {
    flags.learningGameEnabled = on;
    await AsyncStorage.setItem(directKey, JSON.stringify([
      direct('s', STREAK, 'critical'), direct('q', `${STREAK}?day=1`), direct('keep', '/api/flags'),
    ]));
    const queue = new OfflineQueueManager();
    await queue.init();
    await settle();
    await queue.sync();
    queue.destroy();
    expect(sentTo().filter((url) => url.includes(STREAK))).toHaveLength(on ? 2 : 0);
    expect(sentTo().filter((url) => url.endsWith('/api/flags'))).toHaveLength(1);
    expect(await saved(directKey)).toEqual([]);
  });

  it('are forgotten offline too, when the app opens', async () => {
    online(false);
    await AsyncStorage.setItem(directKey, JSON.stringify([direct('s', STREAK), direct('keep', '/api/flags')]));
    const queue = new OfflineQueueManager();
    await queue.init();
    queue.destroy();
    expect(await saved(directKey)).toEqual(['keep']);
  });

  it('put there later by another tab are not sent either', async () => {
    online(false);
    const keep = direct('keep', '/api/flags');
    await AsyncStorage.setItem(directKey, JSON.stringify([keep]));
    const queue = new OfflineQueueManager();
    await queue.init();
    await settle();
    await AsyncStorage.setItem(directKey, JSON.stringify([direct('s', STREAK), keep]));
    online(true);
    await queue.sync();
    queue.destroy();
    expect(sentTo().map((url) => new URL(url).pathname)).toEqual(['/api/flags']);
    expect(await saved(directKey)).toEqual([]);
  });

  it.each([false, true])('leave the sync queue before it is sent (streaks on: %s)', async (on) => {
    flags.learningGameEnabled = on;
    await saveProgressLocally({ userId: 'u1' });
    const item = (id: string, endpoint: string) => ({ id, endpoint, method: 'POST', body: {}, priority: 'normal', createdAt: '2026-01-01T00:00:00Z', attempts: 0, ownerUserId: 'u1' });
    await AsyncStorage.setItem(syncKey, JSON.stringify([item('s', STREAK), item('keep', '/api/users/last-position')]));
    fetchMock.mockImplementation(async (_url: string, init: { body: string }) => {
      const results = JSON.parse(init.body).items.map((i: { id: string }) => ({ id: i.id, status: 'applied' }));
      return answer({ success: true, data: { results } });
    });
    await drainSyncQueue('https://x.invalid', async () => token);
    const ids = fetchMock.mock.calls.flatMap(([, init]) => JSON.parse(init.body).items.map((i: { id: string }) => i.id));
    expect(ids).toEqual(on ? ['s', 'keep'] : ['keep']);
    expect(await saved(syncKey)).toEqual([]);
  });
});
