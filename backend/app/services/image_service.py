"""
AI 图片生成服务

支持的 adapter 类型：
  openai_image  — 与 OpenAI images/generations 接口兼容（智谱 CogView、OpenAI GPT Image 2）
  dashscope     — 阿里 DashScope 文生图接口
  hunyuan       — 腾讯混元图像接口（HMAC-SHA256 签名）
  gemini_image  — Google Gemini 图像生成接口（Nano Banana）

使用：image_gen_status 值流转
  not_configured → （api_key 为空时不启动）
  pending        → generating → done / failed
"""

import logging

import base64
import hashlib

logger = logging.getLogger(__name__)
import hmac
import json
import mimetypes
import time
import uuid
from datetime import datetime, timezone
from pathlib import Path
from typing import List, Optional

import httpx
from sqlalchemy import update
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import get_image_config
from app.core.database import AsyncSessionLocal
from app.models.session import GenerationSession



def _build_prompt(input_info: dict, template: str) -> str:
    audience = input_info.get("target_audience", "")
    if isinstance(audience, list):
        audience = "、".join(audience)
    return template.format(
        product_name=input_info.get("product_name", ""),
        description=input_info.get("description", ""),
        category=input_info.get("category", ""),
        target_audience=audience,
        tone=input_info.get("tone", ""),
    )


async def _save_image_from_url(image_url: str, user_id: str, session_id: str) -> str:
    """Download a generated image and save to uploads dir, return local URL path."""
    upload_root = Path(__file__).resolve().parent.parent.parent / "uploads"
    dest_dir = upload_root / user_id / session_id / "ai_generated"
    dest_dir.mkdir(parents=True, exist_ok=True)
    filename = f"{uuid.uuid4()}.png"
    dest = dest_dir / filename

    async with httpx.AsyncClient(timeout=60) as client:
        resp = await client.get(image_url)
        resp.raise_for_status()
        dest.write_bytes(resp.content)

    return f"/uploads/{user_id}/{session_id}/ai_generated/{filename}"


def _local_path_to_base64(local_path: str) -> Optional[str]:
    """将 /uploads/... 本地路径读取并编码为 base64 data URL，供外部 API 直接使用。"""
    upload_root = Path(__file__).resolve().parent.parent.parent / "uploads"
    # local_path 形如 /uploads/user_id/session_id/file.jpg，去掉开头 /uploads/
    rel = local_path.lstrip("/").removeprefix("uploads/")
    file_path = upload_root / rel
    if not file_path.exists():
        return None
    mime = mimetypes.guess_type(str(file_path))[0] or "image/jpeg"
    data = base64.b64encode(file_path.read_bytes()).decode()
    return f"data:{mime};base64,{data}"


async def _call_openai_image(
    prompt: str,
    provider_cfg: dict,
    reference_urls: Optional[List[str]] = None,
    size: str = "1024x1024",
) -> List[str]:
    """OpenAI-compatible images/generations endpoint（智谱 CogView-4 / OpenAI GPT Image 2 / 豆包 Seedream）。
    reference_urls: 用户上传图片的 base64 data URL 列表，传入后启用图生图模式。
    """
    payload: dict = {
        "model": provider_cfg["model"],
        "prompt": prompt,
        "n": 1,
        "size": size,
    }
    if "quality" in provider_cfg:
        payload["quality"] = provider_cfg["quality"]
    if reference_urls:
        payload["image"] = reference_urls

    headers = {"Authorization": f"Bearer {provider_cfg['api_key']}"}
    async with httpx.AsyncClient(timeout=120) as client:
        resp = await client.post(provider_cfg["base_url"], json=payload, headers=headers)
        if resp.status_code >= 400:
            logger.error("Image API error %s: %s", resp.status_code, resp.text)
        resp.raise_for_status()
        data = resp.json()
        return [item["url"] for item in data.get("data", [])]


async def _call_dashscope(prompt: str, provider_cfg: dict) -> List[str]:
    """阿里 DashScope 文生图（异步任务模式：提交 → 轮询）。"""
    headers = {
        "Authorization": f"Bearer {provider_cfg['api_key']}",
        "Content-Type": "application/json",
        "X-DashScope-Async": "enable",
    }
    payload = {
        "model": provider_cfg["model"],
        "input": {"prompt": prompt},
        "parameters": {"size": "1024*1024", "n": 1},
    }
    async with httpx.AsyncClient(timeout=120) as client:
        resp = await client.post(provider_cfg["base_url"], json=payload, headers=headers)
        resp.raise_for_status()
        task_id = resp.json()["output"]["task_id"]

        poll_url = f"https://dashscope.aliyuncs.com/api/v1/tasks/{task_id}"
        for _ in range(30):
            await _async_sleep(3)
            poll = await client.get(poll_url, headers={"Authorization": f"Bearer {provider_cfg['api_key']}"})
            poll.raise_for_status()
            output = poll.json().get("output", {})
            if output.get("task_status") == "SUCCEEDED":
                return [r["url"] for r in output.get("results", [])]
            if output.get("task_status") in ("FAILED", "UNKNOWN"):
                raise RuntimeError(f"DashScope task failed: {output}")

    raise RuntimeError("DashScope task timed out")


async def _async_sleep(seconds: float) -> None:
    import asyncio
    await asyncio.sleep(seconds)


def _hunyuan_sign(secret_id: str, secret_key: str, payload_str: str) -> dict:
    """生成腾讯云 HMAC-SHA256 签名请求头（TC3-HMAC-SHA256）。"""
    service = "hunyuan"
    host = "hunyuan.tencentcloudapi.com"
    algorithm = "TC3-HMAC-SHA256"
    timestamp = int(time.time())
    date = datetime.fromtimestamp(timestamp, tz=timezone.utc).strftime("%Y-%m-%d")

    hashed_request_payload = hashlib.sha256(payload_str.encode("utf-8")).hexdigest()
    canonical_request = (
        f"POST\n/\n\ncontent-type:application/json\nhost:{host}\n\n"
        f"content-type;host\n{hashed_request_payload}"
    )
    credential_scope = f"{date}/{service}/tc3_request"
    string_to_sign = f"{algorithm}\n{timestamp}\n{credential_scope}\n" + hashlib.sha256(canonical_request.encode()).hexdigest()

    def _sign(key: bytes, msg: str) -> bytes:
        return hmac.new(key, msg.encode("utf-8"), hashlib.sha256).digest()

    secret_date = _sign(f"TC3{secret_key}".encode("utf-8"), date)
    secret_service = _sign(secret_date, service)
    secret_signing = _sign(secret_service, "tc3_request")
    signature = hmac.new(secret_signing, string_to_sign.encode("utf-8"), hashlib.sha256).hexdigest()

    authorization = (
        f"{algorithm} Credential={secret_id}/{credential_scope}, "
        f"SignedHeaders=content-type;host, Signature={signature}"
    )
    return {
        "Authorization": authorization,
        "Content-Type": "application/json",
        "Host": host,
        "X-TC-Action": "SubmitTextToImageProJob",
        "X-TC-Version": "2023-09-01",
        "X-TC-Timestamp": str(timestamp),
        "X-TC-Region": "ap-guangzhou",
    }


async def _call_hunyuan(prompt: str, provider_cfg: dict) -> List[str]:
    """腾讯混元图像生成（HMAC-SHA256 签名 + 异步轮询）。"""
    payload = {"Prompt": prompt, "Resolution": "1024:1024"}
    payload_str = json.dumps(payload)
    headers = _hunyuan_sign(provider_cfg["secret_id"], provider_cfg["secret_key"], payload_str)

    async with httpx.AsyncClient(timeout=120) as client:
        resp = await client.post("https://hunyuan.tencentcloudapi.com", content=payload_str, headers=headers)
        resp.raise_for_status()
        job_id = resp.json()["Response"]["JobId"]

        query_payload = json.dumps({"JobId": job_id})
        query_headers = _hunyuan_sign(provider_cfg["secret_id"], provider_cfg["secret_key"], query_payload)
        query_headers["X-TC-Action"] = "QueryTextToImageProJob"

        for _ in range(30):
            await _async_sleep(3)
            poll = await client.post("https://hunyuan.tencentcloudapi.com", content=query_payload, headers=query_headers)
            poll.raise_for_status()
            r = poll.json().get("Response", {})
            if r.get("JobStatusCode") == "5":
                return [img["Url"] for img in r.get("ResultImage", [])]
            if r.get("JobStatusCode") in ("6", "7"):
                raise RuntimeError(f"Hunyuan job failed: {r}")

    raise RuntimeError("Hunyuan task timed out")


async def _call_gemini_image(prompt: str, provider_cfg: dict) -> List[str]:
    """Google Gemini 图像生成（Nano Banana）。"""
    url = f"{provider_cfg['base_url']}/{provider_cfg['model']}:generateContent?key={provider_cfg['api_key']}"
    payload = {
        "contents": [{"parts": [{"text": prompt}]}],
        "generationConfig": {"responseModalities": ["IMAGE"]},
    }
    async with httpx.AsyncClient(timeout=120) as client:
        resp = await client.post(url, json=payload)
        resp.raise_for_status()
        urls = []
        for candidate in resp.json().get("candidates", []):
            for part in candidate.get("content", {}).get("parts", []):
                if "fileData" in part:
                    urls.append(part["fileData"]["fileUri"])
                elif "inlineData" in part:
                    # inline base64 — save to file
                    import base64
                    raw = base64.b64decode(part["inlineData"]["data"])
                    upload_root = Path(__file__).resolve().parent.parent.parent / "uploads"
                    dest_dir = upload_root / "gemini_temp"
                    dest_dir.mkdir(parents=True, exist_ok=True)
                    filename = f"{uuid.uuid4()}.png"
                    (dest_dir / filename).write_bytes(raw)
                    urls.append(f"/uploads/gemini_temp/{filename}")
        return urls


async def _update_session_image(
    session_id: str,
    status: str,
    ai_image_urls: Optional[list] = None,
) -> None:
    values: dict = {"image_gen_status": status}
    if ai_image_urls is not None:
        values["ai_image_urls"] = ai_image_urls

    async with AsyncSessionLocal() as db:
        await db.execute(
            update(GenerationSession)
            .where(GenerationSession.id == session_id)
            .values(**values)
        )
        await db.commit()


async def generate_image_for_session(
    session_id: str,
    user_id: str,
    input_info: dict,
    image_urls: Optional[List[str]] = None,
) -> None:
    """
    后台任务入口：按 templates 逐个生成图片，更新 session 的 ai_image_urls / image_gen_status。
    ai_image_urls 结构：[{"role": "主图", "url": "/uploads/..."}, ...]
    image_urls: 用户上传的原始图片路径列表（/uploads/...），有值时启用图生图模式。
    若 api_key 未配置则直接跳过（保持 not_configured 状态）。
    """
    cfg = get_image_config()
    if int(cfg.get("enabled", 1)) != 1:
        await _update_session_image(session_id, "not_configured")
        return

    provider_key = cfg.get("provider", "")
    providers = cfg.get("providers", {})
    provider = providers.get(provider_key, {})
    adapter = provider.get("adapter", "openai_image")

    if adapter == "hunyuan":
        if not provider.get("secret_id") or not provider.get("secret_key"):
            return
    else:
        if not provider.get("api_key"):
            return

    await _update_session_image(session_id, "generating")

    try:
        templates = cfg.get("generation", {}).get("templates", [])
        if not templates:
            await _update_session_image(session_id, "failed")
            return

        reference_urls: Optional[List[str]] = None
        if provider.get("use_reference_images") and image_urls:
            encoded = [
                _local_path_to_base64(u) if u.startswith("/uploads/") else u
                for u in image_urls
            ]
            reference_urls = [u for u in encoded if u] or None

        size = cfg.get("generation", {}).get("size", "1024x1024")
        ai_images: List[dict] = []

        for tpl in templates:
            role = tpl["role"]
            prompt = _build_prompt(input_info, tpl["prompt_template"])
            logger.info("[image_service] prompt for role=%s: %s", role, prompt[:300])
            remote_urls: List[str] = []

            if adapter == "openai_image":
                remote_urls = await _call_openai_image(prompt, provider, reference_urls, size)
            elif adapter == "dashscope":
                remote_urls = await _call_dashscope(prompt, provider)
            elif adapter == "hunyuan":
                remote_urls = await _call_hunyuan(prompt, provider)
            elif adapter == "gemini_image":
                remote_urls = await _call_gemini_image(prompt, provider)

            for url in remote_urls:
                if url.startswith("/uploads/"):
                    local_path = url
                else:
                    local_path = await _save_image_from_url(url, user_id, session_id)
                ai_images.append({"role": role, "url": local_path})

        await _update_session_image(session_id, "done", ai_images)

    except httpx.HTTPStatusError as e:
        if e.response.status_code == 400 and "Sensitive" in e.response.text:
            logger.warning("[image_service] content blocked for session %s", session_id)
            await _update_session_image(session_id, "content_blocked")
        else:
            logger.exception("[image_service] generate_image_for_session FAILED")
            await _update_session_image(session_id, "failed")
    except Exception:
        logger.exception("[image_service] generate_image_for_session FAILED")
        await _update_session_image(session_id, "failed")
