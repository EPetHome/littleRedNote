from datetime import datetime, timedelta
from typing import Optional, Tuple

import bcrypt as _bcrypt
from jose import JWTError, jwt
from jose.exceptions import ExpiredSignatureError

from app.core.config import get_settings, get_app_config


def hash_password(password: str) -> str:
    return _bcrypt.hashpw(password.encode("utf-8"), _bcrypt.gensalt()).decode("utf-8")


def verify_password(plain: str, hashed: str) -> bool:
    return _bcrypt.checkpw(plain.encode("utf-8"), hashed.encode("utf-8"))


def _create_token(payload: dict, expires_delta: timedelta) -> str:
    data = payload.copy()
    data["exp"] = datetime.utcnow() + expires_delta
    return jwt.encode(data, get_settings().secret_key, algorithm="HS256")


def create_access_token(user_id: str) -> str:
    minutes = get_app_config()["auth"]["access_token_expire_minutes"]
    return _create_token({"sub": user_id, "type": "access"}, timedelta(minutes=minutes))


def create_refresh_token(user_id: str) -> str:
    days = get_app_config()["auth"]["refresh_token_expire_days"]
    return _create_token({"sub": user_id, "type": "refresh"}, timedelta(days=days))


def decode_token(token: str, token_type: str) -> Tuple[Optional[str], Optional[str]]:
    """
    Returns (user_id, None) on success.
    Returns (None, "expired") if token is expired.
    Returns (None, "invalid") for any other failure.
    """
    try:
        payload = jwt.decode(token, get_settings().secret_key, algorithms=["HS256"])
    except ExpiredSignatureError:
        return None, "expired"
    except JWTError:
        return None, "invalid"

    if payload.get("type") != token_type:
        return None, "invalid"

    user_id = payload.get("sub")
    if not user_id:
        return None, "invalid"

    return user_id, None
