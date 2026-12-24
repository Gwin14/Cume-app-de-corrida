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
import { useCallback, useEffect, useRef, useState } from 'react';
import { Appearance, AppState } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';

import { SplashIntro } from '@/components/app/SplashIntro';
import { ToastHost } from '@/components/app/ToastHost';
import { ensureQuests, reconcileStreak } from '@/domain/engine';
import { dayKey } from '@/domain/format';
import { applyLanguage } from '@/i18n/content';
import { resolveLang, t } from '@/i18n';
import { rescheduleReminders } from '@/services/notifications';
import { expeditionsSupported } from '@/services/cloudGroups';
import { syncAllExpeditions } from '@/services/expeditions';
import { configurePro } from '@/services/pro';
import { autoSync } from '@/services/sync';
import { syncWidgets } from '@/services/widgets';
import { useActivities } from '@/store/activities';
import { useExpeditions } from '@/store/expeditions';
import { useGame } from '@/store/game';
import { useJourney } from '@/store/journey';
import { usePro } from '@/store/pro';
import { useProfile } from '@/store/profile';
import { toast } from '@/store/ui';
import { dark } from '@/theme';

SplashScreen.preventAutoHideAsync().catch(() => {});
// On the first open of the day SplashIntro takes over with an identical frame, so the native splash just cuts away.
SplashScreen.setOptions({ fade: false, duration: 0 });

export const unstable_settings = { anchor: '(tabs)' };

function useHydrated() {
  const a = useProfile((s) => s.hydrated);
  const b = useActivities((s) => s.hydrated);
  const c = useJourney((s) => s.hydrated);
  const d = useGame((s) => s.hydrated);
  const e = useExpeditions((s) => s.hydrated);
  const f = usePro((s) => s.hydrated);
  return a && b && c && d && e && f;
}

async function onAppOpen() {
  const res = reconcileStreak();
  ensureQuests();
  if (res.saved) {
    toast({ icon: 'oxygen', title: t('root.oxygenUsed'), message: t('root.oxygenUsedMsg', { count: res.saved }) });
  } else if (res.lost) {
    toast({ icon: 'flame', tone: 'neutral', title: t('root.streakLost'), message: t('root.streakLostMsg') });
  }
  const sync = await autoSync();
  if (sync?.imported) {
    toast({
      icon: 'health',
      title: t('root.imported', { count: sync.imported }),
      message: t('root.importedMsg'),
      href: `/run/summary/${sync.ids[sync.ids.length - 1]}?batch=1`,
    });
  }
  syncWidgets();
  rescheduleReminders();
  // group expeditions: publish my number and pull the others' (iOS + iCloud only; throttled)
  if (expeditionsSupported()) syncAllExpeditions().catch(() => {});
}

// After a new activity, push my contribution to open expeditions (debounced: imports land in bursts).
let expTimer: ReturnType<typeof setTimeout> | null = null;
function onActivitiesChanged() {
  if (!expeditionsSupported()) return;
  if (expTimer) clearTimeout(expTimer);
  expTimer = setTimeout(() => syncAllExpeditions(true).catch(() => {}), 4000);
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
  // language: set before anything below renders; the tree remounts when it changes
  const lang = resolveLang(useProfile((s) => s.language));
  applyLanguage(lang);
  // the animated opening plays on the first open of each day. The install day is
  // left out (onboarding is the welcome), so it starts from the next day on.
  const [intro, setIntro] = useState(false);
  const endIntro = useCallback(() => setIntro(false), []);
  const maybeIntro = useCallback(() => {
    const p = useProfile.getState();
    const today = dayKey();
    if (p.introDay === today) return false;
    p.set({ introDay: today });
    if (!p.onboarded) return false;
    setIntro(true);
    return true;
  }, []);

  // decided once, on cold start, as soon as the profile is read
  const decided = useRef(false);
  useEffect(() => {
    if (!hydrated || decided.current) return;
    decided.current = true;
    // SplashIntro hides the native splash itself once it is on screen (no frame of the app in between);
    // with no intro to take over, fade the native splash instead of cutting
    if (maybeIntro()) return;
    SplashScreen.setOptions({ fade: true, duration: 300 });
    SplashScreen.hideAsync().catch(() => {});
  }, [hydrated, maybeIntro]);

  useEffect(() => {
    if (!hydrated || !onboarded) return;
    onAppOpen();
    const sub = AppState.addEventListener('change', (s) => {
      if (s !== 'active') return;
      // the app may sit in memory for days: back to the foreground on a new day counts as the first open
      maybeIntro();
      onAppOpen();
    });
    // keep widgets fresh whenever progress changes
    const unsubs = [
      useJourney.subscribe(syncWidgets),
      useActivities.subscribe(syncWidgets),
      useGame.subscribe(syncWidgets),
      useActivities.subscribe((s, prev) => s.items !== prev.items && onActivitiesChanged()),
    ];
    return () => {
      sub.remove();
      unsubs.forEach((u) => u());
    };
  }, [hydrated, onboarded, maybeIntro]);

  // purchases need the saved entitlement and the activities (a new subscriber catches up on the season)
  useEffect(() => {
    if (hydrated) configurePro();
  }, [hydrated]);

  // texts outside the React tree follow the language too
  useEffect(() => {
    if (!hydrated || !onboarded) return;
    syncWidgets();
    rescheduleReminders();
  }, [hydrated, onboarded, lang]);

  if (!hydrated) return null;

  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <ThemeProvider value={theme} key={lang}>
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
            <Stack.Screen name="achievements" options={{ title: t('titles.achievements'), headerLargeTitle: true }} />
            <Stack.Screen name="postcards" options={{ title: t('titles.postcards'), headerLargeTitle: true }} />
            <Stack.Screen name="stats" options={{ title: t('titles.stats'), headerLargeTitle: true }} />
            <Stack.Screen name="settings" options={{ title: t('titles.settings'), headerLargeTitle: true }} />
            <Stack.Screen name="photos/[id]" options={{ presentation: 'modal', headerShown: false }} />
            <Stack.Screen name="gear/index" options={{ title: t('titles.gear'), headerLargeTitle: true }} />
            <Stack.Screen name="gear/edit" options={{ presentation: 'modal', title: t('titles.gearItem') }} />
            <Stack.Screen
              name="gear/pick"
              options={{ presentation: 'formSheet', sheetAllowedDetents: [0.55, 1], sheetGrabberVisible: true, headerShown: false }}
            />
            <Stack.Screen name="challenge" options={{ presentation: 'modal', headerShown: false }} />
            <Stack.Screen name="seasons/index" options={{ title: t('titles.seasons'), headerLargeTitle: true }} />
            <Stack.Screen name="seasons/[id]" options={{ headerTransparent: true, title: '' }} />
            <Stack.Screen name="expeditions/index" options={{ title: t('titles.expeditions'), headerLargeTitle: true }} />
            <Stack.Screen name="expeditions/new" options={{ presentation: 'modal', headerShown: false }} />
            <Stack.Screen name="expeditions/[code]" options={{ title: '' }} />
            <Stack.Screen name="paywall" options={{ presentation: 'fullScreenModal', headerShown: false }} />
            <Stack.Screen name="language" options={{ title: t('titles.language') }} />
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
