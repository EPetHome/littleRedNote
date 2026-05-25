# 前后端数据格式规范文档
# littleRedNote — iOS App × FastAPI 后端

> 基于 front1.2.md（前端文档 v1.2）与 plan1.3.2.md（技术方案 v1.3.2）整合生成。
> 本文档为唯一接口约定来源，前后端均以此为准。

---

## 目录

1. [全局约定](#1-全局约定)
2. [认证接口](#2-认证接口)
3. [生成会话接口](#3-生成会话接口)
4. [SSE 流式接口](#4-sse-流式接口)
5. [历史记录接口](#5-历史记录接口)
6. [错误码总表](#6-错误码总表)
7. [数据库表结构](#7-数据库表结构)
8. [前端 Zustand Store 结构](#8-前端-zustand-store-结构)
9. [文件上传约束](#9-文件上传约束)

---

## 1. 全局约定

### Base URL
```
/api/v1
```

### 请求头
```
Authorization: Bearer <JWT access token>   # 除登录/注册外，所有接口必须携带
Content-Type: <见各接口说明>
```

### 统一响应结构

**成功**
```json
{
  "code": 0,
  "message": "success",
  "data": {}
}
```

**失败**
```json
{
  "code": 5000,
  "message": "AI 服务暂时不可用",
  "data": null
}
```

> `data` 字段在失败时可为 `null`，前端统一读取 `message` 字段做 Toast 提示。

### 分页结构（列表接口通用）
```json
{
  "code": 0,
  "data": {
    "items": [],
    "total": 100,
    "page": 1,
    "page_size": 20,
    "has_more": true
  }
}
```

---

## 2. 认证接口

所有认证接口 `Content-Type: application/json`，无需 Authorization 头。

### 2.1 POST `/auth/register` — 用户注册

**请求体**
```json
{
  "username": "string",
  "password": "string"
}
```

| 字段 | 类型 | 必填 | 校验规则 |
|------|------|------|---------|
| username | string | 是 | ≥ 8 字符，同时含字母和数字，唯一性由后端校验 |
| password | string | 是 | ≤ 10 字符，同时含字母和数字 |

**响应 `data`**
```json
{
  "message": "注册成功，请登录"
}
```

**失败场景**

| 场景 | code | message 示例 |
|------|------|-------------|
| 用户名已存在 | 4001 | "用户名已被使用" |
| 字段格式不符 | 4001 | "密码须同时包含字母和数字" |

---

### 2.2 POST `/auth/login` — 用户登录

**请求体**
```json
{
  "username": "string",
  "password": "string"
}
```

**响应 `data`**
```json
{
  "access_token": "eyJhbGci...",
  "refresh_token": "eyJhbGci...",
  "token_type": "bearer",
  "username": "string"
}
```

| 字段 | 说明 |
|------|------|
| access_token | JWT，有效期 30 分钟 |
| refresh_token | JWT，有效期 7 天 |
| username | 前端存入 Zustand，显示在个人页 |

---

### 2.3 POST `/auth/refresh` — 刷新 Token

**请求体**
```json
{
  "refresh_token": "string"
}
```

**响应 `data`**
```json
{
  "access_token": "eyJhbGci...",
  "token_type": "bearer"
}
```

> refresh_token 过期（401）时，前端清除 Zustand token，replace 跳转登录页。

---

## 3. 生成会话接口

### 3.1 POST `/generate/session` — 创建生成会话（含图片上传）

**Content-Type: `multipart/form-data`**

| 字段名 | 类型 | 必填 | 说明 |
|--------|------|------|------|
| data | string（JSON 序列化） | 是 | 见下方 JSON 结构 |
| images | file（可多个） | 否 | 产品配图，最多 3 张，每张 ≤ 5 MB，格式 jpg/png/webp |

`data` 字段 JSON 结构：
```json
{
  "platform": "xiaohongshu",
  "mode": "auto",
  "input_info": {
    "product_name": "string",
    "brand": "string",
    "description": "string",
    "target_audience": "string",
    "key_selling_points": "string",
    "reference_style": "string"
  }
}
```

| 字段 | 类型 | 必填 | 说明 |
|------|------|------|------|
| platform | string | 是 | 固定值 `xiaohongshu` |
| mode | string | 是 | `auto`（一键）或 `manual`（逐步） |
| input_info.product_name | string | 是 | 产品名称 |
| input_info.brand | string | 否 | 品牌 |
| input_info.description | string | 是 | 产品描述 |
| input_info.target_audience | string | 是 | 目标人群 |
| input_info.key_selling_points | string | 是 | 核心卖点 |
| input_info.reference_style | string | 否 | 参考风格 |

**响应 `data`**
```json
{
  "session_id": "uuid-string",
  "image_urls": [
    "/uploads/uid/sid/uuid1.jpg"
  ],
  "image_gen_status": "pending"
}
```

| 字段 | 说明 |
|------|------|
| image_urls | 用户上传的原图路径，为空数组表示未上传 |
| image_gen_status | `pending`（API 已配置，后台任务已启动）/ `not_configured`（API Key 未填写） |

> 前端收到后：将 `session_id`、`image_urls`、`image_gen_status` 存入 Zustand store。
> 若 `image_gen_status` 为 `pending`，立即在图片 Tab 启动轮询。

---

### 3.2 GET `/generate/session/{session_id}/image_status` — 查询图片生成状态

前端每 3 秒轮询一次，直到 status 为 `done` 或 `failed`。

**响应 `data`**
```json
{
  "session_id": "uuid-string",
  "image_gen_status": "done",
  "ai_image_urls": [
    "/uploads/uid/sid/ai_generated/uuid.png"
  ]
}
```

| image_gen_status | 含义 | 前端行为 |
|-----------------|------|---------|
| not_configured | API Key 未配置 | 显示"生图 API 未配置"，停止轮询 |
| pending | 已提交，等待执行 | 显示 loading，继续轮询 |
| generating | 生成中 | 显示 loading，继续轮询 |
| done | 生成完成 | 更新 aiImageUrls，停止轮询 |
| failed | 生成失败 | 显示失败态 + "点击重试"，停止轮询 |

---

### 3.3 POST `/generate/session/{session_id}/regenerate_image` — 重新生成图片

**Content-Type: `application/json`**（无请求体）

**响应 `data`**
```json
{
  "session_id": "uuid-string",
  "image_gen_status": "pending"
}
```

> 前端收到后，将 imageGenStatus 重置为 `pending`，重新启动轮询。

---

### 3.4 POST `/generate/titles` — 生成标题（SSE）

**Content-Type: `application/json`**

**请求体**
```json
{
  "session_id": "uuid-string"
}
```

**响应** 见 [第 4 节 SSE 格式](#4-sse-流式接口)，共 5 个候选项。

---

### 3.5 POST `/generate/body` — 生成正文（SSE）

**Content-Type: `application/json`**

**请求体**
```json
{
  "session_id": "uuid-string",
  "selected_title": "string"
}
```

| 字段 | 必填 | 说明 |
|------|------|------|
| session_id | 是 | 当前会话 ID |
| selected_title | 是 | 用户从标题候选项中选中的内容 |

**响应** SSE，共 3 个候选项。

---

### 3.6 POST `/generate/tags` — 生成标签（SSE）

**Content-Type: `application/json`**

**请求体**
```json
{
  "session_id": "uuid-string",
  "selected_title": "string",
  "selected_body": "string"
}
```

**响应** SSE，共 5 套标签方案。

---

### 3.7 POST `/generate/merge` — 合并生成结果

**Content-Type: `application/json`**

**请求体**
```json
{
  "session_id": "uuid-string"
}
```

**响应 `data`**
```json
{
  "proposals": [
    {
      "index": 0,
      "title": "string",
      "body": "string",
      "tags": ["#标签1", "#标签2", "#标签3"],
      "formatted_content": "string"
    },
    {
      "index": 1,
      "title": "string",
      "body": "string",
      "tags": ["#标签A", "#标签B"],
      "formatted_content": "string"
    }
  ]
}
```

> `auto` 模式返回 2 个方案；`manual` 模式返回 1 个方案。

---

### 3.8 POST `/generate/confirm` — 确认保存

**Content-Type: `application/json`**

**请求体**
```json
{
  "session_id": "uuid-string",
  "selected_index": 0
}
```

| 字段 | 类型 | 必填 | 说明 |
|------|------|------|------|
| session_id | string | 是 | 当前会话 ID |
| selected_index | int | 是 | auto 模式选中方案的下标；manual 模式固定传 `0` |

**响应 `data`**
```json
{
  "published_content_id": "uuid-string"
}
```

> 后端将 `image_urls` 和 `ai_image_urls`（来自 session）一并写入 `published_contents` 表。
> 前端收到后跳转至 `history/[published_content_id]`。

---

### 3.9 POST `/generate/regenerate` — 重新生成文案步骤

**Content-Type: `application/json`**

**请求体**
```json
{
  "session_id": "uuid-string",
  "step": "title"
}
```

| `step` 值 | 重新生成的步骤 | 同时清空 |
|----------|--------------|---------|
| `title` | 标题 | 标题、正文、标签的所有已选结果 |
| `body` | 正文 | 正文、标签的所有已选结果 |
| `tags` | 标签 | 标签的所有已选结果 |

**响应** 同对应 SSE 接口。

---

## 4. SSE 流式接口

所有生成接口（titles / body / tags）均以 SSE 流式返回。

### 连接方式

前端使用 `react-native-sse`，携带 Authorization 头发起 POST 请求。

### 事件格式

```
data: {"event": "chunk", "index": 0, "content": "这款"}

data: {"event": "chunk", "index": 0, "content": "这款产品"}

data: {"event": "candidate_done", "index": 0, "content": "这款产品真的绝绝子！🔥"}

data: {"event": "candidate_done", "index": 1, "content": "姐妹冲！超好用的小秘密"}

data: {"event": "all_done"}
```

### 事件类型说明

| event | 说明 | 关键字段 |
|-------|------|---------|
| `chunk` | 候选项流式字符片段（逐字追加） | `index`（候选项序号）、`content`（当前片段） |
| `candidate_done` | 单个候选项生成完毕 | `index`、`content`（完整内容） |
| `all_done` | 当前步骤全部候选项生成完毕 | — |
| `error` | 生成出错 | `message`（错误信息） |

### 前端渲染规则

- 收到 `chunk`：按 `index` 找到对应候选项区域，将 `content` 追加到已有文本。
- 收到 `candidate_done`：用 `content` 覆盖对应候选项（避免拼接误差），该项变为可选状态。
- 收到 `all_done`：全部候选项可被选择，"继续"按钮激活。
- 生成中（未收到 `all_done`）：显示 loading 态，"继续"按钮置灰不可点。
- 收到 `error`：Toast 显示 `message`，提示用户重新生成。

---

## 5. 历史记录接口

### 5.1 GET `/history/list` — 历史记录列表（分页）

**Query 参数**

| 参数 | 类型 | 默认值 | 说明 |
|------|------|--------|------|
| page | int | 1 | 页码 |
| page_size | int | 20 | 每页条数 |

**响应 `data`**
```json
{
  "items": [
    {
      "id": "uuid-string",
      "product_name": "string",
      "platform": "xiaohongshu",
      "title": "string",
      "status": "completed",
      "created_at": "2026-05-15T10:00:00Z"
    }
  ],
  "total": 42,
  "page": 1,
  "page_size": 20,
  "has_more": true
}
```

---

### 5.2 GET `/history/{id}` — 历史记录详情

**响应 `data`**
```json
{
  "id": "uuid-string",
  "product_name": "string",
  "platform": "xiaohongshu",
  "status": "completed",
  "title": "string",
  "body": "string",
  "tags": ["#标签1", "#标签2", "#标签3"],
  "formatted_content": "string",
  "image_urls": [
    "/uploads/uid/sid/uuid1.jpg"
  ],
  "ai_image_urls": [
    "/uploads/uid/sid/ai_generated/uuid.png"
  ],
  "publish_url": "https://www.xiaohongshu.com/...",
  "created_at": "2026-05-15T10:00:00Z"
}
```

| 字段 | 说明 |
|------|------|
| image_urls | 用户上传原图，为空 `[]` 时前端隐藏原图区域 |
| ai_image_urls | AI 生成图，为空 `[]` 时前端隐藏 AI 图区域 |
| publish_url | 可为 `null`，表示用户尚未填写 |
| tags | 字符串数组，每项已含 `#` 前缀 |

---

### 5.3 PATCH `/history/{id}/publish_url` — 填入发布链接

**Content-Type: `application/json`**

**请求体**
```json
{
  "publish_url": "https://www.xiaohongshu.com/explore/xxxxxx"
}
```

**响应 `data`**
```json
{
  "publish_url": "https://www.xiaohongshu.com/explore/xxxxxx"
}
```

---

## 6. 错误码总表

| code | HTTP 状态码 | 含义 | 前端处理 |
|------|------------|------|---------|
| 0 | 200 | 成功 | 正常处理 `data` |
| 4001 | 400 | 参数错误 / 业务校验失败 | Toast 显示 `message` |
| 4002 | 400 | 文件格式不支持或超出大小限制 | Toast 显示 `message` |
| 4003 | 403 | 无权限 | Toast 提示 |
| 4004 | 401 | 未认证 / token 无效 | 清除 Zustand token，replace 跳转登录页 |
| 4005 | 401 | token 已过期 | 尝试 refresh；refresh 失败则同 4004 |
| 5000 | 500 | 服务器内部错误 | Toast "服务异常，请稍后重试" |
| 5001 | 502 | AI 调用失败 | Toast 显示 `message`，显示"重新生成"入口 |

---

## 7. 数据库表结构

### 7.1 users

| 字段 | 类型 | 说明 |
|------|------|------|
| id | UUID PK | 主键 |
| username | VARCHAR(50) UNIQUE | 用户名 |
| email | VARCHAR(100) UNIQUE | 邮箱（可为空） |
| password_hash | VARCHAR(255) | 密码哈希 |
| avatar_url | VARCHAR(500) | 头像地址（可为空） |
| created_at | TIMESTAMP | 创建时间 |
| updated_at | TIMESTAMP | 更新时间 |

---

### 7.2 generation_sessions

| 字段 | 类型 | 说明 |
|------|------|------|
| id | UUID PK | 主键 |
| user_id | UUID FK | 关联 users.id |
| platform | VARCHAR(20) | `xiaohongshu` |
| mode | VARCHAR(10) | `auto` / `manual` |
| input_info | JSONB | 6 个输入字段 |
| status | VARCHAR(20) | `pending` / `in_progress` / `completed` / `abandoned` |
| image_urls | JSON | 用户上传的原图路径列表 |
| **ai_image_urls** | **JSON** | **AI 生成图本地路径列表** |
| **image_gen_status** | **VARCHAR(20)** | **图片生成状态（not_configured/pending/generating/done/failed）** |
| created_at | TIMESTAMP | 创建时间 |
| completed_at | TIMESTAMP | 完成时间（可为空） |
| expired_at | TIMESTAMP | `created_at + 10分钟` |

---

### 7.3 generation_steps

| 字段 | 类型 | 说明 |
|------|------|------|
| id | UUID PK | 主键 |
| session_id | UUID FK | 关联 generation_sessions.id |
| step_type | VARCHAR(10) | `title` / `body` / `tags` |
| step_index | INT | 每次重新生成递增 |
| is_active | BOOLEAN | 当前有效记录标记 |
| candidates | JSONB | 所有候选项列表 |
| selected_index | INT | 用户选中的候选项下标（`null` 表示未选） |
| selected_content | TEXT | 用户选中的具体内容 |
| created_at | TIMESTAMP | 生成时间 |

---

### 7.4 published_contents

| 字段 | 类型 | 说明 |
|------|------|------|
| id | UUID PK | 主键 |
| user_id | UUID FK | 关联 users.id |
| session_id | UUID FK | 关联 generation_sessions.id |
| platform | VARCHAR(20) | 发布平台 |
| product_name | VARCHAR(100) | 产品名称（冗余存储） |
| title | VARCHAR(200) | 最终标题 |
| body | TEXT | 最终正文 |
| tags | JSONB | 最终标签数组 |
| formatted_content | TEXT | 拼合后的可发布文本 |
| image_urls | JSONB | 用户上传原图路径，无图时为 `[]` |
| **ai_image_urls** | **JSONB** | **AI 生成图路径，无图时为 `[]`** |
| publish_url | VARCHAR(500) | 用户手动填入的发布链接（可为空） |
| created_at | TIMESTAMP | 保存时间 |

---

## 8. 前端 Zustand Store 结构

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
  imageUris: string[]           // 本地图片 URI，上传前预览用
  imageUrls: string[]           // 服务端返回的原图路径
  steps: GenerationSteps

  // AI 图片生成状态
  imageGenStatus: ImageGenStatus
  aiImageUrls: string[]
  imagePollingTimer: ReturnType<typeof setInterval> | null

  // Actions
  setSession: (
    sessionId: string,
    mode: 'auto' | 'manual',
    inputInfo: InputInfo,
    imageUrls: string[],
    imageGenStatus: ImageGenStatus,
  ) => void
  setImageUris: (uris: string[]) => void
  setImageGenResult: (status: ImageGenStatus, aiImageUrls?: string[]) => void
  setImagePollingTimer: (timer: ReturnType<typeof setInterval> | null) => void
  resetSession: () => void
}
```

---

## 9. 文件上传约束

| 约束项 | 规则 |
|--------|------|
| 单次最多张数 | 3 张（用户原图） |
| 单张大小上限 | 5 MB |
| 支持格式 | `jpg` / `jpeg` / `png` / `webp` |
| 原图存储路径 | `uploads/{user_id}/{session_id}/{uuid4}.{ext}` |
| AI 生成图存储路径 | `uploads/{user_id}/{session_id}/ai_generated/{uuid4}.png` |
| 静态文件访问 | 后端挂载 `/uploads` 静态路由，直接 GET 访问 |
| 超出数量时 | 前端隐藏"添加图片"按钮（已达 3 张） |
| 格式不符时 | Toast 提示"仅支持 jpg、png、webp 格式" |
| 大小超限时 | Toast 提示"每张图片不超过 5MB" |

---

## 附录：接口速查表

| 功能 | 方法 | 路径 | Content-Type |
|------|------|------|-------------|
| 用户注册 | POST | `/auth/register` | application/json |
| 用户登录 | POST | `/auth/login` | application/json |
| 刷新 token | POST | `/auth/refresh` | application/json |
| 创建生成会话（含图片） | POST | `/generate/session` | multipart/form-data |
| 查询图片生成状态 | GET | `/generate/session/{id}/image_status` | — |
| 重新生成图片 | POST | `/generate/session/{id}/regenerate_image` | application/json |
| 生成标题（SSE） | POST | `/generate/titles` | application/json |
| 生成正文（SSE） | POST | `/generate/body` | application/json |
| 生成标签（SSE） | POST | `/generate/tags` | application/json |
| 合并生成结果 | POST | `/generate/merge` | application/json |
| 确认保存 | POST | `/generate/confirm` | application/json |
| 重新生成文案步骤 | POST | `/generate/regenerate` | application/json |
| 历史记录列表 | GET | `/history/list` | — |
| 历史记录详情 | GET | `/history/{id}` | — |
| 填入发布链接 | PATCH | `/history/{id}/publish_url` | application/json |
