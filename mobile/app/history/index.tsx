import { useCallback, useState } from 'react'
import { FlatList, StyleSheet, TouchableOpacity, View } from 'react-native'
import { ActivityIndicator, Text } from 'react-native-paper'
import { MaterialCommunityIcons } from '@expo/vector-icons'
import { useRouter, useFocusEffect } from 'expo-router'
import { historyAPI } from '@/lib/api'

interface HistoryItem {
  id: string
  product_name: string
  platform: string
  title: string
  status: string
  created_at: string
}

const STATUS_COLOR: Record<string, string> = {
  completed: '#00C896',
  in_progress: '#FF9800',
  abandoned: '#9E9E9E',
}

const STATUS_LABEL: Record<string, string> = {
  completed: '已完成',
  in_progress: '进行中',
  abandoned: '已放弃',
}

function formatDate(iso: string) {
  const d = new Date(iso)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

export default function HistoryScreen() {
  const router = useRouter()
  const [items, setItems] = useState<HistoryItem[]>([])
  const [page, setPage] = useState(1)
  const [hasMore, setHasMore] = useState(true)
  const [loading, setLoading] = useState(false)
  const [refreshing, setRefreshing] = useState(false)

  async function loadPage(p: number, reset = false) {
    if (loading) return
    setLoading(true)
    try {
      const res = await historyAPI.list(p)
      const data = res.data.data
      setItems((prev) => (reset ? data.items : [...prev, ...data.items]))
      setHasMore(data.has_more)
      setPage(p)
    } catch {
      setHasMore(false)
    } finally {
      setLoading(false)
      setRefreshing(false)
    }
  }

  useFocusEffect(
    useCallback(() => {
      loadPage(1, true)
    }, [])
  )

  function handleLoadMore() {
    if (hasMore && !loading) loadPage(page + 1)
  }

  function handleRefresh() {
    setRefreshing(true)
    loadPage(1, true)
  }

  function renderItem({ item }: { item: HistoryItem }) {
    const statusColor = STATUS_COLOR[item.status] ?? '#9E9E9E'
    return (
      <TouchableOpacity
        style={styles.card}
        onPress={() => router.push(`/history/${item.id}`)}
        activeOpacity={0.8}
      >
        {/* 左侧状态条 */}
        <View style={[styles.statusBar, { backgroundColor: statusColor }]} />

        <View style={styles.cardBody}>
          <View style={styles.cardTop}>
            <Text style={styles.productName} numberOfLines={1}>{item.product_name}</Text>
            <Text style={styles.date}>{formatDate(item.created_at)}</Text>
          </View>
          <Text style={styles.title} numberOfLines={2}>{item.title}</Text>
          <View style={styles.cardBottom}>
            <View style={styles.platformTag}>
              <Text style={styles.platformTagText}>小红书</Text>
            </View>
            <View style={[styles.statusTag, { backgroundColor: statusColor + '18' }]}>
              <View style={[styles.statusDot, { backgroundColor: statusColor }]} />
              <Text style={[styles.statusTagText, { color: statusColor }]}>
                {STATUS_LABEL[item.status] ?? item.status}
              </Text>
            </View>
          </View>
        </View>
      </TouchableOpacity>
    )
  }

  function renderFooter() {
    if (!loading) return null
    return (
      <View style={styles.footer}>
        <ActivityIndicator size="small" color="#00C896" />
      </View>
    )
  }

  function renderEmpty() {
    if (loading) return null
    return (
      <View style={styles.empty}>
        <View style={styles.emptyIcon}>
          <MaterialCommunityIcons name="history" size={36} color="#fff" />
        </View>
        <Text style={styles.emptyTitle}>暂无历史记录</Text>
        <Text style={styles.emptyText}>生成的文案将在这里显示</Text>
      </View>
    )
  }

  return (
    <View style={styles.container}>
      <View style={styles.navBar}>
        <TouchableOpacity onPress={() => router.back()} style={styles.backBtn} activeOpacity={0.7}>
          <MaterialCommunityIcons name="arrow-left" size={24} color="#333" />
        </TouchableOpacity>
        <Text style={styles.navTitle}>历史记录</Text>
        <View style={{ width: 40 }} />
      </View>

      <FlatList
        data={items}
        keyExtractor={(item) => item.id}
        renderItem={renderItem}
        contentContainerStyle={styles.list}
        onEndReached={handleLoadMore}
        onEndReachedThreshold={0.3}
        ListFooterComponent={renderFooter}
        ListEmptyComponent={renderEmpty}
        onRefresh={handleRefresh}
        refreshing={refreshing}
        showsVerticalScrollIndicator={false}
      />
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
  backBtn: { padding: 4 },
  navTitle: { fontSize: 16, fontWeight: '700', color: '#1A1A1A' },

  list: { padding: 16, paddingBottom: 40 },
  card: {
    backgroundColor: '#fff',
    borderRadius: 20,
    marginBottom: 12,
    flexDirection: 'row',
    overflow: 'hidden',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.07,
    shadowRadius: 10,
    elevation: 3,
  },
  statusBar: { width: 4 },
  cardBody: { flex: 1, padding: 16 },
  cardTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 },
  productName: { fontSize: 16, fontWeight: '700', color: '#1A1A1A', flex: 1, marginRight: 8 },
  date: { fontSize: 11, color: '#BBB' },
  title: { fontSize: 13, color: '#666', lineHeight: 20, marginBottom: 12 },
  cardBottom: { flexDirection: 'row', gap: 8 },
  platformTag: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    backgroundColor: '#FFF0F0',
    borderRadius: 6,
  },
  platformTagText: { fontSize: 11, color: '#E53935', fontWeight: '500' },
  statusTag: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
  },
  statusDot: { width: 5, height: 5, borderRadius: 3 },
  statusTagText: { fontSize: 11, fontWeight: '500' },

  footer: { padding: 16, alignItems: 'center' },
  empty: { alignItems: 'center', paddingTop: 80, gap: 12 },
  emptyIcon: {
    width: 72,
    height: 72,
    borderRadius: 20,
    backgroundColor: '#DDD',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 4,
  },
  emptyTitle: { fontSize: 16, fontWeight: '600', color: '#999' },
  emptyText: { fontSize: 13, color: '#CCC' },
})
