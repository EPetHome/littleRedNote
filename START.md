# 启动指南

## 一、后端启动

```bash
cd /Users/Admin/Desktop/littleRedNote/backend
source .venv/bin/activate
uvicorn app.main:app --reload --host 0.0.0.0 --port 8000
```

启动后访问 http://localhost:8000/health 返回 `{"status":"ok"}` 即正常。

---

## 二、前端启动

**新开一个终端窗口：**

```bash
cd /Users/Admin/Desktop/littleRedNote/mobile
npx expo start --ios
```

按 `i` 键在 iOS 模拟器中打开，或扫码在 Expo Go App 中运行。

---

## 三、真机演示（iPhone）

1. iPhone 安装 **Expo Go**（App Store 免费）
2. 确保手机和电脑连同一个 WiFi
3. 查本机 IP 并配置：

```bash
ipconfig getifaddr en0   # 比如得到 192.168.31.175
```

编辑 `mobile/.env`：

```
EXPO_PUBLIC_API_URL=http://192.168.31.175:8000/api/v1
```

4. 启动后端 + 前端（分两个终端），前端用：

```bash
cd /Users/Admin/Desktop/littleRedNote/mobile
npx expo start
```

5. iPhone **自带相机**扫终端里的二维码，自动跳转 Expo Go 打开 App

> 换 WiFi 后 IP 会变，需重新修改 `.env` 并重启 Expo。
- ipconfig getifaddr en0
- EXPO_PUBLIC_API_URL=http://你的电脑IP:8000/api/v1

---

## 四、数据库说明

- 当前使用 SQLite（`backend/dev.db`），数据库迁移已是最新版本（`46527c1b4825`）
- 无需额外执行 `alembic upgrade head`

如需重建数据库：

```bash
cd /Users/Admin/Desktop/littleRedNote/backend
rm dev.db
source .venv/bin/activate
alembic upgrade head
```
