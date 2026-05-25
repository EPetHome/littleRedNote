# 前端开发文档 v1.2.1 — littleRedNote iOS App

## 说明
本文档在 front1.2 基础上，优化生成页产品信息填写阶段：将 5 个手动输入字段改为 2 个输��框 + 4 组 Chip 选择 + 图片上传。其余页面（登录、主页、历史、个人页）无变化，不再重复。

## v1.2 → v1.2.1 变更记录
| 变更项 | v1.2 | v1.2.1 |
|--------|------|--------|
| 产品信息输入 | 5 个 TextInput 手动输入 | 2 个 TextInput + 4 组 Chip 选择 |
| 表单校验 | 5 个必填字段 | 2 个输入必填 + 4 组选择必选 |
| InputInfo 结构 | product_name, brand, description, target_audience, key_selling_points, reference_style | product_name, description, category, target_audience(list), content_style, tone |
| 图片上传 | 保留 | 保留，无变化 |

---

## 变更页面：生成页 `generate/copywriting.tsx`

### 阶段一：产品信息填写（重新设计）

```
[← 返回]  小红书文案

─── 产品信息 ───

  产品名称 *        [输入框，单行]
  一句话描述 *      [输入框，单行]

─── 产品类别（单选）───

  [美妆] [护肤] [食品] [数码] [服饰] [家居] [母婴] [运动]

─── 目标人群（最多选 3 个）───

  [学生党] [上班族] [宝妈] [健身人群] [美妆爱好者] [男生]

─── 内容风格（单选）───

  [种草测评] [日常分享] [干货教程] [好物推荐] [对比横评] [开箱体验]

─── 文案调性（单选）───

  [轻松��皮] [专业���性] [温暖治愈] [活力元气] [高级质感]

─── 产品配图（选填，最多 3 张）───

  [+ 添加图片]  [图片预览1]  [图片预览2]
  每张图片右上角显示 × 删除按钮

─── 生成方式 ───

  [一键生成]（主按钮，绿色胶囊，宽度占满）
  [逐步生成]（次按钮，描边白底，宽度占���）
```

---

### Chip 组件规范

**视觉样式：**
- 未选中：白色背景，浅灰边框，深灰文字
- 选中：主题绿（#00C896）背景，白色文字
- 圆角：16px
- 间距：横向 8px，纵向 8px
- 字号：13px

**交互行为：**

| 分组 | 选择方式 | 行为 |
|------|----------|------|
| 产品类别 | 单选 | 点击切换，同组互��� |
| 目标人群 | 多选（最多 3） | 点击切换选中态；已选 3 个时点击未选项不响应，Toast 提示"最多选 3 个" |
| 内���风格 | 单��� | 点击切换，同组互斥 |
| 文案调性 | 单选 | 点击切换，同组互斥 |

---

### 表单校验规则

| 字段 | 规则 | 错误提示 |
|------|------|----------|
| 产品名称 | 非空 | "请填写产品名称" |
| 一句话描述 | 非空 | "请填写产品描述" |
| 产品类别 | 必须选中 1 项 | "请选择产品类别" |
| 目标人群 | 必须选中 1-3 项 | "请选择���标人群" |
| 内容风�� | 必须选中 1 项 | "请选择内容风格" |
| 文案调性 | 必须选中 1 项 | "请选择文案调性" |

校验不通过时，对应分组标签显示红色错误提示文字。

---

### 提交数据结构

```typescript
// handleSubmit 中组装的 input_info
const input_info = {
  product_name: productName.trim(),
  description: description.trim(),
  category: selectedCategory,           // string
  target_audience: selectedAudiences,   // string[]
  content_style: selectedStyle,         // string
  tone: selectedTone,                   // string
}
```

提交时 FormData 结构不变：
```
data: JSON.stringify({ platform: 'xiaohongshu', mode: 'auto'|'manual', input_info })
images: File[]（可选）
```

---

### Chip 选项常量定义

```typescript
const CATEGORY_OPTIONS = ['美妆', '护肤', '食品', '数码', '服��', '家���', '母婴', '运动']
const AUDIENCE_OPTIONS = ['学生党', '上��族', '宝妈', '健身人群', '美妆爱好者', '��生']
const STYLE_OPTIONS = ['种草测评', '��常分享', '干货教程', '好物推���', '对比横评', '开箱体验']
const TONE_OPTIONS = ['轻��俏皮', '专业理性', '温暖治愈', '活力元气', '高级质感']
```

---

### State 变更

**移除：**
```typescript
const [brand, setBrand] = useState('')
const [targetAudience, setTargetAudience] = useState('')
const [keyPoints, setKeyPoints] = useState('')
const [refStyle, setRefStyle] = useState('')
```

**新增：**
```typescript
const [category, setCategory] = useState<string | null>(null)
const [audiences, setAudiences] = useState<string[]>([])
const [contentStyle, setContentStyle] = useState<string | null>(null)
const [tone, setTone] = useState<string | null>(null)
```

**保留不变：**
```typescript
const [productName, setProductName] = useState('')
const [description, setDescription] = useState('')
const [imageUris, setLocalImageUris] = useState<string[]>([])
```

---

### Zustand Store 变更

`InputInfo` 接口更新：

```typescript
interface InputInfo {
  product_name: string
  description: string
  category: string
  target_audience: string[]
  content_style: string
  tone: string
}
```

---

## 未变更部分

以下页面和功能与 front1.2 完全一致，不再重复：
- 登录页 / 注册页
- 主页
- 生成页阶段二（Tab 切换、文案生成、图片生成）
- 生成页阶段三（总览、保存）
- 历史列表页
- 历史详情页
- 个人页 / 设置页
- 图片生成轮询逻辑
- 通用交互规范
- 接口对接速查

---

## 参考文档
- plan1.3.3.md：v1.3.3 技术方案（输入表单 Chip 化）
- front1.2.md：前端文档 v1.2（完整版，含所有页面规范）
