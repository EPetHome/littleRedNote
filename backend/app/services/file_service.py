import uuid
from pathlib import Path
from typing import List

import aiofiles
from fastapi import UploadFile

from app.core.config import get_app_config
from app.core.exceptions import AppError

# Backend root directory (contains uploads/ folder)
_BASE_DIR = Path(__file__).resolve().parent.parent.parent


def _get_ext(filename: str) -> str:
    """Returns lowercase extension without dot, or empty string if none."""
    if "." not in (filename or ""):
        return ""
    return filename.rsplit(".", 1)[-1].lower()


async def save_images(
    files: List[UploadFile],
    user_id: str,
    session_id: str,
) -> List[str]:
    """
    Validates and saves uploaded images to uploads/{user_id}/{session_id}/.
    Returns a list of URL paths like ["/uploads/uid/sid/uuid.jpg"].
    Raises AppError(400, 4002, ...) on validation failure.
    """
    if not files:
        return []

    cfg = get_app_config()["upload"]
    max_count: int = cfg["max_files_per_session"]
    max_bytes: int = int(cfg["max_file_size_mb"]) * 1024 * 1024
    allowed_exts: set = set(cfg["allowed_extensions"])
    upload_dir: str = cfg["upload_dir"]

    if len(files) > max_count:
        raise AppError(400, 4002, f"每次最多上传 {max_count} 张图片")

    save_dir = _BASE_DIR / upload_dir / user_id / session_id
    save_dir.mkdir(parents=True, exist_ok=True)

    urls: List[str] = []
    for file in files:
        ext = _get_ext(file.filename or "")
        if not ext or ext not in allowed_exts:
            raise AppError(400, 4002, "仅支持 jpg、png、webp 格式")

        content = await file.read()
        if len(content) > max_bytes:
            raise AppError(400, 4002, f"每张图片不超过 {cfg['max_file_size_mb']}MB")

        filename = f"{uuid.uuid4()}.{ext}"
        abs_path = save_dir / filename

        async with aiofiles.open(abs_path, "wb") as f:
            await f.write(content)

        urls.append(f"/{upload_dir}/{user_id}/{session_id}/{filename}")

    return urls
