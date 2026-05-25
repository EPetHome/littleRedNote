import { View, StyleSheet, TouchableOpacity } from 'react-native'
import { Text } from 'react-native-paper'
import { MaterialCommunityIcons } from '@expo/vector-icons'
import { useRouter } from 'expo-router'

interface SettingItemProps {
  icon: string
  label: string
  sub: string
}

function SettingItem({ icon, label, sub }: SettingItemProps) {
  return (
    <TouchableOpacity style={styles.item} activeOpacity={0.7}>
      <View style={styles.itemLeft}>
        <View style={styles.iconBadge}>
          <MaterialCommunityIcons name={icon as any} size={18} color="#fff" />
        </View>
        <View>
          <Text style={styles.itemLabel}>{label}</Text>
          {!!sub && <Text style={styles.itemSub}>{sub}</Text>}
        </View>
      </View>
      <MaterialCommunityIcons name="chevron-right" size={20} color="#CCC" />
    </TouchableOpacity>
  )
}

export default function SettingsScreen() {
  const router = useRouter()
  return (
    <View style={styles.container}>
      <View style={styles.navBar}>
        <MaterialCommunityIcons
          name="arrow-left"
          size={24}
          color="#333"
          onPress={() => router.back()}
          style={styles.backIcon}
        />
        <Text variant="titleMedium" style={styles.navTitle}>设置</Text>
        <View style={{ width: 40 }} />
      </View>

      <View style={[styles.card, styles.shadow]}>
        <SettingItem icon="message-outline" label="意见反馈" sub="告诉我们你的想法" />
        <View style={styles.divider} />
        <SettingItem icon="shield-outline" label="隐私政策" sub="查看隐私政策" />
        <View style={styles.divider} />
        <SettingItem icon="file-document-outline" label="用户协议" sub="查看用户协议" />
        <View style={styles.divider} />
        <SettingItem icon="information-outline" label="关于我们" sub="了解更多" />
      </View>
    </View>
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
  backIcon: { padding: 4 },
  navTitle: { fontWeight: '600', color: '#333' },
  card: {
    margin: 16,
    backgroundColor: '#fff',
    borderRadius: 16,
    overflow: 'hidden',
  },
  shadow: {
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.06,
    shadowRadius: 8,
    elevation: 2,
  },
  item: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 16,
    paddingHorizontal: 16,
  },
  itemLeft: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  iconBadge: {
    width: 36,
    height: 36,
    borderRadius: 10,
    backgroundColor: '#333',
    alignItems: 'center',
    justifyContent: 'center',
  },
  itemLabel: { fontSize: 15, color: '#333' },
  itemSub: { fontSize: 12, color: '#999', marginTop: 2 },
  divider: {
    height: StyleSheet.hairlineWidth,
    backgroundColor: '#F0F0F0',
    marginLeft: 52,
  },
})
