import { useEffect, useState } from "react";
import { CheckCircle2, RefreshCw, Server, Shield } from "lucide-react";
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
    <div className="space-y-6 max-w-4xl">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-lg font-semibold">Cấu hình Cloud & Kiểm tra sức khỏe hệ thống</h2>
          <p className="text-xs text-slate-500">
            Thông số vận hành thực tế từ Backend API, Parser Engine và Formatters
          </p>
        </div>
        <Button variant="outline" size="sm" onClick={load} disabled={refreshing}>
          <RefreshCw className={`h-4 w-4 ${refreshing ? "animate-spin" : ""}`} />
          Kiểm tra lại
        </Button>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <Card>
          <CardHeader>
            <CardTitle className="text-sm flex items-center gap-2">
              <Server className="h-4 w-4 text-blue-600" />
              Trạng thái Parser (5 ngôn ngữ)
            </CardTitle>
            <CardDescription>Tree-sitter (C, C++, Java, JS) & Python AST</CardDescription>
          </CardHeader>
          <CardContent className="space-y-2">
            {health ? (
              Object.entries(health.parsers).map(([lang, ok]) => (
                <div key={lang} className="flex items-center justify-between text-sm py-1 border-b last:border-0">
                  <span className="font-mono uppercase font-medium">{lang}</span>
                  <Badge variant={ok ? "green" : "red"}>
                    {ok ? "Sẵn sàng" : "Lỗi"}
                  </Badge>
                </div>
              ))
            ) : (
              <p className="text-xs text-slate-500">Đang kiểm tra...</p>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-sm flex items-center gap-2">
              <Shield className="h-4 w-4 text-emerald-600" />
              Bảo mật & Giới hạn tài nguyên
            </CardTitle>
            <CardDescription>Cô lập quá trình phân tích và chạy Formatter</CardDescription>
          </CardHeader>
          <CardContent className="space-y-2 text-sm">
            {info ? (
              <>
                <div className="flex justify-between py-1 border-b">
                  <span className="text-slate-600">Database Engine</span>
                  <Badge variant="blue">{info.database_dialect.toUpperCase()}</Badge>
                </div>
                <div className="flex justify-between py-1 border-b">
                  <span className="text-slate-600">Dung lượng tệp tối đa</span>
                  <span className="font-mono">{Math.round(info.max_code_size_bytes / 1024)} KB</span>
                </div>
                <div className="flex justify-between py-1 border-b">
                  <span className="text-slate-600">Formatter Timeout</span>
                  <span className="font-mono">{info.formatter_timeout_seconds} giây</span>
                </div>
                <div className="flex justify-between py-1 border-b">
                  <span className="text-slate-600">Analysis Timeout</span>
                  <span className="font-mono">{info.analysis_timeout_seconds} giây</span>
                </div>
                <div className="flex justify-between py-1">
                  <span className="text-slate-600">Thực thi mã người dùng</span>
                  <Badge variant="green">Bị vô hiệu hóa (Safe)</Badge>
                </div>
              </>
            ) : (
              <p className="text-xs text-slate-500">Đang tải...</p>
            )}
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-sm">Công cụ định dạng mã nguồn (Formatters)</CardTitle>
        </CardHeader>
        <CardContent className="space-y-2 text-sm">
          {health ? (
            Object.entries(health.formatters).map(([name, ver]) => (
              <div key={name} className="flex items-center justify-between py-1.5 border-b last:border-0">
                <span className="font-mono font-semibold">{name}</span>
                <span className="text-xs text-slate-600 flex items-center gap-1.5">
                  <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
                  {ver}
                </span>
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

