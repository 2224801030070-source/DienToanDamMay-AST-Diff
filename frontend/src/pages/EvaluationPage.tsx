import { useEffect, useState } from "react";
import { AlertTriangle, CheckCircle2, Play, ShieldCheck } from "lucide-react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { formatDateTime, formatMs } from "@/lib/utils";
import { fetchEvaluation, runEvaluation } from "@/services/api";
import type { EvaluationResponse } from "@/types";

export function EvaluationPage() {
  const [evalData, setEvalData] = useState<EvaluationResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [running, setRunning] = useState(false);
  const [split, setSplit] = useState("test");
  const [runName, setRunName] = useState("AST vs Text Diff Benchmark");
  const [error, setError] = useState<string | null>(null);

  const loadEval = async () => {
    setLoading(true);
    try {
      const res = await fetchEvaluation();
      setEvalData(res);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadEval();
  }, []);

  const handleRun = async () => {
    setRunning(true);
    setError(null);
    try {
      await runEvaluation({ run_name: runName, dataset_split: split });
      await loadEval();
    } catch (err: any) {
      setError(
        err?.response?.data?.detail ||
          "Không thể chạy đánh giá. Kiểm tra xem Dataset đã có mẫu cho split này chưa."
      );
    } finally {
      setRunning(false);
    }
  };

  const latest = evalData?.latest;
  const leakage = evalData?.leakage_check;

  const comparisonChartData = latest
    ? [
      {
        metric: "Accuracy (%)",
        AST_Classifier: latest.accuracy,
        Text_Diff_Baseline: latest.text_diff_baseline.accuracy,
      },
      {
        metric: "Precision (%)",
        AST_Classifier: latest.macro_precision,
        Text_Diff_Baseline: latest.text_diff_baseline.macro_precision,
      },
      {
        metric: "Recall (%)",
        AST_Classifier: latest.macro_recall,
        Text_Diff_Baseline: latest.text_diff_baseline.macro_recall,
      },
      {
        metric: "F1-Score (%)",
        AST_Classifier: latest.macro_f1,
        Text_Diff_Baseline: latest.text_diff_baseline.macro_f1,
      },
    ]
    : [];

  const langChartData = latest
    ? Object.entries(latest.per_language_metrics).map(([lang, m]) => ({
      language: lang.toUpperCase(),
      accuracy: m.accuracy,
      avg_ms: m.avg_processing_time_ms,
    }))
    : [];

  return (
      <div className="space-y-5">
        <Card>
          <CardHeader className="pb-3">
            <CardTitle>Chạy kiểm thử & Đánh giá độ chính xác</CardTitle>
            <CardDescription>
              Đo thực tế Accuracy, Precision, Recall, F1-score và đối chiếu với phương pháp Text Diff.
            </CardDescription>
          </CardHeader>
            <CardContent className="flex flex-wrap items-center gap-2.5">
              <input
                type="text"
                value={runName}
                onChange={(e) => setRunName(e.target.value)}
                className="h-9 rounded-md border border-slate-200 px-3 text-sm min-w-[230px]"
                placeholder="Tên lần chạy..."
              />
              <select
                value={split}
                onChange={(e) => setSplit(e.target.value)}
                className="h-9 rounded-md border border-slate-200 px-3 text-sm bg-white"
              >
                <option value="test">Tập Test</option>
                <option value="development">Tập Development</option>
                <option value="all">Toàn bộ Dataset</option>
              </select>
                <Button size="sm" onClick={handleRun} disabled={running}>
                  <Play className="h-3.5 w-3.5" />
                  {running ? "Đang đánh giá..." : "Chạy đánh giá"}
                </Button>
                {error && <p className="text-xs text-red-600">{error}</p>}
            </CardContent>
        </Card>

        {leakage && (
              <div className="rounded-lg border border-slate-200 bg-white px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-xs">
                <div className="flex items-center gap-2 text-slate-700">
                  {leakage.has_leakage ? (
              <AlertTriangle className="h-4 w-4 text-red-600 shrink-0" />
                  ) : (
              <ShieldCheck className="h-4 w-4 text-emerald-600 shrink-0" />
                  )}
                  <span>
                    Kiểm tra trùng lặp giữa Development ({leakage.development_count}) và Test (
                    {leakage.test_count}): <strong>{leakage.overlap_count}</strong> cặp trùng.
                  </span>
                </div>
                <Badge variant={leakage.has_leakage ? "red" : "green"}>
                  {leakage.has_leakage ? "Có rò rỉ" : "Không rò rỉ"}
                </Badge>
              </div>
      )}

              {loading ? (
        <p className="text-xs text-slate-500 py-8 text-center">Đang tải kết quả đánh giá...</p>
              ) : !latest ? (
                <Card>
                    <CardContent className="py-10 text-center text-xs text-slate-500">
                      Chưa có lần đánh giá nào. Hãy nạp dữ liệu ở mục Dataset rồi nhấn "Chạy đánh giá".
                    </CardContent>
                </Card>
              ) : (
                <>
                        {/* Unified Metrics Strip */}
                        <Card className="overflow-hidden">
                          <div className="grid grid-cols-2 lg:grid-cols-6 divide-y lg:divide-y-0 lg:divide-x divide-slate-200">
                            <div className="p-4">
                              <p className="text-xs text-slate-500">Accuracy (AST)</p>
                            <p className="text-2xl font-semibold text-[#1e40af] mt-1 tabular-nums">
                              {latest.accuracy}%
                            </p>
                          </div>
                          <div className="p-4">
                            <p className="text-xs text-slate-500">Precision</p>
                            <p className="text-2xl font-semibold text-slate-900 mt-1 tabular-nums">
                              {latest.macro_precision}%
                            </p>
                          </div>
                          <div className="p-4">
                            <p className="text-xs text-slate-500">Recall</p>
                            <p className="text-2xl font-semibold text-slate-900 mt-1 tabular-nums">
                              {latest.macro_recall}%
                            </p>
                          </div>
                          <div className="p-4">
                            <p className="text-xs text-slate-500">Macro F1</p>
                            <p className="text-2xl font-semibold text-emerald-700 mt-1 tabular-nums">
                              {latest.macro_f1}%
                            </p>
                          </div>
                          <div className="p-4">
                            <p className="text-xs text-slate-500">Text Diff Baseline</p>
                              <p className="text-2xl font-semibold text-red-600 mt-1 tabular-nums">
                                {latest.text_diff_baseline.accuracy}%
                              </p>
                            </div>
                            <div className="p-4">
                              <p className="text-xs text-slate-500">Thời gian TB</p>
                              <p className="text-2xl font-semibold text-slate-900 mt-1 tabular-nums">
                                {formatMs(latest.avg_processing_time_ms)}
                              </p>
                  </div>
                </div>
              <div className="px-4 py-2.5 bg-slate-50 border-t border-slate-200 text-xs text-slate-600 flex items-center gap-2">
                <CheckCircle2
                  className={`h-4 w-4 ${latest.accuracy >= 90 ? "text-emerald-600" : "text-amber-500"}`}
                />
                <span>
                  Đo trên <strong>{latest.total_samples}</strong> cặp ({latest.dataset_split}) —{" "}
                  {latest.accuracy >= 90
                    ? "Đạt mục tiêu nghiên cứu >= 90%."
                    : "Chưa đạt ngưỡng 90%."}
                </span>
              </div>
            </Card>

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
                <Card>
                  <CardHeader>
                    <CardTitle>AST + SHA-256 vs Text Diff truyền thống</CardTitle>
                    <CardDescription>So sánh độ chính xác trên cùng tập dữ liệu</CardDescription>
                  </CardHeader>
                    <CardContent className="h-64">
                      <ResponsiveContainer width="100%" height="100%">
                        <BarChart data={comparisonChartData}>
                          <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                          <XAxis dataKey="metric" tick={{ fontSize: 11 }} />
                          <YAxis domain={[0, 100]} tick={{ fontSize: 11 }} />
                          <Tooltip />
                          <Legend wrapperStyle={{ fontSize: 12 }} />
                          <Bar
                            dataKey="AST_Classifier"
                            name="AST + SHA-256"
                            fill="#1d4ed8"
                            radius={[4, 4, 0, 0]}
                          />
                          <Bar
                            dataKey="Text_Diff_Baseline"
                            name="Text Diff"
                            fill="#94a3b8"
                            radius={[4, 4, 0, 0]}
                          />
                        </BarChart>
                      </ResponsiveContainer>
                    </CardContent>
                </Card>

                <Card>
                  <CardHeader>
                    <CardTitle>Hiệu năng theo từng ngôn ngữ</CardTitle>
                    <CardDescription>Accuracy (%) và thời gian xử lý trung bình (ms)</CardDescription>
                  </CardHeader>
                    <CardContent className="h-64">
                      <ResponsiveContainer width="100%" height="100%">
                        <BarChart data={langChartData}>
                          <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                          <XAxis dataKey="language" tick={{ fontSize: 11 }} />
                          <YAxis yAxisId="left" domain={[0, 100]} tick={{ fontSize: 11 }} />
                          <YAxis yAxisId="right" orientation="right" tick={{ fontSize: 11 }} />
                          <Tooltip />
                          <Legend wrapperStyle={{ fontSize: 12 }} />
                          <Bar
                            yAxisId="left"
                            dataKey="accuracy"
                            name="Accuracy (%)"
                            fill="#16a34a"
                            radius={[4, 4, 0, 0]}
                          />
                          <Bar
                            yAxisId="right"
                            dataKey="avg_ms"
                            name="Avg Time (ms)"
                            fill="#0284c7"
                            radius={[4, 4, 0, 0]}
                          />
                        </BarChart>
                      </ResponsiveContainer>
                    </CardContent>
                </Card>
              </div>

                <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
                  <Card>
                      <CardHeader className="border-b border-slate-100">
                        <CardTitle>Chỉ số theo từng nhóm nhãn</CardTitle>
                      </CardHeader>
                        <CardContent className="p-0">
                          <table className="w-full text-sm text-left">
                              <thead className="text-[11px] uppercase text-slate-500 bg-slate-50 border-b">
                                <tr>
                                  <th className="py-2.5 px-4">Nhãn</th>
                                  <th className="py-2.5 px-3">Precision</th>
                                  <th className="py-2.5 px-3">Recall</th>
                                  <th className="py-2.5 px-3">F1-Score</th>
                                  <th className="py-2.5 px-4 text-right">Mẫu</th>
                                </tr>
                              </thead>
                                <tbody className="divide-y divide-slate-100">
                                  {Object.entries(latest.per_class_metrics).map(([label, m]) => (
                                    <tr key={label}>
                                      <td className="py-2.5 px-4 font-mono text-xs font-medium">{label}</td>
                                      <td className="py-2.5 px-3 tabular-nums">{m.precision}%</td>
                                      <td className="py-2.5 px-3 tabular-nums">{m.recall}%</td>
                                      <td className="py-2.5 px-3 font-semibold tabular-nums">{m.f1_score}%</td>
                                      <td className="py-2.5 px-4 text-right tabular-nums">{m.support}</td>
                                    </tr>
                                  ))}
                                </tbody>
                              </table>
                            </CardContent>
                          </Card>

                          <Card>
                              <CardHeader className="border-b border-slate-100">
                                <CardTitle>Confusion Matrix</CardTitle>
                                <CardDescription>Hàng: Thực tế · Cột: Dự đoán</CardDescription>
                              </CardHeader>
              <CardContent className="pt-4 overflow-x-auto">
                <table className="w-full text-xs text-center border border-slate-200">
                  <thead className="bg-slate-50">
                    <tr>
                      <th className="p-2 border border-slate-200 text-left">Actual \ Pred</th>
                      {latest.confusion_matrix.col_labels.map((col) => (
                        <th key={col} className="p-2 border border-slate-200 font-medium">
                          {col}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {latest.confusion_matrix.row_labels.map((rowLbl, rIdx) => (
                      <tr key={rowLbl}>
                        <td className="p-2 border border-slate-200 text-left font-medium bg-slate-50">
                          {rowLbl}
                        </td>
                        {latest.confusion_matrix.matrix[rIdx].map((val, cIdx) => (
                          <td
                            key={cIdx}
                            className={`p-2 border border-slate-200 font-mono font-semibold ${
                              rIdx === cIdx
                                ? "bg-emerald-50 text-emerald-800"
                                : val > 0
                                ? "bg-red-50 text-red-700"
                                : "text-slate-400"
                            }`}
                          >
                            {val}
                          </td>
                        ))}
                      </tr>
                                        ))}
                                      </tbody>
                                  </table>
                              </CardContent>
                          </Card>
                        </div>

                        {evalData && evalData.history.length > 0 && (
                          <Card>
                              <CardHeader className="border-b border-slate-100">
                                <CardTitle>Lịch sử chạy đánh giá</CardTitle>
                              </CardHeader>
                                        <CardContent className="p-0 overflow-x-auto">
                                          <table className="w-full text-sm text-left">
                                            <thead className="text-[11px] uppercase text-slate-500 bg-slate-50 border-b">
                                              <tr>
                                                <th className="py-2.5 px-4">Tên lần chạy</th>
                                                <th className="py-2.5 px-3">Split</th>
                                                <th className="py-2.5 px-3">Mẫu</th>
                                                <th className="py-2.5 px-3">Accuracy</th>
                                                <th className="py-2.5 px-3">Macro F1</th>
                                                <th className="py-2.5 px-3">Thời gian TB</th>
                                                <th className="py-2.5 px-4 text-right">Thời điểm</th>
                                              </tr>
                                            </thead>
                                            <tbody className="divide-y divide-slate-100">
                                              {evalData.history.map((h) => (
                                                <tr key={h.id}>
                                                  <td className="py-2.5 px-4 font-medium">{h.run_name}</td>
                                                  <td className="py-2.5 px-3 text-xs">{h.dataset_split}</td>
                                                  <td className="py-2.5 px-3 tabular-nums">{h.total_samples}</td>
                                                  <td className="py-2.5 px-3 font-semibold text-blue-700 tabular-nums">
                                                    {h.accuracy}%
                                                  </td>
                                                  <td className="py-2.5 px-3 tabular-nums">{h.macro_f1}%</td>
                                                  <td className="py-2.5 px-3 text-xs tabular-nums">
                                                    {formatMs(h.avg_processing_time_ms)}
                                                  </td>
                                                  <td className="py-2.5 px-4 text-right text-xs text-slate-400">
                                                    {formatDateTime(h.created_at)}
                                                  </td>
                                                </tr>
                    ))}
                                      </tbody>
                                  </table>
                              </CardContent>
                          </Card>
                        )}
                      </>
      )}
                    </div>
                    );
}
