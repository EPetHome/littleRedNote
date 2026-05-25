# 项目分析与技术方案 v1.0

## 分析说明
本文档基于 prompt.md 的需求描述，给出 MVP 阶段的技术选型、架构设计、数据库设计及开发计划，供开发前参考对齐。

---

# 技术选型

## 前端
- **框架**：Vite + React 18（替代 Next.js，见下方追问分析）
- **UI 组件库**：Shadcn/ui + Tailwind CSS
- **状态管理**：Zustand（轻量，适合 MVP）
- **接口通信**：Axios + SSE（流式展示 AI 生成内容）
- **选型原因**：MVP 阶段无需 SSR，Vite + React 启动快、构建简单、学习曲线低；后续若有 SEO 需求再迁移 Next.js

## 后端
- **框架**：Python + FastAPI
- **AI 调用**：DeepSeek V4 flash
- **认证**：JWT（access token + refresh token）
- **异步任务**：FastAPI 原生 async，暂不引入 Celery
- **选型原因**：Python 的 AI/LLM 生态最成熟，FastAPI 性能接近 Go，接口文档自动生成（OpenAPI），方便后续 iOS/小程序对接

## 数据库
- **主库**：PostgreSQL 16
- **缓存**：Redis 7（会话缓存、生成任务状态）
- **ORM**：SQLAlchemy 2.0（async 模式）
- **选型原因**：PG 对 JSON 字段支持好，AI 生成的多方案结果可直接存 JSONB；Redis 缓存中间态，避免前端轮询打穿数据库

## 部署（MVP 阶段）
- 本地开发：Docker Compose（前端 + 后端 + PG 一键启动，Redis 暂时移除）
- 生产：暂定单机部署，Nginx 反向代理

---

# 项目架构

```
littleRedNote/
├── frontend/                  # Next.js 前端
│   ├── app/
│   │   ├── (auth)/            # 登录/注册页
│   │   ├── dashboard/         # 主页（功能入口）
│   │   ├── generate/
│   │   │   └── copywriting/   # 文案生成流程页
│   │   └── profile/           # 个人页（历史记录）
│   ├── components/
│   │   ├── generate/          # 生成流程组件
│   │   └── ui/                # 通用 UI 组件
│   └── lib/
│       ├── api.ts             # 接口封装
│       └── store.ts           # Zustand 状态
│
├── backend/                   # FastAPI 后端
│   ├── app/
│   │   ├── api/
│   │   │   ├── v1/
│   │   │   │   ├── auth.py        # 登录/注册接口
│   │   │   │   ├── generate.py    # 文案生成接口
│   │   │   │   └── history.py     # 历史记录接口
│   │   ├── core/
│   │   │   ├── config.py      # 配置读取（API Key 等）
│   │   │   └── security.py    # JWT 工具
│   │   ├── models/            # SQLAlchemy 数据模型
│   │   ├── schemas/           # Pydantic 请求/响应模型
│   │   ├── services/
│   │   │   ├── ai_service.py  # Claude API 调用封装
│   │   │   └── generate_service.py  # 文案生成业务逻辑
│   │   └── main.py
│   ├── .env                   # 配置文件（AI API Key、DB URL 等）
│   └── requirements.txt
│
├── mcp_server/                # MCP 版本（纯工具函数）
│   ├── tools/
│   │   ├── generate_titles.py
│   │   ├── generate_body.py
│   │   └── generate_tags.py
│   └── server.py
│
└── docker-compose.yml
```

---

# 接口规范（统一规范，供 Web/iOS/小程序共用）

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
- **错误码**：0 成功，4001 未认证，4003 无权限，5000 服务器错误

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
| POST | `/generate/titles` | 生成标题列表（SSE 流式） |
| POST | `/generate/body` | 生成正文列表（SSE 流式），需传入选定标题 |
| POST | `/generate/tags` | 生成标签列表（SSE 流式），需传入选定正文 |
| POST | `/generate/merge` | 合并生成结果，返回最终文案 |
| POST | `/generate/confirm` | 用户满意，保存至数据库 |
| POST | `/generate/regenerate` | 对某一步重新生成 |

### 历史记录模块
| 方法 | 路径 | 说明 |
|------|------|------|
| GET | `/history/list` | 获取历史生成列表（分页） |
| GET | `/history/{id}` | 获取单条历史详情 |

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
> 记录每一次文案生成的完整上下文

| 字段 | 类型 | 说明 |
|------|------|------|
| id | UUID | 主键 |
| user_id | UUID | 关联用户 |
| platform | VARCHAR(20) | 发布平台（xiaohongshu / 可扩展） |
| input_info | JSONB | 用户输入的原始信息 |
| mode | VARCHAR(10) | 生成模式：auto（一键）/ manual（逐步） |
| status | VARCHAR(20) | pending / in_progress / completed / abandoned |
| created_at | TIMESTAMP | 创建时间 |
| completed_at | TIMESTAMP | 完成时间 |

## 表：generation_steps（生成步骤结果表）
> 每一步（标题/正文/标签）的生成结果和用户选择

| 字段 | 类型 | 说明 |
|------|------|------|
| id | UUID | 主键 |
| session_id | UUID | 关联会话 |
| step_type | VARCHAR(10) | title / body / tags |
| step_index | INT | 步骤序号（支持重新生成，index 递增） |
| candidates | JSONB | 所有候选项列表 |
| selected_index | INT | 用户选中的候选项下标，NULL 表示未选 |
| selected_content | TEXT | 选中的具体内容（冗余存储，方便查询） |
| created_at | TIMESTAMP | 生成时间 |

## 表：published_contents（最终发布内容表）
> 用户点击满意后保存的最终文案

| 字段 | 类型 | 说明 |
|------|------|------|
| id | UUID | 主键 |
| user_id | UUID | 关联用户 |
| session_id | UUID | 关联会话 |
| platform | VARCHAR(20) | 发布平台 |
| title | VARCHAR(200) | 最终标题 |
| body | TEXT | 最终正文 |
| tags | JSONB | 最终标签列表 |
| formatted_content | TEXT | 合并后的可发布格式文本 |
| created_at | TIMESTAMP | 保存时间 |

---

# 业务流程设计

## 两种生成模式对比

| 节点 | 一键模式（auto） | 逐步模式（manual） |
|------|------|------|
| 标题生成 | 自动选第 1 个 | 展示 5 个，等用户选择 |
| 正文生成 | 自动选第 1 个 | 展示 3 个，等用户选择 |
| 标签生成 | 自动选第 1 个 | 展示 5 个，等用户选择 |
| 合并展示 | 流程结束后一次性展示 3 套方案 | 实时合并展示，可随时调整 |

## 状态流转

```
会话创建(pending)
    ↓
用户提交输入，开始生成(in_progress)
    ↓
标题生成 → [用户选择/自动选] → 正文生成 → [用户选择/自动选] → 标签生成 → [用户选择/自动选]
    ↓
合并内容展示
    ↓
用户满意 → 保存(completed)    用户放弃 → (abandoned)
    ↓
返回主页
```

## AI Prompt 设计原则
- 每步生成时，将用户原始输入 + 上一步选中结果一起传给 AI
- 标题 Prompt：强调小红书风格（吸引眼球、口语化、含数字/疑问）
- 正文 Prompt：结合标题展开，控制字数在 300-500 字，加入 Emoji
- 标签 Prompt：结合标题和正文，生成热门标签，格式为 `#标签`

---

# MCP Server 设计

MCP 版本只暴露纯工具函数，不维护用户状态，状态由 Web 后端负责。

## 工具函数列表

| 工具名 | 输入参数 | 输出 | 说明 |
|--------|----------|------|------|
| `generate_titles` | input_info, platform, count=5 | titles: string[] | 生成标题候选列表 |
| `generate_body` | input_info, selected_title, platform, count=3 | bodies: string[] | 生成正文候选列表 |
| `generate_tags` | input_info, selected_title, selected_body, platform, count=5 | tag_sets: string[][] | 生成标签方案列表 |
| `merge_content` | title, body, tags, platform | formatted: string | 合并为平台可发布格式 |

---

# MVP 开发计划

## 阶段一：基础搭建（预计 3-5 天）
- [ ] Docker Compose 环境搭建（PG + Redis + FastAPI + Next.js）
- [ ] 数据库初始化（建表 DDL + Alembic 迁移）
- [ ] 用户注册/登录接口（JWT）
- [ ] 前端登录/注册页

## 阶段二：文案生成核心流程（预计 5-7 天）
- [ ] DeepSeek API 封装（ai_service.py）
- [ ] 生成会话创建接口
- [ ] 标题/正文/标签生成接口（含 SSE 流式）
- [ ] 合并接口 + 保存接口
- [ ] 前端生成流程页面（逐步模式 UI）
- [ ] 前端一键生成模式

## 阶段三：完善与历史记录（预计 2-3 天）
- [ ] 历史记录列表/详情接口
- [ ] 前端历史记录页面
- [ ] 主页功能入口完善（图片/视频入口预留，标注未开发）

## 阶段四：MCP Server（可并行，预计 2 天）
- [ ] 4 个工具函数实现
- [ ] MCP Server 配置和测试


# 参考文档
- prompt.md（原始需求文档）
