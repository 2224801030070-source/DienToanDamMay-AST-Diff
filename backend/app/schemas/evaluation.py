from datetime import datetime
from typing import Any, Dict, List, Optional

from pydantic import BaseModel, Field


class EvaluationRunRequest(BaseModel):
    run_name: str = Field(default="AST vs TextDiff Benchmark", max_length=128)
    dataset_split: str = Field(default="test", description="test, development, or all")
    notes: Optional[str] = None


class ClassMetrics(BaseModel):
    label: str
    precision: float
    recall: float
    f1_score: float
    support: int


class EvaluationResultOut(BaseModel):
    id: int
    run_name: str
    dataset_split: str
    total_samples: int
    accuracy: float
    macro_precision: float
    macro_recall: float
    macro_f1: float
    per_class_metrics: Dict[str, Any]
    confusion_matrix: Dict[str, Any]
    text_diff_baseline: Dict[str, Any]
    avg_processing_time_ms: float
    per_language_metrics: Dict[str, Any]
    notes: Optional[str] = None
    created_at: datetime


class EvaluationResponse(BaseModel):
    latest: Optional[EvaluationResultOut] = None
    history: List[EvaluationResultOut]
    leakage_check: Dict[str, Any]

