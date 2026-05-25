# 项目分析与技术方案 v1.3

## 说明
本文档在 v1.2 基础上整合新需求：生成小红书文案时支持上传产品配图，图片与文案一起存档，形成完整的"素材包"供用户直接发布使用。不涉及 AI 图片生成（延后规划）。本文档为完整独立文档，可直接作为开发启动依据。

## v1.2 → v1.3 变更记录
| 变更项 | v1.2 | v1.3 |
|--------|------|------|
| 产品图片上传 | 无 | 支持上传 1-3 张，随 session 创建时提交 |
| 文件存储 | 无 | 本地文件系统（MVP），静态文件服务 |
| published_contents 表 | 无图片字段 | 新增 image_urls JSONB 字段 |
| `/generate/session` 接口 | JSON 请求体 | 改为 multipart/form-data |
| 历史详情 | 无图片 | 展示已上传的产品图片 |
| 后端新增依赖 | 无 | python-multipart、aiofiles |
| 视觉模型调用 | 无 | 无（本期不做图片内容分析） |

---

# 技术选型

## 移动端（前端）
- **框架**：Expo SDK + React Native
- **路由**：Expo Router（文件路由，类似 Next.js App Router）
- **UI 样式**：NativeWind（Tailwind 语法移植到 React Native）
- **UI 组件**：React Native Paper（Material Design 原生组件）
- **状态管理**：Zustand
- **接口通信**：Axios + `react-native-sse`（SSE 流式展示 AI 生成内容）
- **图片选择**：`expo-image-picker`

## 后端
- **框架**：Python + FastAPI
- **AI 调用**：DeepSeek V4（配置从 YAML 文件读取）
- **认证**：JWT（access token + refresh token）
- **异步**：FastAPI 原生 async
- **文件上传**：`python-multipart` + `aiofiles`
- **配置管理**：敏感值由 `pydantic-settings` 从 `.env` 读取；非敏感配置由 YAML 文件管理，两者在 `config.py` 中统一暴露

## 数据库
- **本地开发**：SQLite（零配置，直接启动）
- **生产**：PostgreSQL 16（支持 JSONB）
- **ORM**：SQLAlchemy 2.0（async 模式，兼容 SQLite / PostgreSQL）
- **缓存**：无（Redis 移除，会话中间态直接存数据库）

## 文件存储
- **MVP 阶段**：存储到后端本地目录 `backend/uploads/`，FastAPI 挂载 `/uploads` 静态文件路由
- **生产阶段**：迁移至对象存储（OSS / S3），仅修改 `file_service.py`，其余代码不变
- **文件命名规则**：`{user_id}/{session_id}/{uuid4}.{ext}`，避免冲突
- **限制**：单张图片 ≤ 5MB，格式支持 jpg / png / webp，每次最多 3 张

## 部署（MVP 阶段）
- **本地开发**：
  - 后端：直接运行 `uvicorn`（或 Docker Compose 仅启动后端 + PostgreSQL）
  - 移动端：`npx expo start` → Expo Go App 扫码调试，或 iOS 模拟器
- **生产**：
  - 后端：单机部署，Nginx 反向代理
  - 移动端：XCode 打包 `.ipa`，TestFlight 内测 / App Store 上架
- **XCode 介入时机**：仅在需要真机安装或上架时使用，日常开发完全不需要打开 XCode

---

# 配置文件设计

所有配置均从文件读取，敏感值通过环境变量注入，不硬编码。

## 目录结构

```
backend/config/
├── app.yaml          # 应用基础配置
├── ai.yaml           # AI API 配置（模型、超时、重试等）
└── prompts.yaml      # 所有平台的 Prompt 模板
```

## app.yaml

```yaml
app:
  name: "littleRedNote"
  debug: false

auth:
  access_token_expire_minutes: 30
  refresh_token_expire_days: 7

session:
  timeout_minutes: 10
  cleanup_interval_minutes: 5

upload:
  max_file_size_mb: 5
  allowed_extensions: ["jpg", "jpeg", "png", "webp"]
  max_files_per_session: 3
  upload_dir: "uploads"
```

## ai.yaml

```yaml
deepseek:
  base_url: "https://api.deepseek.com"
  model: "deepseek-chat"
  timeout_seconds: 30
  max_retries: 2
  retry_delay_seconds: 1

generation:
  title_count: 5
  body_count: 3
  tag_count: 5
  auto_mode_pick: 2
```

## prompts.yaml

```yaml
xiaohongshu:
  title:
    system: "你是一位擅长小红书爆款标题的文案专家..."
    user_template: |
      产品信息：{input_info}
      请生成 {count} 个吸引眼球的小红书标题，要求：
      1. 口语化，带情绪
      2. 含数字或疑问句
      3. 每个标题不超过20字
  body:
    system: "你是一位小红书内容创作者..."
    user_template: |
      产品信息：{input_info}
      选定标题：{selected_title}
      请生成 {count} 篇小红书正文，要求：
      1. 字数 300-500 字
      2. 适当加入 Emoji
      3. 口语化，有代入感
  tags:
    system: "你是一位熟悉小红书流量规则的运营专家..."
    user_template: |
      产品信息：{input_info}
      选定标题：{selected_title}
      选定正文：{selected_body}
      请生成 {count} 套标签方案，每套 5-8 个标签，格式为 #标签
```

## 后端配置加载方式

```python
# backend/app/core/config.py
import yaml
from functools import lru_cache
from pydantic_settings import BaseSettings

class Settings(BaseSettings):
    secret_key: str
    database_url: str
    deepseek_api_key: str

    class Config:
        env_file = ".env"

@lru_cache
def get_settings() -> Settings:
    return Settings()

def _load_yaml(path: str) -> dict:
    with open(path, "r", encoding="utf-8") as f:
        return yaml.safe_load(f)

@lru_cache
def get_app_config() -> dict:
    return _load_yaml("config/app.yaml")

@lru_cache
def get_ai_config() -> dict:
    cfg = _load_yaml("config/ai.yaml")
    cfg["deepseek"]["api_key"] = get_settings().deepseek_api_key
    return cfg

@lru_cache
def get_prompts() -> dict:
    return _load_yaml("config/prompts.yaml")
```

`.env` 文件只存三项敏感值：

```
SECRET_KEY=your-secret-key
DATABASE_URL=sqlite+aiosqlite:///./dev.db
DEEPSEEK_API_KEY=sk-xxxxxxxx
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
│   │   │   └── copywriting.tsx          # 文案生成流程页（含图片上传）
│   │   └── history/
│   │       ├── index.tsx                # 历史列表页
│   │       └── [id].tsx                 # 历史详情页（含图片展示）
│   ├── components/
│   │   ├── generate/
│   │   └── ui/
│   ├── lib/
│   │   ├── api.ts
│   │   └── store.ts
│   ├── app.json
│   └── package.json
│
├── backend/
│   ├── app/
│   │   ├── api/v1/
│   │   │   ├── auth.py
│   │   │   ├── generate.py              # session 接口改为 multipart
│   │   │   └── history.py
│   │   ├── core/
│   │   │   ├── config.py
│   │   │   └── security.py
│   │   ├── models/
│   │   ├── schemas/
│   │   ├── services/
│   │   │   ├── ai_service.py
│   │   │   ├── file_service.py          # 新增：图片保存与路径管理
│   │   │   └── generate_service.py
│   │   └── main.py                      # 挂载 /uploads 静态文件目录
│   ├── config/
│   │   ├── app.yaml
│   │   ├── ai.yaml
│   │   └── prompts.yaml
│   ├── uploads/                         # 图片存储目录（.gitignore 排除）
│   ├── .env
│   └── requirements.txt
│
├── mcp_server/
│   ├── tools/
│   │   ├── generate_titles.py
│   │   ├── generate_body.py
│   │   └── generate_tags.py
│   └── server.py
│
└── docker-compose.yml                   # 仅包含后端 + PostgreSQL
```

---

# 接口规范

## 基础规范
- **Base URL**：`/api/v1`
- **认证方式**：`Authorization: Bearer <JWT>`
- **响应格式**：
```json
{
  "code": 0,
  "message": "success",
  "data": {}
}
```
- **错误码**：
  - 0：成功
  - 4001：未认证
  - 4002：文件格式不支持或超出大小限制
  - 4003：无权限
  - 5000：服务器错误
  - 5001：AI 调用失败

## 核心接口列表

### 认证模块
| 方法 | 路径 | 说明 |
|------|------|------|
| POST | `/auth/register` | 用户注册 |
| POST | `/auth/login` | 用户登录，返回 JWT |
| POST | `/auth/refresh` | 刷新 token |

### 文案生成模块
| 方法 | 路径 | 说明 |
|------|------|------|
| POST | `/generate/session` | 创建生成会话（multipart，含图片） |
| POST | `/generate/titles` | 生成标题列表（SSE 流式，返回5个） |
| POST | `/generate/body` | 生成正文列表（SSE 流式，需传入选定标题，返回3个） |
| POST | `/generate/tags` | 生成标签列表（SSE 流式，需传入选定正文，返回5套） |
| POST | `/generate/merge` | 合并生成结果，返回最终文案 |
| POST | `/generate/confirm` | 用户满意，保存至数据库（含 image_urls） |
| POST | `/generate/regenerate` | 对某一步重新生成（自动清空该步及后续步骤数据） |

### 历史记录模块
| 方法 | 路径 | 说明 |
|------|------|------|
| GET | `/history/list` | 获取历史生成列表（分页） |
| GET | `/history/{id}` | 获取单条历史详情（含 image_urls） |
| PATCH | `/history/{id}/publish_url` | 填入发布链接 |

## `POST /generate/session` 详细规范（v1.3 变更）

**Content-Type: multipart/form-data**

| 字段名 | 类型 | 是否必填 | 说明 |
|--------|------|---------|------|
| data | string（JSON 序列化） | 必填 | 原 JSON 请求体序列化后传入 |
| images | file（可多个） | 选填 | 产品配图，最多 3 张，每张 ≤ 5MB，jpg/png/webp |

`data` 字段 JSON 结构：
```json
{
  "platform": "xiaohongshu",
  "mode": "auto",
  "input_info": {
    "product_name": "xxx",
    "brand": "xxx",
    "description": "xxx",
    "target_audience": "xxx",
    "key_selling_points": "xxx",
    "reference_style": "xxx"
  }
}
```

| 字段 | 类型 | 是否必填 |
|------|------|---------|
| product_name | string | 必填 |
| brand | string | 选填 |
| description | string | 必填 |
| target_audience | string | 必填 |
| key_selling_points | string | 必填 |
| reference_style | string | 选填 |

**响应：**
```json
{
  "code": 0,
  "data": {
    "session_id": "uuid",
    "image_urls": ["/uploads/uid/sid/uuid1.jpg", "/uploads/uid/sid/uuid2.jpg"]
  }
}
```

---

# 数据库设计

## 表：users
| 字段 | 类型 | 说明 |
|------|------|------|
| id | UUID | 主键 |
| username | VARCHAR(50) | 用户名，唯一 |
| email | VARCHAR(100) | 邮箱，唯一 |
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
| input_info | JSONB | 用户输入的原始信息（6个字段） |
| mode | VARCHAR(10) | auto（一键）/ manual（逐步） |
| status | VARCHAR(20) | pending / in_progress / completed / abandoned |
| created_at | TIMESTAMP | 创建时间 |
| completed_at | TIMESTAMP | 完成时间 |
| expired_at | TIMESTAMP | 超时时间（created_at + 10分钟） |

## 表：generation_steps
> 重新生成时 step_index 递增，旧记录 is_active 置 false 保留不删

| 字段 | 类型 | 说明 |
|------|------|------|
| id | UUID | 主键 |
| session_id | UUID | 关联会话 |
| step_type | VARCHAR(10) | title / body / tags |
| step_index | INT | 步骤序号（每次重新生成递增） |
| is_active | BOOLEAN | 是否为当前有效记录 |
| candidates | JSONB | 所有候选项列表 |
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
| tags | JSONB | 最终标签列表 |
| formatted_content | TEXT | 合并后的可发布格式文本 |
| image_urls | JSONB | 产品配图路径列表，例：["/uploads/..."] |
| publish_url | VARCHAR(500) | 发布后的链接（用户手动填入，可为空） |
| created_at | TIMESTAMP | 保存时间 |

---

# 业务流程设计

## 两种生成模式对比

| 节点 | 一键模式（auto） | 逐步模式（manual） |
|------|------|------|
| 标题生成 | 生成5个，自动取前2个 | 展示5个，等用户选择1个 |
| 正文生成 | 每个标题各生成1篇（共2篇） | 展示3个，等用户选择1个 |
| 标签生成 | 每篇正文各生成1套（共2套） | 展示5套，等用户选择1套 |
| 合并展示 | 流程结束后展示2套完整方案 | 实时合并展示，可随时重新生成某步 |
| AI 调用次数 | 5次（1+2+2） | 最少3次，每次重新生成+1次 |

## 图片在流程中的位置

```
用户上传 1-3 张产品图（随 /generate/session 一同提交）
    ↓
后端保存图片到 uploads/，返回 image_urls 给前端
前端将 image_urls 存入 Zustand session 状态
    ↓
正常进行文案生成流程（图片不参与 AI 生成逻辑）
    ↓
用户点击"满意" → /generate/confirm 将 image_urls 写入 published_contents
    ↓
历史详情页展示：图片 + 标题 + 正文 + 标签 = 完整素材包
```

## 一键模式流程

```
提交输入（含图片）
    ↓
生成5个标题（1次AI调用）→ 自动取[0][1]
    ↓
并行：标题[0]生成正文[0]，标题[1]生成正文[1]（2次AI调用）
    ↓
并行：正文[0]生成标签[0]，正文[1]生成标签[1]（2次AI调用）
    ↓
展示：方案A（标题[0]+正文[0]+标签[0]）/ 方案B（标题[1]+正文[1]+标签[1]）
```

## 逐步模式流程

```
提交输入（含图片）→ 生成5个标题 → 用户选1个
    ↓
带入选定标题 → 生成3篇正文 → 用户选1篇
    ↓
带入选定正文 → 生成5套标签 → 用户选1套
    ↓
合并展示最终文案
```

## 重新生成规则
重新生成某步时，**该步及其所有后续步骤的选择结果全部清空**，旧记录 `is_active = false` 保留。图片不受重新生成影响。

## 会话中断处理
会话创建时写入 `expired_at = created_at + 10分钟`，后端定时任务每5分钟扫描，将超时 `in_progress` 会话标记为 `abandoned`。

## AI 调用失败处理
每次调用 DeepSeek API 最多自动重试2次（重试次数从 `ai.yaml` 读取），均失败后返回错误提示，用户可手动触发该步重新生成。

---

# MCP Server 设计

MCP 版本只暴露纯工具函数，不维护用户状态，不处理图片。

## 工具函数列表

| 工具名 | 输入参数 | 输出 | 说明 |
|--------|----------|------|------|
| `generate_titles` | input_info, platform, count=5 | titles: string[] | 生成标题候选列表 |
| `generate_body` | input_info, selected_title, platform, count=3 | bodies: string[] | 生成正文候选列表 |
| `generate_tags` | input_info, selected_title, selected_body, platform, count=5 | tag_sets: string[][] | 生成标签方案列表 |
| `merge_content` | title, body, tags, platform | formatted: string | 合并为平台可发布格式 |

---

# 历史记录展示设计

## 列表页字段
| 字段 | 来源 |
|------|------|
| 生成时间 | published_contents.created_at |
| 产品名称 | published_contents.product_name |
| 平台 | published_contents.platform |
| 标题 | published_contents.title |
| 状态 | generation_sessions.status |

## 详情页字段
列表页全部字段 + **产品配图**（image_urls 渲染） + 正文、标签、发布链接（可手动编辑填入）

---

# MVP 开发计划

## 阶段一：基础搭建（预计 3-5 天）
- [ ] Docker Compose 环境搭建（仅后端 + PostgreSQL）
- [ ] SQLite 本地开发配置（零依赖启动）
- [ ] 三个配置文件初始版本（app.yaml / ai.yaml / prompts.yaml）
- [ ] 配置加载器实现（pydantic-settings 读 .env + YAML 读非敏感配置）
- [ ] 数据库建表（DDL + Alembic 迁移，含 image_urls 字段，兼容 SQLite/PG）
- [ ] 用户注册/登录接口（JWT）
- [ ] Expo 项目初始化（`npx create-expo-app mobile`）
- [ ] 移动端登录/注册页（Expo Router + React Native Paper）
- [ ] iOS 模拟器联调验证 JWT 认证流程

## 阶段二：文案生成核心流程（预计 5-7 天）
- [ ] DeepSeek API 封装（从 ai.yaml 读取 Key/模型/超时/重试参数）
- [ ] `file_service.py` 实现（图片格式校验、异步保存、路径生成、静态文件挂载）
- [ ] `/generate/session` 改为 multipart，处理图片上传并返回 image_urls
- [ ] 标题/正文/标签生成接口（SSE 流式，Prompt 从 prompts.yaml 读取）
- [ ] 重新生成接口（含下游数据清空逻辑）
- [ ] 合并接口 + 保存接口（confirm 时将 image_urls 写入 published_contents）
- [ ] 会话超时定时任务（10分钟，间隔从 app.yaml 读取）
- [ ] 移动端：逐步模式生成流程 UI（含图片选择与预览）
- [ ] 移动端：一键模式生成流程 UI（展示2套方案）

## 阶段三：完善与历史记录（预计 2-3 天）
- [ ] 历史记录列表/详情接口（详情含 image_urls）
- [ ] 发布链接填入接口
- [ ] 移动端历史记录页面（列表 + 详情，含图片展示）
- [ ] 主页功能入口（图片/视频入口标注"未开发"）

## 阶段四：MCP Server（可与阶段二并行，预计 2 天）
- [ ] 4 个工具函数实现（复用 ai.yaml / prompts.yaml）
- [ ] MCP Server 配置和联调测试

---

# 待跟进事项（非阻塞）
1. 小红书格式规范：字数上限、标签数量上限、是否有固定模板结构（待调研）
2. 真机打包时机：MVP 功能验证完成后配置 Apple Developer 证书和 XCode 签名
3. 生产图片存储：MVP 后迁移至 OSS，仅改 `file_service.py`
4. AI 图片生成（需求 B）：下一版本规划

---

# 参考文档
- prompt.md（原始需求文档）
- plan1.0.md（v1.0 技术方案）
- plan1.1.md（v1.1，Web 端基准版本）
- plan1.2.md（v1.2，iOS 迁移版本）
- front1.1.md（前端开发文档，含图片功能）
