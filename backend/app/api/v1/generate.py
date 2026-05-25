import json

from fastapi import APIRouter, BackgroundTasks, Depends, File, Form, UploadFile
from fastapi.responses import StreamingResponse
from sqlalchemy.ext.asyncio import AsyncSession
from typing import List, Optional

from app.api.deps import get_current_user
from app.core.config import get_image_config
from app.core.database import get_db
from app.core.responses import fail, ok
from app.models.user import User
from app.schemas.generate import (
    BodyRequest,
    ConfirmRequest,
    MergeRequest,
    RegenerateRequest,
    RewriteRequest,
    SessionCreateData,
    TagsRequest,
    TitlesRequest,
)
from app.services import generate_service as svc
from app.services.image_service import generate_image_for_session

router = APIRouter(prefix="/generate", tags=["generate"])


def _image_generation_enabled() -> bool:
    """Return True when image generation is enabled in image.yaml."""
    try:
        cfg = get_image_config()
        return int(cfg.get("enabled", 1)) == 1
    except Exception:
        return False


def _image_api_configured() -> bool:
    """Return True if the active provider has a non-empty api_key (or secret_id for hunyuan)."""
    try:
        if not _image_generation_enabled():
            return False
        cfg = get_image_config()
        provider_key = cfg.get("provider", "")
        provider = cfg.get("providers", {}).get(provider_key, {})
        adapter = provider.get("adapter", "openai_image")
        if adapter == "hunyuan":
            return bool(provider.get("secret_id")) and bool(provider.get("secret_key"))
        return bool(provider.get("api_key"))
    except Exception:
        return False


@router.post("/session")
async def create_session(
    background_tasks: BackgroundTasks,
    data: str = Form(...),
    images: Optional[List[UploadFile]] = File(default=None),
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    try:
        parsed = SessionCreateData.model_validate_json(data)
    except Exception:
        return fail(400, 4001, "data 字段 JSON 格式错误")

    files = images or []
    result = await svc.create_session(
        db=db,
        user_id=current_user.id,
        platform=parsed.platform,
        mode=parsed.mode,
        input_info=parsed.input_info.model_dump(),
        files=files,
    )

    # 若 API Key 已配置，立即启动后台图片生成任务，与文案生成并行
    if _image_api_configured():
        await svc.set_image_gen_status(result["session_id"], "pending")
        background_tasks.add_task(
            generate_image_for_session,
            result["session_id"],
            current_user.id,
            parsed.input_info.model_dump(),
            result["image_urls"],  # 用户上传的图片作为参考图（图生图）
        )
        result["image_gen_status"] = "pending"
    else:
        result["image_gen_status"] = "not_configured"

    return ok(result)


@router.get("/session/{session_id}/image_status")
async def get_image_status(
    session_id: str,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    session = await svc.get_session_for_user(db, session_id, current_user.id)
    return ok({
        "session_id": session_id,
        "image_gen_status": session.image_gen_status,
        "ai_image_urls": session.ai_image_urls or [],
    })


@router.post("/session/{session_id}/regenerate_image")
async def regenerate_image(
    session_id: str,
    background_tasks: BackgroundTasks,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    session = await svc.get_session_for_user(db, session_id, current_user.id)
    if not _image_generation_enabled():
        return fail(400, 4001, "生图功能已关闭，请在 image.yaml 中将 enabled 设置为 1")
    if not _image_api_configured():
        return fail(400, 4001, "生图 API 未配置，请在 image.yaml 中填写 api_key")

    await svc.set_image_gen_status(session_id, "pending")
    background_tasks.add_task(
        generate_image_for_session,
        session_id,
        current_user.id,
        session.input_info,
        session.image_urls,  # 用户上传的图片作为参考图（图生图）
    )
    return ok({"session_id": session_id, "image_gen_status": "pending"})


@router.post("/titles")
async def generate_titles(
    body: TitlesRequest,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    session = await svc.get_session_for_user(db, body.session_id, current_user.id)
    generator = svc.stream_titles(db, session)
    return StreamingResponse(generator, media_type="text/event-stream")


@router.post("/body")
async def generate_body(
    body: BodyRequest,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    session = await svc.get_session_for_user(db, body.session_id, current_user.id)
    await svc.record_title_selection(db, body.session_id, body.selected_title)
    generator = svc.stream_body(db, session, body.selected_title)
    return StreamingResponse(generator, media_type="text/event-stream")


@router.post("/tags")
async def generate_tags(
    body: TagsRequest,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    session = await svc.get_session_for_user(db, body.session_id, current_user.id)
    await svc.record_body_selection(db, body.session_id, body.selected_body)
    generator = svc.stream_tags(db, session, body.selected_title, body.selected_body)
    return StreamingResponse(generator, media_type="text/event-stream")


@router.post("/merge")
async def merge(
    body: MergeRequest,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    session = await svc.get_session_for_user(db, body.session_id, current_user.id)
    proposals = await svc.get_merge_proposals(db, session)
    return ok({"proposals": [p.model_dump() for p in proposals]})


@router.post("/confirm")
async def confirm(
    body: ConfirmRequest,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    session = await svc.get_session_for_user(db, body.session_id, current_user.id)
    content_id = await svc.confirm_session(db, session, body.selected_index)
    return ok({"published_content_id": content_id})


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


@router.post("/regenerate")
async def regenerate(
    body: RegenerateRequest,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    session = await svc.get_session_for_user(db, body.session_id, current_user.id)
    await svc.prepare_regenerate(db, body.session_id, body.step)

    if body.step == "title":
        generator = svc.stream_titles(db, session)
    elif body.step == "body":
        title_step = await svc.get_active_step(db, body.session_id, "title")
        selected_title = (title_step.selected_content or "") if title_step else ""
        generator = svc.stream_body(db, session, selected_title)
    else:
        title_step = await svc.get_active_step(db, body.session_id, "title")
        body_step = await svc.get_active_step(db, body.session_id, "body")
        selected_title = (title_step.selected_content or "") if title_step else ""
        selected_body = (body_step.selected_content or "") if body_step else ""
        generator = svc.stream_tags(db, session, selected_title, selected_body)

    return StreamingResponse(generator, media_type="text/event-stream")
