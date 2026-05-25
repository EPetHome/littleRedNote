# 项目分析与技术方案 v1.3.4

## 说明
本文档为 littleRedNote 项目 v1.3.4 版本的完整技术方案，记录项目当前全貌，可独立作为开发参考依据。

## 版本演进概览
| 版本 | 核心变更 |
|------|---------|
| v1.0 | 初始架构设计 |
| v1.1 | Web 端基准版本 |
| v1.2 | 前端迁移至 iOS 移动端（Expo + React Native） |
| v1.3 | 产品图片上传（1-3 张随 session 提交） |
| v1.3.1 | 文档与实现对齐，SSE 事件格式规范化 |
| v1.3.2 | AI 图片生成（与文案并行，6 个生图提供商可选） |
| v1.3.3 | 输入表单优化（2 个输入框 + 4 组 Chip 选择） |
| v1.3.4 | 逐步生成步骤回退/前进、划词局部改写、标签格式规范化 |

---

# 技术选型

## 移动端（前端）
- **框架**：Expo SDK + React Native
- **路由**：Expo Router（文件路由，类似 Next.js App Router）
- **UI 样式**：NativeWind（Tailwind 语法移植到 React Native）
- **UI 组件**：React Native Paper（Material Design 风格组件）
- **状态管理**：Zustand
- **接口通信**：Axios + `react-native-sse`（SSE 流式展示 AI 生成内容）
- **图片选择**：`expo-image-picker`

## 后端
- **框架**：Python + FastAPI
- **文案 AI**：DeepSeek V4（SSE 流式）
- **生图 AI**：可配置（image.yaml 中选定 provider），以 BackgroundTasks 异步触发
- **认证**：JWT（access token + refresh token）
- **异步**：FastAPI 原生 async
- **文件上传**：`python-multipart` + `aiofiles`
- **HTTP 客户端**：`httpx`（调用 AI API）
- **配置管理**：pydantic-settings 读 .env（敏感值）；YAML 管理非敏感配置

## 数据库
- **本地开发**：SQLite（零配置，直接启动）
- **生产**：PostgreSQL 16（支持 JSONB）
- **ORM**：SQLAlchemy 2.0（async 模式，兼容 SQLite / PostgreSQL）

## 文件存储
- **MVP 阶段**：存储到后端本地目录 `backend/uploads/`；FastAPI 挂载 `/uploads` 静态文件路由
- **生产阶段**：迁移至对象存储（OSS / S3），仅修改 `file_service.py`，其他代码不变
- **文件命名规则**：`{user_id}/{session_id}/{uuid4}.{ext}`，避免冲突
- **限制**：单张图片 ≤ 5MB，格式支持 jpg / png / webp，每次最多 3 张

## 部署（MVP 阶段）
- **本地开发**：
  - 后端：直接运行 `uvicorn`（或 Docker Compose 仅启动后端 + PostgreSQL）
  - 移动端：`npx expo start` → Expo Go App 扫码调试，或 iOS 模拟器
- **生产**：
  - 后端：单机部署，Nginx 反向代理
  - 移动端：XCode 打包 `.ipa`，TestFlight 内测 / App Store 上架

---

# 项目架构

```
littleRedNote/
├── mobile/                              # Expo + React Native 移动端
│   ├── app/                             # Expo Router 文件路由
│   │   ├── _layout.tsx                  # 根布局
│   │   ├── modal.tsx                    # 全局弹窗
│   │   ├── (auth)/
│   │   │   ├── login.tsx                # 登录页
│   │   │   └── register.tsx             # 注册页
│   │   ├── (tabs)/
│   │   │   ├── _layout.tsx              # Tab 布局
│   │   │   ├── index.tsx                # 主页（功能入口）
│   │   │   ├── explore.tsx              # 探索页
│   │   │   └── profile.tsx              # 个人页
│   │   ├── generate/
│   │   │   └── copywriting.tsx          # 文案生成流程页（核心页面）
│   │   ├── history/
│   │   │   ├── index.tsx                # 历史记录列表
│   │   │   └── [id].tsx                 # 历史记录详情
│   │   └── settings/
│   │       └── index.tsx                # 设置页
│   ├── components/                      # 通用组件
│   ├── lib/
│   │   ├── api.ts                       # 接口封装（Axios）
│   │   └── store.ts                     # Zustand 全局状态
│   ├── constants/
│   │   └── theme.ts                     # 主题配置
│   └── hooks/                           # 自定义 Hooks
│
├── backend/                             # FastAPI 后端
│   ├── app/
│   │   ├── api/
│   │   │   ├── deps.py                  # 依赖注入（JWT 鉴权）
│   │   │   └── v1/
│   │   │       ├── auth.py              # 认证接口
│   │   │       ├── generate.py          # 文案生成接口
│   │   │       └── history.py           # 历史记录接口
│   │   ├── core/
│   │   │   ├── config.py                # 配置加载（.env + YAML）
│   │   │   ├── database.py              # 数据库连接
│   │   │   ├── security.py              # JWT 工具
│   │   │   ├── responses.py             # 统一响应格式
│   │   │   └── exceptions.py            # 异常定义
│   │   ├── models/
│   │   │   ├── user.py                  # 用户表
│   │   │   ├── session.py               # 生成会话表
│   │   │   ├── step.py                  # 生成步骤表
│   │   │   └── content.py               # 发布内容表
│   │   ├── schemas/
│   │   │   ├── auth.py                  # 认证请求/响应
│   │   │   ├── generate.py              # 生成请求/响应
│   │   │   └── history.py               # 历史请求/响应
│   │   ├── services/
│   │   │   ├── ai_service.py            # AI 调用封装（DeepSeek SSE）
│   │   │   ├── generate_service.py      # 生成业务逻辑
│   │   │   ├── file_service.py          # 文件上传处理
│   │   │   └── image_service.py         # AI 生图服务（6 提供商适配）
│   │   └── main.py                      # FastAPI 入口
│   ├── config/
│   │   ├── app.yaml                     # 应用基础配置
│   │   ├── ai.yaml                      # 文案 AI 配置（DeepSeek）
│   │   ├── image.yaml                   # 生图 AI 配置（多提供商）
│   │   └── prompts.yaml                 # Prompt 模板
│   ├── alembic/                         # 数据库迁移
│   ├── uploads/                         # 用户上传文件
│   ├── .env                             # 敏感配置（密钥等）
│   └── requirements.txt
│
├── resource/                            # 项目文档
│   ├── plan1.3.4.md                     # 当前版本技术方案
│   └── history/                         # 历史版本文档归档
│
├── log4me.md                            # 开发日志与设计讨论
├── update.md                            # 更新记录
└── START.md                             # 项目启动说明
```

---

# 配置文件设计

## 目录结构

```
backend/config/
├── app.yaml          # 应用基础配置（认证、会话、上传限制）
├── ai.yaml           # 文案 AI 配置（DeepSeek 模型参数、生成数量）
├── image.yaml        # 生图 AI 配置（6 个提供商、prompt 模板）
└── prompts.yaml      # 文案 Prompt 模板（标题/正文/标签/改写）
```

## app.yaml

| 配置块 | 关键字段 | 说明 |
|--------|---------|------|
| app | name, debug | 应用名称、调试模式 |
| auth | access_token_expire_minutes(30), refresh_token_expire_days(7) | JWT 有效期 |
| session | timeout_minutes(10), cleanup_interval_minutes(5) | 会话超时与清理间隔 |
| upload | max_file_size_mb(5), allowed_extensions, max_files_per_session(3) | 图片上传限制 |

## ai.yaml

| 配置块 | 关键字段 | 说明 |
|--------|---------|------|
| deepseek | base_url, model(deepseek-chat), timeout(30s), max_retries(2), temperature(0.9) | DeepSeek API 参数 |
| generation | title_count(5), body_count(3), tag_count(5), auto_mode_pick(2) | 各步骤生成数量 |

## image.yaml

| 配置块 | 说明 |
|--------|------|
| enabled | 开关（0 关闭 / 1 开启），开发时建议关闭以节省 API 成本 |
| provider | 当前启用的提供商 key，切换只需改此值 |
| generation | 生图尺寸、prompt 模板（主图 + 辅图，支持变量替换） |
| providers | 6 个提供商配置，每个含独立的 API Key / URL / adapter |

**支持的生图提供商：**

| 提供商 | adapter | 特性 |
|--------|---------|------|
| 智谱 CogView-4 | openai_image | 国内，OpenAI 兼容接口 |
| 阿里 Qwen-Image-2.0 | dashscope | 国内，DashScope 接口 |
| 腾讯混元 Image 3.0 | hunyuan | 国内，腾讯云签名认证 |
| OpenAI GPT Image 2 | openai_image | 国外 |
| Google Gemini Image | gemini_image | 国外 |
| 豆包 Seedream 4.5 | openai_image | 国内，支持图生图（参考图模式） |

## prompts.yaml

按平台 → 步骤组织，当前仅含 `xiaohongshu` 平台，4 个步骤：

| 步骤 | system 要点 | user_template 要点 |
|------|------------|-------------------|
| title | 素人博主风格，禁止营销话术，≤15 字 | 生成 {count} 个标题，句式/语气/角度各不同 |
| body | 聊天分享风格，禁止分点列举，5-10 个 emoji 自然穿插 | 生成 {count} 篇正文，200-400 字，写作角度各不同 |
| tags | 混搭热门+长尾标签，**禁止 emoji、禁止方案说明文字** | 生成 {count} 套标签，纯 `#标签名` 格式 |
| rewrite | 只改写选中片段，保持整篇风格一致 | 传入完整笔记（标题+正文+标签）作为上下文 |

---

# 接口规范

## 基础规范
- **Base URL**：`/api/v1`
- **认证方式**：`Authorization: Bearer <JWT>`
- **响应格式**：`{ "code": 0, "message": "success", "data": {} }`
- **错误码**：0 成功，4001 未认证，4003 无权限，5000 服务器错误，5001 AI 调用失败

## 认证模块

| 方法 | 路径 | 说明 |
|------|------|------|
| POST | `/auth/register` | 用户注册 |
| POST | `/auth/login` | 用户登录，返回 JWT |
| POST | `/auth/refresh` | 刷新 token |

## 文案生成模块

| 方法 | 路径 | 说明 |
|------|------|------|
| POST | `/generate/session` | 创建生成会话（multipart/form-data，含图片上传） |
| POST | `/generate/titles` | 生成标题候选（SSE 流式，返回 5 个） |
| POST | `/generate/body` | 生成正文候选（SSE 流式，需传入选定标题，返回 3 个） |
| POST | `/generate/tags` | 生成标签候选（SSE 流式，需传入选定标题+正文，返回 5 套） |
| POST | `/generate/merge` | 合并生成结果，返回完整方案列表 |
| POST | `/generate/confirm` | 确认保存，写入 published_contents |
| POST | `/generate/regenerate` | 对某步重新生成（SSE 流式，自动清空该步及后续数据） |
| POST | `/generate/rewrite` | 划词局部改写（非流式，返回改写后片段） |

## 图片生成模块

| 方法 | 路径 | 说明 |
|------|------|------|
| GET | `/generate/session/{id}/image_status` | 查询 AI 生图状态和结果 |
| POST | `/generate/session/{id}/regenerate_image` | 重新生成 AI 图片 |

## 历史记录模块

| 方法 | 路径 | 说明 |
|------|------|------|
| GET | `/history/list` | 获取历史生成列表（分页） |
| GET | `/history/{id}` | 获取单条历史详情 |
| PATCH | `/history/{id}/publish_url` | 填入发布链接 |

## 用户输入信息结构

创建会话时提交 `input_info`，采用 2 个手动输入 + 4 组 Chip 选择，降低用户输入成本：

| 字段 | 类型 | 输入方式 | 说明 |
|------|------|----------|------|
| product_name | str | 手动输入 | 产品名称，必填 |
| description | str (optional) | 手动输入 | 一句话描述，选填 |
| category | str | 单选 Chip | 产品类别 |
| target_audience | List[str] | 多选 Chip（最多 3） | 目标人群 |
| content_style | str | 单选 Chip | 内容风格 |
| tone | str | 单选 Chip | 文案调性 |

**Chip 选项：**

| 分组 | 选项 |
|------|------|
| 产品类别 | 美妆 / 护肤 / 食品 / 数码 / 服饰 / 家居 / 母婴 / 运动 |
| 目标人群 | 学生党 / 上班族 / 宝妈 / 健身人群 / 美妆爱好者 / 男生 |
| 内容风格 | 种草测评 / 日常分享 / 干货教程 / 好物推荐 / 对比横评 / 开箱体验 |
| 文案调性 | 轻松俏皮 / 专业理性 / 温暖治愈 / 活力元气 / 高级质感 |

## SSE 事件格式

文案生成接口（titles / body / tags / regenerate）以 SSE 流式返回：

| 事件 | 格式 | 说明 |
|------|------|------|
| chunk | `{"event":"chunk","index":0,"content":"..."}` | AI 输出的 token 片段 |
| candidate_done | `{"event":"candidate_done","index":N,"content":"..."}` | 第 N 个候选项完整内容 |
| all_done | `{"event":"all_done"}` | 全部候选项生成完毕（DB 写入完成后才发送） |
| error | `{"event":"error","message":"..."}` | 生成失败 |

**分隔符约定：** 标题候选用换行符分隔，正文/标签候选用 `---SPLIT---` 分隔。

---

# 数据库设计

## 表：users

| 字段 | 类型 | 说明 |
|------|------|------|
| id | UUID | 主键 |
| username | VARCHAR(50) | 用户名，唯一 |
| email | VARCHAR(100) | 邮箱，唯一，可为空 |
| password_hash | VARCHAR(255) | 密码哈希 |
| avatar_url | VARCHAR(500) | 头像地址 |
| created_at | TIMESTAMP | 创建时间 |
| updated_at | TIMESTAMP | 更新时间 |

## 表：generation_sessions

| 字段 | 类型 | 说明 |
|------|------|------|
| id | UUID | 主键 |
| user_id | UUID | 关联用户 |
| platform | VARCHAR(20) | 发布平台（xiaohongshu / 可扩展） |
| mode | VARCHAR(10) | auto（一键）/ manual（逐步） |
| input_info | JSON | 用户输入的产品信息 |
| status | VARCHAR(20) | pending / in_progress / completed / abandoned |
| image_urls | JSON | 用户上传的产品图片路径列表 |
| ai_image_urls | JSON | AI 生成的图片路径列表 |
| image_gen_status | VARCHAR(20) | not_started / not_configured / pending / generating / done / failed |
| created_at | TIMESTAMP | 创建时间 |
| completed_at | TIMESTAMP | 完成时间 |
| expired_at | TIMESTAMP | 超时时间（created_at + 10 分钟） |

## 表：generation_steps

> 重新生成时 step_index 递增，旧记录 is_active 置 false 保留不删

| 字段 | 类型 | 说明 |
|------|------|------|
| id | UUID | 主键 |
| session_id | UUID | 关联会话 |
| step_type | VARCHAR(10) | title / body / tags |
| step_index | INT | 步骤序号（每次重新生成递增） |
| is_active | BOOLEAN | 是否为当前有效记录 |
| candidates | JSON | 所有候选项列表 |
| selected_index | INT | 用户选中的候选项下标，NULL 表示未选 |
| selected_content | TEXT | 选中的具体内容（冗余存储） |
| created_at | TIMESTAMP | 生成时间 |

## 表：published_contents

| 字段 | 类型 | 说明 |
|------|------|------|
| id | UUID | 主键 |
| user_id | UUID | 关联用户 |
| session_id | UUID | 关联会话 |
| platform | VARCHAR(20) | 发布平台 |
| product_name | VARCHAR(100) | 产品名称（冗余存储，方便列表查询） |
| title | VARCHAR(200) | 最终标题 |
| body | TEXT | 最终正文 |
| tags | JSON | 最终标签列表 |
| formatted_content | TEXT | 合并后的可发布格式文本 |
| image_urls | JSON | 用户上传的产品图片 |
| ai_image_urls | JSON | AI 生成的图片 |
| publish_url | VARCHAR(500) | 发布后的链接（用户手动填入，可为空） |
| created_at | TIMESTAMP | 保存时间 |

---

# 业务流程设计

## 两种生成模式对比

| 节点 | 一键模式（auto） | 逐步模式（manual） |
|------|----------------|-------------------|
| 标题生成 | 生成 5 个，自动取前 2 个 | 展示 5 个，等用户选择 1 个 |
| 正文生成 | 每个标题各生成 1 篇（共 2 篇） | 展示 3 篇，等用户选择 1 篇 |
| 标签生成 | 每篇正文各生成 1 套（共 2 套） | 展示 5 套，等用户选择 1 套 |
| 合并展示 | 流程结束后展示 2 套完整方案供选择 | 标题→正文→标签逐步确认后进入总览 |
| AI 调用次数 | 5 次（1+2+2） | 最少 3 次，每次重新生成 +1 次 |

## 一键模式流程

```
提交输入（含图片上传）
    ↓
创建会话 → 后台启动 AI 生图（与文案并行）
    ↓
生成 5 个标题（1 次 AI 调用）→ 自动取 [0][1]
    ↓
并行：标题[0]→正文[0]，标题[1]→正文[1]（2 次 AI 调用）
    ↓
并行：正文[0]→标签[0]，正文[1]→标签[1]（2 次 AI 调用）
    ↓
展示：方案 A / 方案 B → 用户选择 → 总览 → 确认保存
```

## 逐步模式流程

```
提交输入（含图片上传）
    ↓
创建会话 → 后台启动 AI 生图（与文案并行）
    ↓
生成 5 个标题 → 用户选 1 个 → [继续]
    ↓              ↑ 可回退（保留缓存）
生成 3 篇正文 → 用户选 1 篇 → [继续]
    ↓              ↑ 可回退（保留缓存）
生成 5 套标签 → 用户选 1 套 → [确认·查看总览]
    ↓
总览页（划词改写）→ 确认保存
```

## 逐步模式步骤导航

支持标题 ↔ 正文 ↔ 标签三步之间无损回退和前进，按步骤独立缓存候选数据：

**回退规则：**

| 当前步骤 | 回退到 | 数据处理 |
|---------|--------|---------|
| 选择正文 → 选择标题 | 标题/正文候选均保留 | 停止当前 SSE 流 |
| 选择标签 → 选择正文 | 正文/标签候选均保留 | 停止当前 SSE 流 |
| 选择标题 → 输入页 | 弹确认框，确认后全部重置 | — |
| 总览 → 上一步 | 回到方案选择（auto）或选择标签（manual） | — |

**前进规则（Header 右侧绿色箭头）：**

| 场景 | 能否前进 | 原因 |
|-----|---------|------|
| 未做任何操作，下一步有缓存 | 可以 | 纯导航恢复 |
| 点了"重新生成" | 不可以 | 当前 + 下游缓存已清空 |
| 改选了不同的标题/正文 | 不可以 | 下游内容基于旧选择已失效 |
| 下一步从未生成过 | 不可以 | 没有数据可展示 |

**"继续"按钮智能判断：** 选择未变且下一步有缓存时直接导航，不重复请求 API。

**"重新生成"按钮：** 清空当前步骤 + 所有下游缓存后重新请求。

## 划词局部改写（总览阶段）

用户在总览页审阅完整内容时，可长按选中标题或正文中的任意片段进行局部改写：

| 要素 | 说明 |
|------|------|
| 触发方式 | 系统原生文本选择（TextInput + onSelectionChange） |
| 操作流程 | 选中文字 → 浮出"AI 修改选中文字"按钮 → 底部面板输入修改建议 → AI 返回改写结果 → 原地替换 |
| 上下文保证 | 改写时传入完整标题+正文+标签，确保局部修改与整篇风格一致 |
| 适用范围 | 仅作用于总览阶段（生成完毕、保存之前），可多次改写 |

## AI 图片生成

图片生成与文案生成并行，互不阻塞：

| 要素 | 说明 |
|------|------|
| 触发时机 | 创建会话时自动启动后台任务（需 image.yaml enabled=1 且 API Key 已配置） |
| 生成内容 | 主图 + 辅图，prompt 基于产品信息自动填充 |
| 参考图模式 | 部分提供商（如豆包 Seedream）支持将用户上传的图片作为参考图 |
| 状态轮询 | 前端定时查询 image_status 接口，生成完成后展示 |
| 独立重生成 | 可单独重新生成 AI 图片，不影响文案 |
| 状态流转 | not_started → pending → generating → done / failed |

## 重新生成规则

重新生成某步时，**该步及其所有后续步骤的选择结果全部清空**，旧记录 `is_active = false` 保留。

## 会话中断处理

会话创建时写入 `expired_at = created_at + 10 分钟`，后端定时任务每 5 分钟扫描，将超时 `in_progress` 会话标记为 `abandoned`。

## AI 调用失败处理

每次调用 DeepSeek API 最多自动重试 2 次（仅在未输出任何 token 时重试），均失败后返回错误提示，用户可手动触发重新生成。

---

# 历史记录展示设计

## 列表页字段

| 字段 | 来源 |
|------|------|
| 生成时间 | published_contents.created_at |
| 产品名称 | published_contents.product_name |
| 平台 | published_contents.platform |
| 标题 | published_contents.title |

## 详情页字段

列表页全部字段 + 正文、标签、用户上传图片、AI 生成图片、发布链接（可手动编辑填入）

---

# 待跟进事项（非阻塞）

1. **图片存储迁移**：当前图片存后端本地磁盘，用户量增长后需迁移至 OSS + CDN
2. **图片接入 AI 理解**：让 AI 看图写文案（视觉模型），提升文案与产品的匹配度
3. **历史详情页展示 AI 图片**：history/[id].tsx 需增加 ai_image_urls 展示
4. **真机打包**：MVP 功能验证完成后再配置 Apple Developer 证书和 XCode 签名

---

# 参考文档
- plan1.2.md：v1.2 完整技术方案（iOS 移动端迁移基准版本）
- log4me.md：开发日志与设计讨论记录
