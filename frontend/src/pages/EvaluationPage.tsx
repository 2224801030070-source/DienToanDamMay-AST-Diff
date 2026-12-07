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
          "Không thể chạy đánh giá. Hãy kiểm tra bộ dữ liệu đã có cặp mẫu cho split này chưa."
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
          metric: "Macro Precision (%)",
          AST_Classifier: latest.macro_precision,
          Text_Diff_Baseline: latest.text_diff_baseline.macro_precision,
        },
        {
          metric: "Macro Recall (%)",
          AST_Classifier: latest.macro_recall,
          Text_Diff_Baseline: latest.text_diff_baseline.macro_recall,
        },
        {
          metric: "Macro F1-Score (%)",
          AST_Classifier: latest.macro_f1,
          Text_Diff_Baseline: latest.text_diff_baseline.macro_f1,
        },
      ]
    : [];

  const langChartData = latest
    ? Object.entries(latest.per_language_metrics).map(([lang, m]) => ({
        language: lang.toUpperCase(),
        accuracy: m.accuracy,
        f1: m.macro_f1,
        avg_ms: m.avg_processing_time_ms,
        total: m.total,
      }))
    : [];

  return (
    <div className="space-y-6">
      {/* Control Panel */}
      <Card>
        <CardHeader className="pb-3">
          <CardTitle>Chạy thực nghiệm đánh giá mô hình AST vs Text Diff</CardTitle>
          <CardDescription>
            Tính toán Accuracy, Precision, Recall, F1-score, Confusion Matrix và thời gian xử lý thực tế trên dữ liệu thật.
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-wrap items-center gap-3">
          <input
            type="text"
            value={runName}
            onChange={(e) => setRunName(e.target.value)}
            className="h-9 rounded-lg border px-3 text-sm min-w-[240px]"
            placeholder="Tên lần đánh giá..."
          />
          <select
            value={split}
            onChange={(e) => setSplit(e.target.value)}
            className="h-9 rounded-lg border px-3 text-sm bg-white"
          >
            <option value="test">Tập Test (test)</option>
            <option value="development">Tập Development (development)</option>
            <option value="all">Toàn bộ Dataset (all)</option>
          </select>
          <Button onClick={handleRun} disabled={running}>
            <Play className="h-4 w-4" />
            {running ? "Đang chạy đánh giá..." : "Chạy đánh giá thực tế"}
          </Button>
          {error && <p className="text-xs text-red-600">{error}</p>}
        </CardContent>
      </Card>

      {/* Split Leakage Verification */}
      {leakage && (
        <div
          className={`rounded-xl border p-4 flex items-center justify-between gap-3 ${
            leakage.has_leakage
              ? "bg-red-50 border-red-200 text-red-900"
              : "bg-emerald-50 border-emerald-200 text-emerald-900"
          }`}
        >
          <div className="flex items-center gap-2.5 text-sm">
            {leakage.has_leakage ? (
              <AlertTriangle className="h-5 w-5 text-red-600 shrink-0" />
            ) : (
              <ShieldCheck className="h-5 w-5 text-emerald-600 shrink-0" />
            )}
            <span>
              Kiểm tra rò rỉ dữ liệu (Development vs Test): Development ={" "}
              <strong>{leakage.development_count}</strong> mẫu, Test ={" "}
              <strong>{leakage.test_count}</strong> mẫu, Trùng lặp/Biến thể gần giống ={" "}
              <strong>{leakage.overlap_count}</strong>.
            </span>
          </div>
          <Badge variant={leakage.has_leakage ? "red" : "green"}>
            {leakage.has_leakage ? "Có trùng lặp" : "Sạch (No Leakage)"}
          </Badge>
        </div>
      )}

      {loading ? (
        <p className="text-sm text-slate-500 py-8 text-center">Đang tải kết quả đánh giá...</p>
      ) : !latest ? (
        <Card>
          <CardContent className="py-12 text-center space-y-2">
            <p className="text-sm text-slate-600">
              Chưa có kết quả đánh giá thực tế nào. Hãy sinh hoặc nhập dữ liệu tại trang Dataset rồi nhấn "Chạy đánh giá thực tế".
            </p>
          </CardContent>
        </Card>
      ) : (
        <>
          {/* KPI Cards */}
          <div className="grid grid-cols-2 lg:grid-cols-6 gap-4">
            <Card>
              <CardContent className="pt-4">
                <p className="text-xs text-slate-500">Accuracy (AST)</p>
                <p className="text-2xl font-bold text-blue-700 mt-1">{latest.accuracy}%</p>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="pt-4">
                <p className="text-xs text-slate-500">Macro Precision</p>
                <p className="text-2xl font-bold text-slate-900 mt-1">{latest.macro_precision}%</p>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="pt-4">
                <p className="text-xs text-slate-500">Macro Recall</p>
                <p className="text-2xl font-bold text-slate-900 mt-1">{latest.macro_recall}%</p>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="pt-4">
                <p className="text-xs text-slate-500">Macro F1-Score</p>
                <p className="text-2xl font-bold text-emerald-700 mt-1">{latest.macro_f1}%</p>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="pt-4">
                <p className="text-xs text-slate-500">Text Diff Baseline</p>
                <p className="text-2xl font-bold text-rose-600 mt-1">
                  {latest.text_diff_baseline.accuracy}%
                </p>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="pt-4">
                <p className="text-xs text-slate-500">Thời gian TB / cặp</p>
                <p className="text-2xl font-bold text-slate-900 mt-1">
                  {formatMs(latest.avg_processing_time_ms)}
                </p>
              </CardContent>
            </Card>
          </div>

          {/* Target Indicator */}
          <div className="flex items-center gap-2 text-xs text-slate-600">
            <CheckCircle2
              className={`h-4 w-4 ${
                latest.accuracy >= 90 ? "text-emerald-600" : "text-amber-500"
              }`}
            />
            <span>
              Kết quả đo thực tế trên <strong>{latest.total_samples}</strong> cặp ({latest.dataset_split}) —{" "}
              {latest.accuracy >= 90
                ? "Đạt mục tiêu nghiên cứu >= 90%."
                : "Chưa đạt mục tiêu 90%, cần rà soát các mẫu lỗi."}
            </span>
          </div>

          {/* Charts */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <Card>
              <CardHeader>
                <CardTitle>So sánh AST Classifier vs Text Diff truyền thống</CardTitle>
                <CardDescription>
                  Text Diff đánh dấu mọi thay đổi khoảng trắng/chú thích là thay đổi code
                </CardDescription>
              </CardHeader>
              <CardContent className="h-72">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={comparisonChartData}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                    <XAxis dataKey="metric" tick={{ fontSize: 11 }} />
                    <YAxis domain={[0, 100]} tick={{ fontSize: 11 }} />
                    <Tooltip />
                    <Legend />
                    <Bar dataKey="AST_Classifier" name="AST + SHA-256" fill="#2563eb" radius={[4, 4, 0, 0]} />
                    <Bar dataKey="Text_Diff_Baseline" name="Text Diff" fill="#94a3b8" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>Độ chính xác & Thời gian xử lý theo ngôn ngữ</CardTitle>
                <CardDescription>Thống kê chi tiết trên từng ngôn ngữ lập trình</CardDescription>
              </CardHeader>
              <CardContent className="h-72">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={langChartData}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                    <XAxis dataKey="language" tick={{ fontSize: 12 }} />
                    <YAxis yAxisId="left" domain={[0, 100]} tick={{ fontSize: 11 }} />
                    <YAxis yAxisId="right" orientation="right" tick={{ fontSize: 11 }} />
                    <Tooltip />
                    <Legend />
                    <Bar yAxisId="left" dataKey="accuracy" name="Accuracy (%)" fill="#16a34a" radius={[4, 4, 0, 0]} />
                    <Bar yAxisId="right" dataKey="avg_ms" name="Avg Time (ms)" fill="#0284c7" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </CardContent>
            </Card>
          </div>

          {/* Per-class & Confusion Matrix */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <Card>
              <CardHeader>
                <CardTitle>Chỉ số chi tiết từng nhãn phân loại</CardTitle>
              </CardHeader>
              <CardContent>
                <table className="w-full text-sm text-left">
                  <thead className="text-xs uppercase text-slate-500 bg-slate-50 border-b">
                    <tr>
                      <th className="py-2 px-3">Nhãn</th>
                      <th className="py-2 px-3">Precision</th>
                      <th className="py-2 px-3">Recall</th>
                      <th className="py-2 px-3">F1-Score</th>
                      <th className="py-2 px-3">Support</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y">
                    {Object.entries(latest.per_class_metrics).map(([label, m]) => (
                      <tr key={label}>
                        <td className="py-2.5 px-3 font-semibold text-xs">{label}</td>
                        <td className="py-2.5 px-3">{m.precision}%</td>
                        <td className="py-2.5 px-3">{m.recall}%</td>
                        <td className="py-2.5 px-3 font-semibold">{m.f1_score}%</td>
                        <td className="py-2.5 px-3">{m.support}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>Ma trận nhầm lẫn (Confusion Matrix)</CardTitle>
                <CardDescription>Hàng: Nhãn thực tế (Actual) · Cột: Nhãn dự đoán (Predicted)</CardDescription>
              </CardHeader>
              <CardContent>
                <div className="overflow-x-auto">
                  <table className="w-full text-xs text-center border">
                    <thead className="bg-slate-50">
                      <tr>
                        <th className="p-2 border text-left">Actual \ Pred</th>
                        {latest.confusion_matrix.col_labels.map((col) => (
                          <th key={col} className="p-2 border font-semibold">
                            {col}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {latest.confusion_matrix.row_labels.map((rowLbl, rIdx) => (
                        <tr key={rowLbl}>
                          <td className="p-2 border text-left font-semibold bg-slate-50">{rowLbl}</td>
                          {latest.confusion_matrix.matrix[rIdx].map((val, cIdx) => (
                            <td
                              key={cIdx}
                              className={`p-2 border font-mono font-bold ${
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
                </div>
              </CardContent>
            </Card>
          </div>

          {/* Evaluation History */}
          {evalData && evalData.history.length > 0 && (
            <Card>
              <CardHeader>
                <CardTitle>Lịch sử các lần chạy đánh giá</CardTitle>
              </CardHeader>
              <CardContent>
                <div className="overflow-x-auto">
                  <table className="w-full text-sm text-left">
                    <thead className="text-xs uppercase text-slate-500 bg-slate-50 border-b">
                      <tr>
                        <th className="py-2 px-3">Tên lần chạy</th>
                        <th className="py-2 px-3">Split</th>
                        <th className="py-2 px-3">Số mẫu</th>
                        <th className="py-2 px-3">Accuracy</th>
                        <th className="py-2 px-3">Macro F1</th>
                        <th className="py-2 px-3">TB Time</th>
                        <th className="py-2 px-3">Thời điểm</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y">
                      {evalData.history.map((h) => (
                        <tr key={h.id}>
                          <td className="py-2 px-3 font-medium">{h.run_name}</td>
                          <td className="py-2 px-3">{h.dataset_split}</td>
                          <td className="py-2 px-3">{h.total_samples}</td>
                          <td className="py-2 px-3 font-semibold text-blue-700">{h.accuracy}%</td>
                          <td className="py-2 px-3">{h.macro_f1}%</td>
                          <td className="py-2 px-3">{formatMs(h.avg_processing_time_ms)}</td>
                          <td className="py-2 px-3 text-xs text-slate-500">
                            {formatDateTime(h.created_at)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </CardContent>
            </Card>
          )}
        </>
      )}
    </div>
  );
}

