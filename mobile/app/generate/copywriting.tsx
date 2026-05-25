import { useEffect, useRef, useState } from 'react'
import {
  ActivityIndicator,
  Alert,
  Image,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  TouchableOpacity,
  View,
} from 'react-native'
import { Button, Chip, Snackbar, Text, TextInput } from 'react-native-paper'
import { MaterialCommunityIcons } from '@expo/vector-icons'
import * as ImagePicker from 'expo-image-picker'
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator'
import { useRouter } from 'expo-router'
import { generateAPI, openSSE } from '@/lib/api'
import { useStore } from '@/lib/store'

const BASE_URL = process.env.EXPO_PUBLIC_API_URL?.replace('/api/v1', '') ?? 'http://localhost:8000'

const inputTheme = { roundness: 12 }

type Stage =
  | 'input'
  | 'auto_loading'
  | 'auto_result'
  | 'manual_titles'
  | 'manual_body'
  | 'manual_tags'
  | 'overview'

interface OverviewData {
  title: string
  body: string
  tagsDisplay: string
  proposalIndex: number
  sourceMode: 'auto' | 'manual'
}

type ActiveTab = 'copywriting' | 'image'
type ImageGenStatus = 'not_started' | 'not_configured' | 'pending' | 'generating' | 'done' | 'failed' | 'content_blocked'

interface Proposal {
  index: number
  title: string
  body: string
  tags: string[]
  formatted_content: string
}

function runSSEAsync(path: string, body: object): Promise<string[]> {
  return new Promise((resolve, reject) => {
    const tempCandidates: string[] = []
    openSSE(path, body, {
      onCandidateDone: (index, content) => { tempCandidates[index] = content },
      onAllDone: () => resolve(tempCandidates.filter(Boolean)),
      onError: (msg) => reject(new Error(msg)),
    })
  })
}

export default function CopywritingScreen() {
  const router = useRouter()
  const { sessionId, setSession, setImageUris: storeSetImageUris, resetSession } = useStore()

  // ── Chip 选项定义 ────────────────────────────────────────────────────────
  const CATEGORY_OPTIONS = ['美妆', '护肤', '食品', '数码', '服饰', '家居', '母婴', '运动']
  const AUDIENCE_OPTIONS = ['学生党', '上班族', '宝妈', '健身人群', '美妆爱好者', '男生']
  const STYLE_OPTIONS = ['种草测评', '日常分享', '干货教程', '好物推荐', '对比横评', '开箱体验']
  const TONE_OPTIONS = ['轻松俏皮', '专业理性', '温暖治愈', '活力元气', '高级质感']

  // ── 输入表单 ──────────────────────────────────────────────────────────────
  const [productName, setProductName] = useState('')
  const [description, setDescription] = useState('')
  const [category, setCategory] = useState('')
  const [targetAudience, setTargetAudience] = useState<string[]>([])
  const [contentStyle, setContentStyle] = useState('')
  const [tone, setTone] = useState('')
  const [imageUris, setLocalImageUris] = useState<string[]>([])
  const [formErrors, setFormErrors] = useState<Record<string, string>>({})
  const [sessionLoading, setSessionLoading] = useState(false)

  // ── 页面阶段 & Tab ────────────────────────────────────────────────────────
  const [stage, setStage] = useState<Stage>('input')
  const [activeTab, setActiveTab] = useState<ActiveTab>('copywriting')

  // ── 手动模式 SSE 状态 ─────────────────────────────────────────────────────
  const [titleCandidates, setTitleCandidates] = useState<string[]>([])
  const [bodyCandidates, setBodyCandidates] = useState<string[]>([])
  const [tagCandidates, setTagCandidates] = useState<string[]>([])
  const [isStreaming, setIsStreaming] = useState(false)
  const [selectedTitle, setSelectedTitle] = useState<string | null>(null)
  const [selectedBody, setSelectedBody] = useState<string | null>(null)
  const [selectedTags, setSelectedTags] = useState<string | null>(null)
  const [chosenTitle, setChosenTitle] = useState('')
  const [chosenBody, setChosenBody] = useState('')

  // ── Auto 模式状态 ─────────────────────────────────────────────────────────
  const [proposals, setProposals] = useState<Proposal[]>([])
  const [selectedProposalIndex, setSelectedProposalIndex] = useState<number | null>(null)
  const [confirmLoading, setConfirmLoading] = useState(false)

  // ── 总览 & 折叠 ───────────────────────────────────────────────────────────
  const [overviewData, setOverviewData] = useState<OverviewData | null>(null)
  const [expandedCards, setExpandedCards] = useState<Set<number>>(new Set())

  // ── AI 图片生成状态 ───────────────────────────────────────────────────────
  const [imageGenStatus, setImageGenStatus] = useState<ImageGenStatus>('not_started')
  const [aiImages, setAiImages] = useState<{ role: string; url: string }[]>([])
  const pollingRef = useRef<ReturnType<typeof setInterval> | null>(null)

  // ── 划词改写状态 ─────────────────────────────────────────────────────────
  const [rewriteSelection, setRewriteSelection] = useState<{
    field: 'title' | 'body'
    text: string
    start: number
    end: number
  } | null>(null)
  const [rewriteInstruction, setRewriteInstruction] = useState('')
  const [rewriteLoading, setRewriteLoading] = useState(false)
  const [rewritePanelVisible, setRewritePanelVisible] = useState(false)

  // ── Toast ─────────────────────────────────────────────────────────────────
  const [toast, setToast] = useState('')
  const [toastVisible, setToastVisible] = useState(false)
  const sseRef = useRef<any>(null)

  function showToast(msg: string) {
    setToast(msg)
    setToastVisible(true)
  }

  useEffect(() => {
    return () => {
      sseRef.current?.close()
      stopImagePolling()
    }
  }, [])

  // ── 图片生成轮询 ──────────────────────────────────────────────────────────
  function startImagePolling(sid: string) {
    stopImagePolling()
    pollingRef.current = setInterval(async () => {
      try {
        const res = await generateAPI.getImageStatus(sid)
        const { image_gen_status, ai_image_urls } = res.data.data
        setImageGenStatus(image_gen_status as ImageGenStatus)
        if (ai_image_urls?.length) setAiImages(ai_image_urls)
        if (image_gen_status === 'done' || image_gen_status === 'failed' || image_gen_status === 'content_blocked') {
          stopImagePolling()
        }
      } catch {}
    }, 3000)
  }

  function stopImagePolling() {
    if (pollingRef.current) {
      clearInterval(pollingRef.current)
      pollingRef.current = null
    }
  }

  // ── 图片选择 ──────────────────────────────────────────────────────────────
  async function pickImage() {
    if (imageUris.length >= 3) return
    const res = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ImagePicker.MediaTypeOptions.Images,
      allowsMultipleSelection: true,
      quality: 0.8,
      selectionLimit: 3 - imageUris.length,
    })
    if (!res.canceled) {
      const next = [...imageUris, ...res.assets.map((a) => a.uri)].slice(0, 3)
      setLocalImageUris(next)
    }
  }

  function removeImage(uri: string) {
    setLocalImageUris((prev) => prev.filter((u) => u !== uri))
  }

  // ── 表单校验 ──────────────────────────────────────────────────────────────
  function validateForm() {
    const e: Record<string, string> = {}
    if (!productName.trim()) e.productName = '请填写产品名称'
    setFormErrors(e)
    return Object.keys(e).length === 0
  }

  // ── 提交表单 ─────────────────────────────────────────────────────────────
  async function handleSubmit(selectedMode: 'auto' | 'manual') {
    if (!validateForm()) return
    setSessionLoading(true)
    try {
      const formData = new FormData()
      const data = {
        platform: 'xiaohongshu',
        mode: selectedMode,
        input_info: {
          product_name: productName.trim(),
          description: description.trim(),
          category,
          target_audience: targetAudience,
          content_style: contentStyle,
          tone,
        },
      }
      formData.append('data', JSON.stringify(data))
      const ALLOWED = new Set(['jpg', 'jpeg', 'png', 'webp'])
      for (const uri of imageUris) {
        const rawExt = uri.split('?')[0].split('.').pop()?.toLowerCase() ?? ''
        let finalUri = uri
        let ext = rawExt
        if (!ALLOWED.has(rawExt)) {
          const image = await ImageManipulator.manipulate(uri).renderAsync()
          const converted = await image.saveAsync({ format: SaveFormat.JPEG, compress: 0.8 })
          finalUri = converted.uri
          ext = 'jpg'
        }
        const mime = `image/${ext === 'jpg' ? 'jpeg' : ext}`
        formData.append('images', { uri: finalUri, name: `img.${ext}`, type: mime } as any)
      }

      const res = await generateAPI.createSession(formData)
      const { session_id, image_urls, image_gen_status } = res.data.data

      setSession(session_id, selectedMode, {
        product_name: productName.trim(),
        description: description.trim(),
        category,
        target_audience: targetAudience,
        content_style: contentStyle,
        tone,
      }, image_urls)
      storeSetImageUris(imageUris)

      const status = (image_gen_status ?? 'not_started') as ImageGenStatus
      setImageGenStatus(status)
      if (status === 'pending') startImagePolling(session_id)

      if (selectedMode === 'manual') {
        setStage('manual_titles')
        startSSEForStep('manual_titles', session_id, '', '')
      } else {
        setStage('auto_loading')
        runAutoMode(session_id)
      }
    } catch (e: any) {
      showToast(e.response?.data?.message ?? '创建会话失败，请重试')
    } finally {
      setSessionLoading(false)
    }
  }

  // ── 手动模式 SSE ──────────────────────────────────────────────────────────
  function startSSEForStep(targetStage: Stage, sid: string, title: string, body: string) {
    sseRef.current?.close()
    setIsStreaming(true)

    const setCurrent = targetStage === 'manual_titles' ? setTitleCandidates
      : targetStage === 'manual_body' ? setBodyCandidates
      : setTagCandidates
    setCurrent([])
    if (targetStage === 'manual_titles') setSelectedTitle(null)
    else if (targetStage === 'manual_body') setSelectedBody(null)
    else if (targetStage === 'manual_tags') setSelectedTags(null)

    const tempCandidates: string[] = []
    let path = ''
    let reqBody: object = {}
    if (targetStage === 'manual_titles') {
      path = '/generate/titles'; reqBody = { session_id: sid }
    } else if (targetStage === 'manual_body') {
      path = '/generate/body'; reqBody = { session_id: sid, selected_title: title }
    } else if (targetStage === 'manual_tags') {
      path = '/generate/tags'; reqBody = { session_id: sid, selected_title: title, selected_body: body }
    }

    const es = openSSE(path, reqBody, {
      onCandidateDone: (index, content) => { tempCandidates[index] = content; setCurrent([...tempCandidates]) },
      onAllDone: () => { setIsStreaming(false) },
      onError: (msg) => { setIsStreaming(false); showToast(msg) },
    })
    sseRef.current = es
  }

  async function handleRegenerate() {
    const stepMap: Record<Stage, 'title' | 'body' | 'tags'> = {
      manual_titles: 'title', manual_body: 'body', manual_tags: 'tags',
      input: 'title', auto_loading: 'title', auto_result: 'title', overview: 'title',
    }
    clearDownstream(stage)
    if (stage === 'manual_titles') setChosenTitle('')
    if (stage === 'manual_body') setChosenBody('')
    try {
      await generateAPI.regenerate(sessionId!, stepMap[stage])
      startSSEForStep(stage, sessionId!, chosenTitle, chosenBody)
    } catch (e: any) {
      showToast(e.response?.data?.message ?? '重新生成失败')
    }
  }

  async function handleRegenerateImage() {
    if (!sessionId) return
    try {
      await generateAPI.regenerateImage(sessionId)
      setImageGenStatus('pending')
      setAiImages([])
      startImagePolling(sessionId)
      setActiveTab('image')
      showToast('图片重新生成中...')
    } catch (e: any) {
      showToast(e.response?.data?.message ?? '重新生成图片失败')
    }
  }

  function getCandidates(): string[] {
    if (stage === 'manual_titles') return titleCandidates
    if (stage === 'manual_body') return bodyCandidates
    if (stage === 'manual_tags') return tagCandidates
    return []
  }

  function getSelected(): string | null {
    if (stage === 'manual_titles') return selectedTitle
    if (stage === 'manual_body') return selectedBody
    if (stage === 'manual_tags') return selectedTags
    return null
  }

  function setSelected(item: string | null) {
    if (stage === 'manual_titles') setSelectedTitle(item)
    else if (stage === 'manual_body') setSelectedBody(item)
    else if (stage === 'manual_tags') setSelectedTags(item)
  }

  function clearDownstream(fromStage: Stage) {
    if (fromStage === 'manual_titles') {
      setBodyCandidates([]); setSelectedBody(null); setChosenBody('')
      setTagCandidates([]); setSelectedTags(null)
    } else if (fromStage === 'manual_body') {
      setTagCandidates([]); setSelectedTags(null)
    }
  }

  function canGoForward(): boolean {
    if (stage === 'manual_titles')
      return selectedTitle === chosenTitle && chosenTitle !== '' && bodyCandidates.length > 0 && !isStreaming
    if (stage === 'manual_body')
      return selectedBody === chosenBody && chosenBody !== '' && tagCandidates.length > 0 && !isStreaming
    return false
  }

  function handleForward() {
    setExpandedCards(new Set())
    if (stage === 'manual_titles' && bodyCandidates.length > 0) setStage('manual_body')
    else if (stage === 'manual_body' && tagCandidates.length > 0) setStage('manual_tags')
  }

  function handleContinue() {
    const sel = getSelected()
    if (!sel || !sessionId) return
    if (stage === 'manual_titles') {
      const titleChanged = sel !== chosenTitle
      setChosenTitle(sel)
      setExpandedCards(new Set())
      setStage('manual_body')
      if (titleChanged || bodyCandidates.length === 0) {
        clearDownstream('manual_titles')
        startSSEForStep('manual_body', sessionId, sel, '')
      }
    } else if (stage === 'manual_body') {
      const bodyChanged = sel !== chosenBody
      setChosenBody(sel)
      setExpandedCards(new Set())
      setStage('manual_tags')
      if (bodyChanged || tagCandidates.length === 0) {
        clearDownstream('manual_body')
        startSSEForStep('manual_tags', sessionId, chosenTitle, sel)
      }
    } else if (stage === 'manual_tags') {
      const tagsUnchanged = overviewData && overviewData.tagsDisplay === sel
      if (!tagsUnchanged) {
        setOverviewData({
          title: chosenTitle, body: chosenBody, tagsDisplay: sel,
          proposalIndex: 0, sourceMode: 'manual',
        })
      }
      setStage('overview')
    }
  }

  async function handleSave() {
    if (!sessionId || !overviewData) return
    setConfirmLoading(true)
    try {
      const res = await generateAPI.confirm(sessionId, overviewData.proposalIndex)
      const { published_content_id } = res.data.data
      stopImagePolling()
      resetSession()
      router.replace(`/history/${published_content_id}`)
    } catch (e: any) {
      showToast(e.response?.data?.message ?? '保存失败，请重试')
    } finally {
      setConfirmLoading(false)
    }
  }

  async function handleRewrite() {
    if (!sessionId || !overviewData || !rewriteSelection || !rewriteInstruction.trim()) return
    setRewriteLoading(true)
    try {
      const fullText = rewriteSelection.field === 'title' ? overviewData.title : overviewData.body
      const res = await generateAPI.rewrite({
        session_id: sessionId,
        field: rewriteSelection.field,
        full_text: fullText,
        selected_text: rewriteSelection.text,
        start: rewriteSelection.start,
        end: rewriteSelection.end,
        instruction: rewriteInstruction.trim(),
        title: overviewData.title,
        body: overviewData.body,
        tags: overviewData.tagsDisplay,
      })
      const { new_full_text } = res.data.data
      const field = rewriteSelection.field
      const oldText = fullText
      setOverviewData((prev) => {
        if (!prev) return prev
        return {
          ...prev,
          [field === 'title' ? 'title' : 'body']: new_full_text,
        }
      })
      if (field === 'title') {
        setChosenTitle((prev) => prev === oldText ? new_full_text : prev)
        setSelectedTitle((prev) => prev === oldText ? new_full_text : prev)
        setTitleCandidates((prev) => prev.map((item) => item === oldText ? new_full_text : item))
      } else {
        setChosenBody((prev) => prev === oldText ? new_full_text : prev)
        setSelectedBody((prev) => prev === oldText ? new_full_text : prev)
        setBodyCandidates((prev) => prev.map((item) => item === oldText ? new_full_text : item))
      }
      setProposals((prev) => prev.map((item) => ({
        ...item,
        [field === 'title' ? 'title' : 'body']: item[field] === oldText ? new_full_text : item[field],
        formatted_content: item[field] === oldText
          ? field === 'title'
            ? `${new_full_text}\n${item.body}\n${item.tags.join(' ')}`
            : `${item.title}\n${new_full_text}\n${item.tags.join(' ')}`
          : item.formatted_content,
      })))
      setRewritePanelVisible(false)
      setRewriteSelection(null)
      setRewriteInstruction('')
      showToast('改写成功')
    } catch (e: any) {
      showToast(e.response?.data?.message ?? '改写失败，请重试')
    } finally {
      setRewriteLoading(false)
    }
  }

  // ── Auto 模式 ─────────────────────────────────────────────────────────────
  async function runAutoMode(sid: string) {
    try {
      const titles = await runSSEAsync('/generate/titles', { session_id: sid })
      if (!titles.length) throw new Error('标题生成失败，请重试')
      const bodies = await runSSEAsync('/generate/body', { session_id: sid, selected_title: titles[0] })
      if (!bodies.length) throw new Error('正文生成失败，请重试')
      await runSSEAsync('/generate/tags', { session_id: sid, selected_title: titles[0], selected_body: bodies[0] })
      const mergeRes = await generateAPI.merge(sid)
      setProposals(mergeRes.data.data.proposals)
      setStage('auto_result')
    } catch (e: any) {
      showToast(e.message ?? 'AI 生成失败，请重试')
      setStage('input')
    }
  }

  function handleGoToOverview() {
    if (selectedProposalIndex === null) return
    const p = proposals[selectedProposalIndex]
    const proposalUnchanged = overviewData?.sourceMode === 'auto' && overviewData.proposalIndex === selectedProposalIndex
    if (!proposalUnchanged) {
      setOverviewData({
        title: p.title,
        body: p.body,
        tagsDisplay: p.tags.join('  '),
        proposalIndex: selectedProposalIndex,
        sourceMode: 'auto',
      })
    }
    setStage('overview')
  }

  function handleReset() {
    sseRef.current?.close()
    stopImagePolling()
    resetSession()
    setStage('input')
    setActiveTab('copywriting')
    setImageGenStatus('not_started')
    setAiImages([])
    setOverviewData(null)
    setExpandedCards(new Set())
    setTitleCandidates([]); setBodyCandidates([]); setTagCandidates([])
    setSelectedTitle(null); setSelectedBody(null); setSelectedTags(null)
    setChosenTitle(''); setChosenBody('')
    setRewriteSelection(null)
    setRewriteInstruction('')
    setRewritePanelVisible(false)
  }

  // ─────────────────────────────────────────────────────────────────────────
  // RENDER HELPERS
  // ─────────────────────────────────────────────────────────────────────────

  function renderHeader() {
    const stepLabel: Record<Stage, string> = {
      input: '小红书文案',
      auto_loading: '生成中...',
      auto_result: '选择方案',
      manual_titles: '选择标题 (1/3)',
      manual_body: '选择正文 (2/3)',
      manual_tags: '选择标签 (3/3)',
      overview: '内容总览',
    }
    return (
      <View style={styles.navBar}>
        <TouchableOpacity
          style={styles.navBackBtn}
          activeOpacity={0.7}
          onPress={() => {
            if (stage === 'input') {
              router.back()
            } else if (stage === 'overview' && overviewData) {
              setStage(overviewData.sourceMode === 'auto' ? 'auto_result' : 'manual_tags')
            } else if (stage === 'manual_body') {
              sseRef.current?.close()
              setIsStreaming(false)
              setExpandedCards(new Set())
              setStage('manual_titles')
            } else if (stage === 'manual_tags') {
              sseRef.current?.close()
              setIsStreaming(false)
              setExpandedCards(new Set())
              setStage('manual_body')
            } else {
              Alert.alert('返回', '返回将重置当前生成，确定吗？', [
                { text: '取消', style: 'cancel' },
                { text: '确定', onPress: handleReset },
              ])
            }
          }}
        >
          <MaterialCommunityIcons name="arrow-left" size={24} color="#333" />
        </TouchableOpacity>
        <Text style={styles.navTitle}>{stepLabel[stage]}</Text>
        {canGoForward() ? (
          <TouchableOpacity style={styles.navBackBtn} activeOpacity={0.7} onPress={handleForward}>
            <MaterialCommunityIcons name="arrow-right" size={24} color="#00C896" />
          </TouchableOpacity>
        ) : (
          <View style={{ width: 40 }} />
        )}
      </View>
    )
  }

  // ── Tab 切换栏（仅在生成阶段显示）────────────────────────────────────────
  function renderTabBar() {
    if (stage === 'input' || stage === 'auto_loading' || stage === 'overview') return null
    return (
      <View style={styles.tabBar}>
        <TouchableOpacity
          style={[styles.tab, activeTab === 'copywriting' && styles.tabActive]}
          onPress={() => setActiveTab('copywriting')}
        >
          <Text style={[styles.tabText, activeTab === 'copywriting' && styles.tabTextActive]}>文案</Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={[styles.tab, activeTab === 'image' && styles.tabActive]}
          onPress={() => setActiveTab('image')}
        >
          <Text style={[styles.tabText, activeTab === 'image' && styles.tabTextActive]}>图片</Text>
          {imageGenStatus === 'done' && (
            <View style={styles.tabDot} />
          )}
        </TouchableOpacity>
      </View>
    )
  }

  // ── 图片 Tab 内容 ─────────────────────────────────────────────────────────
  function renderImageTab() {
    return (
      <ScrollView contentContainerStyle={styles.formContent}>
        {/* 参考原图 */}
        <Text style={styles.sectionLabel}>参考原图</Text>
        {imageUris.length > 0 ? (
          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginBottom: 20 }}>
            {imageUris.map((uri) => (
              <View key={uri} style={styles.thumbWrapper}>
                <Image source={{ uri }} style={styles.thumb} />
              </View>
            ))}
          </ScrollView>
        ) : (
          <View style={styles.imagePlaceholder}>
            <MaterialCommunityIcons name="image-off-outline" size={28} color="#ccc" />
            <Text style={styles.imagePlaceholderText}>未上传参考图</Text>
          </View>
        )}

        {/* AI 生成图 */}
        <Text style={styles.sectionLabel}>AI 生成图</Text>
        {renderAiImageArea()}

        {/* 重新生成图片按钮 */}
        {(imageGenStatus === 'done' || imageGenStatus === 'failed' || imageGenStatus === 'content_blocked') && (
          <Button
            mode="outlined"
            onPress={handleRegenerateImage}
            style={[styles.btnSecondary, { marginTop: 8 }]}
            contentStyle={styles.btnContent}
          >
            重新生成图片
          </Button>
        )}
      </ScrollView>
    )
  }

  function renderAiImageArea() {
    if (imageGenStatus === 'not_configured') {
      return (
        <View style={styles.aiImageBox}>
          <MaterialCommunityIcons name="cog-off-outline" size={28} color="#ccc" />
          <Text style={styles.aiImageSubText}>生图 API 未配置</Text>
        </View>
      )
    }
    if (imageGenStatus === 'pending' || imageGenStatus === 'generating') {
      return (
        <View style={styles.aiImageBox}>
          <ActivityIndicator size="large" color="#00C896" />
          <Text style={styles.aiImageSubText}>AI 图片生成中...</Text>
        </View>
      )
    }
    if (imageGenStatus === 'content_blocked') {
      return (
        <View style={styles.aiImageBox}>
          <MaterialCommunityIcons name="alert-circle-outline" size={28} color="#E53935" />
          <Text style={[styles.aiImageSubText, { color: '#E53935' }]}>内容包含违禁信息，无法生成图片</Text>
          <Text style={[styles.aiImageSubText, { color: '#999', fontSize: 12 }]}>请修改产品描述后重试</Text>
        </View>
      )
    }
    if (imageGenStatus === 'failed') {
      return (
        <View style={styles.aiImageBox}>
          <MaterialCommunityIcons name="image-broken-variant" size={28} color="#E53935" />
          <Text style={[styles.aiImageSubText, { color: '#E53935' }]}>生成失败</Text>
          <Button mode="text" textColor="#00C896" compact onPress={handleRegenerateImage}>
            点击重试
          </Button>
        </View>
      )
    }
    if (imageGenStatus === 'done' && aiImages.length > 0) {
      return (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginBottom: 4 }}>
          {aiImages.map((img) => (
            <View key={img.url} style={styles.thumbWrapper}>
              <Image source={{ uri: `${BASE_URL}${img.url}` }} style={styles.thumbLarge} />
              <Text style={styles.imageRoleLabel}>{img.role}</Text>
            </View>
          ))}
        </ScrollView>
      )
    }
    return (
      <View style={styles.aiImageBox}>
        <ActivityIndicator size="large" color="#00C896" />
        <Text style={styles.aiImageSubText}>等待生成...</Text>
      </View>
    )
  }

  // ── Stage: input ──────────────────────────────────────────────────────────
  function renderInputForm() {
    return (
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
        <ScrollView contentContainerStyle={styles.formContent} keyboardShouldPersistTaps="handled">

          {/* 产品信息卡片 */}
          <Text style={styles.sectionLabel}>产品信息</Text>
          <View style={[styles.formCard, styles.formCardShadow]}>
            <TextInput label="产品名称 *" value={productName}
              onChangeText={(v) => { setProductName(v); setFormErrors((e) => ({ ...e, productName: '' })) }}
              mode="outlined" style={styles.input} theme={inputTheme} error={!!formErrors.productName} />
            {!!formErrors.productName && <Text style={styles.errText}>{formErrors.productName}</Text>}

            <TextInput label="一句话描述（选填）" value={description}
              onChangeText={setDescription}
              mode="outlined" style={styles.input} theme={inputTheme} />
          </View>

          {/* 产品类别（单选） */}
          <Text style={styles.sectionLabel}>产品类别</Text>
          <View style={styles.chipRow}>
            {CATEGORY_OPTIONS.map((item) => (
              <Chip key={item} selected={category === item}
                onPress={() => setCategory(category === item ? '' : item)}
                style={[styles.chipItem, category === item && styles.chipSelected]}
                textStyle={category === item ? styles.chipTextSelected : styles.chipText}>
                {item}
              </Chip>
            ))}
          </View>

          {/* 目标人群（多选，最多3） */}
          <Text style={styles.sectionLabel}>目标人群（最多选 3 个）</Text>
          <View style={styles.chipRow}>
            {AUDIENCE_OPTIONS.map((item) => {
              const selected = targetAudience.includes(item)
              return (
                <Chip key={item} selected={selected}
                  onPress={() => {
                    if (selected) {
                      setTargetAudience(targetAudience.filter((a) => a !== item))
                    } else if (targetAudience.length < 3) {
                      setTargetAudience([...targetAudience, item])
                    }
                  }}
                  style={[styles.chipItem, selected && styles.chipSelected]}
                  textStyle={selected ? styles.chipTextSelected : styles.chipText}>
                  {item}
                </Chip>
              )
            })}
          </View>

          {/* 内容风格（单选） */}
          <Text style={styles.sectionLabel}>内容风格</Text>
          <View style={styles.chipRow}>
            {STYLE_OPTIONS.map((item) => (
              <Chip key={item} selected={contentStyle === item}
                onPress={() => setContentStyle(contentStyle === item ? '' : item)}
                style={[styles.chipItem, contentStyle === item && styles.chipSelected]}
                textStyle={contentStyle === item ? styles.chipTextSelected : styles.chipText}>
                {item}
              </Chip>
            ))}
          </View>

          {/* 文案调性（单选） */}
          <Text style={styles.sectionLabel}>文案调性</Text>
          <View style={styles.chipRow}>
            {TONE_OPTIONS.map((item) => (
              <Chip key={item} selected={tone === item}
                onPress={() => setTone(tone === item ? '' : item)}
                style={[styles.chipItem, tone === item && styles.chipSelected]}
                textStyle={tone === item ? styles.chipTextSelected : styles.chipText}>
                {item}
              </Chip>
            ))}
          </View>

          {/* 产品配图卡片 */}
          <Text style={[styles.sectionLabel, { marginTop: 20 }]}>产品配图</Text>
          <View style={[styles.formCard, styles.formCardShadow]}>
            <Text style={styles.formCardHint}>选填，最多 3 张，支持图生图</Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.imageRow}>
              {imageUris.length < 3 && (
                <TouchableOpacity style={styles.addImageBtn} onPress={pickImage}>
                  <MaterialCommunityIcons name="plus" size={28} color="#00C896" />
                  <Text style={styles.addImageText}>添加图片</Text>
                </TouchableOpacity>
              )}
              {imageUris.map((uri) => (
                <View key={uri} style={styles.imageThumbnailWrapper}>
                  <Image source={{ uri }} style={styles.imageThumbnail} />
                  <TouchableOpacity style={styles.removeImageBtn} onPress={() => removeImage(uri)}>
                    <MaterialCommunityIcons name="close" size={14} color="#fff" />
                  </TouchableOpacity>
                </View>
              ))}
            </ScrollView>
          </View>

          <Button mode="contained" onPress={() => handleSubmit('auto')}
            loading={sessionLoading} disabled={sessionLoading}
            style={styles.btnPrimary} contentStyle={styles.btnContent} labelStyle={styles.btnLabel}>
            一键生成
          </Button>
          <Button mode="outlined" onPress={() => handleSubmit('manual')}
            disabled={sessionLoading}
            style={styles.btnSecondary} contentStyle={styles.btnContent} labelStyle={styles.btnLabel}>
            逐步生成
          </Button>
        </ScrollView>
      </KeyboardAvoidingView>
    )
  }

  // ── Stage: auto_loading ───────────────────────────────────────────────────
  function renderAutoLoading() {
    return (
      <View style={styles.center}>
        <ActivityIndicator size="large" color="#00C896" />
        <Text style={styles.loadingText}>AI 正在生成文案，请稍候...</Text>
      </View>
    )
  }

  // ── Stage: auto_result ────────────────────────────────────────────────────
  function renderAutoResult() {
    function toggleProposal(i: number) {
      setExpandedCards((prev) => {
        const next = new Set(prev)
        if (next.has(i)) next.delete(i)
        else next.add(i)
        return next
      })
    }

    return (
      <ScrollView contentContainerStyle={styles.formContent}>
        <Text style={styles.sectionLabel}>选择你满意的方案</Text>
        {proposals.map((p) => {
          const isExpanded = expandedCards.has(p.index)
          return (
            <View
              key={p.index}
              style={[styles.proposalCard, selectedProposalIndex === p.index && styles.proposalCardSelected]}
            >
              <TouchableOpacity onPress={() => setSelectedProposalIndex(p.index)} activeOpacity={0.85}>
                <View style={styles.proposalHeader}>
                  <Text style={styles.proposalLetter}>方案 {p.index === 0 ? 'A' : 'B'}</Text>
                  {selectedProposalIndex === p.index && (
                    <MaterialCommunityIcons name="check-circle" size={20} color="#00C896" />
                  )}
                </View>
                <Text style={styles.proposalTitle} numberOfLines={2}>{p.title}</Text>
                <Text style={styles.proposalBody} numberOfLines={isExpanded ? undefined : 3}>{p.body}</Text>
                <View style={styles.tagRow}>
                  {p.tags.slice(0, 4).map((t) => (
                    <Chip key={t} compact style={styles.tagChip} textStyle={styles.tagChipText}>{t}</Chip>
                  ))}
                </View>
              </TouchableOpacity>
              <TouchableOpacity onPress={() => toggleProposal(p.index)} style={styles.expandBtn}>
                <Text style={styles.expandBtnText}>{isExpanded ? '收起' : '展开全文'}</Text>
              </TouchableOpacity>
            </View>
          )
        })}

        <Button mode="contained" onPress={handleGoToOverview}
          disabled={selectedProposalIndex === null}
          style={[styles.btnPrimary, { marginTop: 8 }]} contentStyle={styles.btnContent} labelStyle={styles.btnLabel}>
          确认方案 · 查看总览
        </Button>
        <Button mode="outlined" onPress={handleRegenerateImage}
          disabled={imageGenStatus === 'pending' || imageGenStatus === 'generating'}
          style={styles.btnSecondary} contentStyle={styles.btnContent} labelStyle={styles.btnLabel}>
          重新生成图片
        </Button>
        <Button mode="text" onPress={handleReset} textColor="#999">
          全部重置
        </Button>
      </ScrollView>
    )
  }

  // ── Stage: manual steps ───────────────────────────────────────────────────
  function renderManualStep() {
    const candidates = getCandidates()
    const selectedItem = getSelected()
    const stepTitle: Record<Stage, string> = {
      manual_titles: '标题备选（5 个）',
      manual_body: '正文备选（3 篇）',
      manual_tags: '标签方案（5 套）',
      input: '', auto_loading: '', auto_result: '', overview: '',
    }
    const isFinalStep = stage === 'manual_tags'
    const isBody = stage === 'manual_body'

    function toggleExpand(i: number) {
      setExpandedCards((prev) => {
        const next = new Set(prev)
        if (next.has(i)) next.delete(i)
        else next.add(i)
        return next
      })
    }

    return (
      <ScrollView contentContainerStyle={styles.formContent}>
        <Text style={styles.sectionLabel}>{stepTitle[stage]}</Text>

        {isStreaming && candidates.length === 0 && (
          <View style={styles.streamBox}>
            <ActivityIndicator size="small" color="#00C896" style={{ marginBottom: 8 }} />
            <Text style={styles.streamText}>正在生成...</Text>
          </View>
        )}

        {candidates.map((item, i) => {
          const isExpanded = expandedCards.has(i)
          return (
            <View key={i} style={[styles.candidateCard, selectedItem === item && styles.candidateCardSelected]}>
              <TouchableOpacity
                onPress={() => setSelected(selectedItem === item ? null : item)}
                activeOpacity={0.8}
              >
                <View style={styles.candidateRow}>
                  <Text
                    style={styles.candidateText}
                    numberOfLines={isBody && !isExpanded ? 3 : undefined}
                  >
                    {item}
                  </Text>
                  {selectedItem === item && (
                    <MaterialCommunityIcons name="check-circle" size={20} color="#00C896" style={{ marginLeft: 8 }} />
                  )}
                </View>
              </TouchableOpacity>
              {isBody && (
                <TouchableOpacity onPress={() => toggleExpand(i)} style={styles.expandBtn}>
                  <Text style={styles.expandBtnText}>{isExpanded ? '收起' : '展开全文'}</Text>
                </TouchableOpacity>
              )}
            </View>
          )
        })}

        {isStreaming && candidates.length > 0 && (
          <View style={styles.streamingIndicator}>
            <ActivityIndicator size="small" color="#00C896" />
            <Text style={styles.streamingText}> 生成中...</Text>
          </View>
        )}

        <View style={styles.actionRow}>
          <Button mode="contained"
            onPress={handleContinue}
            loading={confirmLoading}
            disabled={!selectedItem || isStreaming || confirmLoading}
            style={[styles.btnPrimary, { flex: 1, marginTop: 0 }]} contentStyle={styles.btnContent} labelStyle={styles.btnLabel}>
            {isFinalStep ? '确认 · 查看总览' : '继续'}
          </Button>
          <Button mode="outlined" onPress={handleRegenerate}
            disabled={isStreaming || confirmLoading}
            style={[styles.btnSecondary, { flex: 1, marginTop: 0, marginLeft: 8 }]} contentStyle={styles.btnContent} labelStyle={styles.btnLabel}>
            重新生成
          </Button>
        </View>

        <Button mode="text" onPress={handleRegenerateImage}
          disabled={imageGenStatus === 'pending' || imageGenStatus === 'generating'}
          textColor="#00C896" style={{ marginTop: 4 }}>
          重新生成图片
        </Button>

        <Button mode="text" onPress={() => {
          Alert.alert('重置', '重置将清空所有已生成内容，确定吗？', [
            { text: '取消', style: 'cancel' },
            { text: '确定', onPress: handleReset },
          ])
        }} textColor="#999">
          全部重置
        </Button>
      </ScrollView>
    )
  }

  // ── Stage: overview ───────────────────────────────────────────────────────
  function renderOverview() {
    if (!overviewData) return null
    return (
      <ScrollView contentContainerStyle={styles.formContent}>
        <Text style={styles.sectionLabel}>标题（长按选中可改写）</Text>
        <TextInput
          key={`title-${overviewData.title}`}
          multiline
          editable={false}
          value={overviewData.title}
          style={styles.overviewBlock}
          onSelectionChange={(e) => {
            const { start, end } = e.nativeEvent.selection
            if (end > start) {
              setRewriteSelection({
                field: 'title',
                text: overviewData.title.substring(start, end),
                start,
                end,
              })
            } else {
              setRewriteSelection((prev) => prev?.field === 'title' ? null : prev)
            }
          }}
        />

        <Text style={styles.sectionLabel}>正文（长按选中可改写）</Text>
        <TextInput
          key={`body-${overviewData.body}`}
          multiline
          editable={false}
          value={overviewData.body}
          style={styles.overviewBlock}
          onSelectionChange={(e) => {
            const { start, end } = e.nativeEvent.selection
            if (end > start) {
              setRewriteSelection({
                field: 'body',
                text: overviewData.body.substring(start, end),
                start,
                end,
              })
            } else {
              setRewriteSelection((prev) => prev?.field === 'body' ? null : prev)
            }
          }}
        />

        <Text style={styles.sectionLabel}>标签</Text>
        <Text style={styles.overviewBlock}>{overviewData.tagsDisplay}</Text>

        {imageUris.length > 0 && (
          <>
            <Text style={styles.sectionLabel}>产品配图</Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginBottom: 16 }}>
              {imageUris.map((uri) => (
                <View key={uri} style={styles.thumbWrapper}>
                  <Image source={{ uri }} style={styles.thumbLarge} />
                </View>
              ))}
            </ScrollView>
          </>
        )}

        {(imageGenStatus === 'pending' || imageGenStatus === 'generating') && (
          <>
            <Text style={styles.sectionLabel}>AI 生成图</Text>
            <View style={styles.aiImageBox}>
              <ActivityIndicator size="large" color="#00C896" />
              <Text style={styles.aiImageSubText}>AI 图片生成中...</Text>
            </View>
          </>
        )}

        {imageGenStatus === 'done' && aiImages.length > 0 && (
          <>
            <Text style={styles.sectionLabel}>AI 生成图</Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginBottom: 16 }}>
              {aiImages.map((img) => (
                <View key={img.url} style={styles.thumbWrapper}>
                  <Image source={{ uri: `${BASE_URL}${img.url}` }} style={styles.thumbLarge} />
                  <Text style={styles.imageRoleLabel}>{img.role}</Text>
                </View>
              ))}
            </ScrollView>
          </>
        )}

        {imageGenStatus !== 'done' && imageGenStatus !== 'not_configured' && imageGenStatus !== 'not_started' && (
          <Text style={{ color: '#F5A623', fontSize: 13, textAlign: 'center', marginBottom: 8 }}>
            图片生成中，完成后即可保存
          </Text>
        )}
        {rewriteSelection && !rewritePanelVisible && (
          <Button
            mode="contained"
            onPress={() => setRewritePanelVisible(true)}
            style={styles.rewriteButton}
            contentStyle={{ height: 40 }}
            labelStyle={{ fontSize: 14, color: '#fff' }}
          >
            AI 修改选中文字
          </Button>
        )}

        {rewritePanelVisible && rewriteSelection && (
          <View style={styles.rewritePanel}>
            <Text style={styles.rewriteHint}>选中文字：</Text>
            <Text style={styles.rewriteSelectedText}>
              {rewriteSelection.text}
            </Text>
            <TextInput
              mode="outlined"
              placeholder={'输入修改建议，如“语气更活泼”、“换个说法”、“这里改成XXX”'}
              value={rewriteInstruction}
              onChangeText={setRewriteInstruction}
              style={styles.rewriteInput}
              outlineStyle={{ borderRadius: 10 }}
              dense
            />
            <View style={{ flexDirection: 'row', gap: 8 }}>
              <Button
                mode="contained"
                onPress={handleRewrite}
                loading={rewriteLoading}
                disabled={rewriteLoading || !rewriteInstruction.trim()}
                style={styles.rewriteSubmitBtn}
                labelStyle={{ color: '#fff' }}
              >
                提交修改
              </Button>
              <Button
                mode="outlined"
                onPress={() => {
                  setRewritePanelVisible(false)
                  setRewriteSelection(null)
                  setRewriteInstruction('')
                }}
                disabled={rewriteLoading}
                style={styles.rewriteCancelBtn}
              >
                取消
              </Button>
            </View>
          </View>
        )}

        <View style={styles.actionRow}>
          <Button mode="contained" onPress={handleSave}
            loading={confirmLoading}
            disabled={confirmLoading || (imageGenStatus !== 'done' && imageGenStatus !== 'not_configured' && imageGenStatus !== 'not_started')}
            style={[styles.btnPrimary, { flex: 1, marginTop: 0 }]} contentStyle={styles.btnContent} labelStyle={styles.btnLabel}>
            满意 · 保存
          </Button>
          <Button mode="outlined" onPress={() => {
            Alert.alert('重做', '重做将清空所有已生成内容，确定吗？', [
              { text: '取消', style: 'cancel' },
              { text: '确定', onPress: handleReset },
            ])
          }} disabled={confirmLoading}
            style={[styles.btnSecondary, { flex: 1, marginTop: 0, marginLeft: 8 }]} contentStyle={styles.btnContent} labelStyle={styles.btnLabel}>
            重做
          </Button>
        </View>
      </ScrollView>
    )
  }

  // ─────────────────────────────────────────────────────────────────────────
  return (
    <View style={styles.container}>
      {renderHeader()}
      {renderTabBar()}

      {stage === 'input' && renderInputForm()}
      {stage === 'auto_loading' && renderAutoLoading()}
      {stage === 'overview' && renderOverview()}

      {stage !== 'input' && stage !== 'auto_loading' && stage !== 'overview' && (
        activeTab === 'copywriting'
          ? (stage === 'auto_result' ? renderAutoResult() : renderManualStep())
          : renderImageTab()
      )}

      <Snackbar visible={toastVisible} onDismiss={() => setToastVisible(false)} duration={2500}>
        {toast}
      </Snackbar>
    </View>
  )
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#EFF9F4' },
  navBar: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    paddingTop: 56, paddingHorizontal: 12, paddingBottom: 10,
    backgroundColor: '#fff', borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: '#e0e0e0',
  },
  navBackBtn: { padding: 4 },
  navTitle: { fontSize: 16, fontWeight: '700', color: '#1A1A1A' },

  // Tab 栏
  tabBar: {
    flexDirection: 'row', backgroundColor: '#fff',
    borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: '#e0e0e0',
  },
  tab: {
    flex: 1, alignItems: 'center', justifyContent: 'center',
    paddingVertical: 13, flexDirection: 'row', gap: 6,
  },
  tabActive: { borderBottomWidth: 2.5, borderBottomColor: '#00C896' },
  tabText: { fontSize: 14, color: '#BBB', fontWeight: '500' },
  tabTextActive: { color: '#00C896', fontWeight: '700' },
  tabDot: { width: 6, height: 6, borderRadius: 3, backgroundColor: '#00C896' },

  formContent: { padding: 16, paddingBottom: 40 },
  sectionLabel: { fontWeight: '700', color: '#1A1A1A', marginTop: 10, marginBottom: 10, fontSize: 15 },
  formCard: {
    backgroundColor: '#fff',
    borderRadius: 20,
    padding: 16,
    marginBottom: 4,
  },
  formCardShadow: {
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.07,
    shadowRadius: 10,
    elevation: 3,
  },
  formCardHint: { fontSize: 12, color: '#AAA', marginBottom: 12 },
  input: { marginBottom: 4, backgroundColor: '#fff' },
  errText: { color: '#D32F2F', fontSize: 12, marginBottom: 8, marginLeft: 4 },

  // Chip 选择区
  chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 8 },
  chipItem: { backgroundColor: '#F5F5F5', borderRadius: 20 },
  chipSelected: { backgroundColor: '#E6F9F2' },
  chipText: { fontSize: 13, color: '#666' },
  chipTextSelected: { fontSize: 13, color: '#00C896', fontWeight: '600' },

  // 图片上传区
  imageRow: { marginBottom: 16 },
  addImageBtn: {
    width: 88, height: 88, borderRadius: 14, borderWidth: 1.5, borderColor: '#00C896',
    borderStyle: 'dashed', alignItems: 'center', justifyContent: 'center', marginRight: 10, gap: 4,
  },
  addImageText: { fontSize: 11, color: '#00C896' },
  imageThumbnailWrapper: { marginRight: 10, position: 'relative' },
  imageThumbnail: { width: 88, height: 88, borderRadius: 14 },
  removeImageBtn: {
    position: 'absolute', top: 4, right: 4, backgroundColor: 'rgba(0,0,0,0.55)',
    borderRadius: 10, width: 20, height: 20, alignItems: 'center', justifyContent: 'center',
  },

  // 图片 Tab
  thumbWrapper: { marginRight: 10, alignItems: 'center' as const },
  imageRoleLabel: { fontSize: 11, color: '#666', marginTop: 4, fontWeight: '500' as const },
  thumb: { width: 100, height: 100, borderRadius: 14 },
  thumbLarge: { width: 240, height: 240, borderRadius: 16 },
  imagePlaceholder: {
    height: 80, borderRadius: 16, backgroundColor: '#f5f5f5',
    alignItems: 'center', justifyContent: 'center', marginBottom: 20, gap: 6,
  },
  imagePlaceholderText: { fontSize: 13, color: '#ccc' },
  aiImageBox: {
    height: 160, borderRadius: 16, backgroundColor: '#fafafa', borderWidth: 1, borderColor: '#eee',
    alignItems: 'center', justifyContent: 'center', marginBottom: 12, gap: 8,
  },
  aiImageSubText: { fontSize: 14, color: '#999' },

  // 按钮
  btnPrimary: { marginTop: 16, borderRadius: 28 },
  btnSecondary: { marginTop: 10, borderRadius: 28 },
  btnContent: { paddingVertical: 6 },
  btnLabel: { fontSize: 16, fontWeight: '600' },

  // 加载
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 16 },
  loadingText: { color: '#666', fontSize: 15 },

  // Auto 方案卡片
  proposalCard: {
    backgroundColor: '#fff', borderRadius: 20, padding: 18, marginBottom: 14,
    borderWidth: 2, borderColor: 'transparent',
    shadowColor: '#000', shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.07, shadowRadius: 10, elevation: 3,
  },
  proposalCardSelected: { borderColor: '#00C896' },
  proposalHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 },
  proposalLetter: { fontWeight: '700', color: '#00C896', fontSize: 13, letterSpacing: 0.5 },
  proposalTitle: { fontSize: 15, fontWeight: '700', color: '#1A1A1A', marginBottom: 6 },
  proposalBody: { fontSize: 13, color: '#666', lineHeight: 21, marginBottom: 10 },
  tagRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  tagChip: { backgroundColor: '#F0FBF7' },
  tagChipText: { fontSize: 11, color: '#00A878' },

  // 折叠展开
  expandBtn: { alignSelf: 'flex-end', marginTop: 6 },
  expandBtnText: { fontSize: 12, color: '#00C896', fontWeight: '600' },

  // 总览页内容块
  overviewBlock: {
    fontSize: 14, color: '#333', lineHeight: 24,
    backgroundColor: '#fff', borderRadius: 16, padding: 16, marginBottom: 16,
    shadowColor: '#000', shadowOffset: { width: 0, height: 1 }, shadowOpacity: 0.05, shadowRadius: 4, elevation: 1,
  },
  rewriteButton: {
    backgroundColor: '#00C896',
    marginBottom: 12,
    borderRadius: 20,
  },
  rewritePanel: {
    backgroundColor: '#F8F8F8',
    borderRadius: 12,
    padding: 16,
    marginBottom: 12,
  },
  rewriteHint: { fontSize: 13, color: '#999', marginBottom: 4 },
  rewriteSelectedText: { fontSize: 14, color: '#333', marginBottom: 12, lineHeight: 20 },
  rewriteInput: { marginBottom: 12, backgroundColor: '#fff' },
  rewriteSubmitBtn: { flex: 1, backgroundColor: '#00C896', borderRadius: 20 },
  rewriteCancelBtn: { flex: 1, borderRadius: 20, borderColor: '#ddd' },

  // 手动模式
  streamBox: { backgroundColor: '#fff', borderRadius: 16, padding: 16, marginBottom: 12, minHeight: 80 },
  streamText: { color: '#555', lineHeight: 22, fontSize: 14 },
  candidateCard: {
    backgroundColor: '#fff', borderRadius: 18, padding: 16, marginBottom: 10,
    borderWidth: 2, borderColor: 'transparent',
    shadowColor: '#000', shadowOffset: { width: 0, height: 1 }, shadowOpacity: 0.05, shadowRadius: 6, elevation: 1,
  },
  candidateCardSelected: { borderColor: '#00C896' },
  candidateRow: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between' },
  candidateText: { flex: 1, fontSize: 14, color: '#333', lineHeight: 22 },
  streamingIndicator: { flexDirection: 'row', alignItems: 'center', padding: 8 },
  streamingText: { color: '#999', fontSize: 13 },
  actionRow: { flexDirection: 'row', marginTop: 16 },
})
