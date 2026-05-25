from datetime import datetime
from typing import Any, List, Optional

from pydantic import BaseModel


class AiImage(BaseModel):
    role: str
    url: str


class HistoryListItem(BaseModel):
    id: str
    product_name: str
    platform: str
    title: str
    status: str
    created_at: datetime


class HistoryDetail(BaseModel):
    id: str
    product_name: str
    platform: str
    status: str
    title: str
    body: str
    tags: List[str]
    formatted_content: str
    image_urls: List[str]
    ai_image_urls: List[AiImage]
    publish_url: Optional[str]
    created_at: datetime


class PublishUrlRequest(BaseModel):
    publish_url: str
