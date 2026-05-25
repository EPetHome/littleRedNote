import yaml
from functools import lru_cache
from pathlib import Path
from pydantic_settings import BaseSettings

BASE_DIR = Path(__file__).resolve().parent.parent.parent
CONFIG_DIR = BASE_DIR / "config"


class Settings(BaseSettings):
    secret_key: str
    database_url: str
    deepseek_api_key: str
    image_api_key: str = ""       # 通用图片 API Key（覆盖 image.yaml 中当前 provider 的 api_key）
    volcano_api_key: str = ""     # 火山引擎 ARK API Key（覆盖 doubao_seedream 的 api_key）
    server_base_url: str = "http://localhost:8000"  # 服务器公网地址，用于构造上传图片的完整 URL

    class Config:
        env_file = str(BASE_DIR / ".env")


@lru_cache
def get_settings() -> Settings:
    return Settings()


def _load_yaml(name: str) -> dict:
    path = CONFIG_DIR / name
    with open(path, "r", encoding="utf-8") as f:
        return yaml.safe_load(f)


@lru_cache
def get_app_config() -> dict:
    return _load_yaml("app.yaml")


@lru_cache
def get_ai_config() -> dict:
    cfg = _load_yaml("ai.yaml")
    cfg["deepseek"]["api_key"] = get_settings().deepseek_api_key
    return cfg


@lru_cache
def get_prompts() -> dict:
    return _load_yaml("prompts.yaml")


@lru_cache
def get_image_config() -> dict:
    cfg = _load_yaml("image.yaml")
    settings = get_settings()
    # IMAGE_API_KEY overrides the active provider's api_key
    if settings.image_api_key:
        provider_key = cfg.get("provider", "")
        if provider_key in cfg.get("providers", {}):
            cfg["providers"][provider_key]["api_key"] = settings.image_api_key
    # VOLCANO_API_KEY specifically overrides doubao_seedream's api_key
    if settings.volcano_api_key and "doubao_seedream" in cfg.get("providers", {}):
        cfg["providers"]["doubao_seedream"]["api_key"] = settings.volcano_api_key
    return cfg
