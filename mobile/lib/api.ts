import axios from 'axios'
import EventSource from 'react-native-sse'
import { useStore } from './store'

// 将 EXPO_PUBLIC_API_URL 配置在 .env 中，本地开发时指向后端
const BASE_URL = process.env.EXPO_PUBLIC_API_URL ?? 'http://localhost:8000/api/v1'

// ─── Axios 实例 ───────────────────────────────────────────────────────────────

export const api = axios.create({ baseURL: BASE_URL })

// 自动附加 token
api.interceptors.request.use((config) => {
  const token = useStore.getState().token
  if (token) config.headers.Authorization = `Bearer ${token}`
  return config
})

// 401 统一处理：过期则尝试 refresh，无效则清除登录态
api.interceptors.response.use(
  (res) => res,
  async (error) => {
    const code = error.response?.data?.code
    if (code === 4005) {
      const refreshToken = useStore.getState().refreshToken
      if (refreshToken) {
        try {
          const res = await axios.post(`${BASE_URL}/auth/refresh`, {
            refresh_token: refreshToken,
          })
          const newToken: string = res.data.data.access_token
          const { username } = useStore.getState()
          useStore.getState().setAuth(newToken, refreshToken, username ?? '')
          error.config.headers.Authorization = `Bearer ${newToken}`
          return axios(error.config)
        } catch {
          useStore.getState().clearAuth()
        }
      }
    } else if (code === 4004 || error.response?.status === 401) {
      useStore.getState().clearAuth()
    }
    return Promise.reject(error)
  }
)

// ─── 认证接口 ─────────────────────────────────────────────────────────────────

export const authAPI = {
  register: (username: string, password: string) =>
    api.post('/auth/register', { username, password }),
  login: (username: string, password: string) =>
    api.post('/auth/login', { username, password }),
  refresh: (refresh_token: string) =>
    api.post('/auth/refresh', { refresh_token }),
}

// ─── 生成接口 ─────────────────────────────────────────────────────────────────

export const generateAPI = {
  createSession: (formData: FormData) =>
    api.post('/generate/session', formData),
  merge: (session_id: string) =>
    api.post('/generate/merge', { session_id }),
  confirm: (session_id: string, selected_index: number) =>
    api.post('/generate/confirm', { session_id, selected_index }),
  regenerate: (session_id: string, step: 'title' | 'body' | 'tags') =>
    api.post('/generate/regenerate', { session_id, step }),
  getImageStatus: (session_id: string) =>
    api.get(`/generate/session/${session_id}/image_status`),
  regenerateImage: (session_id: string) =>
    api.post(`/generate/session/${session_id}/regenerate_image`),
  rewrite: (params: {
    session_id: string
    field: 'title' | 'body'
    full_text: string
    selected_text: string
    start: number
    end: number
    instruction: string
    title: string
    body: string
    tags: string
  }) => api.post('/generate/rewrite', params),
}

// ─── 历史记录接口 ─────────────────────────────────────────────────────────────

export const historyAPI = {
  list: (page = 1, page_size = 20) =>
    api.get('/history/list', { params: { page, page_size } }),
  detail: (id: string) => api.get(`/history/${id}`),
  updatePublishUrl: (id: string, publish_url: string) =>
    api.patch(`/history/${id}/publish_url`, { publish_url }),
}

// ─── SSE 辅助 ─────────────────────────────────────────────────────────────────

export interface SSEEvent {
  event: 'chunk' | 'candidate_done' | 'all_done' | 'error'
  index?: number
  content?: string
  message?: string
}

export type SSECallbacks = {
  onChunk?: (index: number, content: string) => void
  onCandidateDone?: (index: number, content: string) => void
  onAllDone?: () => void
  onError?: (message: string) => void
}

/**
 * 创建 SSE 连接（POST，带 JWT）。
 * 返回 EventSource 实例，调用方在组件卸载时调用 .close()。
 */
export function openSSE(
  path: string,
  body: object,
  callbacks: SSECallbacks
): EventSource {
  const token = useStore.getState().token ?? ''

  const es = new EventSource(`${BASE_URL}${path}`, {
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
    method: 'POST',
    body: JSON.stringify(body),
  } as any)

  es.addEventListener('message', (e: any) => {
    try {
      const data: SSEEvent = JSON.parse(e.data)
      if (data.event === 'chunk') {
        callbacks.onChunk?.(data.index ?? 0, data.content ?? '')
      } else if (data.event === 'candidate_done') {
        callbacks.onCandidateDone?.(data.index ?? 0, data.content ?? '')
      } else if (data.event === 'all_done') {
        callbacks.onAllDone?.()
        es.close()
      } else if (data.event === 'error') {
        callbacks.onError?.(data.message ?? 'AI 调用失败，请重试')
        es.close()
      }
    } catch {}
  })

  es.addEventListener('error', () => {
    callbacks.onError?.('连接断开，请点击重新生成')
    es.close()
  })

  return es
}
