# 项目分析与技术方案 v1.1

## 说明
本文档在 v1.0 基础上整合全部追问回答，所有待确认项均已明确，可作为开发启动的基准文档。

## v1.0 → v1.1 变更记录
| 变更项 | v1.0 | v1.1 |
|--------|------|------|
| 前端框架 | Next.js 14 | Vite + React 18 |
| AI 调用 | Claude API | DeepSeek V4 |
| 缓存层 | Redis | 移除 |
| 本地开发数据库 | PostgreSQL（Docker） | SQLite（零配置） |
| 一键模式方案数 | 3 套 | 2 套 |
| 会话超时时间 | 30 分钟 | 10 分钟 |
| Prompt 管理 | 硬编码 | YAML 配置文件 |
| AI API 配置管理 | 代码/环境变量混用 | YAML 配置文件 + pydantic-settings |
| 用户输入字段 | 未定义 | 6 个字段（已明确） |
| 历史记录展示 | 5 个字段 | 8 个字段（含发布链接） |

---

# 技术选型

## 前端
- **框架**：Vite + React 18
- **UI 组件库**：Shadcn/ui + Tailwind CSS
- **状态管理**：Zustand
- **接口通信**：Axios + SSE（流式展示 AI 生成内容）
- **选型原因**：MVP 阶段无 SEO 需求，无需 SSR，Vite 启动快、配置极简；后续若出 ToC 产品再迁移 Next.js

## 后端
- **框架**：Python + FastAPI
- **AI 调用**：DeepSeek V4（配置从 YAML 文件读取）
- **认证**：JWT（access token + refresh token）
- **异步**：FastAPI 原生 async
- **配置管理**：敏感值（API Key、DB 密码）由 `pydantic-settings` 从 `.env` 读取；非敏感配置（模型名、超时、Prompt）由 YAML 文件管理，两者在 `config.py` 中统一暴露

## 数据库
- **本地开发**：SQLite（零配置，直接启动）
- **生产**：PostgreSQL 16（支持 JSONB，存储多方案候选结果）
- **ORM**：SQLAlchemy 2.0（async 模式，兼容 SQLite / PostgreSQL）
- **缓存**：无（Redis 移除，会话中间态直接存数据库）

## 部署（MVP 阶段）
- 本地开发：Docker Compose（前端 + 后端 + PostgreSQL）
- 生产：单机部署，Nginx 反向代理

---

# 配置文件设计

所有配置均从文件读取，敏感值（API Key、DB 密码）通过环境变量注入，不硬编码。

## 目录结构

```
backend/config/
├── app.yaml          # 应用基础配置
├── ai.yaml           # AI API 配置（模型、超时、重试等）
└── prompts.yaml      # 所有平台的 Prompt 模板
```

## app.yaml（应用基础配置）

> `secret_key` 和 `database.url` 不写在此文件，由 pydantic-settings 从 `.env` 读取。

```yaml
app:
  name: "littleRedNote"
  debug: false

auth:
  access_token_expire_minutes: 30
  refresh_token_expire_days: 7

session:
  timeout_minutes: 10       # 会话超时时间
  cleanup_interval_minutes: 5
```

## ai.yaml（AI API 配置）

> `api_key` 不写在此文件，由 pydantic-settings 从 `.env` 读取后在代码中注入。

```yaml
deepseek:
  base_url: "https://api.deepseek.com"
  model: "deepseek-chat"
  timeout_seconds: 30
  max_retries: 2
  retry_delay_seconds: 1

generation:
  title_count: 5        # 每次生成标题数量
  body_count: 3         # 每次生成正文数量
  tag_count: 5          # 每次生成标签方案数量
  auto_mode_pick: 2     # 一键模式自动取前N个标题
```

## prompts.yaml（Prompt 模板）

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

两层职责分离：

- **pydantic-settings**：负责敏感值，自动读取 `.env` 和系统环境变量，类型安全
- **YAML 文件**：负责非敏感配置，启动时加载，业务代码通过函数取值

```python
# backend/app/core/config.py
import yaml
from functools import lru_cache
from pydantic_settings import BaseSettings

# 敏感值：从 .env 或环境变量读取
class Settings(BaseSettings):
    secret_key: str
    database_url: str
    deepseek_api_key: str

    class Config:
        env_file = ".env"

@lru_cache
def get_settings() -> Settings:
    return Settings()

# 非敏感配置：从 YAML 读取
def _load_yaml(path: str) -> dict:
    with open(path, "r", encoding="utf-8") as f:
        return yaml.safe_load(f)

@lru_cache
def get_app_config() -> dict:
    return _load_yaml("config/app.yaml")

@lru_cache
def get_ai_config() -> dict:
    cfg = _load_yaml("config/ai.yaml")
    # 将敏感的 api_key 在此处注入，YAML 文件中不存储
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
├── frontend/                        # Vite + React 前端
│   ├── src/
│   │   ├── pages/
│   │   │   ├── auth/                # 登录/注册页
│   │   │   ├── dashboard/           # 主页（功能入口）
│   │   │   ├── generate/
│   │   │   │   └── copywriting/     # 文案生成流程页
│   │   │   └── profile/             # 个人页（历史记录）
│   │   ├── components/
│   │   │   ├── generate/            # 生成流程组件
│   │   │   └── ui/                  # 通用 UI 组件
│   │   └── lib/
│   │       ├── api.ts               # 接口封装
│   │       └── store.ts             # Zustand 状态
│   ├── index.html
│   └── vite.config.ts
│
├── backend/                         # FastAPI 后端
│   ├── app/
│   │   ├── api/
│   │   │   └── v1/
│   │   │       ├── auth.py          # 登录/注册接口
│   │   │       ├── generate.py      # 文案生成接口
│   │   │       └── history.py       # 历史记录接口
│   │   ├── core/
│   │   │   ├── config.py            # 统一配置加载器
│   │   │   └── security.py          # JWT 工具
│   │   ├── models/                  # SQLAlchemy 数据模型
│   │   ├── schemas/                 # Pydantic 请求/响应模型
│   │   ├── services/
│   │   │   ├── ai_service.py        # DeepSeek API 调用（从 ai.yaml 读取参数）
│   │   │   └── generate_service.py  # 文案生成业务逻辑
│   │   └── main.py
│   ├── config/
│   │   ├── app.yaml                 # 应用基础配置
│   │   ├── ai.yaml                  # AI API 配置
│   │   └── prompts.yaml             # Prompt 模板
│   ├── .env                         # 仅存敏感环境变量（API Key、DB 密码）
│   └── requirements.txt
│
├── mcp_server/                      # MCP 版本（纯工具函数）
│   ├── tools/
│   │   ├── generate_titles.py
│   │   ├── generate_body.py
│   │   └── generate_tags.py
│   └── server.py
│
└── docker-compose.yml
```

---

# 接口规范（Web 端统一规范）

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
- **错误码**：0 成功，4001 未认证，4003 无权限，5000 服务器错误，5001 AI 调用失败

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
| POST | `/generate/session` | 创建生成会话，返回 session_id |
| POST | `/generate/titles` | 生成标题列表（SSE 流式，返回5个） |
| POST | `/generate/body` | 生成正文列表（SSE 流式，需传入选定标题，返回3个） |
| POST | `/generate/tags` | 生成标签列表（SSE 流式，需传入选定正文，返回5套） |
| POST | `/generate/merge` | 合并生成结果，返回最终文案 |
| POST | `/generate/confirm` | 用户满意，保存至数据库 |
| POST | `/generate/regenerate` | 对某一步重新生成（自动清空该步及后续步骤数据） |

### 历史记录模块
| 方法 | 路径 | 说明 |
|------|------|------|
| GET | `/history/list` | 获取历史生成列表（分页） |
| GET | `/history/{id}` | 获取单条历史详情 |
| PATCH | `/history/{id}/publish_url` | 填入发布链接 |

## 用户输入信息结构（`/generate/session` 请求体）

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

---

# 数据库设计

## 表：users（用户表）
| 字段 | 类型 | 说明 |
|------|------|------|
| id | UUID | 主键 |
| username | VARCHAR(50) | 用户名，唯一 |
| email | VARCHAR(100) | 邮箱，唯一 |
| password_hash | VARCHAR(255) | 密码哈希 |
| avatar_url | VARCHAR(500) | 头像地址 |
| created_at | TIMESTAMP | 创建时间 |
| updated_at | TIMESTAMP | 更新时间 |

## 表：generation_sessions（生成会话表）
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

## 表：generation_steps（生成步骤结果表）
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

## 表：published_contents（最终发布内容表）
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

## 一键模式流程

```
提交输入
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
提交输入 → 生成5个标题 → 用户选1个
    ↓
带入选定标题 → 生成3篇正文 → 用户选1篇
    ↓
带入选定正文 → 生成5套标签 → 用户选1套
    ↓
合并展示最终文案
```

## 重新生成规则
重新生成某步时，**该步及其所有后续步骤的选择结果全部清空**，旧记录 `is_active = false` 保留。

## 会话中断处理
会话创建时写入 `expired_at = created_at + 10分钟`，后端定时任务每5分钟扫描，将超时 `in_progress` 会话标记为 `abandoned`。

## AI 调用失败处理
每次调用 DeepSeek API 最多自动重试2次（重试次数从 `ai.yaml` 读取），均失败后返回错误提示，用户可手动触发该步重新生成。

---

# MCP Server 设计

MCP 版本只暴露纯工具函数，不维护用户状态，状态由 Web 后端负责。
配置同样从配置文件读取（复用 `config/ai.yaml` 和 `config/prompts.yaml`）。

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
列表页全部字段 + 正文、标签、发布链接（可手动编辑填入）

> 注：小红书格式规范（字数上限、标签数量、固定模板）待调研后补充，`formatted_content` 暂存原始拼接内容。

---

# MVP 开发计划

## 阶段一：基础搭建（预计 3-5 天）
- [ ] Docker Compose 环境搭建（前端 + 后端 + PostgreSQL）
- [ ] SQLite 本地开发配置（零依赖启动）
- [ ] 三个配置文件初始版本（app.yaml / ai.yaml / prompts.yaml）
- [ ] 配置加载器实现（pydantic-settings 读 .env + YAML 读非敏感配置）
- [ ] 数据库建表（DDL + Alembic 迁移，兼容 SQLite/PG）
- [ ] 用户注册/登录接口（JWT）
- [ ] 前端登录/注册页

## 阶段二：文案生成核心流程（预计 5-7 天）
- [ ] DeepSeek API 封装（从 ai.yaml 读取 Key/模型/超时/重试参数）
- [ ] 标题/正文/标签生成接口（SSE 流式，Prompt 从 prompts.yaml 读取）
- [ ] 重新生成接口（含下游数据清空逻辑）
- [ ] 合并接口 + 保存接口
- [ ] 会话超时定时任务（10分钟，间隔从 app.yaml 读取）
- [ ] 前端：逐步模式生成流程 UI
- [ ] 前端：一键模式生成流程 UI（展示2套方案）

## 阶段三：完善与历史记录（预计 2-3 天）
- [ ] 历史记录列表/详情接口
- [ ] 发布链接填入接口
- [ ] 前端历史记录页面（列表 + 详情）
- [ ] 主页功能入口（图片/视频入口预留，标注"未开发"）

## 阶段四：MCP Server（可与阶段二并行，预计 2 天）
- [ ] 4 个工具函数实现（复用 ai.yaml / prompts.yaml）
- [ ] MCP Server 配置和联调测试

---

# 待跟进事项（非阻塞）
*1. 小红书格式规范：字数上限、标签数量上限、是否有固定模板结构
- 状态：待调研，不影响当前开发

---

# 参考文档
- prompt.md（原始需求文档）
- plan1.0.md（v1.0 技术方案及追问分析）
- append.md（追问回答）
