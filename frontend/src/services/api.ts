import axios from "axios";
import type {
  CompareResponse,
  DashboardStatsResponse,
  DatasetListResponse,
  DatasetPair,
  EvaluationResponse,
  EvaluationResultOut,
  HealthInfo,
  HistoryListResponse,
  SupportedLanguage,
  SystemSettingsInfo,
} from "@/types";

const API_BASE_URL =
  import.meta.env.VITE_API_BASE_URL || "/api";

export const api = axios.create({
  baseURL: API_BASE_URL,
  timeout: 30000,
});

export async function fetchHealth(): Promise<HealthInfo> {
  const { data } = await api.get<HealthInfo>("/health");
  return data;
}

export async function fetchSettingsInfo(): Promise<SystemSettingsInfo> {
  const { data } = await api.get<SystemSettingsInfo>("/settings/info");
  return data;
}

export async function fetchDashboardStats(): Promise<DashboardStatsResponse> {
  const { data } = await api.get<DashboardStatsResponse>("/dashboard/stats");
  return data;
}

export async function compareCode(payload: {
  language: SupportedLanguage;
  original_code: string;
  modified_code: string;
  title?: string;
  save_history?: boolean;
}): Promise<CompareResponse> {
  const { data } = await api.post<CompareResponse>("/compare", payload);
  return data;
}

export async function compareUploadedFiles(formData: FormData): Promise<CompareResponse> {
  const { data } = await api.post<CompareResponse>("/compare/upload", formData, {
    headers: { "Content-Type": "multipart/form-data" },
  });
  return data;
}

export async function formatCode(payload: {
  language: SupportedLanguage;
  code: string;
  formatter?: string;
  style?: string;
}): Promise<{ formatted_code: string; formatter_used: string }> {
  const { data } = await api.post("/compare/format", payload);
  return data;
}

export async function fetchHistory(params?: {
  language?: string;
  classification?: string;
  status?: string;
  search?: string;
  page?: number;
  page_size?: number;
}): Promise<HistoryListResponse> {
  const { data } = await api.get<HistoryListResponse>("/history", { params });
  return data;
}

export async function fetchHistoryDetail(id: number): Promise<CompareResponse> {
  const { data } = await api.get<CompareResponse>(`/history/${id}`);
  return data;
}

export async function deleteHistoryItem(id: number): Promise<void> {
  await api.delete(`/history/${id}`);
}

export async function fetchDataset(params?: {
  language?: string;
  label?: string;
  source_type?: string;
  split?: string;
  limit?: number;
  offset?: number;
}): Promise<DatasetListResponse> {
  const { data } = await api.get<DatasetListResponse>("/dataset", { params });
  return data;
}

export async function createDatasetPair(payload: {
  language: SupportedLanguage;
  original_code: string;
  modified_code: string;
  ground_truth_label: "PURE_FORMATTING" | "COMMENT_ONLY" | "LOGIC_CHANGE";
  source_type?: string;
  split?: "development" | "test";
}): Promise<DatasetPair> {
  const { data } = await api.post<DatasetPair>("/dataset", payload);
  return data;
}

export async function updateDatasetPair(
  id: number,
  payload: {
    ground_truth_label?: "PURE_FORMATTING" | "COMMENT_ONLY" | "LOGIC_CHANGE";
    split?: "development" | "test";
    is_valid?: boolean;
  }
): Promise<DatasetPair> {
  const { data } = await api.patch<DatasetPair>(`/dataset/${id}`, payload);
  return data;
}

export async function deleteDatasetPair(id: number): Promise<void> {
  await api.delete(`/dataset/${id}`);
}

export async function generateDataset(payload: {
  language: string;
  count_per_category: number;
  include_comment_and_logic: boolean;
  split: "development" | "test";
}): Promise<{
  generated_count: number;
  skipped_invalid_count: number;
  formatter_versions: Record<string, string>;
  message: string;
}> {
  const { data } = await api.post("/dataset/generate", payload);
  return data;
}

export async function importDatasetFile(
  file: File,
  defaultSplit = "test"
): Promise<{ imported: number; skipped: number }> {
  const formData = new FormData();
  formData.append("file", file);
  formData.append("default_split", defaultSplit);
  const { data } = await api.post("/dataset/import", formData, {
    headers: { "Content-Type": "multipart/form-data" },
  });
  return data;
}

export function getDatasetExportUrl(format: "json" | "csv"): string {
  return `${API_BASE_URL}/dataset/export?format=${format}`;
}

export async function fetchEvaluation(): Promise<EvaluationResponse> {
  const { data } = await api.get<EvaluationResponse>("/evaluation");
  return data;
}

export async function runEvaluation(payload: {
  run_name: string;
  dataset_split: string;
  notes?: string;
}): Promise<EvaluationResultOut> {
  const { data } = await api.post<EvaluationResultOut>("/evaluation/run", payload);
  return data;
}

