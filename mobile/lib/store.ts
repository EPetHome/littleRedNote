import { create } from 'zustand'
import { persist, createJSONStorage } from 'zustand/middleware'
import AsyncStorage from '@react-native-async-storage/async-storage'

export interface InputInfo {
  product_name: string
  description: string
  category: string
  target_audience: string[]
  content_style: string
  tone: string
}

interface GenerationSteps {
  titles: string[]
  selectedTitles: string[]
  bodies: string[]
  selectedBodies: string[]
  tags: string[][]
  selectedTags: string[]
}

interface AppStore {
  // 认证状态
  token: string | null
  refreshToken: string | null
  username: string | null
  setAuth: (token: string, refreshToken: string, username: string) => void
  clearAuth: () => void

  // 生成会话状态
  sessionId: string | null
  mode: 'auto' | 'manual' | null
  inputInfo: InputInfo | null
  imageUris: string[]
  imageUrls: string[]
  steps: GenerationSteps
  setSession: (sessionId: string, mode: 'auto' | 'manual', inputInfo: InputInfo, imageUrls: string[]) => void
  setImageUris: (uris: string[]) => void
  updateSteps: (partial: Partial<GenerationSteps>) => void
  resetSession: () => void
}

const defaultSteps: GenerationSteps = {
  titles: [],
  selectedTitles: [],
  bodies: [],
  selectedBodies: [],
  tags: [],
  selectedTags: [],
}

export const useStore = create<AppStore>()(
  persist(
    (set, get) => ({
      token: null,
      refreshToken: null,
      username: null,
      setAuth: (token, refreshToken, username) =>
        set({ token, refreshToken, username }),
      clearAuth: () =>
        set({ token: null, refreshToken: null, username: null }),

      sessionId: null,
      mode: null,
      inputInfo: null,
      imageUris: [],
      imageUrls: [],
      steps: defaultSteps,

      setSession: (sessionId, mode, inputInfo, imageUrls) =>
        set({ sessionId, mode, inputInfo, imageUrls, steps: defaultSteps }),
      setImageUris: (uris) => set({ imageUris: uris }),
      updateSteps: (partial) =>
        set({ steps: { ...get().steps, ...partial } }),
      resetSession: () =>
        set({
          sessionId: null,
          mode: null,
          inputInfo: null,
          imageUris: [],
          imageUrls: [],
          steps: defaultSteps,
        }),
    }),
    {
      name: 'littleRedNote-storage',
      storage: createJSONStorage(() => AsyncStorage),
      partialize: (state) => ({
        token: state.token,
        refreshToken: state.refreshToken,
        username: state.username,
      }),
    }
  )
)
