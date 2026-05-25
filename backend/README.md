# littleRedNote — 后端服务

基于 FastAPI + SQLAlchemy 的异步 REST API，为 littleRedNote iOS App 提供认证、AI 内容生成和历史记录管理功能。

---

## 技术栈

| 组件 | 版本 |
|------|------|
| Python | 3.9 |
| FastAPI | 0.115 |
| SQLAlchemy (async) | 2.0 |
| SQLite / aiosqlite | 开发环境 |
| Alembic | 1.13 |
| Pydantic v2 | 2.9 |
| AI 服务 | DeepSeek API（SSE 流式） |

---

## 目录结构

```
backend/
├── app/
│   ├── api/
│   │   ├── deps.py              # JWT 鉴权依赖
│   │   └── v1/
│   │       ├── auth.py          # 认证接口
│   │       ├── generate.py      # 生成会话接口
│   │       └── history.py       # 历史记录接口
│   ├── core/
│   │   ├── config.py            # 配置加载（YAML + .env）
│   │   ├── database.py          # AsyncSession 工厂
│   │   ├── exceptions.py        # AppError 业务异常
│   │   ├── responses.py         # ok() / fail() 统一响应
│   │   └── security.py          # bcrypt 密码 + JWT
│   ├── models/                  # SQLAlchemy ORM 模型
│   │   ├── user.py
│   │   ├── session.py           # generation_sessions
│   │   ├── step.py              # generation_steps
│   │   └── content.py           # published_contents
│   ├── schemas/                 # Pydantic 请求/响应模型
│   │   ├── auth.py
│   │   ├── generate.py
│   │   └── history.py
│   ├── services/
│   │   ├── ai_service.py        # DeepSeek SSE 封装
│   │   ├── file_service.py      # 图片校验与存储
│   │   └── generate_service.py  # 生成会话业务逻辑
│   └── main.py                  # FastAPI 入口
├── config/
│   ├── app.yaml                 # 应用参数（上传限制、Token 有效期）
│   ├── ai.yaml                  # DeepSeek 参数（模型、超时、重试）
│   └── prompts.yaml             # 各步骤 Prompt 模板
├── alembic/                     # 数据库迁移
├── uploads/                     # 用户上传图片（静态文件）
├── .env.example
└── requirements.txt
```

---

## 快速开始

### 1. 创建虚拟环境并安装依赖

```bash
cd backend
python3.9 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
```

### 2. 配置环境变量

```bash
cp .env.example .env
```

编辑 `.env`：

```env
SECRET_KEY=your-secret-key-change-this-in-production
DATABASE_URL=sqlite+aiosqlite:///./dev.db
DEEPSEEK_API_KEY=sk-xxxxxxxxxxxxxxxx
```

### 3. 初始化数据库

```bash
alembic upgrade head
```

### 4. 启动服务

```bash
uvicorn app.main:app --reload
```

服务默认运行在 `http://127.0.0.1:8000`。

- 交互文档：`http://127.0.0.1:8000/docs`
- 健康检查：`http://127.0.0.1:8000/health`

---

## 接口一览

所有接口前缀为 `/api/v1`，除认证接口外均需携带 `Authorization: Bearer <token>`。

### 认证

| 方法 | 路径 | 说明 |
|------|------|------|
| POST | `/auth/register` | 用户注册 |
| POST | `/auth/login` | 用户登录，返回 access/refresh token |
| POST | `/auth/refresh` | 刷新 access token |

### 生成会话

| 方法 | 路径 | 说明 |
|------|------|------|
| POST | `/generate/session` | 创建会话，上传图片（multipart/form-data） |
| POST | `/generate/titles` | 生成标题（SSE 流式，5 个候选） |
| POST | `/generate/body` | 生成正文（SSE 流式，3 个候选） |
| POST | `/generate/tags` | 生成标签（SSE 流式，5 套方案） |
| POST | `/generate/merge` | 合并生成结果，返回方案列表 |
| POST | `/generate/confirm` | 确认方案，写入历史记录 |
| POST | `/generate/regenerate` | 重新生成指定步骤 |

### 历史记录

| 方法 | 路径 | 说明 |
|------|------|------|
| GET | `/history/list` | 历史记录列表（分页） |
| GET | `/history/{id}` | 历史记录详情 |
| PATCH | `/history/{id}/publish_url` | 填入发布链接 |

---

## SSE 事件格式

生成类接口（titles / body / tags）均返回 `text/event-stream`，每行格式：

```
data: {"event": "chunk", "index": 0, "content": "..."}

data: {"event": "candidate_done", "index": 0, "content": "完整候选项内容"}

data: {"event": "all_done"}
```

| event | 说明 |
|-------|------|
| `chunk` | 流式字符片段，按 `index` 追加到对应候选项 |
| `candidate_done` | 单个候选项完整内容，用于覆盖替换 |
| `all_done` | 当前步骤全部候选项生成完毕 |
| `error` | 生成失败，附 `message` 字段 |

---

## 数据库表结构

| 表名 | 说明 |
|------|------|
| `users` | 用户账号 |
| `generation_sessions` | 生成会话（含输入信息、模式、状态） |
| `generation_steps` | 各步骤生成结果与用户选择记录 |
| `published_contents` | 用户确认保存的最终内容 |

---

## 图片存储

上传图片保存至 `uploads/{user_id}/{session_id}/{uuid}.{ext}`，通过 `/uploads/...` 静态路由直接访问。

限制：最多 3 张，单张 ≤ 5 MB，支持格式 jpg / png / webp。

---

## 错误码

| code | HTTP | 含义 |
|------|------|------|
| 0 | 200 | 成功 |
| 4001 | 400 | 参数错误 / 业务校验失败 |
| 4002 | 400 | 文件格式或大小不合规 |
| 4003 | 403 | 无权限 |
| 4004 | 401 | token 无效 |
| 4005 | 401 | token 已过期 |
| 5000 | 500 | 服务器内部错误 |
| 5001 | 502 | AI 调用失败 |
