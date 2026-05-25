# 项目分析与技术方案 v1.3.2

## 说明
本文档在 v1.3.1 基础上，新增 AI 图片生成模块：文案生成的同时并行生成产品图，与文案流程解耦，支持独立重新生成。本文档为完整独立文档，可直接作为开发参考依据。

## v1.3.1 → v1.3.2 变更记录
| 变更项 | v1.3.1 | v1.3.2 |
|--------|--------|--------|
| 图片生成 | 无 | 新增 AI 图片生成，与文案并行 |
| generation_sessions | 无 ai_image_urls / image_gen_status | 新增两个字段 |
| published_contents | 无 ai_image_urls | 新增字段，confirm 时写入 |
| 配置文件 | ai.yaml + app.yaml + prompts.yaml | 新增 image.yaml（5个提供商） |
| config.py | 无 image 配置加载 | 新增 get_image_config() |
| 新文件 | 无 | services/image_service.py |
| 新接口 | 无 | GET/POST /generate/session/{id}/image_status 和 regenerate_image |
| 前端 | 文案单页展示 | Tab 切换，图片 Tab 轮询状态 |

---

# 技术选型（同 v1.3.1，无变化）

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
- **HTTP 客户端**：`httpx`（用于调用生图 API）
- **配置管理**：pydantic-settings 读 .env；YAML 管理非敏感配置

## 数据库（同 v1.3.1）
- **本地开发**：SQLite
- **生产**：PostgreSQL 16
- **ORM**：SQLAlchemy 2.0（async 模式）

---

# 配置文件设计

## 目录结构

```
backend/config/
├── app.yaml          # 应用基础配置（无变化）
├── ai.yaml           # 文案 AI 配置（DeepSeek，无变化）
├── image.yaml        # 生图 AI 配置（v1.3.2 新增）
└── prompts.yaml      # Prompt 模板（无变化）
```

## image.yaml（新增）

```yaml
# provider: 当前启用的提供商 key，切换只需修改此值
provider: "zhipu"

generation:
  size: "1024x1024"
  prompt_language: "zh"
  prompt_template: "为小红书平台生成一张产品宣传图。产品：{product_name}。描述：{description}。核心卖点：{key_selling_points}。目标人群：{target_audience}。要求：画面清新明亮，符合小红书审美，高质感产品摄影风格，白色或浅色背景，突出产品细节。"

providers:
  # ── 国内 ──
  zhipu:
    name: "智谱 CogView-4"
    api_key: ""
    base_url: "https://open.bigmodel.cn/api/paas/v4/images/generations"
    model: "cogview-4"
    adapter: "openai_image"

  qwen_image:
    name: "阿里 Qwen-Image-2.0"
    api_key: ""
    base_url: "https://dashscope.aliyuncs.com/api/v1/services/aigc/text2image/image-synthesis"
    model: "qwen-image-2.0"
    adapter: "dashscope"

  hunyuan:
    name: "腾讯混元 Image 3.0"
    secret_id: ""
    secret_key: ""
    region: "ap-guangzhou"
    model: "hunyuan-image-3.0"
    adapter: "hunyuan"

  # ── 国外 ──
  gpt_image_2:
    name: "OpenAI GPT Image 2"
    api_key: ""
    base_url: "https://api.openai.com/v1/images/generations"
    model: "gpt-image-2"
    quality: "standard"
    adapter: "openai_image"

  nano_banana:
    name: "Google Nano Banana Pro"
    api_key: ""
    base_url: "https://generativelanguage.googleapis.com/v1beta/models"
    model: "gemini-3.0-pro-image-preview"
    adapter: "gemini_image"
```

**adapter 类型说明：**

| adapter | 适用提供商 | 接口模式 |
|---------|-----------|---------|
| openai_image | 智谱 CogView、OpenAI GPT Image 2 | 标准 OpenAI images/generations |
| dashscope | 阿里 Qwen-Image | DashScope 异步任务（提交 + 轮询） |
| hunyuan | 腾讯混元 | HMAC-SHA256 签名 + 异步轮询 |
| gemini_image | Google Nano Banana | Gemini generateContent |

## config.py 新增加载方法

```python
@lru_cache
def get_image_config() -> dict:
    cfg = _load_yaml("image.yaml")
    # 若 .env 中设置了 IMAGE_API_KEY，覆盖当前 provider 的 api_key
    env_key = get_settings().image_api_key
    if env_key:
        provider_key = cfg.get("provider", "")
        if provider_key in cfg.get("providers", {}):
            cfg["providers"][provider_key]["api_key"] = env_key
    return cfg
```

`.env` 新增（可选）：
```
IMAGE_API_KEY=sk-xxxxxxxx   # 覆盖 image.yaml 中当前 provider 的 api_key
```

---

# 项目架构

```
littleRedNote/
├── mobile/                              # Expo + React Native 移动端
│   ├── app/
│   │   ├── (auth)/
│   │   │   ├── login.tsx
│   │   │   └── register.tsx
│   │   ├── (tabs)/
│   │   │   ├── index.tsx                # 主页
│   │   │   └── profile.tsx              # 个人页
│   │   ├── generate/
│   │   │   └── copywriting.tsx          # 生成页（Tab 切换：文案/图片）
│   │   └── history/
│   │       ├── index.tsx                # 历史列表页
│   │       └── [id].tsx                 # 历史详情页（原图 + AI 生成图）
│   ├── components/
│   │   ├── generate/
│   │   └── ui/
│   ├── lib/
│   │   ├── api.ts
│   │   └── store.ts
│   ├── app.json
│   └── package.json
│
└── backend/
    ├── app/
    │   ├── api/v1/
    │   │   ├── auth.py
    │   │   ├── generate.py              # v1.3.2：新增 image_status / regenerate_image 接口
    │   │   └── history.py
    │   ├── core/
    │   │   ├── config.py                # v1.3.2：新增 get_image_config()
    │   │   ├── database.py
    │   │   ├── exceptions.py
    │   │   ├── responses.py
    │   │   └── security.py
    │   ├── models/
    │   │   ├── content.py               # v1.3.2：新增 ai_image_urls 字段
    │   │   ├── session.py               # v1.3.2：新增 ai_image_urls / image_gen_status 字段
    │   │   ├── step.py
    │   │   └── user.py
    │   ├── schemas/
    │   │   ├── auth.py
    │   │   ├── generate.py
    │   │   └── history.py
    │   ├── services/
    │   │   ├── ai_service.py
    │   │   ├── file_service.py
    │   │   ├── generate_service.py      # v1.3.2：confirm 写入 ai_image_urls，新增 set_image_gen_status
    │   │   └── image_service.py         # v1.3.2：新增，封装各 provider 调用
    │   └── main.py
    ├── alembic/
    │   └── versions/
    │       ├── 4399fd1fd167_init_tables.py
    │       ├── 46527c1b4825_add_image_urls_to_generation_sessions.py
    │       └── b3c9e1f2a074_add_ai_image_fields.py   # v1.3.2 新增迁移
    ├── config/
    │   ├── app.yaml
    │   ├── ai.yaml
    │   ├── image.yaml                   # v1.3.2 新增
    │   └── prompts.yaml
    ├── uploads/
    │   └── {user_id}/{session_id}/
    │       ├── *.jpg                    # 用户上传的原图
    │       └── ai_generated/*.png       # AI 生成的图片（本地缓存）
    ├── .env
    └── requirements.txt
```

---

# 接口规范（v1.3.2 变更部分）

## 新增接口

### GET `/generate/session/{session_id}/image_status`

前端轮询，查询图片生成状态。

**响应 `data`**
```json
{
  "session_id": "uuid-string",
  "image_gen_status": "generating",
  "ai_image_urls": []
}
```

| image_gen_status | 含义 |
|-----------------|------|
| not_configured | image.yaml 中 api_key 未填写 |
| pending | 任务已加入队列，等待执行 |
| generating | 正在生成中 |
| done | 生成完成，ai_image_urls 已填充 |
| failed | 生成失败 |

### POST `/generate/session/{session_id}/regenerate_image`

重新触发图片生成（清除旧 ai_image_urls，状态回 pending）。

**响应 `data`**
```json
{
  "session_id": "uuid-string",
  "image_gen_status": "pending"
}
```

## 变更接口

### POST `/generate/session`（响应新增字段）

```json
{
  "code": 0,
  "data": {
    "session_id": "uuid-string",
    "image_urls": ["/uploads/uid/sid/uuid1.jpg"],
    "image_gen_status": "pending"
  }
}
```

> `image_gen_status` 为 `pending` 表示图片生成已在后台启动；`not_configured` 表示 API Key 未配置，不会生成。

---

# 数据库设计（v1.3.2 变更部分）

## 表：generation_sessions（新增字段）

| 字段 | 类型 | 说明 |
|------|------|------|
| id | UUID | 主键 |
| user_id | UUID | 关联用户 |
| platform | VARCHAR(20) | 发布平台 |
| input_info | JSONB | 用户输入的原始信息 |
| mode | VARCHAR(10) | auto / manual |
| status | VARCHAR(20) | pending / in_progress / completed / abandoned |
| image_urls | JSON | 用户上传的原图路径列表 |
| **ai_image_urls** | **JSON** | **AI 生成图本地路径列表（v1.3.2 新增）** |
| **image_gen_status** | **VARCHAR(20)** | **图片生成状态（v1.3.2 新增）** |
| created_at | TIMESTAMP | 创建时间 |
| completed_at | TIMESTAMP | 完成时间 |
| expired_at | TIMESTAMP | 超时时间 |

## 表：published_contents（新增字段）

| 字段 | 类型 | 说明 |
|------|------|------|
| id | UUID | 主键 |
| user_id | UUID | 关联用户 |
| session_id | UUID | 关联会话 |
| platform | VARCHAR(20) | 发布平台 |
| product_name | VARCHAR(100) | 产品名称 |
| title | VARCHAR(200) | 最终标题 |
| body | TEXT | 最终正文 |
| tags | JSONB | 最终标签数组 |
| formatted_content | TEXT | 合并后可发布文本 |
| image_urls | JSONB | 用户上传原图路径 |
| **ai_image_urls** | **JSONB** | **AI 生成图路径（v1.3.2 新增，confirm 时从 session 写入）** |
| publish_url | VARCHAR(500) | 用户手动填入的发布链接 |
| created_at | TIMESTAMP | 保存时间 |

---

# 业务流程设计（v1.3.2 更新）

## 并行生成流程

```
POST /generate/session（用户提交产品信息 + 原图）
    │
    ├──→ 保存原图到 uploads/，返回 image_urls
    │
    ├──→ 启动后台任务：image_service.generate_image_for_session()
    │       │
    │       ├──→ 检查 api_key 是否配置
    │       │     └──→ 未配置：直接返回，status = not_configured（不更新）
    │       │
    │       ├──→ 更新 image_gen_status = generating
    │       ├──→ 根据 adapter 调用对应 provider API
    │       ├──→ 下载生成图到 uploads/{uid}/{sid}/ai_generated/
    │       └──→ 更新 image_gen_status = done，写入 ai_image_urls
    │            （失败则 image_gen_status = failed）
    │
    └──→ 返回 {session_id, image_urls, image_gen_status}
              │
              ↓
    前端同时启动：
      - 文案生成流程（SSE：titles → body → tags）
      - 图片 Tab 轮询 GET /session/{id}/image_status（每3秒）
```

## 重新生成规则（v1.3.2 更新）

| 用户操作 | 调用接口 | 后端行为 |
|---------|---------|---------|
| 重新生成文案 | POST /generate/regenerate（step=title/body/tags） | 清空对应文案 steps，重新 SSE |
| 重新生成图片 | POST /generate/session/{id}/regenerate_image | image_gen_status=pending，重启后台任务 |
| 全部重新生成 | 前端依次调用上述两个接口 | 文案和图片同时重新生成 |

图片重新生成时，旧的 `ai_image_urls` 暂时保留，直到新图生成完成才覆盖（避免空白闪烁）。

## confirm 时 ai_image_urls 处理

`POST /generate/confirm` 调用时，无论 `image_gen_status` 是否为 `done`，都直接从 `session.ai_image_urls` 读取写入 `published_contents`：
- 若图片已生成（done）：ai_image_urls 有值，历史详情页展示 AI 生成图
- 若图片仍在生成中：ai_image_urls 为空数组，历史详情页不展示 AI 生成图区域（允许用户不等图片直接确认）

---

# image_service.py 设计

## 文件路径
`backend/app/services/image_service.py`

## 核心函数

```python
async def generate_image_for_session(
    session_id: str,
    user_id: str,
    input_info: dict,
) -> None:
    """
    后台任务入口。
    1. 检查 api_key 配置
    2. 更新 image_gen_status = generating
    3. 调用对应 adapter
    4. 下载图片到本地 uploads/
    5. 更新 image_gen_status = done，写入 ai_image_urls
    6. 失败则 image_gen_status = failed
    """
```

## adapter 选择逻辑

```
image.yaml 中 provider → providers[provider].adapter
  "openai_image" → _call_openai_image()   # 智谱 / GPT Image 2
  "dashscope"    → _call_dashscope()      # 阿里 Qwen-Image（异步轮询）
  "hunyuan"      → _call_hunyuan()        # 腾讯混元（HMAC 签名 + 轮询）
  "gemini_image" → _call_gemini_image()   # Google Nano Banana
```

## 生成图存储路径

```
uploads/{user_id}/{session_id}/ai_generated/{uuid}.png
```

通过 FastAPI `/uploads` 静态路由访问，与用户上传原图路径规范一致。

---

# MVP 开发计划（v1.3.2 更新）

## 已完成（后端全部）
- [x] 模块一至八（认证、数据库、文案生成、历史记录等）
- [x] Bug 修复（image_urls、tags 格式、SSE DB 生命周期、重复记录）
- [x] image.yaml（5个提供商预配置）
- [x] models 新增 ai_image_urls / image_gen_status 字段
- [x] Alembic 迁移（b3c9e1f2a074）
- [x] image_service.py（5个 adapter 实现）
- [x] config.py 新增 get_image_config()
- [x] generate_service.py：confirm 写入 ai_image_urls，新增 set_image_gen_status
- [x] generate.py：新增 image_status / regenerate_image 接口，session 创建后触发后台任务

## 待完成（前端）
- [ ] Expo 项目初始化
- [ ] 登录/注册页
- [ ] 主页
- [ ] 生成页（含 Tab 切换、图片 Tab 轮询）
- [ ] 历史列表页
- [ ] 历史详情页（原图 + AI 生成图统一展示）
- [ ] 个人页 / 设置页

---

# 遗留事项（非阻塞）
1. 生图 API Key 填入后需重启后端（lru_cache 缓存了 config，可加 `/admin/reload_config` 接口解决，MVP 后再做）
2. 会话超时定时任务（10分钟，MVP 后补充）
3. 生产图片存储：MVP 后迁移至 OSS
4. MCP Server：MVP 后开发

---

# 参考文档
- plan1.3.1.md：v1.3.1 技术方案（后端实现对齐版）
- front1.2.md：前端开发文档 v1.2（含 AI 图片生成 Tab）
- api-spec.md：前后端数据格式规范（当前最新版）
