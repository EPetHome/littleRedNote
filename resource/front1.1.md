# 前端开发文档 v1.1 — littleRedNote iOS App

## 说明
本文档在 front.md v1.0 基础上，整合产品配图上传功能：用户在填写产品信息时可上传 1-3 张产品图，图片与生成文案一起存档，形成完整的"素材包"。本文档为完整独立文档，可直接作为开发启动依据。

## v1.0 → v1.1 变更记录
| 变更项 | v1.0 | v1.1 |
|--------|------|------|
| 生成页输入区 | 仅6个文字字段 | 新增图片上传区（1-3张） |
| 历史详情页 | 仅文字内容 | 新增产品图片展示区 |
| Zustand store | 无图片状态 | 新增 imageUris / imageUrls 字段 |
| 接口对接 | session 用 JSON | session 改为 multipart/form-data |
| 新增依赖 | 无 | expo-image-picker |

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
│   └── copywriting.tsx    # 小红书生成页（含图片上传）
├── history/
│   ├── index.tsx          # 历史列表页
│   └── [id].tsx           # 历史详情页（含图片展示）
└── settings/
    └── index.tsx          # 设置页
```

---

## 页面详细规范

---

### 1. 登录页 `(auth)/login.tsx`

**参考：** 无专用参考图，参照设置参考.jpg 的卡片风格

**布局：**
```
[顶部 Logo / App 名称]

[用户名输入框]
[密码输入框]

[登录按钮]（主操作，绿色胶囊形）

[还没有账号？去注册]（文字链接）
```

**字段校验：**
| 字段 | 规则 |
|------|------|
| 用户名 | 必填，≥ 8 个字符，须同时包含字母和数字 |
| 密码 | 必填，≤ 10 个字符，须同时包含字母和数字 |

**交互：**
- 登录成功 → replace 跳转主页 `(tabs)/index`（不可返回登录页）
- 登录失败 → 输入框下方显示红色错误提示文字
- 点击"去注册" → push 到 `(auth)/register`

---

### 2. 注册页 `(auth)/register.tsx`

**布局：**
```
[← 返回]  注册

[用户名输入框]
[密码输入框]
[确认密码输入框]

[注册按钮]（主操作，绿色胶囊形）
```

**字段校验：**
| 字段 | 规则 |
|------|------|
| 用户名 | 必填，≥ 8 个字符，须同时包含字母和数字，唯一性由后端校验 |
| 密码 | 必填，≤ 10 个字符，须同时包含字母和数字 |
| 确认密码 | 必填，须与密码一致，前端校验 |

**交互：**
- 注册成功 → pop 返回登录页，Toast 提示"注册成功，请登录"
- 注册失败（用户名已存在等）→ 显示后端返回的 message 字段内容

---

### 3. 主页 `(tabs)/index.tsx`

**参考图：** `main4phone.png`（线框）+ `主页参考.jpg`（风格）

**布局：**
```
[顶部区域：浅绿渐变背景]
  一键生成
  你想要的

[功能入口区：两列卡片]
  ┌─────────────┐  ┌──────────────┐
  │    文案      │  │   图片/视频   │
  │  （可点击）  │  │  （标注未开发）│
  └─────────────┘  └──────────────┘

[精选案例]
  标题文字
  [内容展示卡片（图片/视频占位）]
```

**底部 Tab：** 主页 | 我的

**交互：**
- 点击"文案" → push 到 `generate/copywriting`
- 点击"图片/视频" → Toast 提示"功能开发中"，不跳转
- 精选案例区 MVP 阶段展示静态占位内容

---

### 4. 小红书生成页 `generate/copywriting.tsx`

**参考图：** `xhs_top.png` + `xhs_buttom.png`（线框）+ `生成页参考.jpg`（风格）

---

#### 4.1 阶段一：产品信息填写（v1.1 新增图片上传区）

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
  图片数量达到3张时隐藏 [+ 添加图片] 按钮

─── 生成方式 ───

  [一键生成]（主按钮，绿色胶囊，宽度占满）
  [逐步生成]（次按钮，描边白底，宽度占满）
```

**图片上传交互：**
- 点击 [+ 添加图片] → 调用 `expo-image-picker`，支持从相册选择
- 选中图片后在上传区显示缩略图预览（正方形，圆角）
- 支持单次选择多张，但总数不超过 3 张
- 点击图片右上角 × → 从列表中移除该图片

**字段与 API 对应：**
| 字段 | 是否必填 | 对应 API |
|------|---------|---------|
| 产品名称 | 必填 | product_name |
| 品牌 | 选填 | brand |
| 产品描述 | 必填 | description |
| 目标人群 | 必填 | target_audience |
| 核心卖点 | 必填 | key_selling_points |
| 参考风格 | 选填 | reference_style |
| 产品配图 | 选填 | images（multipart files） |

**点击生成时：**
1. 前端校验必填字段
2. 构造 multipart/form-data：`data`（JSON 字符串）+ `images`（文件）
3. 调用 `POST /generate/session`
4. 响应中取 `session_id` 和 `image_urls` 存入 Zustand store
5. 根据选择的模式（一键/逐步）展示对应 UI

---

#### 4.2 阶段二（逐步模式）：逐步选择

页面向下滚动展示，每步完成后解锁下一步。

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
  [继续]（有选中项时激活）  [重新]

  ── 正文（3个候选，多选，标题确认后解锁） ──
  ┌─────────────────────────────┐
  │ ○ 候选正文 1                 │
  │ ○ 候选正文 2                 │
  │ ○ 候选正文 3                 │
  └─────────────────────────────┘
  [继续]  [重新]

  ── 标签（5套候选，多选，正文确认后解锁） ──
  ┌─────────────────────────────┐
  │ ○ #标签1 #标签2 #标签3 ...   │
  │ ○ #标签A #标签B #标签C ...   │
  │ ...                          │
  └─────────────────────────────┘
  [继续]  [重新]

[满意 · 保存]（主按钮，全步骤完成后显示）
[重做]（重置全部，返回填写阶段）
```

**"继续" 按钮规则：**
- 用户多选候选内容后，点击"继续"确认当前步骤，触发下一步 API 调用
- 未做任何选择时，"继续"按钮置灰不可点

**"重新" 按钮规则：**
- 调用 `POST /generate/regenerate`，重新生成当前步骤
- 同时清空该步及后续步骤的已选结果（包括 store 中的数据）

**SSE 流式展示：**
- 每个候选项在 AI 生成时逐字流式显示
- 全部候选项显示完成后，候选项才可被选择（生成中显示 loading 态）

---

#### 4.3 阶段二（一键模式）：结果展示

```
[← 返回]  小红书爆款

[生成中...] （加载状态，不可操作）

─── 生成结果 ───

  一行两列卡片：
  ┌────────────┐  ┌────────────┐
  │  方案 A     │  │  方案 B    │
  │  标题文字   │  │  标题文字  │
  │  正文摘要   │  │  正文摘要  │
  │  #标签 ...  │  │  #标签 ... │
  │  [选择]     │  │  [选择]    │
  └────────────┘  └────────────┘

点击卡片 → 底部弹出 Modal 展示完整内容（标题+正文+标签）

选中方案后底部出现：
[满意 · 保存]（主按钮）  [重新生成]（次按钮）
```

**交互：**
- 点击"选择" → 该方案卡片高亮选中，另一方案变灰
- 点击已选中卡片 → 弹出完整内容预览 Modal
- 点击"满意 · 保存" → 调用 confirm 接口，跳转历史详情页
- 点击"重新生成" → 重置会话，返回填写阶段

---

### 5. 个人页 `(tabs)/profile.tsx`

**布局：**
```
我的

[用户信息区]
  [头像圆形占位图]
  用户名文字

[白色圆角功能列表]
  ┌────────────────────────────────┐
  │ 📋  历史记录              →   │
  ├────────────────────────────────┤
  │ ⚙️  设置                  →   │
  └────────────────────────────────┘

[退出登录]（底部，红色文字按钮）
```

**交互：**
- 点击"历史记录" → push 到 `history/index`
- 点击"设置" → push 到 `settings/index`
- 点击"退出登录" → 弹 Alert 确认框 → 确认后清除 Zustand token，replace 跳转登录页

---

### 6. 历史列表页 `history/index.tsx`

**布局：**
```
[← 返回]  历史记录

[卡片列表，FlatList 纵向滚动]

  ┌────────────────────────────────┐
  │  产品名称            2026-05-14│
  │  标题摘要文字（一行，超出省略） │
  │  [小红书]  [已完成]            │
  └────────────────────────────────┘

  ┌────────────────────────────────┐
  │  ...                           │
  └────────────────────────────────┘

[上拉加载更多 / 到底提示"没有更多了"]
```

**卡片字段：**
| 字段 | 来源 |
|------|------|
| 产品名称 | published_contents.product_name |
| 生成时间 | published_contents.created_at |
| 标题摘要 | published_contents.title（单行截断） |
| 平台标签 | published_contents.platform |
| 状态标签 | generation_sessions.status |

**交互：**
- 点击卡片 → push 到 `history/[id]`
- 状态标签颜色：completed → 绿色，abandoned → 灰色，in_progress → 蓝色

---

### 7. 历史详情页 `history/[id].tsx`（v1.1 新增图片展示）

**布局：**
```
[← 返回]  详情

[平台标签]  [状态标签]  [生成时间]
[产品名称]（大标题）

─── 产品配图 ───（有图片时显示，无则隐藏该区域）
  [图片1]  [图片2]  [图片3]  （横向滚动，圆角，可点击全屏预览）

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

**图片交互：**
- 点击图片 → 全屏 Modal 展示，支持左右滑动切换，点击关闭

**其他交互：**
- 点击"编辑"（发布链接） → 输入框进入编辑态，键盘弹出，出现"保存"按钮
- 点击"保存" → 调用 `PATCH /history/{id}/publish_url`，成功后退出编辑态
- 点击"复制全文" → 将 formatted_content 复制到剪贴板，Toast 提示"已复制"

---

### 8. 设置页 `settings/index.tsx`

**参考图：** `设置参考.jpg`

**布局：**
```
[← 返回]  设置

[白色圆角列表卡片]
  │ 💬  意见反馈        告诉我们您的想法   →  │
  ├──────────────────────────────────────────┤
  │ 🚫  隐私协议        查看隐私政策        →  │
  ├──────────────────────────────────────────┤
  │ 📄  用户协议        查看用户协议        →  │
  ├──────────────────────────────────────────┤
  │ ℹ️  关于我们        了解更多            →  │
```

**交互：**
- 各项点击跳转对应 WebView 页面或占位静态页面（MVP 阶段占位即可）

---

## 通用交互规范

| 场景 | 处理方式 |
|------|---------|
| 接口 loading | 按钮显示 ActivityIndicator，禁止重复点击 |
| 接口报错 | Toast 显示后端 message 字段内容 |
| JWT 过期（401） | 自动清除 token，replace 跳转登录页 |
| SSE 连接断开 | 显示"生成中断，请点击重新生成"提示 |
| 会话超时（10分钟）| Toast 提示"会话已超时，请重新填写信息"，返回填写阶段 |
| 网络无连接 | Toast 提示"网络异常，请检查连接" |
| 图片格式不支持 | Toast 提示"仅支持 jpg、png、webp 格式" |
| 图片超出大小限制 | Toast 提示"单张图片不超过 5MB" |

---

## 本地状态管理（Zustand store）

```typescript
// lib/store.ts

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
  imageUris: string[]        // 本地图片 URI（上传前预览用）
  imageUrls: string[]        // 服务端返回的图片路径（上传后）
  steps: GenerationSteps
  setSession: (sessionId: string, mode: 'auto' | 'manual', inputInfo: InputInfo, imageUrls: string[]) => void
  setImageUris: (uris: string[]) => void
  resetSession: () => void
}
```

---

## 接口对接速查

| 页面/功能 | 方法 | 接口路径 | Content-Type |
|----------|------|---------|-------------|
| 登录 | POST | `/auth/login` | application/json |
| 注册 | POST | `/auth/register` | application/json |
| 刷新 token | POST | `/auth/refresh` | application/json |
| 创建生成会话（含图片） | POST | `/generate/session` | multipart/form-data |
| 生成标题（SSE） | POST | `/generate/titles` | application/json |
| 生成正文（SSE） | POST | `/generate/body` | application/json |
| 生成标签（SSE） | POST | `/generate/tags` | application/json |
| 合并结果 | POST | `/generate/merge` | application/json |
| 保存（满意） | POST | `/generate/confirm` | application/json |
| 重新生成某步 | POST | `/generate/regenerate` | application/json |
| 历史列表 | GET | `/history/list` | — |
| 历史详情（含 image_urls） | GET | `/history/{id}` | — |
| 填写发布链接 | PATCH | `/history/{id}/publish_url` | application/json |

**全局请求头：** `Authorization: Bearer <token>`
**Base URL：** `/api/v1`

---

## 参考图文件索引

| 文件 | 用途 |
|------|------|
| `iphone/main4phone.png` | 主页线框图 |
| `iphone/主页参考.jpg` | 主页视觉风格参考 |
| `iphone/xhs_top.png` | 生成页上半线框图 |
| `iphone/xhs_buttom.png` | 生成页下半线框图（逐步模式） |
| `iphone/生成页参考.jpg` | 生成页视觉风格参考 |
| `iphone/设置参考.jpg` | 设置页视觉风格参考 |

---

## 参考文档
- plan1.3.md（后端架构与接口规范，当前最新版）
- front.md（前端文档 v1.0，无图片功能）
