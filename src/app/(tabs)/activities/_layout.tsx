import { t } from '@/i18n';
import { Stack } from 'expo-router';

export default function Layout() {
  return (
    <Stack screenOptions={{ headerBackButtonDisplayMode: 'minimal', contentStyle: { backgroundColor: '#050505' } }}>
      <Stack.Screen name="index" options={{ title: t('tabs.activities'), headerShown: false }} />
    </Stack>
  );
}
