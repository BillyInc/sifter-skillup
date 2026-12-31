// Polyfills - must load before any code that touches crypto/buffer/text-encoding.
// Order matters: random-values, then fast-text-encoding, then ethers shims (Buffer + FileReader).
import 'react-native-get-random-values';
import 'fast-text-encoding';
import '@ethersproject/shims';
import 'react-native-url-polyfill/auto';
import { Stack } from 'expo-router';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { QueryClientProvider } from '@tanstack/react-query';
import { AuthProvider } from '@/hooks/useAuth';
import { AppErrorBoundary } from '../src/components/AppErrorBoundary';
import { OfflineBanner } from '../src/components/OfflineBanner';
import { DatabaseProvider } from '../src/components/DatabaseProvider';
import { ThemeProvider } from '../src/theme';
import { ThemeCrossfade, SharedElementProvider } from '../src/components/animations';
import { useCompassFonts } from '../src/theme/fonts';
import { queryClient } from '../src/lib/queryClient';
import { PRIVY_ENABLED } from '../src/lib/config';
import { AppPrivyProvider } from '../src/lib/privy';
import { ToastProvider } from '../src/components/careerIntelligence/Toast';
import { RefusalToasts } from '../src/components/RefusalToasts';
import { OnePersonsPages } from '../src/components/shell/OnePersonsPages';
import { WebHistoryKeepsApp } from '../src/components/shell/WebHistoryKeepsApp';
import { WebRouteFocus } from '../src/components/shell/WebRouteFocus';
import { RouteIntegrityGuard } from '../src/components/RouteIntegrityGuard';
import LegalAcceptanceGate from '../src/components/LegalAcceptanceGate';
import { GuestSaveCarrier } from '../src/components/GuestSaveCarrier';

export default function RootLayout() {
  // COMPASS font gate - waits for Inter + Spline Sans Mono to load.
  const fontsReady = useCompassFonts();
  if (!fontsReady) return null;

  const tree = (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <SafeAreaProvider>
        <AppErrorBoundary>
          <DatabaseProvider>
            <ThemeProvider>
              <ThemeCrossfade>
                <SharedElementProvider>
                  <QueryClientProvider client={queryClient}>
                    <AuthProvider>
                      <ToastProvider>
                      <RefusalToasts />
                      <LegalAcceptanceGate />
                      <GuestSaveCarrier />
                      <RouteIntegrityGuard />
                      <WebHistoryKeepsApp />
                      <WebRouteFocus />
                      <OfflineBanner />
                      <Stack
                        screenOptions={{ headerShown: false }}
                        screenLayout={({ children }) => <OnePersonsPages>{children}</OnePersonsPages>}
                      >
                        <Stack.Screen name="index" />
                        <Stack.Screen name="(auth)" />
                        <Stack.Screen name="(admin)" />
                        <Stack.Screen name="(tabs)" />
                        <Stack.Screen name="merchandise/index" />
                      </Stack>
                      </ToastProvider>
                    </AuthProvider>
                  </QueryClientProvider>
                </SharedElementProvider>
              </ThemeCrossfade>
            </ThemeProvider>
          </DatabaseProvider>
        </AppErrorBoundary>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );

  if (!PRIVY_ENABLED) {
    return tree;
  }

  return <AppPrivyProvider>{tree}</AppPrivyProvider>;
}
