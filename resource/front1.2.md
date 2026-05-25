# 前端开发文档 v1.2 — littleRedNote iOS App

## 说明
本文档在 front1.1.md v1.1 基础上，整合 AI 图片生成功能：文案生成的同时并行生成 AI 产品图，通过顶部 Tab 切换展示文案与图片，最终交付界面统一展示所有内容。本文档为完整独立文档，可直接作为开发启动依据。

## v1.1 → v1.2 变更记录
| 变更项 | v1.1 | v1.2 |
|--------|------|------|
| 生成过程展示 | 文案区域单页展示 | 顶部 Tab 切换：文案 / 图片 |
| 图片展示 | 无 AI 生成图 | 图片 Tab 显示原图 + AI 生成图 |
| 重新生成 | 仅文案重新生成 | 三个独立按钮：重新生成文案 / 图片 / 全部 |
| 历史详情页 | 仅原图 | 原图 + AI 生成图统一展示 |
| Zustand store | 无图片生成状态 | 新增 imageGenStatus / aiImageUrls / imagePollingTimer |
| 新接口对接 | 无 | GET /session/{id}/image_status（轮询）、POST /session/{id}/regenerate_image |

---

## 技术栈
- **框架**：Expo SDK + React Native
- **路由**：Expo Router（文件路由）
- **UI 样式**：NativeWind（Tailwind 语法）
- **UI 组件**：React Native Paper
- **状态管理**：Zustand
- **接口通信**：Axios + react-native-sse（SSE 流式）
- **图片选择**：expo-image-picker

---

## 设计风格

| 属性 | 规范 |
|------|------|
| 主色 | 浅绿色渐变（参考主页参考.jpg 顶部） |
| 背景色 | 白色 / 浅灰 #F5F5F5 |
| 卡片 | 白色圆角卡片，轻阴影 |
| 字体 | 系统默认（SF Pro），正文 14-16pt |
| 按钮 | 圆角胶囊形，主操作深色/绿色，次操作描边白底 |
| 导航栏 | iOS 原生顶部标题 + 左侧返回箭头（圆形背景） |
| 底部 Tab | 2 个：主页 / 我的 |

---

## 页面架构

```
app/
├── (auth)/
│   ├── login.tsx          # 登录页
│   └── register.tsx       # 注册页
├── (tabs)/
│   ├── index.tsx          # 主页
│   └── profile.tsx        # 我的（个人页）
├── generate/
│   └── copywriting.tsx    # 小红书生成页（含图片上传 + Tab 切换）
├── history/
│   ├── index.tsx          # 历史列表页
│   └── [id].tsx           # 历史详情页（原图 + AI 生成图统一展示）
└── settings/
    └── index.tsx          # 设置页
```

---

## 页面详细规范

---

### 1. 登录页 / 注册页（无变化，同 v1.1）

---

### 2. 主页 `(tabs)/index.tsx`（无变化，同 v1.1）

---

### 3. 小红书生成页 `generate/copywriting.tsx`

---

#### 3.1 阶段一：产品信息填写（同 v1.1，含图片上传区）

```
[← 返回]  小红书爆款

─── 产品信息 ───

  产品名称 *        [输入框]
  品牌              [输入框]（选填）
  产品描述 *        [多行输入框，4行高]
  目标人群 *        [输入框]
  核心卖点 *        [输入框]
  参考风格          [输入框]（选填）

─── 产品配图（选填）───

  [+ 添加图片]  [图片预览1]  [图片预览2]  （横向滚动，最多3张）
  每张图片右上角显示 × 删除按钮
  图片数量达到3张时隐藏 [+ 添加图片]

─── 生成方式 ───

  [一键生成]（主按钮，绿色胶囊，宽度占满）
  [逐步生成]（次按钮，描边白底，宽度占满）
```

---

#### 3.2 阶段二：生成过程（v1.2 新增 Tab 切换）

点击生成后，页面切换至生成阶段，顶部显示两个 Tab。

**顶部 Tab 结构：**
```
┌────────────────────────────────┐
│  [文案]        [图片]           │  ← 顶部固定 Tab 切换栏
├────────────────────────────────┤
│                                │
│       当前 Tab 内容区           │
│                                │
└────────────────────────────────┘
```

---

##### 文案 Tab（逐步模式）

```
─── 内容生成 ───

  ── 标题（5个候选，多选） ──
  ┌─────────────────────────────┐
  │ ○ 候选标题 1                 │  ← SSE 流式逐字显示
  │ ○ 候选标题 2                 │
  │ ○ 候选标题 3                 │
  │ ○ 候选标题 4                 │
  │ ○ 候选标题 5                 │
  └─────────────────────────────┘
  [继续]（有选中项时激活）  [重新生成文案]

  ── 正文（3个候选，多选，标题确认后解锁） ──
  ...（同上）
  [继续]  [重新生成文案]

  ── 标签（5套候选，多选，正文确认后解锁） ──
  ...（同上）
  [继续]  [重新生成文案]

[满意 · 保存]（主按钮，所有步骤完成后显示）
[重新生成图片]（次按钮）
[全部重新生成]（文字按钮）
```

##### 文案 Tab（一键模式）

```
[生成中...] （加载状态）

─── 生成结果 ───

  一行两列卡片：
  ┌────────────┐  ┌────────────┐
  │  方案 A     │  │  方案 B    │
  │  标题文字   │  │  标题文字  │
  │  正文摘要   │  │  正文摘要  │
  │  #标签 ...  │  │  #标签 ... │
  │  [选择]     │  │  [选择]    │
  └────────────┘  └────────────┘

选中方案后底部显示：
[满意 · 保存]   [重新生成文案]
[重新生成图片]  [全部重新生成]
```

---

##### 图片 Tab

```
─── 参考原图 ───（有上传时显示，无则显示"未上传参考图"占位）

  [图片1]  [图片2]  [图片3]  （横向滚动，圆角）

─── AI 生成图 ───

  状态一：生成中（image_gen_status = pending / generating）
  ┌──────────────────────────────┐
  │     ⟳  AI 图片生成中...      │
  │     （转圈动画）              │
  └──────────────────────────────┘

  状态二：生成完毕（image_gen_status = done）
  [AI生成图1]  [AI生成图2]  （横向滚动，圆角，可点击全屏预览）

  状态三：未配置（image_gen_status = not_configured）
  ┌──────────────────────────────┐
  │     生图 API 未配置           │
  └──────────────────────────────┘

  状态四：生成失败（image_gen_status = failed）
  ┌──────────────────────────────┐
  │   ✕ 生成失败                 │
  │   [点击重试]                 │
  └──────────────────────────────┘
```

**图片生成轮询逻辑：**
- 进入图片 Tab 时，若 status 为 `pending` 或 `generating`，每 3 秒调用一次 `GET /generate/session/{id}/image_status`
- status 变为 `done` 或 `failed` 时停止轮询，更新 Zustand store
- 切换到其他 Tab 时暂停轮询，切回图片 Tab 时恢复

---

#### 3.3 三种重新生成按钮行为

| 按钮 | 调用接口 | 效果 |
|------|---------|------|
| 重新生成文案 | `POST /generate/regenerate`（step 参数不变） | 清空文案步骤，重新 SSE |
| 重新生成图片 | `POST /generate/session/{id}/regenerate_image` | 图片 Tab 恢复 loading 态，重新轮询 |
| 全部重新生成 | 先调文案接口，再调图片接口 | 两者同时重新生成 |

---

### 4. 个人页（无变化，同 v1.1）

---

### 5. 历史列表页（无变化，同 v1.1）

---

### 6. 历史详情页 `history/[id].tsx`（v1.2 新增 AI 生成图区域）

**布局：**
```
[← 返回]  详情

[平台标签]  [状态标签]  [生成时间]
[产品名称]（大标题）

─── 参考原图 ───（image_urls 非空时显示）
  [图片1]  [图片2]  [图片3]  （横向滚动，圆角，可点击全屏预览）

─── AI 生成图 ───（ai_image_urls 非空时显示）
  [AI图片1]  [AI图片2]  （横向滚动，圆角，可点击全屏预览）
  （两区均为空时，整个图片区域隐藏）

─── 标题 ───
  [完整标题文本]

─── 正文 ───
  [完整正文文本，可滚动]

─── 标签 ───
  [#标签1]  [#标签2]  [#标签3]  ...（横向排列，小圆角 chip 样式）

─── 发布链接 ───
  [链接输入框 / 已填入的链接文字]  [编辑]

[复制全文]（底部固定按钮，绿色胶囊）
```

**两个图片区展示规则：**

| 情况 | 参考原图区 | AI 生成图区 |
|------|-----------|------------|
| 都有 | 显示 | 显示 |
| 只有原图 | 显示 | 隐藏 |
| 只有 AI 图 | 隐藏 | 显示 |
| 都没有 | 整个图片区隐藏 | — |

---

### 7. 设置页（无变化，同 v1.1）

---

## Zustand Store 结构（v1.2 更新）

```typescript
// mobile/lib/store.ts

type ImageGenStatus = 'not_started' | 'not_configured' | 'pending' | 'generating' | 'done' | 'failed'

interface InputInfo {
  product_name: string
  brand?: string
  description: string
  target_audience: string
  key_selling_points: string
  reference_style?: string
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
  imageUris: string[]          // 本地图片 URI，上传前预览用
  imageUrls: string[]          // 服务端返回的原图路径
  steps: GenerationSteps

  // v1.2 新增：AI 图片生成状态
  imageGenStatus: ImageGenStatus
  aiImageUrls: string[]        // AI 生成图路径
  imagePollingTimer: ReturnType<typeof setInterval> | null

  // Actions
  setSession: (
    sessionId: string,
    mode: 'auto' | 'manual',
    inputInfo: InputInfo,
    imageUrls: string[],
    imageGenStatus: ImageGenStatus,   // v1.2 新增
  ) => void
  setImageUris: (uris: string[]) => void
  setImageGenResult: (status: ImageGenStatus, aiImageUrls?: string[]) => void  // v1.2 新增
  setImagePollingTimer: (timer: ReturnType<typeof setInterval> | null) => void  // v1.2 新增
  resetSession: () => void
}
```

**新增字段说明：**

| 字段 | 来源 | 用途 |
|------|------|------|
| imageGenStatus | `/generate/session` 响应 + 轮询更新 | 控制图片 Tab 显示状态 |
| aiImageUrls | 轮询 `/image_status` 响应 | 图片 Tab 展示 AI 生成图 |
| imagePollingTimer | setInterval 引用 | 离开图片 Tab 时暂停，切回时恢复 |

---

## 图片生成轮询实现参考

```typescript
// 启动轮询
const startPolling = (sessionId: string) => {
  const timer = setInterval(async () => {
    try {
      const res = await api.get(`/generate/session/${sessionId}/image_status`)
      const { image_gen_status, ai_image_urls } = res.data.data
      store.setImageGenResult(image_gen_status, ai_image_urls)

      if (image_gen_status === 'done' || image_gen_status === 'failed') {
        clearInterval(timer)
        store.setImagePollingTimer(null)
      }
    } catch (e) {
      // 网络错误不停止轮询，继续重试
    }
  }, 3000)
  store.setImagePollingTimer(timer)
}

// 停止轮询（离开图片 Tab / 页面卸载时调用）
const stopPolling = () => {
  const timer = store.imagePollingTimer
  if (timer) {
    clearInterval(timer)
    store.setImagePollingTimer(null)
  }
}
```

---

## 通用交互规范

| 场景 | 处理方式 |
|------|---------|
| 接口 loading | 按钮显示 ActivityIndicator，禁止重复点击 |
| 接口报错 | Toast 显示后端 message 字段内容 |
| JWT 过期（401） | 自动清除 token，replace 跳转登录页 |
| SSE 连接断开 | 显示"生成中断，请点击重新生成"提示 |
| 会话超时（10分钟） | Toast 提示"会话已超时，请重新填写信息"，返回填写阶段 |
| 网络无连接 | Toast 提示"网络异常，请检查连接" |
| 图片格式不支持 | Toast 提示"仅支持 jpg、png、webp 格式" |
| 图片超出大小限制 | Toast 提示"单张图片不超过 5MB" |
| AI 图片生成失败 | 图片 Tab 显示失败态 + "点击重试"，不阻断文案流程 |
| 生图 API 未配置 | 图片 Tab 显示"生图 API 未配置"占位，不轮询 |

---

## 接口对接速查（v1.2 更新）

| 页面/功能 | 方法 | 接口路径 | Content-Type |
|----------|------|---------|-------------|
| 登录 | POST | `/auth/login` | application/json |
| 注册 | POST | `/auth/register` | application/json |
| 刷新 token | POST | `/auth/refresh` | application/json |
| 创建生成会话 | POST | `/generate/session` | multipart/form-data |
| 生成标题（SSE） | POST | `/generate/titles` | application/json |
| 生成正文（SSE） | POST | `/generate/body` | application/json |
| 生成标签（SSE） | POST | `/generate/tags` | application/json |
| 合并结果 | POST | `/generate/merge` | application/json |
| 保存（满意） | POST | `/generate/confirm` | application/json |
| 重新生成文案步骤 | POST | `/generate/regenerate` | application/json |
| 轮询图片生成状态 | GET | `/generate/session/{id}/image_status` | — |
| 重新生成图片 | POST | `/generate/session/{id}/regenerate_image` | application/json |
| 历史列表 | GET | `/history/list` | — |
| 历史详情 | GET | `/history/{id}` | — |
| 填写发布链接 | PATCH | `/history/{id}/publish_url` | application/json |

**全局请求头：** `Authorization: Bearer <token>`
**Base URL：** `/api/v1`

---

## 参考文档
- plan1.3.2.md（后端架构与接口规范，当前最新版）
- front1.1.md（前端文档 v1.1，图片上传功能）
- api-spec.md（前后端数据格式规范，当前最新版）
