from datetime import datetime, timezone

from sqlalchemy import (
    JSON,
    Boolean,
    DateTime,
    Float,
    ForeignKey,
    Index,
    Integer,
    String,
    Text,
)
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.core.database import Base

# Use PostgreSQL JSONB when running on PostgreSQL, standard JSON on SQLite
JSONType = JSON().with_variant(JSONB, "postgresql")


def utcnow() -> datetime:
    return datetime.now(timezone.utc)


class User(Base):
    __tablename__ = "users"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    username: Mapped[str] = mapped_column(String(64), unique=True, nullable=False)
    email: Mapped[str] = mapped_column(String(255), unique=True, nullable=False)
    full_name: Mapped[str] = mapped_column(String(128), nullable=False)
    role: Mapped[str] = mapped_column(String(32), default="researcher", nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, nullable=False)

    analyses: Mapped[list["AnalysisHistory"]] = relationship("AnalysisHistory", back_populates="user")


class AnalysisHistory(Base):
    __tablename__ = "analysis_history"
    __table_args__ = (
        Index("idx_analysis_history_language", "language"),
        Index("idx_analysis_history_classification", "classification"),
        Index("idx_analysis_history_created_at", "created_at"),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    user_id: Mapped[int | None] = mapped_column(ForeignKey("users.id", ondelete="SET NULL"), nullable=True)
    title: Mapped[str] = mapped_column(String(255), nullable=False)
    language: Mapped[str] = mapped_column(String(32), nullable=False)
    classification: Mapped[str] = mapped_column(String(32), nullable=False)
    change_level: Mapped[str] = mapped_column(String(32), nullable=False)
    text_diff_lines: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    ast_changed_nodes: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    ast_similarity: Mapped[float] = mapped_column(Float, default=100.0, nullable=False)
    processing_time_ms: Mapped[float] = mapped_column(Float, default=0.0, nullable=False)
    explanation: Mapped[str] = mapped_column(Text, nullable=False)
    status: Mapped[str] = mapped_column(String(32), default="completed", nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, nullable=False)

    user: Mapped["User | None"] = relationship("User", back_populates="analyses")
    source_files: Mapped[list["SourceFile"]] = relationship(
        "SourceFile", back_populates="analysis", cascade="all, delete-orphan"
    )
    result: Mapped["AnalysisResult | None"] = relationship(
        "AnalysisResult", back_populates="analysis", uselist=False, cascade="all, delete-orphan"
    )
    metrics: Mapped[list["ProcessingMetric"]] = relationship("ProcessingMetric", back_populates="analysis")


class SourceFile(Base):
    __tablename__ = "source_files"
    __table_args__ = (Index("idx_source_files_analysis_id", "analysis_id"),)

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    analysis_id: Mapped[int] = mapped_column(ForeignKey("analysis_history.id", ondelete="CASCADE"), nullable=False)
    version: Mapped[str] = mapped_column(String(16), nullable=False)  # original | modified
    filename: Mapped[str] = mapped_column(String(255), nullable=False)
    content: Mapped[str] = mapped_column(Text, nullable=False)
    sha256_hash: Mapped[str] = mapped_column(String(64), nullable=False)
    line_count: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    byte_size: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, nullable=False)

    analysis: Mapped["AnalysisHistory"] = relationship("AnalysisHistory", back_populates="source_files")


class AnalysisResult(Base):
    __tablename__ = "analysis_results"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    analysis_id: Mapped[int] = mapped_column(
        ForeignKey("analysis_history.id", ondelete="CASCADE"), unique=True, nullable=False
    )
    original_ast_json: Mapped[dict] = mapped_column(JSONType, nullable=False)
    modified_ast_json: Mapped[dict] = mapped_column(JSONType, nullable=False)
    original_root_hash: Mapped[str] = mapped_column(String(64), nullable=False)
    modified_root_hash: Mapped[str] = mapped_column(String(64), nullable=False)
    diff_details_json: Mapped[dict] = mapped_column(JSONType, nullable=False)
    logic_hunks_json: Mapped[list] = mapped_column(JSONType, nullable=False)
    comment_hunks_json: Mapped[list] = mapped_column(JSONType, nullable=False)
    text_diff_unified: Mapped[str] = mapped_column(Text, nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, nullable=False)

    analysis: Mapped["AnalysisHistory"] = relationship("AnalysisHistory", back_populates="result")


class DatasetPair(Base):
    __tablename__ = "dataset_pairs"
    __table_args__ = (
        Index("idx_dataset_pairs_language", "language"),
        Index("idx_dataset_pairs_label", "ground_truth_label"),
        Index("idx_dataset_pairs_split", "split"),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    dataset_code: Mapped[str] = mapped_column(String(64), unique=True, nullable=False)
    language: Mapped[str] = mapped_column(String(32), nullable=False)
    original_code: Mapped[str] = mapped_column(Text, nullable=False)
    modified_code: Mapped[str] = mapped_column(Text, nullable=False)
    ground_truth_label: Mapped[str] = mapped_column(String(32), nullable=False)
    predicted_label: Mapped[str | None] = mapped_column(String(32), nullable=True)
    source_type: Mapped[str] = mapped_column(String(32), default="manual", nullable=False)
    split: Mapped[str] = mapped_column(String(32), default="test", nullable=False)
    formatter_used: Mapped[str | None] = mapped_column(String(64), nullable=True)
    is_valid: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    processing_time_ms: Mapped[float | None] = mapped_column(Float, nullable=True)
    analysis_summary_json: Mapped[dict | None] = mapped_column(JSONType, nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, nullable=False)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, onupdate=utcnow, nullable=False)


class EvaluationResult(Base):
    __tablename__ = "evaluation_results"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    run_name: Mapped[str] = mapped_column(String(128), nullable=False)
    dataset_split: Mapped[str] = mapped_column(String(32), default="test", nullable=False)
    total_samples: Mapped[int] = mapped_column(Integer, nullable=False)
    accuracy: Mapped[float] = mapped_column(Float, nullable=False)
    macro_precision: Mapped[float] = mapped_column(Float, nullable=False)
    macro_recall: Mapped[float] = mapped_column(Float, nullable=False)
    macro_f1: Mapped[float] = mapped_column(Float, nullable=False)
    per_class_metrics_json: Mapped[dict] = mapped_column(JSONType, nullable=False)
    confusion_matrix_json: Mapped[dict] = mapped_column(JSONType, nullable=False)
    text_diff_baseline_json: Mapped[dict] = mapped_column(JSONType, nullable=False)
    avg_processing_time_ms: Mapped[float] = mapped_column(Float, nullable=False)
    per_language_metrics_json: Mapped[dict] = mapped_column(JSONType, nullable=False)
    notes: Mapped[str | None] = mapped_column(Text, nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, nullable=False)


class ProcessingMetric(Base):
    __tablename__ = "processing_metrics"
    __table_args__ = (
        Index("idx_processing_metrics_language", "language"),
        Index("idx_processing_metrics_recorded_at", "recorded_at"),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    analysis_id: Mapped[int | None] = mapped_column(ForeignKey("analysis_history.id", ondelete="SET NULL"), nullable=True)
    language: Mapped[str] = mapped_column(String(32), nullable=False)
    stage: Mapped[str] = mapped_column(String(64), nullable=False)
    duration_ms: Mapped[float] = mapped_column(Float, nullable=False)
    memory_kb: Mapped[int | None] = mapped_column(Integer, nullable=True)
    success: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    error_message: Mapped[str | None] = mapped_column(Text, nullable=True)
    recorded_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, nullable=False)

    analysis: Mapped["AnalysisHistory | None"] = relationship("AnalysisHistory", back_populates="metrics")

