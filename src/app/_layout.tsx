import '@/services/locationTask';

import { Caveat_700Bold } from '@expo-google-fonts/caveat';
import { GeistMono_400Regular, GeistMono_500Medium, GeistMono_700Bold } from '@expo-google-fonts/geist-mono';
import {
  InterTight_600SemiBold,
  InterTight_700Bold,
  InterTight_800ExtraBold,
  InterTight_900Black,
} from '@expo-google-fonts/inter-tight';
import { useFonts } from 'expo-font';
import { DarkTheme, Stack, ThemeProvider } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useCallback, useEffect, useState } from 'react';
import { Appearance, AppState } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';

import { SplashIntro } from '@/components/app/SplashIntro';
import { ToastHost } from '@/components/app/ToastHost';
import { ensureQuests, reconcileStreak } from '@/domain/engine';
import { plural } from '@/domain/format';
import { rescheduleReminders } from '@/services/notifications';
import { autoSync } from '@/services/sync';
import { syncWidgets } from '@/services/widgets';
import { useActivities } from '@/store/activities';
import { useGame } from '@/store/game';
import { useJourney } from '@/store/journey';
import { useProfile } from '@/store/profile';
import { toast } from '@/store/ui';
import { dark } from '@/theme';

SplashScreen.preventAutoHideAsync().catch(() => {});
// On first launch SplashIntro takes over with an identical frame, so the native splash just cuts away.
SplashScreen.setOptions({ fade: false, duration: 0 });

export const unstable_settings = { anchor: '(tabs)' };

function useHydrated() {
  const a = useProfile((s) => s.hydrated);
  const b = useActivities((s) => s.hydrated);
  const c = useJourney((s) => s.hydrated);
  const d = useGame((s) => s.hydrated);
  return a && b && c && d;
}

async function onAppOpen() {
  const res = reconcileStreak();
  ensureQuests();
  if (res.saved) {
    toast({ icon: 'oxygen', title: 'Oxigênio usado', message: `Sua sequência de ${res.saved} ${plural(res.saved, 'dia', 'dias')} foi salva.` });
  } else if (res.lost) {
    toast({ icon: 'flame', tone: 'neutral', title: 'Nova sequência, novo começo', message: 'Toda montanha começa no primeiro passo.' });
  }
  const sync = await autoSync();
  if (sync?.imported) {
    toast({
      icon: 'health',
      title: `${sync.imported} ${plural(sync.imported, 'atividade importada', 'atividades importadas')}`,
      message: 'Toque para ver o que você conquistou.',
      href: `/run/summary/${sync.ids[sync.ids.length - 1]}?batch=1`,
    });
  }
  syncWidgets();
  rescheduleReminders();
}

const theme = {
  ...DarkTheme,
  colors: {
    ...DarkTheme.colors,
    primary: dark.accent,
    background: dark.groupedBackground,
    card: dark.background,
    text: dark.label,
    border: dark.hairline,
  },
};

if (process.env.EXPO_OS !== 'web') Appearance.setColorScheme('dark');

export default function RootLayout() {
  const stores = useHydrated();
  const [fontsLoaded, fontError] = useFonts({
    InterTight_600SemiBold,
    InterTight_700Bold,
    InterTight_800ExtraBold,
    InterTight_900Black,
    GeistMono_400Regular,
    GeistMono_500Medium,
    GeistMono_700Bold,
    Caveat_700Bold,
  });
  const hydrated = stores && (fontsLoaded || !!fontError);
  const onboarded = useProfile((s) => s.onboarded);
  // the animated opening only on the first launch; later launches cut from the
  // native splash straight into the app. Decided once the profile is read.
  const introSeen = useProfile((s) => s.introSeen);
  const [introEnded, setIntroEnded] = useState(false);
  const intro = hydrated && !introSeen && !introEnded;
  const endIntro = useCallback(() => {
    setIntroEnded(true);
    useProfile.getState().set({ introSeen: true });
  }, []);

  useEffect(() => {
    if (!hydrated) return;
    // no SplashIntro to take over: fade the native splash instead of cutting
    if (useProfile.getState().introSeen) SplashScreen.setOptions({ fade: true, duration: 300 });
    SplashScreen.hideAsync().catch(() => {});
    if (!onboarded) return;
    onAppOpen();
    const sub = AppState.addEventListener('change', (s) => {
      if (s === 'active') onAppOpen();
    });
    // keep widgets fresh whenever progress changes
    const unsubs = [useJourney.subscribe(syncWidgets), useActivities.subscribe(syncWidgets), useGame.subscribe(syncWidgets)];
    return () => {
      sub.remove();
      unsubs.forEach((u) => u());
    };
  }, [hydrated, onboarded]);

  if (!hydrated) return null;

  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <ThemeProvider value={theme}>
        <Stack
          screenOptions={{
            headerBackButtonDisplayMode: 'minimal',
            headerTintColor: dark.label,
            headerTitleStyle: { fontFamily: 'InterTight_700Bold' },
            headerLargeTitleStyle: { fontFamily: 'InterTight_800ExtraBold' },
            headerShadowVisible: false,
            contentStyle: { backgroundColor: dark.groupedBackground },
          }}
        >
          <Stack.Protected guard={onboarded}>
            <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
            <Stack.Screen name="landmark/[id]" options={{ headerTransparent: true, title: '' }} />
            <Stack.Screen name="run" options={{ presentation: 'fullScreenModal', headerShown: false, gestureEnabled: false }} />
            <Stack.Screen name="activity/[id]" options={{ title: '' }} />
            <Stack.Screen name="replay/[id]" options={{ presentation: 'fullScreenModal', headerShown: false }} />
            <Stack.Screen name="share" options={{ presentation: 'modal', headerShown: false }} />
            <Stack.Screen name="summit/[id]" options={{ presentation: 'fullScreenModal', headerShown: false, gestureEnabled: false }} />
            <Stack.Screen name="import" options={{ presentation: 'modal', headerShown: false }} />
            <Stack.Screen
              name="checkpoint/[lid]/[idx]"
              options={{ presentation: 'formSheet', sheetAllowedDetents: [0.7, 1], sheetGrabberVisible: true, headerShown: false }}
            />
            <Stack.Screen
              name="streak"
              options={{ presentation: 'formSheet', sheetAllowedDetents: [0.62, 1], sheetGrabberVisible: true, headerShown: false }}
            />
            <Stack.Screen name="achievements" options={{ title: 'Conquistas', headerLargeTitle: true }} />
            <Stack.Screen name="postcards" options={{ title: 'Cartões-postais', headerLargeTitle: true }} />
            <Stack.Screen name="stats" options={{ title: 'Estatísticas', headerLargeTitle: true }} />
            <Stack.Screen name="settings" options={{ title: 'Ajustes', headerLargeTitle: true }} />
            <Stack.Screen name="photos/[id]" options={{ presentation: 'modal', headerShown: false }} />
            <Stack.Screen name="gear/index" options={{ title: 'Equipamentos', headerLargeTitle: true }} />
            <Stack.Screen name="gear/edit" options={{ presentation: 'modal', title: 'Equipamento' }} />
            <Stack.Screen
              name="gear/pick"
              options={{ presentation: 'formSheet', sheetAllowedDetents: [0.55, 1], sheetGrabberVisible: true, headerShown: false }}
            />
            <Stack.Screen name="challenge" options={{ presentation: 'modal', headerShown: false }} />
          </Stack.Protected>
          <Stack.Protected guard={!onboarded}>
            <Stack.Screen name="onboarding" options={{ headerShown: false, animation: 'fade' }} />
          </Stack.Protected>
        </Stack>
        <ToastHost />
        {intro && <SplashIntro onDone={endIntro} />}
        <StatusBar style="light" />
      </ThemeProvider>
    </GestureHandlerRootView>
  );
}
