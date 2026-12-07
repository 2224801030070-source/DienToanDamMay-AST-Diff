from datetime import datetime
from typing import Any, Dict, List, Literal, Optional

from pydantic import BaseModel, Field

ClassificationType = Literal["PURE_FORMATTING", "COMMENT_ONLY", "LOGIC_CHANGE", "PARSE_ERROR"]
ChangeLevelType = Literal["NONE", "LOW", "MEDIUM", "HIGH", "ERROR"]


class CompareRequest(BaseModel):
    language: str = Field(..., description="Programming language: c, cpp, java, javascript, python")
    original_code: str = Field(..., description="Original source code")
    modified_code: str = Field(..., description="Modified source code")
    title: Optional[str] = Field(default=None, max_length=255)
    original_filename: Optional[str] = Field(default=None, max_length=255)
    modified_filename: Optional[str] = Field(default=None, max_length=255)
    save_history: bool = Field(default=True)
    username: Optional[str] = Field(default="researcher", max_length=64)


class LogicHunk(BaseModel):
    kind: Literal["added", "removed", "modified", "parse_error"]
    node_type: str
    description: str
    orig_start_line: Optional[int] = None
    orig_end_line: Optional[int] = None
    mod_start_line: Optional[int] = None
    mod_end_line: Optional[int] = None
    old_value: Optional[str] = None
    new_value: Optional[str] = None


class CommentHunk(BaseModel):
    kind: Literal["added", "removed", "modified"]
    old_text: Optional[str] = None
    new_text: Optional[str] = None
    orig_line: Optional[int] = None
    mod_line: Optional[int] = None


class CompareResponse(BaseModel):
    analysis_id: Optional[int] = None
    title: str
    language: str
    classification: ClassificationType
    change_level: ChangeLevelType
    text_diff_lines: int
    ast_changed_nodes: int
    ast_similarity: float
    processing_time_ms: float
    explanation: str
    original_root_hash: str
    modified_root_hash: str
    original_ast: Dict[str, Any]
    modified_ast: Dict[str, Any]
    logic_hunks: List[LogicHunk]
    comment_hunks: List[CommentHunk]
    diff_details: Dict[str, Any]
    text_diff_unified: str
    original_code: str
    modified_code: str
    created_at: Optional[datetime] = None


class HistoryItem(BaseModel):
    id: int
    title: str
    language: str
    classification: ClassificationType
    change_level: ChangeLevelType
    text_diff_lines: int
    ast_changed_nodes: int
    ast_similarity: float
    processing_time_ms: float
    explanation: str
    status: str
    performer: str
    created_at: datetime


class HistoryListResponse(BaseModel):
    items: List[HistoryItem]
    total: int
    page: int
    page_size: int


class DashboardStatsResponse(BaseModel):
    total_analyses: int
    total_dataset_pairs: int
    pure_formatting_count: int
    comment_only_count: int
    logic_change_count: int
    parse_error_count: int
    system_accuracy: Optional[float] = None
    avg_processing_time_ms: float
    classification_distribution: List[Dict[str, Any]]
    analyses_over_time: List[Dict[str, Any]]
    recent_analyses: List[HistoryItem]

