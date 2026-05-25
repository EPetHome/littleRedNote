from typing import List, Literal, Optional

from pydantic import BaseModel


class InputInfo(BaseModel):
    product_name: str
    description: Optional[str] = None
    category: str
    target_audience: List[str]
    content_style: str
    tone: str


class SessionCreateData(BaseModel):
    platform: str = "xiaohongshu"
    mode: Literal["auto", "manual"]
    input_info: InputInfo


class TitlesRequest(BaseModel):
    session_id: str


class BodyRequest(BaseModel):
    session_id: str
    selected_title: str


class TagsRequest(BaseModel):
    session_id: str
    selected_title: str
    selected_body: str


class MergeRequest(BaseModel):
    session_id: str


class ConfirmRequest(BaseModel):
    session_id: str
    selected_index: int


class RegenerateRequest(BaseModel):
    session_id: str
    step: Literal["title", "body", "tags"]


class RewriteRequest(BaseModel):
    session_id: str
    field: Literal["title", "body"]
    full_text: str
    selected_text: str
    start: int
    end: int
    instruction: str
    title: str
    body: str
    tags: str


class Proposal(BaseModel):
    index: int
    title: str
    body: str
    tags: List[str]
    formatted_content: str
