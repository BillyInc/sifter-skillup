/**
 * Points are paused while EXPO_PUBLIC_LEARNING_GAME_ENABLED is off: no message
 * mentions them and no on-device award gives any. Turning it on brings them back.
 */
import AsyncStorage from '@react-native-async-storage/async-storage';
import { act, render } from '@testing-library/react-native';
import * as Notifications from 'expo-notifications';
import React from 'react';
import { Animated, Platform, Text } from 'react-native';

import { API } from '../src/lib/api';
import { featureFlags } from '../src/lib/featureFlags';
import { Toast, ToastProvider } from '../src/lib/inAppNotifications';
import { notificationEngine } from '../src/lib/notificationEngine';
import { notificationEngine as notificationEngineV2 } from '../src/lib/notificationEngineV2';
import { rewardsEngine } from '../src/lib/rewardsEngine';
import { ThemeProvider } from '../src/theme';

jest.mock('../src/lib/featureFlags', () => ({ featureFlags: { learningGameEnabled: false } }));
jest.mock('expo-notifications', () => ({
  setNotificationHandler: jest.fn(), scheduleNotificationAsync: jest.fn(async () => 'id'),
}));

const mockUsers: Record<string, unknown>[] = [];
jest.mock('@supabase/supabase-js', () => ({
  createClient: () => ({
    from: () => {
      let write: Record<string, unknown> | undefined;
      const query = {
        select: () => query, eq: () => query, upsert: async () => ({}),
        insert: ([row]: Record<string, unknown>[]) => { mockUsers.push(row); return query; },
        update: (change: Record<string, unknown>) => { write = change; return query; },
        single: async () => {
          if (write) Object.assign(mockUsers[0], write);
          return { data: mockUsers[0] ?? null, error: null };
        },
      };
      return query;
    },
  }),
}));

const flags = featureFlags as { learningGameEnabled: boolean };
const MODES = [['paused', false], ['on', true]] as const;

beforeEach(async () => {
  await AsyncStorage.clear();
  mockUsers.length = 0;
  jest.clearAllMocks();
});
afterEach(() => jest.restoreAllMocks());

it.each(MODES)('a finished lesson is announced, with points only when they are on: %s', async (_name, on) => {
  flags.learningGameEnabled = on;
  const os = Platform.OS;
  Object.defineProperty(Platform, 'OS', { value: 'ios', configurable: true });
  const scheduled = Notifications.scheduleNotificationAsync as jest.Mock;
  for (const engine of [notificationEngine, notificationEngineV2]) {
    await engine.ready();
    const { state } = engine as unknown as { state: { pushOptIn: boolean; lastSentAt: object } };
    Object.assign(state, { pushOptIn: true, lastSentAt: {} });
    await engine.scheduleLocal('lesson_complete', 5, { xp: 100 });
  }
  Object.defineProperty(Platform, 'OS', { value: os, configurable: true });
  const title = on ? '+100 XP earned' : 'Lesson complete';
  expect(scheduled.mock.calls.map(([sent]) => sent.content.title)).toEqual([title, title]);
});

it.each(MODES)('in-app messages mention points only when they are on: %s', async (_name, on) => {
  flags.learningGameEnabled = on;
  for (const kind of ['timing', 'spring', 'sequence', 'parallel'] as const) {
    jest.spyOn(Animated, kind).mockReturnValue({ start: () => undefined, stop: () => undefined, reset: () => undefined } as never);
  }
  const view = render(<ThemeProvider><ToastProvider><Text>page</Text></ToastProvider></ThemeProvider>);
  act(() => { Toast.levelComplete('Level 1', 100); Toast.xpGained(20, 'Shared a level'); });
  expect(view.getByText(/Level 1 complete!/)).toBeTruthy();
  expect(view.queryAllByText(/XP/)).toHaveLength(on ? 2 : 0);
  expect(view.queryAllByText('Your progress is saved')).toHaveLength(on ? 0 : 1);
  view.unmount();
});

it.each(MODES)('an award on the device gives points only when they are on: %s', async (_name, on) => {
  flags.learningGameEnabled = on;
  const sent = jest.spyOn(API, 'rewardsAward').mockResolvedValue({ success: true });
  const result = await rewardsEngine.award('u1', 'track_complete', {
    challengeReward: { token_amount: 40, token_currency: 'platform_points', cash_cents: 0 },
  } as never);
  expect([result.xp, result.token_amount]).toEqual(on ? [100, 40] : [0, 0]);
  expect(result.notifications.some((line) => /XP|pts/.test(line))).toBe(on);
  expect(sent).toHaveBeenCalledWith(expect.objectContaining({ xp: result.xp, token_amount: result.token_amount }));
  // Rewards that are not points are as before.
  expect(result.merch_credits).toBe(25);
  const token = await rewardsEngine.award('u1', 'challenge_win', {
    challengeReward: { token_amount: 2, token_currency: 'STRK', cash_cents: 500 },
  } as never);
  expect([token.token_amount, token.cash_cents]).toEqual([2, 500]);
});

it.each(MODES)('the direct database helpers give points only when they are on: %s', async (_name, on) => {
  flags.learningGameEnabled = on;
  process.env.EXPO_PUBLIC_SUPABASE_URL = 'https://db.example.test';
  process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY = 'public-key';
  await jest.isolateModulesAsync(async () => {
    const { featureFlags: again } = await import('../src/lib/featureFlags');
    (again as { learningGameEnabled: boolean }).learningGameEnabled = on;
    const { DB } = await import('../src/lib/supabase');
    await DB.loadOrCreateUser('u1');
    expect(mockUsers[0].points).toBe(on ? 1000 : 0);
    await DB.completeLevel('u1', 1, 200, true);
    expect(mockUsers[0]).toMatchObject({ points: on ? 1250 : 0, completed_levels: [1], current_level: 2 });
  });
});
