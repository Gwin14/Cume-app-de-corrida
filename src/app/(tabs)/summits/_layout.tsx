import { Stack } from 'expo-router';

export default function Layout() {
  return (
    <Stack screenOptions={{ headerBackButtonDisplayMode: 'minimal' }}>
      <Stack.Screen name="index" options={{ title: 'Cumes', headerLargeTitle: true, headerTransparent: process.env.EXPO_OS === 'ios', headerShadowVisible: false }} />
    </Stack>
  );
}
