# littleRedNote

一款基于 AI 的小红书风格内容生成 App。用户上传产品图片并填写简单信息，App 会自动生成爆款标题、正文、标签三件套，并可一键生成配套的"素人感"实拍图。

> 后端 FastAPI + 前端 Expo (React Native)，AI 文案使用 DeepSeek，AI 图片使用火山引擎豆包 Seedream 4.5（图生图）。

---

## 功能特性

- 📸 **图片上传**：最多 3 张产品图，自动校验格式与大小
- ✍️ **三段式文案生成**：标题（5 个）→ 正文（3 篇）→ 标签（5 套），全程 SSE 流式输出
- 🎨 **AI 配图生成**：基于上传图的图生图，生成自然真实的"素人博主"风格照片
- 🔀 **方案合并**：用户可任意组合标题/正文/标签生成最终方案
- 📚 **历史记录**：保存所有生成结果，可回查、补填发布链接
- 🔐 **JWT 认证**：注册/登录 + access/refresh token 机制

---

## 技术栈

| 层 | 技术 |
|---|---|
| 移动端 | Expo SDK 54 · React Native 0.81 · expo-router · Zustand · React Native Paper |
| 后端 | Python 3.9 · FastAPI 0.115 · SQLAlchemy 2.0 (async) · Alembic · Pydantic v2 |
| 数据库 | SQLite（开发） / PostgreSQL（生产，通过 asyncpg） |
| AI · 文案 | DeepSeek API（SSE 流式） |
| AI · 图片 | 火山引擎豆包 Seedream 4.5（图生图，OpenAI 兼容接口） |
| 鉴权 | JWT (python-jose) + bcrypt |

---

## 项目结构

```
littleRedNote/
├── backend/              # FastAPI 后端服务
│   ├── app/              # 应用代码（api / core / models / schemas / services）
│   ├── config/           # YAML 配置（app / ai / image / prompts）
│   ├── alembic/          # 数据库迁移
│   ├── uploads/          # 用户上传图片（gitignored）
│   ├── .env.example      # 后端环境变量模板
│   └── requirements.txt
│
├── mobile/               # Expo React Native 前端
│   ├── app/              # expo-router 页面（file-based routing）
│   ├── components/       # 复用组件
│   ├── lib/              # API 客户端、状态管理
│   ├── .env.example      # 前端环境变量模板
│   └── package.json
│
├── resource/             # 设计稿、接口文档、迭代计划
├── START.md              # 启动速查
└── README.md             # 你正在看的这个文件
```

---

## 快速开始

### 准备工作

- macOS / Linux / Windows
- Python 3.9+
- Node.js 18+
- iOS 真机调试需安装 **Expo Go** App（App Store 免费）

### 1. 克隆项目

```bash
git clone https://github.com/EPetHome/littleRedNote.git
cd littleRedNote
```

### 2. 启动后端

```bash
cd backend
python3.9 -m venv .venv
source .venv/bin/activate          # Windows: .venv\Scripts\activate
pip install -r requirements.txt

cp .env.example .env
# 编辑 .env，填入：
#   DEEPSEEK_API_KEY   申请：https://platform.deepseek.com/
#   VOLCANO_API_KEY    申请：https://console.volcengine.com/ark
#   SERVER_BASE_URL    本地用 ngrok / cpolar 等内网穿透工具的地址

alembic upgrade head
uvicorn app.main:app --reload --host 0.0.0.0 --port 8000
```

后端运行在 `http://localhost:8000`，交互式文档：`/docs`。

### 3. 启动前端（新开终端）

```bash
cd mobile
npm install

cp .env.example .env
# 编辑 .env，把 EXPO_PUBLIC_API_URL 改成你电脑的局域网 IP：
# Mac/Linux 查 IP：ipconfig getifaddr en0
# Windows 查 IP：ipconfig
# 例：EXPO_PUBLIC_API_URL=http://192.168.31.175:8000/api/v1

npx expo start --ios          # 在 iOS 模拟器中打开
# 或 npx expo start，然后用 iPhone 相机扫描二维码（需安装 Expo Go）
```

> ⚠️ 每次切换 WiFi，电脑局域网 IP 会变，需重新修改 `mobile/.env` 并重启 Expo。

详细启动步骤见 [START.md](START.md)。

---

## 环境变量

### 后端 `backend/.env`

| 变量 | 必填 | 说明 |
|---|---|---|
| `SECRET_KEY` | ✅ | JWT 签名密钥，生产环境务必改为强随机字符串 |
| `DATABASE_URL` | ✅ | 数据库连接串，默认 SQLite |
| `DEEPSEEK_API_KEY` | ✅ | DeepSeek API Key，用于文案生成 |
| `VOLCANO_API_KEY` | 可选 | 火山引擎 ARK Key，用于图片生成（关闭图生图时可不填） |
| `SERVER_BASE_URL` | 可选 | 服务器公网地址，图生图模式需要（将上传图拼成完整 URL 传给火山 API） |

### 前端 `mobile/.env`

| 变量 | 必填 | 说明 |
|---|---|---|
| `EXPO_PUBLIC_API_URL` | ✅ | 后端 API 地址（含 `/api/v1` 前缀） |

> 以 `EXPO_PUBLIC_` 开头的变量会被打包进客户端，**不要在前端 `.env` 中放任何密钥**。

---

## AI 图片生成开关

图片生成默认**关闭**（避免开发时产生 API 成本）。开启方法：

```yaml
# backend/config/image.yaml
enabled: 1                       # 改为 1 即开启
provider: "doubao_seedream"      # 默认使用豆包 Seedream
```

`image.yaml` 中预置了 6 家供应商配置（智谱 / 通义 / 混元 / OpenAI / Google / 火山），切换提供商只需修改 `provider` 字段并填入对应 API Key。详见 [backend/config/image.yaml](backend/config/image.yaml)。

---

## API 接口

所有接口前缀 `/api/v1`，认证接口外均需 `Authorization: Bearer <token>`。

| 模块 | 端点 |
|---|---|
| 认证 | `POST /auth/register`、`/auth/login`、`/auth/refresh` |
| 生成 | `POST /generate/session`、`/titles`、`/body`、`/tags`、`/merge`、`/confirm`、`/regenerate` |
| 历史 | `GET /history/list`、`/history/{id}`，`PATCH /history/{id}/publish_url` |

完整文档见 [backend/README.md](backend/README.md) 和接口规范 [resource/api-spec.md](resource/api-spec.md)。

---

## 数据库迁移

```bash
cd backend
source .venv/bin/activate

# 应用最新迁移
alembic upgrade head

# 生成新迁移
alembic revision --autogenerate -m "描述"

# 重建数据库（删库重来）
rm dev.db && alembic upgrade head
```

---

## 常见问题

**Q：iPhone 上 App 打不开 / 转圈？**
检查 `mobile/.env` 中的 IP 是不是当前 WiFi 下电脑的局域网 IP，且后端启动时用了 `--host 0.0.0.0`。

**Q：图片生成报错 / 不工作？**
确认 `backend/config/image.yaml` 中 `enabled: 1`，且 `.env` 中 `VOLCANO_API_KEY` 和 `SERVER_BASE_URL` 都已正确填写。本地开发需要用 ngrok / cpolar 等工具把 `localhost:8000` 映射到公网。

**Q：文案生成卡住、SSE 没数据？**
打开 `http://localhost:8000/docs` 测试 `/generate/titles` 接口，看是不是 DeepSeek key 失效或额度不足。

---

## 文档索引

- [START.md](START.md) — 启动速查
- [backend/README.md](backend/README.md) — 后端详细文档
- [resource/api-spec.md](resource/api-spec.md) — API 接口规范
- [resource/plan1.3.4.md](resource/plan1.3.4.md) — 最新迭代计划

---

## License

MIT
