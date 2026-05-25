import { View, StyleSheet, TouchableOpacity, Alert } from 'react-native'
import { Text, Avatar } from 'react-native-paper'
import { LinearGradient } from 'expo-linear-gradient'
import { MaterialCommunityIcons } from '@expo/vector-icons'
import { useRouter } from 'expo-router'
import { useStore } from '@/lib/store'

interface MenuItemProps {
  icon: string
  iconBg: string
  label: string
  sub: string
  onPress: () => void
}

function MenuItem({ icon, iconBg, label, sub, onPress }: MenuItemProps) {
  return (
    <TouchableOpacity style={styles.menuItem} onPress={onPress} activeOpacity={0.7}>
      <View style={styles.menuLeft}>
        <View style={[styles.iconBadge, { backgroundColor: iconBg }]}>
          <MaterialCommunityIcons name={icon as any} size={18} color="#fff" />
        </View>
        <View>
          <Text style={styles.menuLabel}>{label}</Text>
          {!!sub && <Text style={styles.menuSub}>{sub}</Text>}
        </View>
      </View>
      <MaterialCommunityIcons name="chevron-right" size={20} color="#CCC" />
    </TouchableOpacity>
  )
}

export default function ProfileScreen() {
  const router = useRouter()
  const token = useStore((s) => s.token)
  const username = useStore((s) => s.username)
  const clearAuth = useStore((s) => s.clearAuth)
  const resetSession = useStore((s) => s.resetSession)

  function handleLogout() {
    Alert.alert('退出登录', '确定要退出当前账号吗？', [
      { text: '取消', style: 'cancel' },
      {
        text: '退出',
        style: 'destructive',
        onPress: () => {
          resetSession()
          clearAuth()
          router.replace('/(auth)/login')
        },
      },
    ])
  }

  if (!token) {
    return (
      <View style={styles.container}>
        <LinearGradient colors={['#00C896', '#2ED8A8', '#EFF9F4']} style={styles.header}>
          <Avatar.Text size={72} label="?" style={styles.avatarGuest} color="#fff" />
          <Text style={styles.username}>未登录</Text>
          <TouchableOpacity style={styles.loginBtn} onPress={() => router.replace('/(auth)/login')} activeOpacity={0.8}>
            <Text style={styles.loginBtnText}>立即登录</Text>
          </TouchableOpacity>
        </LinearGradient>
      </View>
    )
  }

  return (
    <View style={styles.container}>
      {/* 顶部用户信息 */}
      <LinearGradient colors={['#00C896', '#2ED8A8', '#EFF9F4']} style={styles.header}>
        <View style={styles.avatarRing}>
          <Avatar.Text
            size={68}
            label={username ? username.slice(0, 2).toUpperCase() : 'ME'}
            style={styles.avatar}
            color="#fff"
          />
        </View>
        <Text style={styles.username}>{username}</Text>
        <Text style={styles.userTag}>小红书文案达人</Text>
      </LinearGradient>

      {/* 内容区浮层 */}
      <View style={styles.bodySheet}>
        {/* 功能列表 */}
        <View style={[styles.card, styles.shadow]}>
          <MenuItem
            icon="history"
            iconBg="#00C896"
            label="历史记录"
            sub="查看所有生成记录"
            onPress={() => router.push('/history')}
          />
          <View style={styles.divider} />
          <MenuItem
            icon="cog-outline"
            iconBg="#555"
            label="设置"
            sub="查看应用设置"
            onPress={() => router.push('/settings')}
          />
        </View>

        {/* 退出登录 */}
        <TouchableOpacity style={[styles.logoutCard, styles.shadow]} onPress={handleLogout} activeOpacity={0.8}>
          <Text style={styles.logoutText}>退出登录</Text>
        </TouchableOpacity>
      </View>
    </View>
  )
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#EFF9F4' },

  header: {
    paddingTop: 72,
    paddingBottom: 56,
    alignItems: 'center',
    gap: 8,
  },
  avatarRing: {
    padding: 3,
    borderRadius: 40,
    borderWidth: 2,
    borderColor: 'rgba(255,255,255,0.5)',
  },
  avatar: { backgroundColor: '#00C896' },
  avatarGuest: { backgroundColor: '#CCC' },
  username: { fontSize: 18, fontWeight: '700', color: '#fff' },
  userTag: { fontSize: 12, color: 'rgba(255,255,255,0.8)', marginTop: -2 },

  bodySheet: {
    marginTop: -28,
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    backgroundColor: '#EFF9F4',
    paddingTop: 20,
  },
  card: {
    marginHorizontal: 16,
    marginBottom: 12,
    backgroundColor: '#fff',
    borderRadius: 20,
    overflow: 'hidden',
  },
  shadow: {
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.07,
    shadowRadius: 10,
    elevation: 3,
  },
  menuItem: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 16,
    paddingHorizontal: 16,
  },
  menuLeft: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  iconBadge: {
    width: 36,
    height: 36,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  menuLabel: { fontSize: 15, color: '#1A1A1A', fontWeight: '500' },
  menuSub: { fontSize: 12, color: '#999', marginTop: 2 },
  divider: {
    height: StyleSheet.hairlineWidth,
    backgroundColor: '#F0F0F0',
    marginLeft: 64,
  },

  loginBtn: {
    marginTop: 8,
    paddingVertical: 10,
    paddingHorizontal: 36,
    backgroundColor: '#00C896',
    borderRadius: 24,
  },
  loginBtnText: { color: '#fff', fontSize: 15, fontWeight: '600' },

  logoutCard: {
    marginHorizontal: 16,
    backgroundColor: '#fff',
    borderRadius: 20,
    paddingVertical: 16,
    alignItems: 'center',
  },
  logoutText: { color: '#E53935', fontSize: 15, fontWeight: '600' },
})
