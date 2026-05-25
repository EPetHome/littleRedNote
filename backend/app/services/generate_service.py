import json
import uuid
from datetime import datetime, timedelta
from typing import AsyncGenerator, List, Optional

from sqlalchemy import select, update
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.database import AsyncSessionLocal
from app.core.exceptions import AppError
from app.models.content import PublishedContent
from app.models.session import GenerationSession
from app.models.step import GenerationStep
from app.schemas.generate import Proposal
from app.services.ai_service import generate_body, generate_tags, generate_titles
from app.services.file_service import save_images


def _format_content(title: str, body: str, tags: List[str]) -> str:
    return f"{title}\n{body}\n{' '.join(tags)}"


async def create_session(
    db: AsyncSession,
    user_id: str,
    platform: str,
    mode: str,
    input_info: dict,
    files: list,
) -> dict:
    session_id = str(uuid.uuid4())

    # save images before creating session record (may raise AppError)
    image_urls = await save_images(files, user_id, session_id)

    expired_at = datetime.utcnow() + timedelta(minutes=10)
    session = GenerationSession(
        id=session_id,
        user_id=user_id,
        platform=platform,
        mode=mode,
        input_info=input_info,
        status="pending",
        image_urls=image_urls,
        expired_at=expired_at,
    )
    db.add(session)
    await db.commit()

    return {"session_id": session_id, "image_urls": image_urls}


async def get_session_for_user(
    db: AsyncSession,
    session_id: str,
    user_id: str,
) -> GenerationSession:
    session = await db.get(GenerationSession, session_id)
    if not session:
        raise AppError(400, 4001, "会话不存在")
    if session.user_id != user_id:
        raise AppError(403, 4003, "无权访问该会话")
    return session


async def get_active_step(
    db: AsyncSession,
    session_id: str,
    step_type: str,
) -> Optional[GenerationStep]:
    result = await db.execute(
        select(GenerationStep)
        .where(
            GenerationStep.session_id == session_id,
            GenerationStep.step_type == step_type,
            GenerationStep.is_active == True,
        )
        .order_by(GenerationStep.step_index.desc())
        .limit(1)
    )
    return result.scalar_one_or_none()


async def _save_step_candidates(
    db: AsyncSession,
    session_id: str,
    step_type: str,
    candidates: List[str],
) -> None:
    """Deactivate previous step records and insert a new active one."""
    await db.execute(
        update(GenerationStep)
        .where(
            GenerationStep.session_id == session_id,
            GenerationStep.step_type == step_type,
            GenerationStep.is_active == True,
        )
        .values(is_active=False)
    )

    result = await db.execute(
        select(GenerationStep.step_index)
        .where(
            GenerationStep.session_id == session_id,
            GenerationStep.step_type == step_type,
        )
        .order_by(GenerationStep.step_index.desc())
        .limit(1)
    )
    last_index = result.scalar_one_or_none()
    next_index = (last_index or -1) + 1

    step = GenerationStep(
        session_id=session_id,
        step_type=step_type,
        step_index=next_index,
        is_active=True,
        candidates=candidates,
    )
    db.add(step)

    # mark session as in_progress on first step
    await db.execute(
        update(GenerationSession)
        .where(GenerationSession.id == session_id, GenerationSession.status == "pending")
        .values(status="in_progress")
    )
    await db.commit()


async def _record_selection(
    db: AsyncSession,
    session_id: str,
    step_type: str,
    selected_content: str,
) -> None:
    """Record the user's selection on the active step by matching content."""
    step = await get_active_step(db, session_id, step_type)
    if not step:
        return
    candidates: List[str] = step.candidates or []
    idx = next(
        (i for i, c in enumerate(candidates) if c == selected_content),
        None,
    )
    step.selected_index = idx
    step.selected_content = selected_content
    await db.commit()


async def record_title_selection(
    db: AsyncSession,
    session_id: str,
    selected_title: str,
) -> None:
    await _record_selection(db, session_id, "title", selected_title)


async def record_body_selection(
    db: AsyncSession,
    session_id: str,
    selected_body: str,
) -> None:
    await _record_selection(db, session_id, "body", selected_body)


def _parse_tags(raw) -> List[str]:
    if isinstance(raw, list):
        return raw
    return [t.strip() for t in str(raw).split() if t.strip().startswith('#')]


def _build_proposals(
    mode: str,
    title_step: Optional[GenerationStep],
    body_step: Optional[GenerationStep],
    tags_step: Optional[GenerationStep],
) -> List[Proposal]:
    if not title_step or not body_step or not tags_step:
        raise AppError(400, 4001, "生成步骤未完成，请先完成所有生成步骤")

    titles: List[str] = title_step.candidates or []
    bodies: List[str] = body_step.candidates or []
    tag_sets: List[List[str]] = tags_step.candidates or []

    if not titles or not bodies or not tag_sets:
        raise AppError(400, 4001, "生成结果为空，请重新生成")

    if mode == "auto":
        count = min(2, len(titles), len(bodies), len(tag_sets))
        proposals = []
        for i in range(count):
            tags = _parse_tags(tag_sets[i])
            proposals.append(
                Proposal(
                    index=i,
                    title=titles[i],
                    body=bodies[i],
                    tags=tags,
                    formatted_content=_format_content(titles[i], bodies[i], tags),
                )
            )
        return proposals
    else:
        # manual mode: use recorded selections if available, fall back to first candidate
        title = title_step.selected_content or titles[0]
        body = body_step.selected_content or bodies[0]
        tags = _parse_tags(tag_sets[0])
        return [
            Proposal(
                index=0,
                title=title,
                body=body,
                tags=tags,
                formatted_content=_format_content(title, body, tags),
            )
        ]


async def get_merge_proposals(
    db: AsyncSession,
    session: GenerationSession,
) -> List[Proposal]:
    title_step = await get_active_step(db, session.id, "title")
    body_step = await get_active_step(db, session.id, "body")
    tags_step = await get_active_step(db, session.id, "tags")
    return _build_proposals(session.mode, title_step, body_step, tags_step)


def _resolve_selection_range(
    full_text: str,
    selected_text: str,
    start: int,
    end: int,
) -> tuple[int, int]:
    if start < 0 or end < start or end > len(full_text):
        start = -1
    if start >= 0 and full_text[start:end] == selected_text:
        return start, end

    fallback_start = full_text.find(selected_text)
    if fallback_start < 0:
        raise AppError(400, 4001, "选中文本与原文不匹配，请重新选择")
    return fallback_start, fallback_start + len(selected_text)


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

    new_full_text = full_text[:start] + new_fragment + full_text[end:]

    step_type = "title" if field == "title" else "body"
    step = await get_active_step(db, session.id, step_type)
    if step:
        candidates = list(step.candidates or [])
        replaced = False
        for i, candidate in enumerate(candidates):
            if candidate == full_text:
                candidates[i] = new_full_text
                replaced = True
                if step.selected_index is None:
                    step.selected_index = i
        if replaced:
            step.candidates = candidates
        step.selected_content = new_full_text
        await db.commit()

    return {"new_fragment": new_fragment, "new_full_text": new_full_text}


async def confirm_session(
    db: AsyncSession,
    session: GenerationSession,
    selected_index: int,
) -> str:
    proposals = await get_merge_proposals(db, session)
    if selected_index >= len(proposals):
        raise AppError(400, 4001, "selected_index 超出方案范围")

    p = proposals[selected_index]
    content_id = str(uuid.uuid4())
    product_name = (session.input_info or {}).get("product_name", "")

    content = PublishedContent(
        id=content_id,
        user_id=session.user_id,
        session_id=session.id,
        platform=session.platform,
        product_name=product_name,
        title=p.title,
        body=p.body,
        tags=p.tags,
        formatted_content=p.formatted_content,
        image_urls=session.image_urls or [],
        ai_image_urls=session.ai_image_urls or [],
    )
    db.add(content)

    session.status = "completed"
    session.completed_at = datetime.utcnow()
    await db.commit()

    return content_id


async def set_image_gen_status(session_id: str, status: str) -> None:
    async with AsyncSessionLocal() as db:
        await db.execute(
            update(GenerationSession)
            .where(GenerationSession.id == session_id)
            .values(image_gen_status=status)
        )
        await db.commit()


async def prepare_regenerate(
    db: AsyncSession,
    session_id: str,
    step: str,
) -> None:
    """Deactivate the current active step so the next generation writes a fresh one.
    Steps that depend on the regenerated step are also deactivated."""
    steps_to_clear = {"title": ["title", "body", "tags"], "body": ["body", "tags"], "tags": ["tags"]}
    for step_type in steps_to_clear[step]:
        await db.execute(
            update(GenerationStep)
            .where(
                GenerationStep.session_id == session_id,
                GenerationStep.step_type == step_type,
                GenerationStep.is_active == True,
            )
            .values(is_active=False)
        )
    await db.commit()


# ── SSE wrapper ──────────────────────────────────────────────────────────────

async def _sse_stream_and_save(
    ai_gen: AsyncGenerator[str, None],
    db: AsyncSession,
    session_id: str,
    step_type: str,
) -> AsyncGenerator[str, None]:
    """Wraps an ai_service generator: forwards SSE events and saves candidates to DB."""
    candidates: List[str] = []
    has_error = False
    all_done_chunk: Optional[str] = None

    async for chunk in ai_gen:
        try:
            raw = chunk[6:].strip()  # strip leading "data: "
            obj = json.loads(raw)
            event = obj.get("event")
            if event == "all_done":
                all_done_chunk = chunk  # hold back until DB write completes
                continue
            elif event == "candidate_done":
                candidates.append(obj.get("content", ""))
            elif event == "error":
                has_error = True
        except Exception:
            pass
        yield chunk

    if candidates and not has_error:
        async with AsyncSessionLocal() as new_db:
            await _save_step_candidates(new_db, session_id, step_type, candidates)

    if all_done_chunk is not None:
        yield all_done_chunk


def stream_titles(
    db: AsyncSession,
    session: GenerationSession,
) -> AsyncGenerator[str, None]:
    ai_gen = generate_titles(session.input_info, session.platform)
    return _sse_stream_and_save(ai_gen, db, session.id, "title")


def stream_body(
    db: AsyncSession,
    session: GenerationSession,
    selected_title: str,
) -> AsyncGenerator[str, None]:
    ai_gen = generate_body(session.input_info, selected_title, session.platform)
    return _sse_stream_and_save(ai_gen, db, session.id, "body")


def stream_tags(
    db: AsyncSession,
    session: GenerationSession,
    selected_title: str,
    selected_body: str,
) -> AsyncGenerator[str, None]:
    ai_gen = generate_tags(session.input_info, selected_title, selected_body, session.platform)
    return _sse_stream_and_save(ai_gen, db, session.id, "tags")
