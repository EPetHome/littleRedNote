import { ScrollView, View, StyleSheet, TouchableOpacity } from 'react-native'
import { Text, Snackbar } from 'react-native-paper'
import { LinearGradient } from 'expo-linear-gradient'
import { MaterialCommunityIcons } from '@expo/vector-icons'
import { useRouter } from 'expo-router'
import { useState } from 'react'
import { useStore } from '@/lib/store'


export default function HomeScreen() {
  const router = useRouter()
  const token = useStore((s) => s.token)
  const [snackVisible, setSnackVisible] = useState(false)

  function requireAuth(action: () => void) {
    if (!token) {
      router.push('/(auth)/login')
    } else {
      action()
    }
  }

  return (
    <View style={styles.container}>
      <ScrollView showsVerticalScrollIndicator={false}>
        {/* Hero Banner */}
        <LinearGradient
          colors={['#00C896', '#2ED8A8', '#EFF9F4']}
          style={styles.hero}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
        >
          <Text style={styles.heroWatermark}>GENERATE</Text>
          <View style={styles.heroContent}>
            <View style={styles.heroLeft}>
              <Text style={styles.heroStar}>✦</Text>
              <Text style={styles.heroBig}>一键生成{'\n'}小红书文案</Text>
              <Text style={styles.heroSub}>/ 不会写作，也能轻松爆单 /</Text>
            </View>
            <View style={styles.heroRight}>
              <View style={styles.heroCard}>
                <MaterialCommunityIcons name="note-text-outline" size={44} color="#fff" />
                <Text style={styles.heroCardLabel}>AI 文案</Text>
              </View>
              <Text style={styles.starFloat}>✦</Text>
            </View>
          </View>
        </LinearGradient>

        <View style={styles.body}>
          {/* 主功能卡片 */}
          <View style={styles.mainCardRow}>
            <TouchableOpacity
              style={[styles.mainCard, styles.shadow]}
              onPress={() => requireAuth(() => router.push('/generate/copywriting'))}
              activeOpacity={0.85}
            >
              <View style={[styles.mainCardIcon, { backgroundColor: '#E6FFF4' }]}>
                <MaterialCommunityIcons name="pencil-outline" size={26} color="#00C896" />
              </View>
              <Text style={styles.mainCardTitle}>文案生成</Text>
              <Text style={styles.mainCardSub}>Claude AI 驱动</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={[styles.mainCard, styles.shadow]}
              onPress={() => setSnackVisible(true)}
              activeOpacity={0.85}
            >
              <View style={[styles.mainCardIcon, { backgroundColor: '#FFF6E0' }]}>
                <MaterialCommunityIcons name="image-plus-outline" size={26} color="#F5A623" />
              </View>
              <Text style={styles.mainCardTitle}>AI 生图</Text>
              <Text style={styles.mainCardSub}>图文一键生成</Text>
            </TouchableOpacity>
          </View>

          {/* 快捷功能网格 */}
          <View style={[styles.quickGrid, styles.shadow]}>
            {[
              { icon: 'tag-heart-outline', label: '标签优化' },
              { icon: 'chart-line', label: '数据分析' },
              { icon: 'clock-outline', label: '定时发布' },
              { icon: 'star-shooting-outline', label: '爆款模板' },
              { icon: 'shopping-outline', label: '带货工具' },
            ].map((item) => (
              <TouchableOpacity
                key={item.label}
                style={styles.quickItem}
                onPress={() => setSnackVisible(true)}
                activeOpacity={0.7}
              >
                <MaterialCommunityIcons name={item.icon as any} size={26} color="#555" />
                <Text style={styles.quickLabel}>{item.label}</Text>
              </TouchableOpacity>
            ))}
          </View>

          {/* 精选案例 */}
          <Text style={styles.sectionTitle}>精选案例</Text>
          {[1, 2].map((n) => (
            <TouchableOpacity
              key={n}
              style={[styles.exampleCard, styles.shadow]}
              onPress={() => setSnackVisible(true)}
              activeOpacity={0.85}
            >
              <View style={styles.examplePlaceholder}>
                <MaterialCommunityIcons name="image-multiple-outline" size={36} color="#CCC" />
                <Text style={styles.exampleText}>案例内容即将上线</Text>
              </View>
            </TouchableOpacity>
          ))}
        </View>
      </ScrollView>

      <Snackbar visible={snackVisible} onDismiss={() => setSnackVisible(false)} duration={2000}>
        功能开发中，敬请期待
      </Snackbar>
    </View>
  )
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#EFF9F4' },

  // Hero
  hero: {
    paddingTop: 60,
    paddingBottom: 56,
    paddingHorizontal: 20,
    overflow: 'hidden',
    position: 'relative',
  },
  heroWatermark: {
    position: 'absolute',
    top: 14,
    left: 16,
    fontSize: 48,
    fontWeight: '900',
    color: 'rgba(255,255,255,0.15)',
    letterSpacing: 4,
  },
  heroContent: { flexDirection: 'row', alignItems: 'center' },
  heroLeft: { flex: 1 },
  heroStar: { fontSize: 18, color: 'rgba(255,255,255,0.9)', marginBottom: 6 },
  heroBig: { fontSize: 26, fontWeight: '800', color: '#fff', lineHeight: 36 },
  heroSub: { fontSize: 12, color: 'rgba(255,255,255,0.8)', marginTop: 10 },
  heroRight: { width: 110, alignItems: 'center', position: 'relative' },
  heroCard: {
    width: 96,
    height: 96,
    borderRadius: 20,
    backgroundColor: 'rgba(255,255,255,0.2)',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  heroCardLabel: { fontSize: 11, color: '#fff', fontWeight: '600' },
  starFloat: {
    position: 'absolute',
    top: -8,
    right: 4,
    fontSize: 14,
    color: 'rgba(255,255,255,0.8)',
  },

  // Body
  body: {
    marginTop: -28,
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    backgroundColor: '#EFF9F4',
    padding: 16,
    paddingTop: 20,
    paddingBottom: 48,
  },

  // Main cards
  mainCardRow: { flexDirection: 'row', gap: 12, marginBottom: 12 },
  mainCard: {
    flex: 1,
    backgroundColor: '#fff',
    borderRadius: 20,
    padding: 18,
    gap: 4,
  },
  mainCardIcon: {
    width: 50,
    height: 50,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 6,
  },
  mainCardTitle: { fontSize: 15, fontWeight: '700', color: '#1A1A1A' },
  mainCardSub: { fontSize: 11, color: '#999' },

  // Quick grid
  quickGrid: {
    flexDirection: 'row',
    backgroundColor: '#fff',
    borderRadius: 20,
    paddingVertical: 18,
    paddingHorizontal: 4,
    marginBottom: 24,
    justifyContent: 'space-around',
  },
  quickItem: { alignItems: 'center', gap: 6, minWidth: 52 },
  quickLabel: { fontSize: 11, color: '#555' },

  // Section
  sectionTitle: { fontSize: 17, fontWeight: '700', color: '#1A1A1A', marginBottom: 12 },

  // Example cards
  exampleCard: {
    backgroundColor: '#fff',
    borderRadius: 20,
    marginBottom: 12,
    overflow: 'hidden',
  },
  examplePlaceholder: {
    alignItems: 'center',
    paddingVertical: 40,
    gap: 10,
  },
  exampleText: { color: '#CCC', fontSize: 13 },

  shadow: {
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.07,
    shadowRadius: 10,
    elevation: 3,
  },
})
