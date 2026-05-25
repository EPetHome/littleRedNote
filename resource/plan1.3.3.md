# 项目分析与技术方案 v1.3.3

## 说明
本文档在 v1.3.2 基础上，优化产品信息输入方式：将原先 5 个手动输入字段改为 2 个输入框 + 4 组 Chip 选择，降低用户输入成本。本次变更仅涉及输入表单相关的 schema 和格式化逻辑，不影响生成流程和图片功能。

## v1.3.2 → v1.3.3 变更记录
| 变更项 | v1.3.2 | v1.3.3 |
|--------|--------|--------|
| 用户输入方式 | 5 个手动输入字段 | 2 个输入 + 4 组 Chip 选择 |
| InputInfo schema | product_name, brand, description, target_audience, key_selling_points, reference_style | product_name, description, category, target_audience(list), content_style, tone |
| ai_service 格式化 | 6 字段中文映射 | 6 字段新映射（target_audience 用逗号拼接） |
| 前端表单 | 5 个 TextInput + 图片上传 | 2 个 TextInput + 4 组 Chip + 图片上传 |

---

# 变更详情

## 1. 后端 Schema 变更

### 文件：`backend/app/schemas/generate.py`

**变更前：**
```python
class InputInfo(BaseModel):
    product_name: str
    brand: Optional[str] = None
    description: str
    target_audience: str
    key_selling_points: str
    reference_style: Optional[str] = None
```

**变更后：**
```python
class InputInfo(BaseModel):
    product_name: str
    description: str
    category: str
    target_audience: List[str]
    content_style: str
    tone: str
```

**字段说明：**

| 字段 | 类型 | 输入方式 | 说明 |
|------|------|----------|------|
| product_name | str | 手动输入 | 产品名称，必填 |
| description | str | 手动输入 | 一句话描述，必填 |
| category | str | 单选 Chip | 产品类别 |
| target_audience | List[str] | 多选 Chip（最多3） | 目标人群 |
| content_style | str | 单选 Chip | 内容风格 |
| tone | str | 单选 Chip | 文案调性 |

---

## 2. 后端 AI 格式化变更

### 文件：`backend/app/services/ai_service.py`

**变更前：**
```python
def _format_input_info(info: dict) -> str:
    fields = [
        ("product_name", "产品名称"),
        ("brand", "品牌"),
        ("description", "产品描述"),
        ("target_audience", "目标人群"),
        ("key_selling_points", "核心卖点"),
        ("reference_style", "参考风格"),
    ]
    return "\n".join(f"{label}：{info[key]}" for key, label in fields if info.get(key))
```

**变更后：**
```python
def _format_input_info(info: dict) -> str:
    lines = []
    fields = [
        ("product_name", "产品名称"),
        ("description", "产品描述"),
        ("category", "产品类别"),
        ("content_style", "内容风格"),
        ("tone", "文案调性"),
    ]
    for key, label in fields:
        if info.get(key):
            lines.append(f"{label}：{info[key]}")
    audience = info.get("target_audience")
    if audience:
        lines.append(f"目标人群：{'、'.join(audience) if isinstance(audience, list) else audience}")
    return "\n".join(lines)
```

---

## 3. image.yaml prompt_template 变更

**变更前：**
```yaml
prompt_template: "为小红书平台生成一张产品宣传图。产品：{product_name}。描述：{description}。核心卖点：{key_selling_points}。目标人群：{target_audience}。要求：..."
```

**变更后：**
```yaml
prompt_template: "为小红书平台生成一张产品宣传图。产品：{product_name}。描述：{description}。类别：{category}。目标人群：{target_audience}。风格调性：{tone}。要求：画面清新明亮，符合小红书审美，高质感产品摄影风格，白色或浅色背景，突出产品细节。"
```

---

## 4. Chip 选项定义

### 产品类别（单选）
```
美妆 / 护肤 / 食品 / 数码 / 服饰 / 家居 / 母婴 / 运动
```

### 目标人群（多选，最多 3 个）
```
学生党 / 上班族 / 宝妈 / 健身人群 / 美妆爱好者 / 男生
```

### 内容风格（单选）
```
种草测评 / 日常分享 / 干货教程 / 好物推荐 / 对比横评 / 开箱体验
```

### 文案调性（单选）
```
轻松俏皮 / 专业理性 / 温暖治愈 / 活力元气 / 高级质感
```

---

## 5. 不受影响的部分

以下模块无需修改：
- **路由层** `api/v1/generate.py` — 透传 input_info dict，无字段耦合
- **数据库** — input_info 为 JSON 字段，无 migration 需求
- **prompts.yaml** — 使用 `{input_info}` 占位符，格式化在代码层处理
- **generate_service.py** — input_info 作为 dict 存储和传递
- **图片生成流程** — image_service 使用 prompt_template 独立格式化
- **历史记录** — 读取 input_info 中的 product_name，字段名未变

---

## 6. 开发计划

| 序号 | 任务 | 文件 | 耗时预估 |
|------|------|------|----------|
| 1 | 修改 InputInfo schema | schemas/generate.py | 5 min |
| 2 | 修改 _format_input_info | services/ai_service.py | 5 min |
| 3 | 修改 image.yaml prompt_template | config/image.yaml | 2 min |
| 4 | 前端表单改版 | mobile/app/generate/copywriting.tsx | 30 min |

---

## 参考文档
- plan1.3.2.md：v1.3.2 技术方案（AI 图片生成完整版）
- front1.2.1.md：前端开发文档 v1.2.1（表单 Chip 化）
