import { Stack } from 'expo-router';

export default function RunLayout() {
  return (
    <Stack screenOptions={{ headerShown: false }}>
      <Stack.Screen name="setup" />
      <Stack.Screen name="live" options={{ gestureEnabled: false, animation: 'fade' }} />
      <Stack.Screen name="summary/[id]" options={{ gestureEnabled: false, animation: 'fade' }} />
    </Stack>
  );
}
