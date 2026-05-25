import { useState } from 'react'
import { View, StyleSheet, KeyboardAvoidingView, Platform, ScrollView, TouchableOpacity } from 'react-native'
import { Text, TextInput, Button } from 'react-native-paper'
import { MaterialCommunityIcons } from '@expo/vector-icons'
import { useRouter } from 'expo-router'
import { authAPI } from '@/lib/api'

export default function RegisterScreen() {
  const router = useRouter()

  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [showConfirm, setShowConfirm] = useState(false)
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [loading, setLoading] = useState(false)

  function validate() {
    const e: Record<string, string> = {}
    if (!username) {
      e.username = '请输入用户名'
    } else if (username.length < 8) {
      e.username = '用户名至少 8 个字符'
    } else if (!/[a-zA-Z]/.test(username) || !/[0-9]/.test(username)) {
      e.username = '用户名须同时包含字母和数字'
    }
    if (!password) {
      e.password = '请输入密码'
    } else if (password.length > 10) {
      e.password = '密码不超过 10 个字符'
    } else if (!/[a-zA-Z]/.test(password) || !/[0-9]/.test(password)) {
      e.password = '密码须同时包含字母和数字'
    }
    if (!confirmPassword) {
      e.confirm = '请确认密码'
    } else if (confirmPassword !== password) {
      e.confirm = '两次密码不一致'
    }
    setErrors(e)
    return Object.keys(e).length === 0
  }

  async function handleRegister() {
    if (!validate()) return
    setLoading(true)
    try {
      await authAPI.register(username, password)
      router.back()
    } catch (err: any) {
      const msg = err.response?.data?.message ?? '注册失败，请重试'
      setErrors({ username: msg })
    } finally {
      setLoading(false)
    }
  }

  return (
    <KeyboardAvoidingView
      style={styles.container}
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
    >
      {/* 导航栏 */}
      <View style={styles.navBar}>
        <TouchableOpacity onPress={() => router.back()} style={styles.backBtn} activeOpacity={0.7}>
          <MaterialCommunityIcons name="arrow-left" size={24} color="#333" />
        </TouchableOpacity>
        <Text style={styles.navTitle}>创建账号</Text>
        <View style={{ width: 40 }} />
      </View>

      <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
        <View style={[styles.card, styles.shadow]}>
          <Text style={styles.cardTitle}>填写信息</Text>
          <Text style={styles.cardSub}>用户名至少 8 位，需包含字母和数字</Text>

          <TextInput
            label="用户名"
            value={username}
            onChangeText={(v) => { setUsername(v); setErrors((e) => ({ ...e, username: '' })) }}
            mode="outlined"
            style={styles.input}
            autoCapitalize="none"
            error={!!errors.username}
          />
          {!!errors.username && <Text style={styles.errorText}>{errors.username}</Text>}

          <TextInput
            label="密码"
            value={password}
            onChangeText={(v) => { setPassword(v); setErrors((e) => ({ ...e, password: '' })) }}
            mode="outlined"
            style={styles.input}
            secureTextEntry={!showPassword}
            right={
              <TextInput.Icon
                icon={showPassword ? 'eye-off' : 'eye'}
                onPress={() => setShowPassword((v) => !v)}
              />
            }
            error={!!errors.password}
          />
          {!!errors.password && <Text style={styles.errorText}>{errors.password}</Text>}

          <TextInput
            label="确认密码"
            value={confirmPassword}
            onChangeText={(v) => { setConfirmPassword(v); setErrors((e) => ({ ...e, confirm: '' })) }}
            mode="outlined"
            style={styles.input}
            secureTextEntry={!showConfirm}
            right={
              <TextInput.Icon
                icon={showConfirm ? 'eye-off' : 'eye'}
                onPress={() => setShowConfirm((v) => !v)}
              />
            }
            error={!!errors.confirm}
          />
          {!!errors.confirm && <Text style={styles.errorText}>{errors.confirm}</Text>}

          <Button
            mode="contained"
            onPress={handleRegister}
            loading={loading}
            disabled={loading}
            style={styles.btnPrimary}
            contentStyle={styles.btnContent}
            labelStyle={styles.btnLabel}
          >
            注册
          </Button>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  )
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#EFF9F4' },
  navBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingTop: 56,
    paddingHorizontal: 16,
    paddingBottom: 12,
    backgroundColor: '#fff',
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: '#e0e0e0',
  },
  backBtn: { padding: 4 },
  navTitle: { fontSize: 16, fontWeight: '700', color: '#1A1A1A' },

  scroll: { padding: 20, paddingTop: 28 },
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
  cardTitle: { fontSize: 20, fontWeight: '700', color: '#1A1A1A', marginBottom: 4 },
  cardSub: { fontSize: 12, color: '#999', marginBottom: 20 },
  input: { marginBottom: 4, backgroundColor: '#fff' },
  errorText: { color: '#D32F2F', fontSize: 12, marginBottom: 10, marginLeft: 4 },
  btnPrimary: { marginTop: 24, borderRadius: 28 },
  btnContent: { paddingVertical: 6 },
  btnLabel: { fontSize: 16, fontWeight: '600' },
})
