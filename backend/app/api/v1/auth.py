import re

from fastapi import APIRouter, Depends
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.database import get_db
from app.core.responses import fail, ok
from app.core.security import (
    create_access_token,
    create_refresh_token,
    decode_token,
    hash_password,
    verify_password,
)
from app.models.user import User
from app.schemas.auth import LoginRequest, RefreshRequest, RegisterRequest

router = APIRouter(prefix="/auth", tags=["auth"])


def _validate_register(username: str, password: str):
    if len(username) < 8:
        return "用户名至少需要8个字符"
    if not (re.search(r"[a-zA-Z]", username) and re.search(r"[0-9]", username)):
        return "用户名须同时包含字母和数字"
    if len(password) > 10:
        return "密码不超过10个字符"
    if not (re.search(r"[a-zA-Z]", password) and re.search(r"[0-9]", password)):
        return "密码须同时包含字母和数字"
    return None


@router.post("/register")
async def register(body: RegisterRequest, db: AsyncSession = Depends(get_db)):
    err_msg = _validate_register(body.username, body.password)
    if err_msg:
        return fail(400, 4001, err_msg)

    result = await db.execute(select(User).where(User.username == body.username))
    if result.scalar_one_or_none():
        return fail(400, 4001, "用户名已被使用")

    user = User(username=body.username, password_hash=hash_password(body.password))
    db.add(user)
    await db.commit()

    return ok({"message": "注册成功，请登录"})


@router.post("/login")
async def login(body: LoginRequest, db: AsyncSession = Depends(get_db)):
    result = await db.execute(select(User).where(User.username == body.username))
    user = result.scalar_one_or_none()

    if not user or not verify_password(body.password, user.password_hash):
        return fail(400, 4001, "用户名或密码错误")

    return ok({
        "access_token": create_access_token(user.id),
        "refresh_token": create_refresh_token(user.id),
        "token_type": "bearer",
        "username": user.username,
    })


@router.post("/refresh")
async def refresh(body: RefreshRequest, db: AsyncSession = Depends(get_db)):
    user_id, error = decode_token(body.refresh_token, "refresh")
    if error == "expired":
        return fail(401, 4005, "refresh token已过期")
    if error:
        return fail(401, 4004, "refresh token无效")

    user = await db.get(User, user_id)
    if not user:
        return fail(401, 4004, "用户不存在")

    return ok({
        "access_token": create_access_token(user.id),
        "token_type": "bearer",
    })
