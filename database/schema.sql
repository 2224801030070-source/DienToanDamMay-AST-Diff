-- PostgreSQL Reference DDL for AST Pure-Formatting Change Detection System
-- Managed in runtime via SQLAlchemy + Alembic migrations (backend/alembic/)

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

CREATE TABLE IF NOT EXISTS users (
    id SERIAL PRIMARY KEY,
    username VARCHAR(64) NOT NULL UNIQUE,
    email VARCHAR(255) NOT NULL UNIQUE,
    full_name VARCHAR(128) NOT NULL,
    role VARCHAR(32) NOT NULL DEFAULT 'researcher',
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS analysis_history (
    id SERIAL PRIMARY KEY,
    user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
    title VARCHAR(255) NOT NULL,
    language VARCHAR(32) NOT NULL,
    classification VARCHAR(32) NOT NULL,
    change_level VARCHAR(32) NOT NULL,
    text_diff_lines INTEGER NOT NULL DEFAULT 0,
    ast_changed_nodes INTEGER NOT NULL DEFAULT 0,
    ast_similarity DOUBLE PRECISION NOT NULL DEFAULT 100.0,
    processing_time_ms DOUBLE PRECISION NOT NULL DEFAULT 0.0,
    explanation TEXT NOT NULL,
    status VARCHAR(32) NOT NULL DEFAULT 'completed',
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_analysis_history_language ON analysis_history(language);
CREATE INDEX IF NOT EXISTS idx_analysis_history_classification ON analysis_history(classification);
CREATE INDEX IF NOT EXISTS idx_analysis_history_created_at ON analysis_history(created_at DESC);

CREATE TABLE IF NOT EXISTS source_files (
    id SERIAL PRIMARY KEY,
    analysis_id INTEGER NOT NULL REFERENCES analysis_history(id) ON DELETE CASCADE,
    version VARCHAR(16) NOT NULL CHECK (version IN ('original', 'modified')),
    filename VARCHAR(255) NOT NULL,
    content TEXT NOT NULL,
    sha256_hash VARCHAR(64) NOT NULL,
    line_count INTEGER NOT NULL DEFAULT 0,
    byte_size INTEGER NOT NULL DEFAULT 0,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_source_files_analysis_id ON source_files(analysis_id);

CREATE TABLE IF NOT EXISTS analysis_results (
    id SERIAL PRIMARY KEY,
    analysis_id INTEGER NOT NULL UNIQUE REFERENCES analysis_history(id) ON DELETE CASCADE,
    original_ast_json JSONB NOT NULL,
    modified_ast_json JSONB NOT NULL,
    original_root_hash VARCHAR(64) NOT NULL,
    modified_root_hash VARCHAR(64) NOT NULL,
    diff_details_json JSONB NOT NULL,
    logic_hunks_json JSONB NOT NULL,
    comment_hunks_json JSONB NOT NULL,
    text_diff_unified TEXT NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS dataset_pairs (
    id SERIAL PRIMARY KEY,
    dataset_code VARCHAR(64) NOT NULL UNIQUE,
    language VARCHAR(32) NOT NULL,
    original_code TEXT NOT NULL,
    modified_code TEXT NOT NULL,
    ground_truth_label VARCHAR(32) NOT NULL,
    predicted_label VARCHAR(32),
    source_type VARCHAR(32) NOT NULL DEFAULT 'manual',
    split VARCHAR(32) NOT NULL DEFAULT 'test',
    formatter_used VARCHAR(64),
    is_valid BOOLEAN NOT NULL DEFAULT TRUE,
    processing_time_ms DOUBLE PRECISION,
    analysis_summary_json JSONB,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_dataset_pairs_language ON dataset_pairs(language);
CREATE INDEX IF NOT EXISTS idx_dataset_pairs_label ON dataset_pairs(ground_truth_label);
CREATE INDEX IF NOT EXISTS idx_dataset_pairs_split ON dataset_pairs(split);

CREATE TABLE IF NOT EXISTS evaluation_results (
    id SERIAL PRIMARY KEY,
    run_name VARCHAR(128) NOT NULL,
    dataset_split VARCHAR(32) NOT NULL DEFAULT 'test',
    total_samples INTEGER NOT NULL,
    accuracy DOUBLE PRECISION NOT NULL,
    macro_precision DOUBLE PRECISION NOT NULL,
    macro_recall DOUBLE PRECISION NOT NULL,
    macro_f1 DOUBLE PRECISION NOT NULL,
    per_class_metrics_json JSONB NOT NULL,
    confusion_matrix_json JSONB NOT NULL,
    text_diff_baseline_json JSONB NOT NULL,
    avg_processing_time_ms DOUBLE PRECISION NOT NULL,
    per_language_metrics_json JSONB NOT NULL,
    notes TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS processing_metrics (
    id SERIAL PRIMARY KEY,
    analysis_id INTEGER REFERENCES analysis_history(id) ON DELETE SET NULL,
    language VARCHAR(32) NOT NULL,
    stage VARCHAR(64) NOT NULL,
    duration_ms DOUBLE PRECISION NOT NULL,
    memory_kb INTEGER,
    success BOOLEAN NOT NULL DEFAULT TRUE,
    error_message TEXT,
    recorded_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_processing_metrics_language ON processing_metrics(language);
CREATE INDEX IF NOT EXISTS idx_processing_metrics_recorded_at ON processing_metrics(recorded_at DESC);

