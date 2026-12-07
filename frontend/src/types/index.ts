export type SupportedLanguage = "c" | "cpp" | "java" | "javascript" | "python";

export type ClassificationType =
  | "PURE_FORMATTING"
  | "COMMENT_ONLY"
  | "LOGIC_CHANGE"
  | "PARSE_ERROR";

export type ChangeLevelType = "NONE" | "LOW" | "MEDIUM" | "HIGH" | "ERROR";

export interface ASTNodeData {
  id: string;
  type: string;
  value: string | null;
  hash: string;
  status: "unchanged" | "modified" | "added" | "removed";
  start_line: number;
  end_line: number;
  start_col: number;
  end_col: number;
  total_nodes: number;
  children: ASTNodeData[];
}

export interface LogicHunk {
  kind: "added" | "removed" | "modified" | "parse_error";
  node_type: string;
  description: string;
  orig_start_line: number | null;
  orig_end_line: number | null;
  mod_start_line: number | null;
  mod_end_line: number | null;
  old_value: string | null;
  new_value: string | null;
}

export interface CommentHunk {
  kind: "added" | "removed" | "modified";
  old_text: string | null;
  new_text: string | null;
  orig_line: number | null;
  mod_line: number | null;
}

export interface CompareResponse {
  analysis_id: number | null;
  title: string;
  language: SupportedLanguage;
  classification: ClassificationType;
  change_level: ChangeLevelType;
  text_diff_lines: number;
  ast_changed_nodes: number;
  ast_similarity: number;
  processing_time_ms: number;
  explanation: string;
  original_root_hash: string;
  modified_root_hash: string;
  original_ast: ASTNodeData;
  modified_ast: ASTNodeData;
  logic_hunks: LogicHunk[];
  comment_hunks: CommentHunk[];
  diff_details: Record<string, any>;
  text_diff_unified: string;
  original_code: string;
  modified_code: string;
  created_at: string | null;
}

export interface HistoryItem {
  id: number;
  title: string;
  language: SupportedLanguage;
  classification: ClassificationType;
  change_level: ChangeLevelType;
  text_diff_lines: number;
  ast_changed_nodes: number;
  ast_similarity: number;
  processing_time_ms: number;
  explanation: string;
  status: string;
  performer: string;
  created_at: string;
}

export interface HistoryListResponse {
  items: HistoryItem[];
  total: number;
  page: number;
  page_size: number;
}

export interface DashboardStatsResponse {
  total_analyses: number;
  total_dataset_pairs: number;
  pure_formatting_count: number;
  comment_only_count: number;
  logic_change_count: number;
  parse_error_count: number;
  system_accuracy: number | null;
  avg_processing_time_ms: number;
  classification_distribution: Array<{
    name: string;
    value: number;
    color: string;
  }>;
  analyses_over_time: Array<{
    date: string;
    total: number;
    PURE_FORMATTING: number;
    COMMENT_ONLY: number;
    LOGIC_CHANGE: number;
  }>;
  recent_analyses: HistoryItem[];
}

export interface DatasetPair {
  id: number;
  dataset_code: string;
  language: SupportedLanguage;
  original_code: string;
  modified_code: string;
  ground_truth_label: "PURE_FORMATTING" | "COMMENT_ONLY" | "LOGIC_CHANGE";
  predicted_label: string | null;
  source_type: string;
  split: "development" | "test";
  formatter_used: string | null;
  is_valid: boolean;
  processing_time_ms: number | null;
  analysis_summary_json: Record<string, any> | null;
  created_at: string;
  updated_at: string;
}

export interface DatasetListResponse {
  items: DatasetPair[];
  total: number;
  target_total: number;
  progress_percent: number;
  status_message: string;
  language_stats: Record<string, number>;
  label_stats: Record<string, number>;
  source_stats: Record<string, number>;
  split_stats: Record<string, number>;
}

export interface EvaluationResultOut {
  id: number;
  run_name: string;
  dataset_split: string;
  total_samples: number;
  accuracy: number;
  macro_precision: number;
  macro_recall: number;
  macro_f1: number;
  per_class_metrics: Record<
    string,
    { precision: number; recall: number; f1_score: number; support: number }
  >;
  confusion_matrix: {
    row_labels: string[];
    col_labels: string[];
    matrix: number[][];
  };
  text_diff_baseline: {
    accuracy: number;
    macro_precision: number;
    macro_recall: number;
    macro_f1: number;
    per_class: Record<string, any>;
  };
  avg_processing_time_ms: number;
  per_language_metrics: Record<
    string,
    {
      total: number;
      accuracy: number;
      macro_f1: number;
      avg_processing_time_ms: number;
    }
  >;
  notes: string | null;
  created_at: string;
}

export interface EvaluationResponse {
  latest: EvaluationResultOut | null;
  history: EvaluationResultOut[];
  leakage_check: {
    development_count: number;
    test_count: number;
    overlap_count: number;
    has_leakage: boolean;
    overlapping_pairs: Array<{ test_code: string; dev_code: string; language: string }>;
  };
}

export interface HealthInfo {
  status: string;
  database: string;
  parsers: Record<string, boolean>;
  formatters: Record<string, string>;
}

export interface SystemSettingsInfo {
  app_name: string;
  environment: string;
  supported_languages: string[];
  max_code_size_bytes: number;
  formatter_timeout_seconds: number;
  analysis_timeout_seconds: number;
  database_dialect: string;
  async_tasks_enabled: boolean;
  target_dataset_size: number;
  formatters: Record<string, string>;
}

