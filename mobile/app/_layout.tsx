import { useEffect, useState } from 'react'
import { View, StyleSheet } from 'react-native'
import { Stack, useRouter, useSegments } from 'expo-router'
import { StatusBar } from 'expo-status-bar'
import { PaperProvider, MD3LightTheme } from 'react-native-paper'
import { GestureHandlerRootView } from 'react-native-gesture-handler'
import { useStore } from '@/lib/store'

const theme = {
  ...MD3LightTheme,
  colors: {
    ...MD3LightTheme.colors,
    primary: '#00C896',
    secondary: '#00A878',
    background: '#F5F5F5',
    surface: '#FFFFFF',
    onPrimary: '#FFFFFF',
  },
}

function AuthGuard() {
  const token = useStore((s) => s.token)
  const router = useRouter()
  const segments = useSegments()

  useEffect(() => {
    const inAuth = segments[0] === '(auth)'
    if (!token && !inAuth) {
      router.replace('/(auth)/login')
    } else if (token && inAuth) {
      router.replace('/(tabs)')
    }
  }, [token, segments])

  return null
}

export default function RootLayout() {
  const [hydrated, setHydrated] = useState(useStore.persist.hasHydrated())
  const token = useStore((s) => s.token)
  const segments = useSegments()

  useEffect(() => {
    const unsub = useStore.persist.onFinishHydration(() => setHydrated(true))
    if (useStore.persist.hasHydrated()) setHydrated(true)
    return unsub
  }, [])

  const inAuth = segments[0] === '(auth)'
  // 覆盖层条件：未 hydrate，或已 hydrate 但未登录且还没到登录页（跳转中）
  const showOverlay = !hydrated || (!token && !inAuth)

  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <PaperProvider theme={theme}>
        {hydrated && <AuthGuard />}
        <Stack screenOptions={{ headerShown: false }}>
          <Stack.Screen name="(auth)" />
          <Stack.Screen name="(tabs)" />
          <Stack.Screen name="generate/copywriting" options={{ animation: 'slide_from_bottom' }} />
          <Stack.Screen name="history/index" />
          <Stack.Screen name="history/[id]" />
          <Stack.Screen name="settings/index" />
        </Stack>
        {showOverlay && <View style={StyleSheet.absoluteFill} />}
        <StatusBar style="auto" />
      </PaperProvider>
    </GestureHandlerRootView>
  )
}
