import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  Activity,
  Clock,
  Database,
  ExternalLink,
  FileCode2,
  GitCompare,
  MessageSquareText,
  Sparkles,
  Target,
} from "lucide-react";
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
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4 animate-pulse">
        {Array.from({ length: 8 }).map((_, idx) => (
          <div key={idx} className="h-28 rounded-xl bg-slate-200/70" />
        ))}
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
      {/* KPI Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <Card className="border-l-4 border-l-blue-600">
          <CardContent className="pt-5">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-xs font-medium text-slate-500">Tổng số lần phân tích</p>
                <p className="text-2xl font-bold text-slate-900 mt-1">{stats.total_analyses}</p>
              </div>
              <div className="h-10 w-10 rounded-lg bg-blue-50 text-blue-600 flex items-center justify-center">
                <GitCompare className="h-5 w-5" />
              </div>
            </div>
          </CardContent>
        </Card>

        <Card className="border-l-4 border-l-indigo-600">
          <CardContent className="pt-5">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-xs font-medium text-slate-500">Cặp mã nguồn Dataset</p>
                <p className="text-2xl font-bold text-slate-900 mt-1">{stats.total_dataset_pairs}</p>
              </div>
              <div className="h-10 w-10 rounded-lg bg-indigo-50 text-indigo-600 flex items-center justify-center">
                <Database className="h-5 w-5" />
              </div>
            </div>
          </CardContent>
        </Card>

        <Card className="border-l-4 border-l-emerald-500">
          <CardContent className="pt-5">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-xs font-medium text-slate-500">Thuần định dạng (Pure)</p>
                <p className="text-2xl font-bold text-emerald-700 mt-1">
                  {stats.pure_formatting_count}
                </p>
              </div>
              <div className="h-10 w-10 rounded-lg bg-emerald-50 text-emerald-600 flex items-center justify-center">
                <Sparkles className="h-5 w-5" />
              </div>
            </div>
          </CardContent>
        </Card>

        <Card className="border-l-4 border-l-amber-500">
          <CardContent className="pt-5">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-xs font-medium text-slate-500">Chỉ chú thích (Comment)</p>
                <p className="text-2xl font-bold text-amber-700 mt-1">{stats.comment_only_count}</p>
              </div>
              <div className="h-10 w-10 rounded-lg bg-amber-50 text-amber-600 flex items-center justify-center">
                <MessageSquareText className="h-5 w-5" />
              </div>
            </div>
          </CardContent>
        </Card>

        <Card className="border-l-4 border-l-red-500">
          <CardContent className="pt-5">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-xs font-medium text-slate-500">Thay đổi Logic</p>
                <p className="text-2xl font-bold text-red-700 mt-1">{stats.logic_change_count}</p>
              </div>
              <div className="h-10 w-10 rounded-lg bg-red-50 text-red-600 flex items-center justify-center">
                <FileCode2 className="h-5 w-5" />
              </div>
            </div>
          </CardContent>
        </Card>

        <Card className="border-l-4 border-l-blue-800">
          <CardContent className="pt-5">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-xs font-medium text-slate-500">Độ chính xác hệ thống</p>
                <p className="text-2xl font-bold text-blue-900 mt-1">
                  {stats.system_accuracy !== null ? `${stats.system_accuracy}%` : "Chưa chạy"}
                </p>
              </div>
              <div className="h-10 w-10 rounded-lg bg-blue-100 text-blue-800 flex items-center justify-center">
                <Target className="h-5 w-5" />
              </div>
            </div>
          </CardContent>
        </Card>

        <Card className="border-l-4 border-l-cyan-600">
          <CardContent className="pt-5">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-xs font-medium text-slate-500">Thời gian xử lý TB</p>
                <p className="text-2xl font-bold text-slate-900 mt-1">
                  {formatMs(stats.avg_processing_time_ms)}
                </p>
              </div>
              <div className="h-10 w-10 rounded-lg bg-cyan-50 text-cyan-700 flex items-center justify-center">
                <Clock className="h-5 w-5" />
              </div>
            </div>
          </CardContent>
        </Card>

        <Card className="border-l-4 border-l-slate-500">
          <CardContent className="pt-5">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-xs font-medium text-slate-500">Lỗi cú pháp (Parse Error)</p>
                <p className="text-2xl font-bold text-slate-700 mt-1">{stats.parse_error_count}</p>
              </div>
              <div className="h-10 w-10 rounded-lg bg-slate-100 text-slate-600 flex items-center justify-center">
                <Activity className="h-5 w-5" />
              </div>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Charts */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <Card>
          <CardHeader>
            <CardTitle>Tỷ lệ các loại thay đổi</CardTitle>
            <CardDescription>
              Phân bố PURE_FORMATTING, COMMENT_ONLY, LOGIC_CHANGE và PARSE_ERROR
            </CardDescription>
          </CardHeader>
          <CardContent className="h-72">
            {pieData.length === 0 ? (
              <div className="h-full flex flex-col items-center justify-center text-sm text-slate-500 gap-2">
                <p>Chưa có dữ liệu phân tích.</p>
                <Button size="sm" onClick={() => navigate("/compare")}>
                  Thực hiện so sánh đầu tiên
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
                    innerRadius={55}
                    outerRadius={90}
                    paddingAngle={3}
                  >
                    {pieData.map((entry, idx) => (
                      <Cell key={idx} fill={entry.color} />
                    ))}
                  </Pie>
                  <Tooltip />
                  <Legend />
                </PieChart>
              </ResponsiveContainer>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Số lượng phân tích theo thời gian</CardTitle>
            <CardDescription>Thống kê lượt so sánh AST theo ngày</CardDescription>
          </CardHeader>
          <CardContent className="h-72">
            {stats.analyses_over_time.length === 0 ? (
              <div className="h-full flex items-center justify-center text-sm text-slate-500">
                Chưa có chuỗi thời gian phân tích.
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={stats.analyses_over_time}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                  <XAxis dataKey="date" tick={{ fontSize: 12 }} />
                  <YAxis allowDecimals={false} tick={{ fontSize: 12 }} />
                  <Tooltip />
                  <Legend />
                  <Area
                    type="monotone"
                    dataKey="PURE_FORMATTING"
                    stackId="1"
                    stroke="#22c55e"
                    fill="#22c55e"
                    fillOpacity={0.35}
                  />
                  <Area
                    type="monotone"
                    dataKey="COMMENT_ONLY"
                    stackId="1"
                    stroke="#eab308"
                    fill="#eab308"
                    fillOpacity={0.35}
                  />
                  <Area
                    type="monotone"
                    dataKey="LOGIC_CHANGE"
                    stackId="1"
                    stroke="#ef4444"
                    fill="#ef4444"
                    fillOpacity={0.35}
                  />
                </AreaChart>
              </ResponsiveContainer>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Recent Analyses Table */}
      <Card>
        <CardHeader className="flex flex-row items-center justify-between">
          <div>
            <CardTitle>Những lần phân tích gần đây</CardTitle>
            <CardDescription>Nhấn Mở để xem lại cây AST và đoạn thay đổi</CardDescription>
          </div>
          <Button variant="outline" size="sm" onClick={() => navigate("/history")}>
            Xem tất cả
          </Button>
        </CardHeader>
        <CardContent>
          {stats.recent_analyses.length === 0 ? (
            <p className="text-sm text-slate-500 py-6 text-center">
              Chưa có lịch sử phân tích nào được lưu.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm text-left">
                <thead className="text-xs text-slate-500 uppercase bg-slate-50 border-b">
                  <tr>
                    <th className="py-2.5 px-3">Tiêu đề</th>
                    <th className="py-2.5 px-3">Ngôn ngữ</th>
                    <th className="py-2.5 px-3">Phân loại</th>
                    <th className="py-2.5 px-3">Text Diff</th>
                    <th className="py-2.5 px-3">AST Nodes</th>
                    <th className="py-2.5 px-3">Thời gian</th>
                    <th className="py-2.5 px-3">Ngày tạo</th>
                    <th className="py-2.5 px-3 text-right">Thao tác</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {stats.recent_analyses.map((row) => (
                    <tr key={row.id} className="hover:bg-slate-50/80">
                      <td className="py-2.5 px-3 font-medium text-slate-900 max-w-[220px] truncate">
                        {row.title}
                      </td>
                      <td className="py-2.5 px-3 uppercase font-mono text-xs">{row.language}</td>
                      <td className="py-2.5 px-3">
                        <ClassificationBadge classification={row.classification} />
                      </td>
                      <td className="py-2.5 px-3">{row.text_diff_lines} dòng</td>
                      <td className="py-2.5 px-3">{row.ast_changed_nodes}</td>
                      <td className="py-2.5 px-3">{formatMs(row.processing_time_ms)}</td>
                      <td className="py-2.5 px-3 text-xs text-slate-500">
                        {formatDateTime(row.created_at)}
                      </td>
                      <td className="py-2.5 px-3 text-right">
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => handleOpenAnalysis(row.id)}
                        >
                          <ExternalLink className="h-3.5 w-3.5" />
                          Mở
                        </Button>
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

