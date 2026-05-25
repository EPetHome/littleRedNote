import { useState } from 'react'
import { View, StyleSheet, KeyboardAvoidingView, Platform, ScrollView } from 'react-native'
import { Text, TextInput, Button } from 'react-native-paper'
import { LinearGradient } from 'expo-linear-gradient'
import { useRouter } from 'expo-router'
import { authAPI } from '@/lib/api'
import { useStore } from '@/lib/store'

export default function LoginScreen() {
  const router = useRouter()
  const setAuth = useStore((s) => s.setAuth)

  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [usernameError, setUsernameError] = useState('')
  const [passwordError, setPasswordError] = useState('')
  const [loading, setLoading] = useState(false)

  function validate() {
    let ok = true
    if (!username) {
      setUsernameError('请输入用户名')
      ok = false
    } else if (username.length < 8) {
      setUsernameError('用户名至少 8 个字符')
      ok = false
    } else if (!/[a-zA-Z]/.test(username) || !/[0-9]/.test(username)) {
      setUsernameError('用户名须同时包含字母和数字')
      ok = false
    } else {
      setUsernameError('')
    }

    if (!password) {
      setPasswordError('请输入密码')
      ok = false
    } else if (!/[a-zA-Z]/.test(password) || !/[0-9]/.test(password)) {
      setPasswordError('密码须同时包含字母和数字')
      ok = false
    } else {
      setPasswordError('')
    }
    return ok
  }

  async function handleLogin() {
    if (!validate()) return
    setLoading(true)
    try {
      const res = await authAPI.login(username, password)
      const { access_token, refresh_token, username: name } = res.data.data
      setAuth(access_token, refresh_token, name)
      router.replace('/(tabs)')
    } catch (e: any) {
      const msg = e.response?.data?.message ?? '登录失败，请重试'
      setUsernameError(msg)
    } finally {
      setLoading(false)
    }
  }

  return (
    <KeyboardAvoidingView
      style={styles.container}
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
    >
      {/* Hero */}
      <LinearGradient colors={['#00C896', '#2ED8A8', '#EFF9F4']} style={styles.hero}>
        <Text style={styles.heroWatermark}>AI</Text>
        <Text style={styles.heroStar}>✦</Text>
        <Text style={styles.appName}>小红笔记</Text>
        <Text style={styles.appSubtitle}>AI 驱动的小红书文案助手</Text>
      </LinearGradient>

      {/* 表单卡片 */}
      <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
        <View style={[styles.card, styles.shadow]}>
          <Text style={styles.cardTitle}>欢迎回来</Text>

          <TextInput
            label="用户名"
            value={username}
            onChangeText={(v) => { setUsername(v); setUsernameError('') }}
            mode="outlined"
            style={styles.input}
            autoCapitalize="none"
            error={!!usernameError}
          />
          {!!usernameError && <Text style={styles.errorText}>{usernameError}</Text>}

          <TextInput
            label="密码"
            value={password}
            onChangeText={(v) => { setPassword(v); setPasswordError('') }}
            mode="outlined"
            style={styles.input}
            secureTextEntry={!showPassword}
            right={
              <TextInput.Icon
                icon={showPassword ? 'eye-off' : 'eye'}
                onPress={() => setShowPassword((v) => !v)}
              />
            }
            error={!!passwordError}
          />
          {!!passwordError && <Text style={styles.errorText}>{passwordError}</Text>}

          <Button
            mode="contained"
            onPress={handleLogin}
            loading={loading}
            disabled={loading}
            style={styles.btnPrimary}
            contentStyle={styles.btnContent}
            labelStyle={styles.btnLabel}
          >
            登录
          </Button>

          <Button
            mode="text"
            onPress={() => router.push('/(auth)/register')}
            style={styles.btnLink}
            textColor="#00C896"
          >
            还没有账号？去注册
          </Button>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  )
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#EFF9F4' },

  hero: {
    paddingTop: 80,
    paddingBottom: 44,
    alignItems: 'center',
    position: 'relative',
    overflow: 'hidden',
  },
  heroWatermark: {
    position: 'absolute',
    fontSize: 100,
    fontWeight: '900',
    color: 'rgba(255,255,255,0.15)',
    top: 10,
    right: 20,
  },
  heroStar: {
    fontSize: 20,
    color: 'rgba(255,255,255,0.9)',
    marginBottom: 12,
  },
  appName: {
    fontSize: 34,
    fontWeight: '800',
    color: '#fff',
    letterSpacing: 2,
  },
  appSubtitle: {
    fontSize: 13,
    color: 'rgba(255,255,255,0.85)',
    marginTop: 8,
  },

  scroll: { padding: 20, paddingTop: 24 },
  card: {
    backgroundColor: '#fff',
    borderRadius: 24,
    padding: 24,
  },
  shadow: {
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.08,
    shadowRadius: 16,
    elevation: 4,
  },
  cardTitle: {
    fontSize: 20,
    fontWeight: '700',
    color: '#1A1A1A',
    marginBottom: 20,
  },
  input: { marginBottom: 4, backgroundColor: '#fff' },
  errorText: { color: '#D32F2F', fontSize: 12, marginBottom: 8, marginLeft: 4 },
  btnPrimary: { marginTop: 20, borderRadius: 28 },
  btnContent: { paddingVertical: 6 },
  btnLabel: { fontSize: 16, fontWeight: '600' },
  btnLink: { marginTop: 6 },
})
