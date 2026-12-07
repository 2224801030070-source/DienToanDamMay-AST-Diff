import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Maximize2, Minimize2, Search } from "lucide-react";
import { ASTTreeViewer } from "@/components/ASTTreeViewer";
import { ClassificationBadge } from "@/components/ClassificationBadge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { useAnalysisContext } from "@/hooks/useAnalysisContext";
import { fetchHistory, fetchHistoryDetail } from "@/services/api";
import type { HistoryItem } from "@/types";

export function ASTExplorerPage() {
  const { activeAnalysis, setActiveAnalysis } = useAnalysisContext();
  const [onlyChanged, setOnlyChanged] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [expandSignal, setExpandSignal] = useState<"expand" | "collapse" | null>(null);
  const [recentItems, setRecentItems] = useState<HistoryItem[]>([]);
  const navigate = useNavigate();

  useEffect(() => {
    if (!activeAnalysis) {
      fetchHistory({ page: 1, page_size: 8 })
        .then((res) => setRecentItems(res.items))
        .catch(() => { });
    }
  }, [activeAnalysis]);

  const loadFromHistory = async (id: number) => {
    const detail = await fetchHistoryDetail(id);
    setActiveAnalysis(detail);
  };

  if (!activeAnalysis) {
    return (
      <Card>
        <CardHeader>
          <CardTitle>Chưa có cây cú pháp nào đang mở</CardTitle>
          <CardDescription>
            So sánh một đoạn mã mới hoặc chọn nhanh từ danh sách lịch sử bên dưới.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <Button size="sm" onClick={() => navigate("/compare")}>
            Đi tới Compare Code
          </Button>
          {recentItems.length > 0 && (
              <div className="divide-y divide-slate-100 border border-slate-200 rounded-md">
                {recentItems.map((item) => (
                  <button
                    key={item.id}
                    onClick={() => loadFromHistory(item.id)}
                    className="w-full flex items-center justify-between px-4 py-2.5 hover:bg-slate-50 text-left text-sm"
                  >
                    <div>
                      <p className="font-medium text-slate-900">{item.title}</p>
                      <p className="text-xs text-slate-400 uppercase font-mono">{item.language}</p>
                    </div>
                    <ClassificationBadge classification={item.classification} />
                  </button>
                ))}
              </div>
          )}
            </CardContent>
      </Card>
    );
  }

  return (
            <div className="space-y-4">
              <Card className="p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="text-sm font-semibold text-slate-900">{activeAnalysis.title}</h2>
                    <ClassificationBadge classification={activeAnalysis.classification} />
                  </div>
                  <div className="flex flex-wrap gap-x-4 gap-y-1 text-[11px] font-mono text-slate-500">
                    <span>Orig SHA: {activeAnalysis.original_root_hash.slice(0, 20)}...</span>
                    <span>Mod SHA: {activeAnalysis.modified_root_hash.slice(0, 20)}...</span>
                  </div>
                </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <div className="relative">
                      <Search className="h-3.5 w-3.5 text-slate-400 absolute left-2.5 top-2.5" />
                      <input
                        type="text"
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                        placeholder="Tìm node hoặc tên biến..."
                        className="h-8 rounded-md border border-slate-200 pl-8 pr-2.5 text-xs w-48 focus:outline-none focus:ring-2 focus:ring-blue-600"
                      />
                    </div>

                  <label className="inline-flex items-center gap-1.5 text-xs text-slate-700 px-2.5 h-8 rounded-md border border-slate-200 bg-white cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={onlyChanged}
                      onChange={(e) => setOnlyChanged(e.target.checked)}
                      className="rounded border-slate-300 text-blue-700"
                    />
                    Chỉ hiện node khác biệt
                  </label>

                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => setExpandSignal((s) => (s === "expand" ? null : "expand"))}
                  >
                    <Maximize2 className="h-3.5 w-3.5" />
                    Mở hết
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => setExpandSignal((s) => (s === "collapse" ? null : "collapse"))}
                  >
                    <Minimize2 className="h-3.5 w-3.5" />
                    Thu gọn
                  </Button>
                </div>
              </Card>

                <div className="flex flex-wrap items-center gap-4 text-xs text-slate-500 px-1">
                  <span className="inline-flex items-center gap-1.5">
                    <span className="h-2 w-2 rounded-full bg-slate-300" /> Giống nhau
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="h-2 w-2 rounded-full bg-red-500" /> Thay đổi
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="h-2 w-2 rounded-full bg-emerald-500" /> Thêm mới
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="h-2 w-2 rounded-full bg-rose-600" /> Đã xóa
                  </span>
                </div>

                <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
                      <Card className="overflow-hidden">
                        <div className="px-4 py-2.5 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
                          <span className="text-xs font-semibold text-slate-700">Original AST</span>
                          <span className="text-xs text-slate-500 tabular-nums">
                            {activeAnalysis.original_ast.total_nodes} nodes
                          </span>
                        </div>
                        <div className="p-2">
                          <ASTTreeViewer
                            node={activeAnalysis.original_ast}
                            onlyChanged={onlyChanged}
                            searchQuery={searchQuery}
                            expandSignal={expandSignal}
                          />
                      </div>
                  </Card>

                      <Card className="overflow-hidden">
                        <div className="px-4 py-2.5 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
                          <span className="text-xs font-semibold text-slate-700">Modified AST</span>
                          <span className="text-xs text-slate-500 tabular-nums">
                            {activeAnalysis.modified_ast.total_nodes} nodes
                          </span>
                        </div>
                        <div className="p-2">
                          <ASTTreeViewer
                            node={activeAnalysis.modified_ast}
                            onlyChanged={onlyChanged}
                            searchQuery={searchQuery}
                            expandSignal={expandSignal}
                          />
                      </div>
                  </Card>
                </div>
              </div>
              );
}
