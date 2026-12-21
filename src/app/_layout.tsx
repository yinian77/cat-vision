import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';

export default function RootLayout() {
  return (
    <>
      <StatusBar style="dark" />
      <Stack
        screenOptions={{
          headerBackTitle: '返回',
          contentStyle: { backgroundColor: '#f5f6f8' },
        }}
      >
        <Stack.Screen name="index" options={{ title: '我的猫咪' }} />
        <Stack.Screen name="cat/new" options={{ title: '创建猫咪' }} />
        <Stack.Screen name="cat/[id]" options={{ title: '录入猫脸' }} />
        <Stack.Screen name="settings" options={{ title: '设置' }} />
      </Stack>
    </>
  );
}
