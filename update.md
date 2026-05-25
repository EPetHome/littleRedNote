# update v1.4.1：划词改写功能补充 — 上下文一致性 + 修改建议

## 前置要求

**开始前先完整读取以下文件：**
- `mobile/app/generate/copywriting.tsx`
- `mobile/lib/api.ts`
- `backend/app/services/ai_service.py`
- `backend/app/services/generate_service.py`
- `backend/app/api/v1/generate.py`
- `backend/app/schemas/generate.py`
- `backend/config/prompts.yaml`

前后端都需要改动。按 Step 1 → Step 6 顺序执行，每步给出精确的旧代码→新代码替换对。

---

## 需求

在 v1.4.0 划词改写基础上做两项补充：

1. **上下文一致性**：局部划词修改时，单独改写选中片段可能导致与标题/正文/标签前后不一致。改写 prompt 必须把当前的完整标题、正文、标签都传入，让 AI 在全局上下文中改写片段。

2. **修改建议（类评论）**：用户选中文字后，可以输入具体的修改建议（如"语气更活泼"、"这里有事实错误，改成XXX"），修改建议作为 prompt 的一部分传给 AI。UI 上把交互做得更像"评论"。

**核心规则：**
- 不影响现有改写流程的其他逻辑（DB 写入、回退保留等）
- 只修改数据传递和 prompt 层面，不改变 API 路由结构

---

## Step 1：后端 — Schema 增加上下文字段

文件：`backend/app/schemas/generate.py`

找到：
```python
class RewriteRequest(BaseModel):
    session_id: str
    field: Literal["title", "body"]
    full_text: str
    selected_text: str
    start: int
    end: int
    instruction: str
```

替换为：
```python
class RewriteRequest(BaseModel):
    session_id: str
    field: Literal["title", "body"]
    full_text: str
    selected_text: str
    start: int
    end: int
    instruction: str
    title: str
    body: str
    tags: str
```

---

## Step 2：后端 — Prompt 模板加入完整上下文

文件：`backend/config/prompts.yaml`

找到：
```yaml
  rewrite:
    system: |
      你是一个小红书文案改写助手。用户会给你一段完整文案和其中选中的片段，以及改写指令。
      你只需要改写选中的片段，保持其余内容完全不变。
      直接输出改写后的片段文本，不要输出完整文案，不要加任何解释或前缀。
    user_template: |
      完整{field_label}：
      {full_text}

      选中片段（位置 {start}-{end}）：
      {selected_text}

      改写指令：{instruction}

      请只输出改写后的片段文本：
```

替换为：
```yaml
  rewrite:
    system: |
      你是一个小红书文案改写助手。用户会给你当前笔记的完整内容（标题、正文、标签）作为上下文，
      以及其中选中的片段和用户的修改建议。
      你只需要改写选中的片段，保持其余内容完全不变。
      改写时必须确保片段与标题、正文、标签的整体风格、语气和语义保持一致。
      直接输出改写后的片段文本，不要输出完整文案，不要加任何解释或前缀。
    user_template: |
      === 当前笔记完整内容（作为上下文参考） ===
      标题：{title}

      正文：{body}

      标签：{tags}

      === 需要改写的部分 ===
      改写字段：{field_label}
      选中片段（位置 {start}-{end}）：
      {selected_text}

      用户修改建议：{instruction}

      请只输出改写后的片段文本，确保与整篇笔记风格一致：
```

---

## Step 3：后端 — AI 改写函数接收上下文

文件：`backend/app/services/ai_service.py`

找到：
```python
async def rewrite_text(
    input_info: dict,
    field: str,
    full_text: str,
    selected_text: str,
    start: int,
    end: int,
    instruction: str,
    platform: str = "xiaohongshu",
) -> str:
    cfg = get_ai_config()
    ds = cfg["deepseek"]
    url = f"{ds['base_url']}/chat/completions"
    headers = {
        "Authorization": f"Bearer {ds['api_key']}",
        "Content-Type": "application/json",
    }

    field_label = "标题" if field == "title" else "正文"
    step_prompts = get_prompts()[platform]["rewrite"]
    user_msg = step_prompts["user_template"].format(
        field_label=field_label,
        full_text=full_text,
        selected_text=selected_text,
        start=start,
        end=end,
        instruction=instruction,
    )
```

替换为：
```python
async def rewrite_text(
    input_info: dict,
    field: str,
    full_text: str,
    selected_text: str,
    start: int,
    end: int,
    instruction: str,
    title: str,
    body: str,
    tags: str,
    platform: str = "xiaohongshu",
) -> str:
    cfg = get_ai_config()
    ds = cfg["deepseek"]
    url = f"{ds['base_url']}/chat/completions"
    headers = {
        "Authorization": f"Bearer {ds['api_key']}",
        "Content-Type": "application/json",
    }

    field_label = "标题" if field == "title" else "正文"
    step_prompts = get_prompts()[platform]["rewrite"]
    user_msg = step_prompts["user_template"].format(
        field_label=field_label,
        full_text=full_text,
        selected_text=selected_text,
        start=start,
        end=end,
        instruction=instruction,
        title=title,
        body=body,
        tags=tags,
    )
```

（函数其余部分 payload 构建和请求发送不变。）

---

## Step 4：后端 — Service 层透传上下文

文件：`backend/app/services/generate_service.py`

找到：
```python
async def rewrite_content(
    db: AsyncSession,
    session: GenerationSession,
    field: str,
    full_text: str,
    selected_text: str,
    start: int,
    end: int,
    instruction: str,
) -> dict:
    from app.services.ai_service import rewrite_text

    if not selected_text or not instruction.strip():
        raise AppError(400, 4001, "请选择文本并填写改写指令")

    start, end = _resolve_selection_range(full_text, selected_text, start, end)
    new_fragment = await rewrite_text(
        input_info=session.input_info or {},
        field=field,
        full_text=full_text,
        selected_text=selected_text,
        start=start,
        end=end,
        instruction=instruction.strip(),
        platform=session.platform,
    )
```

替换为：
```python
async def rewrite_content(
    db: AsyncSession,
    session: GenerationSession,
    field: str,
    full_text: str,
    selected_text: str,
    start: int,
    end: int,
    instruction: str,
    title: str,
    body: str,
    tags: str,
) -> dict:
    from app.services.ai_service import rewrite_text

    if not selected_text or not instruction.strip():
        raise AppError(400, 4001, "请选择文本并填写修改建议")

    start, end = _resolve_selection_range(full_text, selected_text, start, end)
    new_fragment = await rewrite_text(
        input_info=session.input_info or {},
        field=field,
        full_text=full_text,
        selected_text=selected_text,
        start=start,
        end=end,
        instruction=instruction.strip(),
        title=title,
        body=body,
        tags=tags,
        platform=session.platform,
    )
```

（函数其余部分 — `new_full_text` 拼接、DB 写入逻辑不变。）

---

## Step 5：后端 — Router 透传新字段

文件：`backend/app/api/v1/generate.py`

找到：
```python
@router.post("/rewrite")
async def rewrite(
    body: RewriteRequest,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    session = await svc.get_session_for_user(db, body.session_id, current_user.id)
    result = await svc.rewrite_content(
        db,
        session,
        field=body.field,
        full_text=body.full_text,
        selected_text=body.selected_text,
        start=body.start,
        end=body.end,
        instruction=body.instruction,
    )
    return ok(result)
```

替换为：
```python
@router.post("/rewrite")
async def rewrite(
    body: RewriteRequest,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    session = await svc.get_session_for_user(db, body.session_id, current_user.id)
    result = await svc.rewrite_content(
        db,
        session,
        field=body.field,
        full_text=body.full_text,
        selected_text=body.selected_text,
        start=body.start,
        end=body.end,
        instruction=body.instruction,
        title=body.title,
        body=body.body,
        tags=body.tags,
    )
    return ok(result)
```

---

## Step 6：前端 — API 接口 + 调用处补充上下文 + UI 措辞调整

### 6A：API 接口增加字段

文件：`mobile/lib/api.ts`

找到：
```typescript
  rewrite: (params: {
    session_id: string
    field: 'title' | 'body'
    full_text: string
    selected_text: string
    start: number
    end: number
    instruction: string
  }) => api.post('/generate/rewrite', params),
```

替换为：
```typescript
  rewrite: (params: {
    session_id: string
    field: 'title' | 'body'
    full_text: string
    selected_text: string
    start: number
    end: number
    instruction: string
    title: string
    body: string
    tags: string
  }) => api.post('/generate/rewrite', params),
```

### 6B：handleRewrite 传入完整上下文

文件：`mobile/app/generate/copywriting.tsx`

找到：
```typescript
  async function handleRewrite() {
    if (!sessionId || !overviewData || !rewriteSelection || !rewriteInstruction.trim()) return
    setRewriteLoading(true)
    try {
      const fullText = rewriteSelection.field === 'title' ? overviewData.title : overviewData.body
      const res = await generateAPI.rewrite({
        session_id: sessionId,
        field: rewriteSelection.field,
        full_text: fullText,
        selected_text: rewriteSelection.text,
        start: rewriteSelection.start,
        end: rewriteSelection.end,
        instruction: rewriteInstruction.trim(),
      })
```

替换为：
```typescript
  async function handleRewrite() {
    if (!sessionId || !overviewData || !rewriteSelection || !rewriteInstruction.trim()) return
    setRewriteLoading(true)
    try {
      const fullText = rewriteSelection.field === 'title' ? overviewData.title : overviewData.body
      const res = await generateAPI.rewrite({
        session_id: sessionId,
        field: rewriteSelection.field,
        full_text: fullText,
        selected_text: rewriteSelection.text,
        start: rewriteSelection.start,
        end: rewriteSelection.end,
        instruction: rewriteInstruction.trim(),
        title: overviewData.title,
        body: overviewData.body,
        tags: overviewData.tagsDisplay,
      })
```

### 6C：改写面板 UI 措辞调整

文件：`mobile/app/generate/copywriting.tsx`

**改动 1** — 改写指令输入框 placeholder：

找到：
```typescript
              placeholder={'输入改写指令，如"更活泼"、"换个说法"'}
```

替换为：
```typescript
              placeholder={'输入修改建议，如"语气更活泼"、"换个说法"、"这里改成XXX"'}
```

**改动 2** — 提交按钮文字：

找到：
```typescript
                提交改写
```

替换为：
```typescript
                提交修改
```

**改动 3** — 浮动按钮文字：

找到：
```typescript
            AI 改写选中文字
```

替换为：
```typescript
            AI 修改选中文字
```

---

## 完成后验证

1. **上下文一致性**：选中正文某片段，输入"语气更活泼" → 改写后的片段与标题、标签风格一致，不突兀
2. **修改建议生效**：选中文字后输入具体修改建议（如"这里有误，改成XX"） → AI 按建议改写
3. **原有功能不受影响**：保存、多次改写、回退保留、重做清理等所有 v1.4.0 验证项仍然通过
4. **UI 措辞正确**：按钮显示"AI 修改选中文字"，面板 placeholder 显示"输入修改建议..."，提交按钮显示"提交修改"
