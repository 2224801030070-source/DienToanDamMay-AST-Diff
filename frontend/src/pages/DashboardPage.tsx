import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { ArrowRight, Play } from "lucide-react";
import {
  Area,
  AreaChart,
  CartesianGrid,
  Cell,
  Legend,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { ClassificationBadge } from "@/components/ClassificationBadge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { useAnalysisContext } from "@/hooks/useAnalysisContext";
import { formatDateTime, formatMs } from "@/lib/utils";
import { fetchDashboardStats, fetchHistoryDetail } from "@/services/api";
import type { DashboardStatsResponse } from "@/types";

export function DashboardPage() {
  const [stats, setStats] = useState<DashboardStatsResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const { setActiveAnalysis } = useAnalysisContext();
  const navigate = useNavigate();

  const loadStats = async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await fetchDashboardStats();
      setStats(data);
    } catch (err: any) {
      setError(err?.response?.data?.detail || "Không thể tải dữ liệu Dashboard từ API.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadStats();
  }, []);

  const handleOpenAnalysis = async (id: number) => {
    try {
      const detail = await fetchHistoryDetail(id);
      setActiveAnalysis(detail);
      navigate("/compare");
    } catch {
      navigate("/history");
    }
  };

  if (loading) {
    return (
        <div className="space-y-4 animate-pulse">
          <div className="h-24 rounded-lg bg-slate-200/70" />
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <div className="h-72 rounded-lg bg-slate-200/70" />
            <div className="h-72 rounded-lg bg-slate-200/70" />
          </div>
        </div>
        );
  }

        if (error || !stats) {
    return (
        <Card>
          <CardContent className="py-10 text-center space-y-3">
            <p className="text-sm text-red-600">{error || "Không có dữ liệu."}</p>
            <Button onClick={loadStats}>Thử lại</Button>
          </CardContent>
        </Card>
        );
  }

  const pieData = stats.classification_distribution.filter((d) => d.value > 0);

        return (
        <div className="space-y-6">
            {/* Clean Quick-Start Bar */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-white border border-slate-200 rounded-lg px-5 py-4">
              <div>
                <h2 className="text-sm font-semibold text-slate-900">
                  Phân biệt thay đổi định dạng và thay đổi logic bằng cây cú pháp (AST)
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Hỗ trợ C, C++, Java, JavaScript (Tree-sitter) và Python (ast) với băm cây con SHA-256.
                </p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <Button variant="outline" size="sm" onClick={() => navigate("/evaluation")}>
                  Xem Evaluation
                </Button>
                <Button size="sm" onClick={() => navigate("/compare")}>
                  <Play className="h-3.5 w-3.5" />
                  So sánh mã nguồn
                </Button>
              </div>
            </div>

            {/* Unified Metric Strip (Linear/Vercel style — crisp hairline dividers) */}
            <Card className="overflow-hidden">
              <div className="grid grid-cols-2 lg:grid-cols-4 divide-y lg:divide-y-0 lg:divide-x divide-slate-200">
                <div className="p-5">
                  <p className="text-xs font-medium text-slate-500">Tổng lượt phân tích</p>
                  <p className="text-2xl font-semibold text-slate-900 mt-1 tabular-nums">
                    {stats.total_analyses}
                  </p>
                  <p className="text-[11px] text-slate-400 mt-1">Lưu trong lịch sử</p>
                </div>
                <div className="p-5">
                  <p className="text-xs font-medium text-slate-500">Cặp mã nguồn Dataset</p>
                  <p className="text-2xl font-semibold text-slate-900 mt-1 tabular-nums">
                    {stats.total_dataset_pairs}
                  </p>
                  <p className="text-[11px] text-slate-400 mt-1">Mục tiêu 1.000 cặp</p>
                </div>
                <div className="p-5">
                  <p className="text-xs font-medium text-slate-500">Độ chính xác phân loại</p>
                  <p className="text-2xl font-semibold text-[#1e40af] mt-1 tabular-nums">
                    {stats.system_accuracy !== null ? `${stats.system_accuracy}%` : "Chưa chạy"}
                  </p>
                  <p className="text-[11px] text-slate-400 mt-1">Đo từ Evaluation thực tế</p>
                </div>
                <div className="p-5">
                  <p className="text-xs font-medium text-slate-500">Thời gian xử lý TB</p>
                  <p className="text-2xl font-semibold text-slate-900 mt-1 tabular-nums">
                    {formatMs(stats.avg_processing_time_ms)}
                  </p>
                  <p className="text-[11px] text-slate-400 mt-1">Mỗi cặp mã nguồn</p>
                </div>
              </div>

              {/* Secondary Classification Counts Strip */}
              <div className="border-t border-slate-200 bg-slate-50/70 px-5 py-3 grid grid-cols-2 sm:grid-cols-4 gap-4 text-xs">
                <div className="flex items-center justify-between sm:justify-start sm:gap-2.5">
                  <span className="inline-flex items-center gap-1.5 text-slate-600">
                    <span className="h-2 w-2 rounded-full bg-emerald-500" />
                    Thuần định dạng
                  </span>
                  <span className="font-semibold text-slate-900 tabular-nums">
                    {stats.pure_formatting_count}
                  </span>
                </div>
                <div className="flex items-center justify-between sm:justify-start sm:gap-2.5">
                  <span className="inline-flex items-center gap-1.5 text-slate-600">
                    <span className="h-2 w-2 rounded-full bg-amber-500" />
                    Chỉ chú thích
                  </span>
                  <span className="font-semibold text-slate-900 tabular-nums">
                    {stats.comment_only_count}
                  </span>
                </div>
                <div className="flex items-center justify-between sm:justify-start sm:gap-2.5">
                  <span className="inline-flex items-center gap-1.5 text-slate-600">
                    <span className="h-2 w-2 rounded-full bg-red-500" />
                    Thay đổi logic
                  </span>
                  <span className="font-semibold text-slate-900 tabular-nums">
                    {stats.logic_change_count}
                  </span>
                </div>
                <div className="flex items-center justify-between sm:justify-start sm:gap-2.5">
                  <span className="inline-flex items-center gap-1.5 text-slate-600">
                    <span className="h-2 w-2 rounded-full bg-slate-400" />
                    Lỗi cú pháp
                  </span>
                  <span className="font-semibold text-slate-900 tabular-nums">
                    {stats.parse_error_count}
                  </span>
                </div>
              </div>
            </Card>

          {/* Charts */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
              <Card>
                <CardHeader>
                  <CardTitle>Tỷ lệ phân loại thay đổi</CardTitle>
                  <CardDescription>Phân bố kết quả trên các lần so sánh đã lưu</CardDescription>
                </CardHeader>
                  <CardContent className="h-64">
                    {pieData.length === 0 ? (
              <div className="h-full flex flex-col items-center justify-center text-xs text-slate-500 gap-2.5">
                <p>Chưa có lượt so sánh nào được lưu trong lịch sử.</p>
                <Button size="sm" variant="outline" onClick={() => navigate("/compare")}>
                  Thử so sánh ngay
                  <ArrowRight className="h-3.5 w-3.5" />
                </Button>
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={pieData}
                    dataKey="value"
                    nameKey="name"
                    cx="50%"
                    cy="50%"
                    innerRadius={52}
                    outerRadius={82}
                    paddingAngle={2}
                  >
                    {pieData.map((entry, idx) => (
                      <Cell key={idx} fill={entry.color} />
                    ))}
                  </Pie>
                  <Tooltip />
                  <Legend wrapperStyle={{ fontSize: 12 }} />
                </PieChart>
              </ResponsiveContainer>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Tần suất phân tích theo ngày</CardTitle>
            <CardDescription>Số lượng cặp mã nguồn được kiểm tra theo thời gian</CardDescription>
          </CardHeader>
          <CardContent className="h-64">
            {stats.analyses_over_time.length === 0 ? (
              <div className="h-full flex items-center justify-center text-xs text-slate-500">
                Dữ liệu biểu đồ sẽ xuất hiện sau khi bạn thực hiện so sánh.
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={stats.analyses_over_time}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                  <XAxis dataKey="date" tick={{ fontSize: 11 }} />
                  <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                  <Tooltip />
                  <Legend wrapperStyle={{ fontSize: 12 }} />
                  <Area
                    type="monotone"
                    dataKey="PURE_FORMATTING"
                    name="Thuần định dạng"
                    stackId="1"
                    stroke="#16a34a"
                    fill="#22c55e"
                    fillOpacity={0.25}
                  />
                  <Area
                    type="monotone"
                    dataKey="COMMENT_ONLY"
                    name="Chỉ chú thích"
                    stackId="1"
                    stroke="#d97706"
                    fill="#f59e0b"
                    fillOpacity={0.25}
                  />
                  <Area
                    type="monotone"
                    dataKey="LOGIC_CHANGE"
                    name="Thay đổi logic"
                    stackId="1"
                    stroke="#dc2626"
                    fill="#ef4444"
                    fillOpacity={0.25}
                  />
                </AreaChart>
              </ResponsiveContainer>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Recent Analyses */}
      <Card>
        <CardHeader className="flex flex-row items-center justify-between border-b border-slate-100">
          <div>
            <CardTitle>Phân tích gần đây</CardTitle>
            <CardDescription>Bấm vào một dòng để mở lại mã nguồn và cây AST</CardDescription>
          </div>
          <Button variant="ghost" size="sm" onClick={() => navigate("/history")}>
            Xem tất cả
            <ArrowRight className="h-3.5 w-3.5" />
          </Button>
        </CardHeader>
        <CardContent className="p-0">
          {stats.recent_analyses.length === 0 ? (
            <p className="text-xs text-slate-500 py-8 text-center">
              Chưa có lịch sử so sánh nào.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm text-left">
                <thead className="text-[11px] font-medium text-slate-500 uppercase bg-slate-50/80 border-b border-slate-200">
                  <tr>
                    <th className="py-2.5 px-5">Tiêu đề</th>
                    <th className="py-2.5 px-4">Ngôn ngữ</th>
                    <th className="py-2.5 px-4">Kết quả</th>
                    <th className="py-2.5 px-4">Text / AST</th>
                    <th className="py-2.5 px-4">Thời gian</th>
                    <th className="py-2.5 px-5 text-right">Ngày tạo</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {stats.recent_analyses.map((row) => (
                    <tr
                      key={row.id}
                      onClick={() => handleOpenAnalysis(row.id)}
                      className="hover:bg-slate-50 cursor-pointer transition-colors"
                    >
                      <td className="py-3 px-5 font-medium text-slate-900 max-w-[240px] truncate">
                        {row.title}
                      </td>
                      <td className="py-3 px-4 uppercase font-mono text-xs text-slate-600">
                        {row.language}
                      </td>
                      <td className="py-3 px-4">
                        <ClassificationBadge classification={row.classification} />
                      </td>
                      <td className="py-3 px-4 text-xs text-slate-600 tabular-nums">
                        {row.text_diff_lines} dòng · {row.ast_changed_nodes} node
                      </td>
                      <td className="py-3 px-4 text-xs text-slate-600 tabular-nums">
                        {formatMs(row.processing_time_ms)}
                      </td>
                      <td className="py-3 px-5 text-right text-xs text-slate-400">
                        {formatDateTime(row.created_at)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
