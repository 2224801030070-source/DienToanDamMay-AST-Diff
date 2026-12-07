"""Initial database schema for AST format detector.

Revision ID: 0001_initial_schema
Revises:
Create Date: 2026-12-07
"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects import postgresql

revision: str = "0001_initial_schema"
down_revision: Union[str, None] = None
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None

json_type = sa.JSON().with_variant(postgresql.JSONB(astext_type=sa.Text()), "postgresql")


def upgrade() -> None:
    op.create_table(
        "users",
        sa.Column("id", sa.Integer(), primary_key=True, autoincrement=True),
        sa.Column("username", sa.String(length=64), nullable=False, unique=True),
        sa.Column("email", sa.String(length=255), nullable=False, unique=True),
        sa.Column("full_name", sa.String(length=128), nullable=False),
        sa.Column("role", sa.String(length=32), nullable=False, server_default="researcher"),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
    )
    op.create_index("ix_users_id", "users", ["id"])

    op.create_table(
        "analysis_history",
        sa.Column("id", sa.Integer(), primary_key=True, autoincrement=True),
        sa.Column("user_id", sa.Integer(), sa.ForeignKey("users.id", ondelete="SET NULL"), nullable=True),
        sa.Column("title", sa.String(length=255), nullable=False),
        sa.Column("language", sa.String(length=32), nullable=False),
        sa.Column("classification", sa.String(length=32), nullable=False),
        sa.Column("change_level", sa.String(length=32), nullable=False),
        sa.Column("text_diff_lines", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("ast_changed_nodes", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("ast_similarity", sa.Float(), nullable=False, server_default="100.0"),
        sa.Column("processing_time_ms", sa.Float(), nullable=False, server_default="0.0"),
        sa.Column("explanation", sa.Text(), nullable=False),
        sa.Column("status", sa.String(length=32), nullable=False, server_default="completed"),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
    )
    op.create_index("ix_analysis_history_id", "analysis_history", ["id"])
    op.create_index("idx_analysis_history_language", "analysis_history", ["language"])
    op.create_index("idx_analysis_history_classification", "analysis_history", ["classification"])
    op.create_index("idx_analysis_history_created_at", "analysis_history", ["created_at"])

    op.create_table(
        "source_files",
        sa.Column("id", sa.Integer(), primary_key=True, autoincrement=True),
        sa.Column(
            "analysis_id",
            sa.Integer(),
            sa.ForeignKey("analysis_history.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column("version", sa.String(length=16), nullable=False),
        sa.Column("filename", sa.String(length=255), nullable=False),
        sa.Column("content", sa.Text(), nullable=False),
        sa.Column("sha256_hash", sa.String(length=64), nullable=False),
        sa.Column("line_count", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("byte_size", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
    )
    op.create_index("ix_source_files_id", "source_files", ["id"])
    op.create_index("idx_source_files_analysis_id", "source_files", ["analysis_id"])

    op.create_table(
        "analysis_results",
        sa.Column("id", sa.Integer(), primary_key=True, autoincrement=True),
        sa.Column(
            "analysis_id",
            sa.Integer(),
            sa.ForeignKey("analysis_history.id", ondelete="CASCADE"),
            nullable=False,
            unique=True,
        ),
        sa.Column("original_ast_json", json_type, nullable=False),
        sa.Column("modified_ast_json", json_type, nullable=False),
        sa.Column("original_root_hash", sa.String(length=64), nullable=False),
        sa.Column("modified_root_hash", sa.String(length=64), nullable=False),
        sa.Column("diff_details_json", json_type, nullable=False),
        sa.Column("logic_hunks_json", json_type, nullable=False),
        sa.Column("comment_hunks_json", json_type, nullable=False),
        sa.Column("text_diff_unified", sa.Text(), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
    )
    op.create_index("ix_analysis_results_id", "analysis_results", ["id"])

    op.create_table(
        "dataset_pairs",
        sa.Column("id", sa.Integer(), primary_key=True, autoincrement=True),
        sa.Column("dataset_code", sa.String(length=64), nullable=False, unique=True),
        sa.Column("language", sa.String(length=32), nullable=False),
        sa.Column("original_code", sa.Text(), nullable=False),
        sa.Column("modified_code", sa.Text(), nullable=False),
        sa.Column("ground_truth_label", sa.String(length=32), nullable=False),
        sa.Column("predicted_label", sa.String(length=32), nullable=True),
        sa.Column("source_type", sa.String(length=32), nullable=False, server_default="manual"),
        sa.Column("split", sa.String(length=32), nullable=False, server_default="test"),
        sa.Column("formatter_used", sa.String(length=64), nullable=True),
        sa.Column("is_valid", sa.Boolean(), nullable=False, server_default=sa.true()),
        sa.Column("processing_time_ms", sa.Float(), nullable=True),
        sa.Column("analysis_summary_json", json_type, nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
    )
    op.create_index("ix_dataset_pairs_id", "dataset_pairs", ["id"])
    op.create_index("idx_dataset_pairs_language", "dataset_pairs", ["language"])
    op.create_index("idx_dataset_pairs_label", "dataset_pairs", ["ground_truth_label"])
    op.create_index("idx_dataset_pairs_split", "dataset_pairs", ["split"])

    op.create_table(
        "evaluation_results",
        sa.Column("id", sa.Integer(), primary_key=True, autoincrement=True),
        sa.Column("run_name", sa.String(length=128), nullable=False),
        sa.Column("dataset_split", sa.String(length=32), nullable=False, server_default="test"),
        sa.Column("total_samples", sa.Integer(), nullable=False),
        sa.Column("accuracy", sa.Float(), nullable=False),
        sa.Column("macro_precision", sa.Float(), nullable=False),
        sa.Column("macro_recall", sa.Float(), nullable=False),
        sa.Column("macro_f1", sa.Float(), nullable=False),
        sa.Column("per_class_metrics_json", json_type, nullable=False),
        sa.Column("confusion_matrix_json", json_type, nullable=False),
        sa.Column("text_diff_baseline_json", json_type, nullable=False),
        sa.Column("avg_processing_time_ms", sa.Float(), nullable=False),
        sa.Column("per_language_metrics_json", json_type, nullable=False),
        sa.Column("notes", sa.Text(), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
    )
    op.create_index("ix_evaluation_results_id", "evaluation_results", ["id"])

    op.create_table(
        "processing_metrics",
        sa.Column("id", sa.Integer(), primary_key=True, autoincrement=True),
        sa.Column(
            "analysis_id",
            sa.Integer(),
            sa.ForeignKey("analysis_history.id", ondelete="SET NULL"),
            nullable=True,
        ),
        sa.Column("language", sa.String(length=32), nullable=False),
        sa.Column("stage", sa.String(length=64), nullable=False),
        sa.Column("duration_ms", sa.Float(), nullable=False),
        sa.Column("memory_kb", sa.Integer(), nullable=True),
        sa.Column("success", sa.Boolean(), nullable=False, server_default=sa.true()),
        sa.Column("error_message", sa.Text(), nullable=True),
        sa.Column("recorded_at", sa.DateTime(timezone=True), nullable=False),
    )
    op.create_index("ix_processing_metrics_id", "processing_metrics", ["id"])
    op.create_index("idx_processing_metrics_language", "processing_metrics", ["language"])
    op.create_index("idx_processing_metrics_recorded_at", "processing_metrics", ["recorded_at"])


def downgrade() -> None:
    op.drop_table("processing_metrics")
    op.drop_table("evaluation_results")
    op.drop_table("dataset_pairs")
    op.drop_table("analysis_results")
    op.drop_table("source_files")
    op.drop_table("analysis_history")
    op.drop_table("users")

