import { useState } from "react";
import { NavLink, Outlet, useLocation, useNavigate } from "react-router-dom";
import {
  BarChart3,
  Code2,
  Database,
  FileDiff,
  GitBranch,
  History,
  LayoutDashboard,
  Menu,
  Plus,
  Settings,
  X,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { useAnalysisContext } from "@/hooks/useAnalysisContext";
import { cn } from "@/lib/utils";

const NAV_GROUPS = [
  {
    heading: "Phân tích",
    items: [
      { to: "/", label: "Dashboard", icon: LayoutDashboard },
      { to: "/compare", label: "Compare Code", icon: FileDiff },
      { to: "/ast-explorer", label: "AST Explorer", icon: GitBranch },
    ],
  },
  {
    heading: "Dữ liệu & Đánh giá",
    items: [
      { to: "/dataset", label: "Dataset", icon: Database },
      { to: "/evaluation", label: "Evaluation", icon: BarChart3 },
      { to: "/history", label: "History", icon: History },
    ],
  },
  {
    heading: "Hệ thống",
    items: [{ to: "/settings", label: "Settings", icon: Settings }],
  },
];

const PAGE_TITLES: Record<string, string> = {
  "/": "Tổng quan hệ thống",
  "/compare": "So sánh mã nguồn",
  "/ast-explorer": "Khám phá cây cú pháp (AST)",
  "/dataset": "Bộ dữ liệu kiểm thử",
  "/evaluation": "Đánh giá thuật toán",
  "/history": "Lịch sử phân tích",
  "/settings": "Cài đặt & Trạng thái",
};

export function DashboardLayout() {
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const location = useLocation();
  const navigate = useNavigate();
  const { health } = useAnalysisContext();

  const title = PAGE_TITLES[location.pathname] ?? "AST Diff";

  return (
      <div className="min-h-screen bg-[#f8fafc] text-slate-900 flex">
        {sidebarOpen && (
          <div
            className="fixed inset-0 z-30 bg-slate-900/30 backdrop-blur-[1px] lg:hidden"
            onClick={() => setSidebarOpen(false)}
          />
        )}

        {/* Clean Light Sidebar with Deep Blue Accent */}
        <aside
          className={cn(
            "fixed inset-y-0 left-0 z-40 w-60 bg-white border-r border-slate-200 flex flex-col transition-transform duration-200 lg:static lg:translate-x-0",
            sidebarOpen ? "translate-x-0" : "-translate-x-full"
          )}
        >
            <div className="flex items-center justify-between px-4 h-14 border-b border-slate-200">
              <div className="flex items-center gap-2.5">
                  <div className="h-8 w-8 rounded-md bg-[#1e3a8a] flex items-center justify-center">
                    <Code2 className="h-4 w-4 text-white" />
                  </div>
                    <div className="leading-tight">
                      <p className="text-sm font-semibold text-slate-900 tracking-tight">AST Diff</p>
                      <p className="text-[11px] text-slate-500">Syntax Analyzer</p>
                    </div>
                  </div>
                  <button
                    className="lg:hidden p-1 text-slate-400 hover:text-slate-700"
                    onClick={() => setSidebarOpen(false)}
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>

                  <nav className="flex-1 px-3 py-4 space-y-5 overflow-y-auto">
                    {NAV_GROUPS.map((group) => (
                      <div key={group.heading} className="space-y-1">
                        <p className="px-2.5 text-[11px] font-medium uppercase tracking-wider text-slate-400">
                          {group.heading}
                        </p>
                        {group.items.map((item) => {
                          const Icon = item.icon;
                          return (
                            <NavLink
                              key={item.to}
                              to={item.to}
                              end={item.to === "/"}
                              onClick={() => setSidebarOpen(false)}
                              className={({ isActive }) =>
                                cn(
                                  "flex items-center gap-2.5 px-2.5 py-2 rounded-md text-[13px] transition-colors",
                                  isActive
                                    ? "bg-blue-50 text-[#1e40af] font-semibold"
                                    : "text-slate-600 hover:bg-slate-100/80 hover:text-slate-900 font-medium"
                                )
                              }
                            >
                              <Icon className="h-4 w-4 shrink-0" />
                              <span>{item.label}</span>
                            </NavLink>
                          );
                        })}
                      </div>
                    ))}
                  </nav>

                      <div className="px-4 py-3 border-t border-slate-200 text-xs text-slate-500 flex items-center justify-between">
                        <span className="inline-flex items-center gap-1.5">
                          <span
                            className={cn(
                "h-2 w-2 rounded-full",
                              health?.status === "healthy" ? "bg-emerald-500" : "bg-amber-500"
                            )}
            />
                      {health?.status === "healthy" ? "Engine sẵn sàng" : "Đang kiểm tra"}
                    </span>
                    <a
                      href="/docs"
                      target="_blank"
                      rel="noreferrer"
                      className="text-slate-400 hover:text-blue-700 font-mono text-[11px]"
                    >
                      API Docs
                    </a>
                  </div>
                </aside>

                {/* Main Content */}
                <div className="flex-1 flex flex-col min-w-0">
                    <header className="h-14 bg-white border-b border-slate-200 px-4 lg:px-6 flex items-center justify-between sticky top-0 z-20">
                      <div className="flex items-center gap-3">
                        <button
                          className="lg:hidden p-1.5 rounded-md text-slate-600 hover:bg-slate-100"
                          onClick={() => setSidebarOpen(true)}
                        >
                          <Menu className="h-5 w-5" />
                        </button>
                        <h1 className="text-sm lg:text-base font-semibold text-slate-900">{title}</h1>
                      </div>

                        {location.pathname !== "/compare" && (
                          <Button size="sm" onClick={() => navigate("/compare")}>
                            <Plus className="h-3.5 w-3.5" />
                            So sánh mới
                          </Button>
          )}
                    </header>

                      <main className="flex-1 p-4 lg:p-6 max-w-[1440px] w-full mx-auto">
                        <Outlet />
                      </main>
                    </div>
                </div>
                );
}
