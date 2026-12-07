from datetime import datetime
from typing import Any, Dict, List, Literal, Optional

from pydantic import BaseModel, Field

DatasetLabel = Literal["PURE_FORMATTING", "COMMENT_ONLY", "LOGIC_CHANGE"]
DatasetSplit = Literal["development", "test"]


class DatasetPairCreate(BaseModel):
    language: str
    original_code: str
    modified_code: str
    ground_truth_label: DatasetLabel
    source_type: str = Field(default="manual", max_length=32)
    split: DatasetSplit = Field(default="test")
    formatter_used: Optional[str] = Field(default=None, max_length=64)
    dataset_code: Optional[str] = Field(default=None, max_length=64)


class DatasetPairUpdate(BaseModel):
    ground_truth_label: Optional[DatasetLabel] = None
    split: Optional[DatasetSplit] = None
    is_valid: Optional[bool] = None
    source_type: Optional[str] = Field(default=None, max_length=32)


class DatasetPairOut(BaseModel):
    id: int
    dataset_code: str
    language: str
    original_code: str
    modified_code: str
    ground_truth_label: str
    predicted_label: Optional[str] = None
    source_type: str
    split: str
    formatter_used: Optional[str] = None
    is_valid: bool
    processing_time_ms: Optional[float] = None
    analysis_summary_json: Optional[Dict[str, Any]] = None
    created_at: datetime
    updated_at: datetime


class DatasetListResponse(BaseModel):
    items: List[DatasetPairOut]
    total: int
    target_total: int
    progress_percent: float
    status_message: str
    language_stats: Dict[str, int]
    label_stats: Dict[str, int]
    source_stats: Dict[str, int]
    split_stats: Dict[str, int]


class DatasetGenerateRequest(BaseModel):
    language: str = Field(..., description="c, cpp, java, javascript, python, or 'all'")
    count_per_category: int = Field(default=10, ge=1, le=200)
    include_comment_and_logic: bool = Field(default=True)
    split: DatasetSplit = Field(default="test")
    custom_snippets: Optional[List[str]] = Field(default=None)


class DatasetGenerateResponse(BaseModel):
    generated_count: int
    skipped_invalid_count: int
    formatter_versions: Dict[str, str]
    message: str
    items: List[DatasetPairOut]

