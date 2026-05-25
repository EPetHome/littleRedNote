from fastapi import APIRouter, Depends, Query
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.deps import get_current_user
from app.core.database import get_db
from app.core.exceptions import AppError
from app.core.responses import fail, ok
from app.models.content import PublishedContent
from app.models.user import User
from app.schemas.history import PublishUrlRequest

router = APIRouter(prefix="/history", tags=["history"])


@router.get("/list")
async def list_history(
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=20, ge=1, le=100),
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    base_q = select(PublishedContent).where(PublishedContent.user_id == current_user.id)

    count_result = await db.execute(
        select(func.count()).select_from(base_q.subquery())
    )
    total: int = count_result.scalar_one()

    result = await db.execute(
        base_q.order_by(PublishedContent.created_at.desc())
        .offset((page - 1) * page_size)
        .limit(page_size)
    )
    rows = result.scalars().all()

    items = [
        {
            "id": r.id,
            "product_name": r.product_name,
            "platform": r.platform,
            "title": r.title,
            "status": "completed",
            "created_at": r.created_at.isoformat() + "Z",
        }
        for r in rows
    ]

    return ok({
        "items": items,
        "total": total,
        "page": page,
        "page_size": page_size,
        "has_more": (page * page_size) < total,
    })


@router.get("/{content_id}")
async def get_history_detail(
    content_id: str,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    row = await db.get(PublishedContent, content_id)
    if not row:
        return fail(400, 4001, "记录不存在")
    if row.user_id != current_user.id:
        return fail(403, 4003, "无权访问该记录")

    return ok({
        "id": row.id,
        "product_name": row.product_name,
        "platform": row.platform,
        "status": "completed",
        "title": row.title,
        "body": row.body,
        "tags": row.tags or [],
        "formatted_content": row.formatted_content,
        "image_urls": row.image_urls or [],
        "ai_image_urls": row.ai_image_urls or [],
        "publish_url": row.publish_url,
        "created_at": row.created_at.isoformat() + "Z",
    })


@router.patch("/{content_id}/publish_url")
async def update_publish_url(
    content_id: str,
    body: PublishUrlRequest,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    if not body.publish_url or len(body.publish_url) > 500:
        return fail(400, 4001, "publish_url 不合法")

    row = await db.get(PublishedContent, content_id)
    if not row:
        return fail(400, 4001, "记录不存在")
    if row.user_id != current_user.id:
        return fail(403, 4003, "无权修改该记录")

    row.publish_url = body.publish_url
    await db.commit()

    return ok({"publish_url": row.publish_url})
