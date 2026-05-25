import * as Clipboard from 'expo-clipboard'
import { File, Paths } from 'expo-file-system'
import * as MediaLibrary from 'expo-media-library'
import { useEffect, useState } from 'react'
import {
  Dimensions,
  Image,
  Modal,
  ScrollView,
  StyleSheet,
  TouchableOpacity,
  View,
} from 'react-native'
import { ActivityIndicator, Button, Chip, Snackbar, Text, TextInput } from 'react-native-paper'
import { MaterialCommunityIcons } from '@expo/vector-icons'
import { useLocalSearchParams, useRouter } from 'expo-router'
import { historyAPI } from '@/lib/api'

interface DetailData {
  id: string
  product_name: string
  platform: string
  status: string
  title: string
  body: string
  tags: string[]
  formatted_content: string
  image_urls: string[]
  ai_image_urls: { role: string; url: string }[]
  publish_url: string | null
  created_at: string
}

const BASE_URL = process.env.EXPO_PUBLIC_API_URL?.replace('/api/v1', '') ?? 'http://localhost:8000'
const SCREEN_WIDTH = Dimensions.get('window').width

export default function HistoryDetailScreen() {
  const router = useRouter()
  const { id } = useLocalSearchParams<{ id: string }>()

  const [data, setData] = useState<DetailData | null>(null)
  const [loading, setLoading] = useState(true)

  // 图片预览
  const [previewImages, setPreviewImages] = useState<string[]>([])
  const [previewIndex, setPreviewIndex] = useState(0)
  const [previewVisible, setPreviewVisible] = useState(false)

  // 发布链接编辑
  const [publishUrl, setPublishUrl] = useState('')
  const [editingUrl, setEditingUrl] = useState(false)
  const [urlSaving, setUrlSaving] = useState(false)

  // Toast
  const [toast, setToast] = useState('')
  const [toastVisible, setToastVisible] = useState(false)

  function showToast(msg: string) {
    setToast(msg)
    setToastVisible(true)
  }

  useEffect(() => {
    async function load() {
      try {
        const res = await historyAPI.detail(id)
        const d: DetailData = res.data.data
        setData(d)
        setPublishUrl(d.publish_url ?? '')
      } catch {
        showToast('加载失败，请返回重试')
      } finally {
        setLoading(false)
      }
    }
    load()
  }, [id])

  function openPreview(images: string[], index: number) {
    setPreviewImages(images)
    setPreviewIndex(index)
    setPreviewVisible(true)
  }

  async function savePublishUrl() {
    if (!publishUrl.trim()) return
    setUrlSaving(true)
    try {
      await historyAPI.updatePublishUrl(id, publishUrl.trim())
      setData((prev) => prev ? { ...prev, publish_url: publishUrl.trim() } : prev)
      setEditingUrl(false)
      showToast('链接已保存')
    } catch (e: any) {
      showToast(e.response?.data?.message ?? '保存失败')
    } finally {
      setUrlSaving(false)
    }
  }

  async function copyContent() {
    if (!data) return
    await Clipboard.setStringAsync(data.formatted_content)
    showToast('已复制到剪贴板')
  }

  async function savePreviewImage(url = previewImages[previewIndex]) {
    if (!url) return
    try {
      const permission = await MediaLibrary.requestPermissionsAsync()
      if (!permission.granted) {
        showToast('需要相册权限才能保存图片')
        return
      }

      const ext = url.split('?')[0].split('.').pop() || 'jpg'
      const localFile = new File(Paths.cache, `littleRedNote-${Date.now()}.${ext}`)
      const downloaded = await File.downloadFileAsync(url, localFile, { idempotent: true })
      await MediaLibrary.saveToLibraryAsync(downloaded.uri)
      showToast('图片已保存到相册')
    } catch {
      showToast('保存图片失败，请重试')
    }
  }

  if (loading) {
    return (
      <View style={styles.center}>
        <ActivityIndicator size="large" color="#00C896" />
      </View>
    )
  }

  if (!data) {
    return (
      <View style={styles.center}>
        <Text style={{ color: '#999' }}>加载失败</Text>
        <Button onPress={() => router.back()}>返回</Button>
      </View>
    )
  }

  const imageFullUrls = data.image_urls.map((u) => `${BASE_URL}${u}`)
  const aiImages = (data.ai_image_urls ?? []).map((img) => ({ role: img.role, url: `${BASE_URL}${img.url}` }))

  return (
    <View style={styles.container}>
      {/* 导航栏 */}
      <View style={styles.navBar}>
        <MaterialCommunityIcons
          name="arrow-left"
          size={24}
          color="#333"
          onPress={() => router.back()}
          style={styles.backIcon}
        />
        <Text variant="titleMedium" style={styles.navTitle}>详情</Text>
        <View style={{ width: 40 }} />
      </View>

      <ScrollView contentContainerStyle={styles.content}>
        {/* 平台 & 时间 */}
        <View style={styles.metaRow}>
          <Chip compact style={styles.platformChip} textStyle={styles.platformChipText}>小红书</Chip>
          <Chip
            compact
            style={styles.statusChip}
            textStyle={styles.statusText}
          >
            已完成
          </Chip>
          <Text style={styles.date}>{data.created_at.slice(0, 10)}</Text>
        </View>

        {/* 产品名称 */}
        <Text variant="headlineSmall" style={styles.productName}>{data.product_name}</Text>

        {/* 图片展示 */}
        {imageFullUrls.length > 0 && (
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>产品配图</Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false}>
              {imageFullUrls.map((url, i) => (
                <TouchableOpacity key={url} onPress={() => openPreview(imageFullUrls, i)} style={styles.thumbWrapper}>
                  <Image source={{ uri: url }} style={styles.thumb} />
                </TouchableOpacity>
              ))}
            </ScrollView>
          </View>
        )}

        {/* AI 生成图 */}
        {aiImages.length > 0 && (
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>AI 生成图</Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false}>
              {aiImages.map((img, i) => (
                <TouchableOpacity key={img.url} onPress={() => openPreview(aiImages.map((x) => x.url), i)} style={styles.thumbWrapper}>
                  <Image source={{ uri: img.url }} style={styles.thumb} />
                  <Text style={{ fontSize: 11, color: '#666', marginTop: 4 }}>{img.role}</Text>
                </TouchableOpacity>
              ))}
            </ScrollView>
          </View>
        )}

        {/* 标题 */}
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>标题</Text>
          <Text style={styles.titleText}>{data.title}</Text>
        </View>

        {/* 正文 */}
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>正文</Text>
          <Text style={styles.bodyText}>{data.body}</Text>
        </View>

        {/* 标签 */}
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>标签</Text>
          <View style={styles.tagsRow}>
            {data.tags.map((tag) => (
              <Chip key={tag} compact style={styles.tagChip} textStyle={styles.tagChipText}>{tag}</Chip>
            ))}
          </View>
        </View>

        {/* 发布链接 */}
        <View style={styles.section}>
          <View style={styles.urlHeader}>
            <Text style={styles.sectionTitle}>发布链接</Text>
            <Button
              mode="text"
              compact
              textColor="#00C896"
              onPress={() => setEditingUrl((v) => !v)}
            >
              {editingUrl ? '取消' : '编辑'}
            </Button>
          </View>
          {editingUrl ? (
            <View style={styles.urlEditRow}>
              <TextInput
                value={publishUrl}
                onChangeText={setPublishUrl}
                mode="outlined"
                style={{ flex: 1, backgroundColor: '#fff' }}
                placeholder="粘贴发布后的链接"
                dense
              />
              <Button
                mode="contained"
                onPress={savePublishUrl}
                loading={urlSaving}
                disabled={urlSaving}
                style={styles.saveUrlBtn}
              >
                保存
              </Button>
            </View>
          ) : (
            <Text style={data.publish_url ? styles.urlText : styles.urlPlaceholder}>
              {data.publish_url ?? '尚未填写发布链接'}
            </Text>
          )}
        </View>
      </ScrollView>

      {/* 底部复制按钮 */}
      <View style={styles.bottomBar}>
        <Button
          mode="contained"
          onPress={copyContent}
          style={styles.copyBtn}
          contentStyle={styles.btnContent}
          labelStyle={styles.btnLabel}
          icon="content-copy"
        >
          复制全文
        </Button>
      </View>

      {/* 图片全屏预览 */}
      <Modal visible={previewVisible} transparent animationType="fade">
        <View style={styles.previewOverlay}>
          <TouchableOpacity style={styles.previewClose} onPress={() => setPreviewVisible(false)}>
            <MaterialCommunityIcons name="close" size={28} color="#fff" />
          </TouchableOpacity>
          <ScrollView
            horizontal
            pagingEnabled
            contentOffset={{ x: previewIndex * SCREEN_WIDTH, y: 0 }}
            onMomentumScrollEnd={(e) => {
              setPreviewIndex(Math.round(e.nativeEvent.contentOffset.x / SCREEN_WIDTH))
            }}
            showsHorizontalScrollIndicator={false}
          >
            {previewImages.map((url) => (
              <View key={url} style={styles.previewPage}>
                <TouchableOpacity activeOpacity={1} onLongPress={() => savePreviewImage(url)}>
                  <Image
                    source={{ uri: url }}
                    style={styles.previewImage}
                    resizeMode="contain"
                  />
                </TouchableOpacity>
              </View>
            ))}
          </ScrollView>
          <TouchableOpacity style={styles.previewSaveBtn} activeOpacity={0.8} onPress={() => savePreviewImage()}>
            <Text style={styles.previewSaveText}>保存到相册</Text>
          </TouchableOpacity>
        </View>
      </Modal>

      <Snackbar visible={toastVisible} onDismiss={() => setToastVisible(false)} duration={2000}>
        {toast}
      </Snackbar>
    </View>
  )
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#EFF9F4' },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 12 },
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
  navTitle: { fontSize: 16, fontWeight: '700', color: '#1A1A1A' },
  content: { padding: 16, paddingBottom: 100 },
  metaRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 10 },
  platformChip: { backgroundColor: '#FFF0F0' },
  platformChipText: { fontSize: 11, color: '#E53935' },
  statusChip: { backgroundColor: '#E8F5E9' },
  statusText: { fontSize: 11, color: '#00C896' },
  date: { fontSize: 11, color: '#BBB' },
  productName: { fontWeight: '800', color: '#1A1A1A', marginBottom: 16, fontSize: 22 },
  section: { marginBottom: 20 },
  sectionTitle: { fontSize: 12, fontWeight: '700', color: '#AAA', marginBottom: 8, letterSpacing: 0.5 },
  titleText: {
    fontSize: 16,
    fontWeight: '600',
    color: '#1A1A1A',
    lineHeight: 26,
    backgroundColor: '#fff',
    borderRadius: 16,
    padding: 16,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.05,
    shadowRadius: 4,
    elevation: 1,
  },
  bodyText: {
    fontSize: 14,
    color: '#444',
    lineHeight: 26,
    backgroundColor: '#fff',
    borderRadius: 16,
    padding: 16,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.05,
    shadowRadius: 4,
    elevation: 1,
  },
  tagsRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  tagChip: { backgroundColor: '#F0FBF7' },
  tagChipText: { fontSize: 12, color: '#00A878' },
  urlHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  urlEditRow: { flexDirection: 'row', gap: 8, alignItems: 'center' },
  saveUrlBtn: { borderRadius: 8 },
  urlText: { fontSize: 14, color: '#00C896', backgroundColor: '#fff', borderRadius: 16, padding: 16 },
  urlPlaceholder: { fontSize: 14, color: '#CCC', fontStyle: 'italic' },
  thumbWrapper: { marginRight: 10 },
  thumb: { width: 100, height: 100, borderRadius: 14 },
  bottomBar: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    backgroundColor: '#fff',
    padding: 16,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: '#e0e0e0',
  },
  copyBtn: { borderRadius: 28 },
  btnContent: { paddingVertical: 6 },
  btnLabel: { fontSize: 16, fontWeight: '600' },
  previewOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.92)',
    justifyContent: 'center',
  },
  previewClose: {
    position: 'absolute',
    top: 56,
    right: 20,
    zIndex: 10,
    padding: 8,
  },
  previewPage: {
    width: SCREEN_WIDTH,
    alignItems: 'center',
    justifyContent: 'center',
  },
  previewImage: { width: SCREEN_WIDTH, height: 500 },
  previewSaveBtn: {
    position: 'absolute',
    bottom: 44,
    alignSelf: 'center',
    backgroundColor: 'rgba(255,255,255,0.18)',
    borderRadius: 24,
    paddingHorizontal: 22,
    paddingVertical: 10,
  },
  previewSaveText: { color: '#fff', fontSize: 15, fontWeight: '600' },
})
