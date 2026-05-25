import asyncio
import json
from typing import AsyncGenerator, Optional

import httpx

from app.core.config import get_ai_config, get_prompts


def _sse(data: dict) -> str:
    return f"data: {json.dumps(data, ensure_ascii=False)}\n\n"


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


def _parse_candidates(text: str, delimiter: str, expected: int) -> list:
    """Splits text by delimiter (regex-friendly), returns at most `expected` non-empty candidates."""
    import re
    if delimiter == "\n":
        parts = text.split("\n")
    else:
        pattern = re.compile(r'^\s*-{3,}\s*(?:SPLIT\s*-*)?\s*$', re.IGNORECASE | re.MULTILINE)
        parts = pattern.split(text)
    return [p.strip() for p in parts if p.strip()][:expected]


async def _generate(
    messages: list,
    delimiter: str,
    expected_count: int,
) -> AsyncGenerator[str, None]:
    """
    Core SSE generator: streams tokens from DeepSeek, then emits
    candidate_done for each parsed candidate and a final all_done.

    Retry logic: retries only before any token has been streamed.
    Once streaming starts, mid-stream errors emit an error event.
    """
    cfg = get_ai_config()
    ds = cfg["deepseek"]
    url = f"{ds['base_url']}/chat/completions"
    headers = {
        "Authorization": f"Bearer {ds['api_key']}",
        "Content-Type": "application/json",
    }
    payload = {
        "model": ds["model"],
        "messages": messages,
        "stream": True,
        "temperature": float(ds.get("temperature", 0.9)),
        "top_p": float(ds.get("top_p", 0.9)),
    }
    max_retries: int = ds["max_retries"]
    retry_delay: float = float(ds["retry_delay_seconds"])

    streamed_any = False
    for attempt in range(max_retries + 1):
        try:
            full_text = ""
            async with httpx.AsyncClient(timeout=float(ds["timeout_seconds"])) as client:
                async with client.stream("POST", url, headers=headers, json=payload) as resp:
                    resp.raise_for_status()
                    async for line in resp.aiter_lines():
                        if not line.startswith("data: "):
                            continue
                        raw = line[6:].strip()
                        if raw == "[DONE]":
                            break
                        try:
                            obj = json.loads(raw)
                            token: str = obj["choices"][0]["delta"].get("content") or ""
                        except Exception:
                            continue
                        if not token:
                            continue
                        full_text += token
                        streamed_any = True
                        yield _sse({"event": "chunk", "index": 0, "content": token})

            candidates = _parse_candidates(full_text, delimiter, expected_count)
            for i, candidate in enumerate(candidates):
                yield _sse({"event": "candidate_done", "index": i, "content": candidate})
            yield _sse({"event": "all_done"})
            return

        except Exception:
            if streamed_any or attempt >= max_retries:
                yield _sse({"event": "error", "message": "AI 调用失败，请重试"})
                return
            await asyncio.sleep(retry_delay)


async def generate_titles(
    input_info: dict,
    platform: str = "xiaohongshu",
) -> AsyncGenerator[str, None]:
    cfg = get_ai_config()
    count: int = cfg["generation"]["title_count"]
    info_str = _format_input_info(input_info)

    step_prompts = get_prompts()[platform]["title"]
    user_msg = step_prompts["user_template"].format(input_info=info_str, count=count)
    messages = [
        {"role": "system", "content": step_prompts["system"]},
        {"role": "user", "content": user_msg},
    ]

    async for event in _generate(messages, "\n", count):
        yield event


async def generate_body(
    input_info: dict,
    selected_title: str,
    platform: str = "xiaohongshu",
) -> AsyncGenerator[str, None]:
    cfg = get_ai_config()
    count: int = cfg["generation"]["body_count"]
    info_str = _format_input_info(input_info)

    step_prompts = get_prompts()[platform]["body"]
    user_msg = step_prompts["user_template"].format(
        input_info=info_str,
        count=count,
        selected_title=selected_title,
    )
    messages = [
        {"role": "system", "content": step_prompts["system"]},
        {"role": "user", "content": user_msg},
    ]

    async for event in _generate(messages, "---SPLIT---", count):
        yield event


async def generate_tags(
    input_info: dict,
    selected_title: str,
    selected_body: str,
    platform: str = "xiaohongshu",
) -> AsyncGenerator[str, None]:
    cfg = get_ai_config()
    count: int = cfg["generation"]["tag_count"]
    info_str = _format_input_info(input_info)

    step_prompts = get_prompts()[platform]["tags"]
    user_msg = step_prompts["user_template"].format(
        input_info=info_str,
        count=count,
        selected_title=selected_title,
        selected_body=selected_body,
    )
    messages = [
        {"role": "system", "content": step_prompts["system"]},
        {"role": "user", "content": user_msg},
    ]

    async for event in _generate(messages, "---SPLIT---", count):
        yield event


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
    payload = {
        "model": ds["model"],
        "messages": [
            {"role": "system", "content": step_prompts["system"]},
            {"role": "user", "content": user_msg},
        ],
        "stream": False,
        "temperature": float(ds.get("temperature", 0.9)),
    }

    async with httpx.AsyncClient(timeout=float(ds["timeout_seconds"])) as client:
        resp = await client.post(url, headers=headers, json=payload)
        resp.raise_for_status()
        data = resp.json()
        return data["choices"][0]["message"]["content"].strip()
