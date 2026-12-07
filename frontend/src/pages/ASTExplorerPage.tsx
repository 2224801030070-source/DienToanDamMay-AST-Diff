import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Filter, GitBranch, Maximize2, Minimize2 } from "lucide-react";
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
  const [expandSignal, setExpandSignal] = useState<"expand" | "collapse" | null>(null);
  const [recentItems, setRecentItems] = useState<HistoryItem[]>([]);
  const navigate = useNavigate();

  useEffect(() => {
    if (!activeAnalysis) {
      fetchHistory({ page: 1, page_size: 10 })
        .then((res) => setRecentItems(res.items))
        .catch(() => {});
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
          <CardTitle>Chưa chọn phiên phân tích AST</CardTitle>
          <CardDescription>
            Hãy thực hiện so sánh mới ở mục Compare Code hoặc chọn một bản ghi từ lịch sử bên dưới.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <Button onClick={() => navigate("/compare")}>Đi tới Compare Code</Button>
          {recentItems.length > 0 && (
            <div className="space-y-2 pt-2">
              <p className="text-xs font-semibold uppercase text-slate-500">Phiên gần đây</p>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                {recentItems.map((item) => (
                  <button
                    key={item.id}
                    onClick={() => loadFromHistory(item.id)}
                    className="flex items-center justify-between p-3 rounded-lg border border-slate-200 hover:bg-slate-50 text-left"
                  >
                    <div>
                      <p className="text-sm font-medium text-slate-900">{item.title}</p>
                      <p className="text-xs text-slate-500 uppercase">{item.language}</p>
                    </div>
                    <ClassificationBadge classification={item.classification} />
                  </button>
                ))}
              </div>
            </div>
          )}
        </CardContent>
      </Card>
    );
  }

  return (
    <div className="space-y-5">
      {/* Header Summary */}
      <Card>
        <CardContent className="pt-5 flex flex-wrap items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2.5">
              <GitBranch className="h-5 w-5 text-blue-600" />
              <h2 className="text-base font-semibold">{activeAnalysis.title}</h2>
              <ClassificationBadge classification={activeAnalysis.classification} />
            </div>
            <p className="text-xs font-mono text-slate-500">
              Original Root SHA-256: {activeAnalysis.original_root_hash}
            </p>
            <p className="text-xs font-mono text-slate-500">
              Modified Root SHA-256: {activeAnalysis.modified_root_hash}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Button
              size="sm"
              variant={onlyChanged ? "default" : "outline"}
              onClick={() => setOnlyChanged((v) => !v)}
            >
              <Filter className="h-3.5 w-3.5" />
              {onlyChanged ? "Đang lọc node thay đổi" : "Chỉ xem node thay đổi"}
            </Button>
            <Button
              size="sm"
              variant="outline"
              onClick={() => setExpandSignal((s) => (s === "expand" ? null : "expand"))}
            >
              <Maximize2 className="h-3.5 w-3.5" />
              Mở rộng tất cả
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
        </CardContent>
      </Card>

      {/* Legend */}
      <div className="flex flex-wrap items-center gap-4 text-xs text-slate-600 px-1">
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-full bg-slate-400" /> Giống nhau (unchanged)
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-full bg-red-500" /> Thay đổi (modified)
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-full bg-emerald-500" /> Thêm mới (added)
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-full bg-rose-600" /> Đã xóa (removed)
        </span>
      </div>

      {/* Side-by-side AST */}
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
        <Card>
          <CardHeader className="pb-2 border-b bg-slate-50">
            <CardTitle className="text-sm">Original AST Tree</CardTitle>
            <CardDescription>
              Tổng số node: {activeAnalysis.original_ast.total_nodes}
            </CardDescription>
          </CardHeader>
          <CardContent className="pt-3">
            <ASTTreeViewer
              node={activeAnalysis.original_ast}
              onlyChanged={onlyChanged}
              expandSignal={expandSignal}
            />
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2 border-b bg-slate-50">
            <CardTitle className="text-sm">Modified AST Tree</CardTitle>
            <CardDescription>
              Tổng số node: {activeAnalysis.modified_ast.total_nodes}
            </CardDescription>
          </CardHeader>
          <CardContent className="pt-3">
            <ASTTreeViewer
              node={activeAnalysis.modified_ast}
              onlyChanged={onlyChanged}
              expandSignal={expandSignal}
            />
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

