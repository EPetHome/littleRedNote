from fastapi import Depends
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.database import get_db
from app.core.exceptions import AppError
from app.core.security import decode_token
from app.models.user import User

_bearer = HTTPBearer()


async def get_current_user(
    credentials: HTTPAuthorizationCredentials = Depends(_bearer),
    db: AsyncSession = Depends(get_db),
) -> User:
    user_id, error = decode_token(credentials.credentials, "access")
    if error == "expired":
        raise AppError(401, 4005, "token已过期")
    if error:
        raise AppError(401, 4004, "token无效")

    user = await db.get(User, user_id)
    if not user:
        raise AppError(401, 4004, "用户不存在")

    return user
