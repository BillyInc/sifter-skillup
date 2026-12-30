/**
 * The next person must not be handed what is in this tab's addresses and open
 * pages (src/lib/tabPerson.ts), so it has to be told who is here, and before
 * anything is rendered for them.
 */
import React from 'react';
import { Text } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { act, render } from '@testing-library/react-native';

import { AuthProvider, useAuth } from '../src/hooks/useAuth';

const mockSteps: string[] = [];
let mockToken: string | null = null;
let mockMe: () => Promise<unknown> = async () => ({ id: 'ada' });
let mockNext = 'ben';

jest.mock('../src/lib/tabPerson', () => ({ setTabPerson: (id: string | null) => void mockSteps.push(`here: ${id}`) }));
jest.mock('../src/lib/api', () => ({
  API_BASE: 'http://test',
  API: {
    saveToken: async (t: string) => { mockToken = t; },
    clearToken: async () => { mockToken = null; },
    getToken: async () => mockToken,
    hasStoredToken: () => mockToken !== null,
    getMe: () => mockMe(),
    authLogin: async () => ({ token: 'tok', user: { id: mockNext, email: 'x@y.z' } }),
    checkStreak: async () => undefined,
    updateMe: async () => undefined,
  },
}));
jest.mock('../src/lib/offlineStorage', () => ({
  getOrCreateDeviceId: async () => 'device', onLoginSync: async () => undefined, switchLocalUser: async () => undefined,
}));
jest.mock('../src/lib/careerCache', () => ({ setCareerCacheIdentity: async () => undefined }));
jest.mock('../src/lib/offlineQueue', () => ({ OfflineQueue: { init: async () => undefined, dropOwner: async () => undefined, }, clearReadCache: async () => undefined }));
jest.mock('../src/lib/postAuthRedirect', () => ({ setPendingPostAuthRedirect: () => undefined }));
jest.mock('../src/lib/resumeNavigation', () => ({ resolvePostAuthHref: () => '/' }));
jest.mock('../src/components/auth/StarknetWalletBridge', () => ({
  StarknetWalletBridgeProvider: ({ children }: { children: React.ReactNode }) => children,
  useStarknetWalletBridge: () => ({ wallet: null, address: null, status: 'unavailable', connectionMode: null, ready: false }),
}));
jest.mock('../src/components/auth/PrivyStarknetBootstrap', () => ({ PrivyStarknetBootstrap: () => null }));
jest.mock('../src/lib/config', () => ({ PRIVY_ENABLED: false }));

let auth: ReturnType<typeof useAuth>;
function Page() {
  auth = useAuth();
  const line = `page for: ${auth.user?.id ?? null}`;
  if (!auth.loading && mockSteps[mockSteps.length - 1] !== line) mockSteps.push(line);
  return <Text>x</Text>;
}
const settle = () => act(async () => { await new Promise((r) => setTimeout(r, 20)); });
const open = async (token: string | null) => {
  mockToken = token;
  render(<AuthProvider><Page /></AuthProvider>);
  await settle();
};

beforeEach(async () => {
  mockSteps.length = 0;
  mockMe = async () => ({ id: 'ada' });
  await AsyncStorage.clear();
});

it('says who is here before a page is shown to them: opening the app, leaving and the next person', async () => {
  await open('tok-ada');
  await act(async () => { await auth.signOut(); });
  await act(async () => { await auth.signInEmail('x@y.z', 'p'); });
  await settle();
  expect(mockSteps).toEqual(['here: ada', 'page for: ada', 'here: null', 'page for: null', 'here: ben', 'page for: ben']);
});

it.each([
  ['there is no session', null, async () => ({ id: 'ada' })],
  ['the session has ended', 'tok-old', async () => { throw Object.assign(new Error('expired'), { status: 401 }); }],
])('says that nobody is here when %s', async (_why, token, me) => {
  mockMe = me;
  await open(token);
  expect(mockSteps).toEqual(['here: null', 'page for: null']);
});
