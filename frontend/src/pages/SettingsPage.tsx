import { useEffect, useState } from "react";
import { RefreshCw } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { useAnalysisContext } from "@/hooks/useAnalysisContext";
import { fetchSettingsInfo } from "@/services/api";
import type { SystemSettingsInfo } from "@/types";

export function SettingsPage() {
  const { health, refreshHealth } = useAnalysisContext();
  const [info, setInfo] = useState<SystemSettingsInfo | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  const load = async () => {
    setRefreshing(true);
    try {
      const [s] = await Promise.all([fetchSettingsInfo(), refreshHealth()]);
      setInfo(s);
    } finally {
      setRefreshing(false);
    }
  };

  useEffect(() => {
    void load();
  }, []);

  return (
      <div className="space-y-5 max-w-4xl">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-sm font-semibold text-slate-900">Trạng thái dịch vụ & Bảo mật</h2>
            <p className="text-xs text-slate-500">
              Thông số vận hành thực tế của Parser, Formatter và Database
            </p>
          </div>
          <Button variant="outline" size="sm" onClick={load} disabled={refreshing}>
            <RefreshCw className={`h-3.5 w-3.5 ${refreshing ? "animate-spin" : ""}`} />
            Làm mới
          </Button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <Card>
              <CardHeader className="border-b border-slate-100">
                <CardTitle>Bộ phân tích cú pháp (5 ngôn ngữ)</CardTitle>
                <CardDescription>Tree-sitter & Python AST</CardDescription>
              </CardHeader>
                <CardContent className="pt-3 space-y-2">
                  {health ? (
                    Object.entries(health.parsers).map(([lang, ok]) => (
                        <div
                          key={lang}
                          className="flex items-center justify-between text-xs py-1.5 border-b border-slate-100 last:border-0"
                        >
                          <span className="font-mono uppercase font-medium text-slate-700">{lang}</span>
                          <Badge variant={ok ? "green" : "red"}>{ok ? "Sẵn sàng" : "Lỗi"}</Badge>
                        </div>
                        ))
                        ) : (
                        <p className="text-xs text-slate-500">Đang kiểm tra...</p>
            )}
                      </CardContent>
        </Card>

                <Card>
                    <CardHeader className="border-b border-slate-100">
                      <CardTitle>Giới hạn & Bảo mật thực thi</CardTitle>
                      <CardDescription>Chạy cô lập, không thực thi mã người dùng</CardDescription>
                    </CardHeader>
                      <CardContent className="pt-3 space-y-2 text-xs">
                        {info ? (
              <>
                              <div className="flex justify-between py-1.5 border-b border-slate-100">
                                <span className="text-slate-500">Database Engine</span>
                                <Badge variant="blue">{info.database_dialect.toUpperCase()}</Badge>
                              </div>
                                <div className="flex justify-between py-1.5 border-b border-slate-100">
                                  <span className="text-slate-500">Kích thước tệp tối đa</span>
                                  <span className="font-mono font-medium">
                                    {Math.round(info.max_code_size_bytes / 1024)} KB
                                  </span>
                                </div>
                                  <div className="flex justify-between py-1.5 border-b border-slate-100">
                                    <span className="text-slate-500">Formatter Timeout</span>
                                    <span className="font-mono font-medium">{info.formatter_timeout_seconds}s</span>
                                  </div>
                                    <div className="flex justify-between py-1.5 border-b border-slate-100">
                                      <span className="text-slate-500">Analysis Timeout</span>
                                      <span className="font-mono font-medium">{info.analysis_timeout_seconds}s</span>
                                    </div>
                                      <div className="flex justify-between py-1.5">
                                        <span className="text-slate-500">Thực thi mã nguồn</span>
                                        <Badge variant="green">Bị chặn (An toàn)</Badge>
                                      </div>
                                    </>
                                    ) : (
                                    <p className="text-xs text-slate-500">Đang tải...</p>
            )}
                                  </CardContent>
                                </Card>
                              </div>

                              <Card>
                                  <CardHeader className="border-b border-slate-100">
                                    <CardTitle>Công cụ định dạng mã nguồn (Formatters)</CardTitle>
                                  </CardHeader>
                                    <CardContent className="pt-3 space-y-2 text-xs">
                                      {health ? (
                                        Object.entries(health.formatters).map(([name, ver]) => (
                                            <div
                                              key={name}
                                              className="flex items-center justify-between py-1.5 border-b border-slate-100 last:border-0"
                                            >
                                              <span className="font-mono font-medium text-slate-800">{name}</span>
                                              <span className="font-mono text-slate-500">{ver}</span>
                                            </div>
                                            ))
                                            ) : (
                                            <p className="text-xs text-slate-500">Đang tải...</p>
          )}
                                          </CardContent>
      </Card>
                                  </div>
                                  );
}
