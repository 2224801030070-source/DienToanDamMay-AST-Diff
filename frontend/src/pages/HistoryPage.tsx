import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { ExternalLink, GitBranch, Search, Trash2 } from "lucide-react";
import { ClassificationBadge } from "@/components/ClassificationBadge";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { useAnalysisContext } from "@/hooks/useAnalysisContext";
import { formatDateTime, formatMs } from "@/lib/utils";
import { deleteHistoryItem, fetchHistory, fetchHistoryDetail } from "@/services/api";
import type { HistoryItem } from "@/types";

export function HistoryPage() {
  const [items, setItems] = useState<HistoryItem[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [language, setLanguage] = useState("all");
  const [classification, setClassification] = useState("all");
  const [statusFilter, setStatusFilter] = useState("all");
  const [search, setSearch] = useState("");
  const { setActiveAnalysis } = useAnalysisContext();
  const navigate = useNavigate();

  const loadHistory = async () => {
    setLoading(true);
    try {
      const res = await fetchHistory({
        language,
        classification,
        status: statusFilter,
        search: search.trim() || undefined,
        page: 1,
        page_size: 50,
      });
      setItems(res.items);
      setTotal(res.total);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadHistory();
  }, [language, classification, statusFilter]);

  const handleOpen = async (id: number, target: "/compare" | "/ast-explorer") => {
    const detail = await fetchHistoryDetail(id);
    setActiveAnalysis(detail);
    navigate(target);
  };

  const handleDelete = async (id: number) => {
    await deleteHistoryItem(id);
    await loadHistory();
  };

  return (
      <div className="space-y-4">
        <div className="bg-white border border-slate-200 rounded-lg p-3.5 flex flex-wrap items-center gap-2.5">
          <div className="relative flex-1 min-w-[200px]">
            <Search className="h-4 w-4 text-slate-400 absolute left-3 top-2.5" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && loadHistory()}
              placeholder="Tìm theo tên tệp hoặc tiêu đề..."
              className="h-9 w-full rounded-md border border-slate-200 pl-9 pr-3 text-sm"
            />
          </div>
          <select
            value={language}
            onChange={(e) => setLanguage(e.target.value)}
            className="h-9 rounded-md border border-slate-200 px-3 text-sm bg-white"
          >
            <option value="all">Tất cả ngôn ngữ</option>
            <option value="python">Python</option>
            <option value="c">C</option>
            <option value="cpp">C++</option>
            <option value="java">Java</option>
            <option value="javascript">JavaScript</option>
          </select>
          <select
            value={classification}
            onChange={(e) => setClassification(e.target.value)}
            className="h-9 rounded-md border border-slate-200 px-3 text-sm bg-white"
          >
            <option value="all">Tất cả phân loại</option>
            <option value="PURE_FORMATTING">PURE_FORMATTING</option>
            <option value="COMMENT_ONLY">COMMENT_ONLY</option>
            <option value="LOGIC_CHANGE">LOGIC_CHANGE</option>
            <option value="PARSE_ERROR">PARSE_ERROR</option>
          </select>
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="h-9 rounded-md border border-slate-200 px-3 text-sm bg-white"
          >
            <option value="all">Mọi trạng thái</option>
            <option value="completed">Completed</option>
            <option value="error">Error</option>
          </select>
          <Button size="sm" onClick={loadHistory}>
            Tìm kiếm
          </Button>
        </div>

        <Card>
            <CardHeader className="border-b border-slate-100">
              <CardTitle>Lịch sử so sánh ({total})</CardTitle>
            </CardHeader>
              <CardContent className="p-0">
                {loading ? (
            <p className="text-xs text-slate-500 py-8 text-center">Đang tải lịch sử...</p>
                ) : items.length === 0 ? (
                    <p className="text-xs text-slate-500 py-8 text-center">
                      Chưa có bản ghi nào phù hợp bộ lọc.
                    </p>
                    ) : (
                    <div className="overflow-x-auto">
                      <table className="w-full text-sm text-left">
                          <thead className="text-[11px] uppercase text-slate-500 bg-slate-50 border-b border-slate-200">
                            <tr>
                              <th className="py-2.5 px-4">ID</th>
                              <th className="py-2.5 px-3">Tiêu đề</th>
                              <th className="py-2.5 px-3">Ngôn ngữ</th>
                              <th className="py-2.5 px-3">Phân loại</th>
                              <th className="py-2.5 px-3">Tương đồng</th>
                              <th className="py-2.5 px-3">Thời gian</th>
                              <th className="py-2.5 px-3">Trạng thái</th>
                              <th className="py-2.5 px-3">Ngày phân tích</th>
                              <th className="py-2.5 px-4 text-right">Thao tác</th>
                            </tr>
                          </thead>
                            <tbody className="divide-y divide-slate-100">
                              {items.map((row) => (
                                  <tr key={row.id} className="hover:bg-slate-50/70">
                                    <td className="py-2.5 px-4 font-mono text-xs text-slate-500">#{row.id}</td>
                                    <td className="py-2.5 px-3 font-medium max-w-[220px] truncate">{row.title}</td>
                                    <td className="py-2.5 px-3 uppercase font-mono text-xs text-slate-600">
                                      {row.language}
                                    </td>
                                    <td className="py-2.5 px-3">
                                      <ClassificationBadge classification={row.classification} />
                                    </td>
                                    <td className="py-2.5 px-3 tabular-nums">{row.ast_similarity}%</td>
                                    <td className="py-2.5 px-3 text-xs tabular-nums">
                                      {formatMs(row.processing_time_ms)}
                                    </td>
                                    <td className="py-2.5 px-3">
                                      <Badge variant={row.status === "completed" ? "green" : "gray"}>
                                        {row.status}
                                      </Badge>
                                    </td>
                                      <td className="py-2.5 px-3 text-xs text-slate-400">
                                        {formatDateTime(row.created_at)}
                                      </td>
                                        <td className="py-2.5 px-4 text-right space-x-1 whitespace-nowrap">
                                          <Button
                                            variant="ghost"
                                            size="sm"
                                            onClick={() => handleOpen(row.id, "/compare")}
                                          >
                                            <ExternalLink className="h-3.5 w-3.5" />
                                            Mở
                                          </Button>
                                          <Button
                                            variant="ghost"
                                            size="sm"
                                            onClick={() => handleOpen(row.id, "/ast-explorer")}
                                          >
                                            <GitBranch className="h-3.5 w-3.5" />
                                            AST
                                          </Button>
                                          <Button
                                            variant="ghost"
                                            size="sm"
                                            className="text-red-600 hover:text-red-700"
                                            onClick={() => handleDelete(row.id)}
                                          >
                                            <Trash2 className="h-3.5 w-3.5" />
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
