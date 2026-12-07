import React, { useEffect, useRef, useState } from "react";
import { Download, Eye, Plus, Sparkles, Trash2, Upload, X } from "lucide-react";
import { ClassificationBadge } from "@/components/ClassificationBadge";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { formatMs } from "@/lib/utils";
import {
  createDatasetPair,
  deleteDatasetPair,
  fetchDataset,
  generateDataset,
  getDatasetExportUrl,
  importDatasetFile,
  updateDatasetPair,
} from "@/services/api";
import type { DatasetListResponse, DatasetPair, SupportedLanguage } from "@/types";

export function DatasetPage() {
  const [data, setData] = useState<DatasetListResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [filterLang, setFilterLang] = useState("all");
  const [filterLabel, setFilterLabel] = useState("all");
  const [filterSplit, setFilterSplit] = useState("all");

  const [genLang, setGenLang] = useState("all");
  const [genCount, setGenCount] = useState(5);
  const [genSplit, setGenSplit] = useState<"development" | "test">("test");
  const [generating, setGenerating] = useState(false);
  const [bannerMsg, setBannerMsg] = useState<string | null>(null);

  const [showAddModal, setShowAddModal] = useState(false);
  const [newLang, setNewLang] = useState<SupportedLanguage>("python");
  const [newOrig, setNewOrig] = useState("def f(x):\n    return x + 1\n");
  const [newMod, setNewMod] = useState("def f( x ):\n    return   x + 1\n");
  const [newLabel, setNewLabel] = useState<"PURE_FORMATTING" | "COMMENT_ONLY" | "LOGIC_CHANGE">(
    "PURE_FORMATTING"
  );
  const [newSplit, setNewSplit] = useState<"development" | "test">("test");
  const [newSource, setNewSource] = useState("student_manual");

  const [previewPair, setPreviewPair] = useState<DatasetPair | null>(null);
  const importRef = useRef<HTMLInputElement>(null);

  const loadData = async () => {
    setLoading(true);
    try {
      const res = await fetchDataset({
        language: filterLang,
        label: filterLabel,
        split: filterSplit,
        limit: 100,
      });
      setData(res);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadData();
  }, [filterLang, filterLabel, filterSplit]);

  const handleGenerate = async () => {
    setGenerating(true);
    setBannerMsg(null);
    try {
      const res = await generateDataset({
        language: genLang,
        count_per_category: genCount,
        include_comment_and_logic: true,
        split: genSplit,
      });
      setBannerMsg(res.message);
      await loadData();
    } catch (err: any) {
      setBannerMsg(err?.response?.data?.detail || "Lỗi sinh dữ liệu tự động.");
    } finally {
      setGenerating(false);
    }
  };

  const handleCreateManual = async (e: React.FormEvent) => {
    e.preventDefault();
    await createDatasetPair({
      language: newLang,
      original_code: newOrig,
      modified_code: newMod,
      ground_truth_label: newLabel,
      split: newSplit,
      source_type: newSource,
    });
    setShowAddModal(false);
    await loadData();
  };

  const handleLabelUpdate = async (
    id: number,
    ground_truth_label: "PURE_FORMATTING" | "COMMENT_ONLY" | "LOGIC_CHANGE"
  ) => {
    await updateDatasetPair(id, { ground_truth_label });
    await loadData();
  };

  const handleDelete = async (id: number) => {
    await deleteDatasetPair(id);
    await loadData();
  };

  const handleImport = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const res = await importDatasetFile(file, "test");
    setBannerMsg(`Đã nhập ${res.imported} cặp dữ liệu (bỏ qua ${res.skipped} dòng lỗi).`);
    e.target.value = "";
    await loadData();
  };

  const totalCount = data
    ? Object.values(data.label_stats).reduce((acc, v) => acc + v, 0)
    : 0;

  return (
      <div className="space-y-5">
        {/* Progress & Actions */}
        <Card>
            <CardHeader className="pb-3 border-b border-slate-100">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <CardTitle>Tiến độ thu thập dữ liệu (Mục tiêu 1.000 cặp)</CardTitle>
                  <CardDescription>{data?.status_message || "Đang tải thống kê..."}</CardDescription>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <input
                    ref={importRef}
                    type="file"
                    accept=".csv,.json"
                    className="hidden"
                    onChange={handleImport}
                  />
                  <Button variant="outline" size="sm" onClick={() => importRef.current?.click()}>
                    <Upload className="h-3.5 w-3.5" />
                    Nhập CSV/JSON
                  </Button>
                  <a href={getDatasetExportUrl("csv")} download>
                    <Button variant="outline" size="sm">
                      <Download className="h-3.5 w-3.5" />
                      Xuất CSV
                    </Button>
                  </a>
                  <a href={getDatasetExportUrl("json")} download>
                    <Button variant="outline" size="sm">
                      <Download className="h-3.5 w-3.5" />
                      Xuất JSON
                    </Button>
                  </a>
                  <Button size="sm" onClick={() => setShowAddModal(true)}>
                    <Plus className="h-3.5 w-3.5" />
                    Thêm cặp thủ công
                  </Button>
                </div>
              </div>
            </CardHeader>

              <CardContent className="pt-4 space-y-4">
                <div className="space-y-1.5">
                    <div className="flex justify-between text-xs text-slate-600">
                      <span>
                        Số lượng thực tế: <strong className="text-slate-900">{totalCount}</strong> /{" "}
                        {data?.target_total ?? 1000} cặp
                      </span>
                      <span className="font-mono font-medium">{data?.progress_percent ?? 0}%</span>
                    </div>
                      <div className="h-2 w-full rounded-full bg-slate-100 overflow-hidden">
                        <div
                          className="h-full bg-[#1d4ed8] transition-all duration-300"
                          style={{ width: `${data?.progress_percent ?? 0}%` }}
                        />
                      </div>
                    </div>

                    {data && (
                          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 pt-1 text-xs">
                            <div className="space-y-1.5">
                              <p className="font-medium text-slate-500">Ngôn ngữ</p>
                              <div className="flex flex-wrap gap-1.5">
                                {Object.entries(data.language_stats).map(([k, v]) => (
                                  <Badge key={k} variant="blue">
                                    {k.toUpperCase()}: {v}
                                  </Badge>
                                ))}
                              </div>
                            </div>
                              <div className="space-y-1.5">
                                <p className="font-medium text-slate-500">Nhãn thực tế</p>
                                <div className="flex flex-wrap gap-1.5">
                                  {Object.entries(data.label_stats).map(([k, v]) => (
                                    <Badge key={k} variant="default">
                                      {k}: {v}
                                    </Badge>
                                  ))}
                                </div>
                              </div>
                                <div className="space-y-1.5">
                                  <p className="font-medium text-slate-500">Nguồn & Tập dữ liệu</p>
                                  <div className="flex flex-wrap gap-1.5">
                                    {Object.entries(data.source_stats).map(([k, v]) => (
                                      <Badge key={k} variant="gray">
                                        {k}: {v}
                                      </Badge>
                                    ))}
                                    {Object.entries(data.split_stats).map(([k, v]) => (
                                      <Badge key={k} variant="green">
                                        {k}: {v}
                                      </Badge>
                                    ))}
                                  </div>
                                </div>
                              </div>
          )}
                            </CardContent>
                          </Card>

                          {/* Auto Formatter Generator */}
                            <Card>
                              <CardHeader className="pb-2">
                                <CardTitle>Sinh dữ liệu tự động bằng Formatter</CardTitle>
                                <CardDescription>
                                  Chạy clang-format, Black và autopep8 rồi kiểm chứng lại bằng AST trước khi lưu.
                                </CardDescription>
                              </CardHeader>
                                <CardContent className="flex flex-wrap items-center gap-2.5">
                                  <select
                                    value={genLang}
                                    onChange={(e) => setGenLang(e.target.value)}
                                    className="h-9 rounded-md border border-slate-200 bg-white px-3 text-sm"
                                  >
                                    <option value="all">Tất cả 5 ngôn ngữ</option>
                                    <option value="c">C (clang-format)</option>
                                    <option value="cpp">C++ (clang-format)</option>
                                    <option value="java">Java (clang-format)</option>
                                    <option value="javascript">JavaScript (clang-format)</option>
                                    <option value="python">Python (Black / autopep8)</option>
                                  </select>

                                  <div className="flex items-center gap-2">
                                    <label className="text-xs text-slate-600">Số mẫu / nhóm:</label>
                                    <input
                                      type="number"
                                      min={1}
                                      max={100}
                                      value={genCount}
                                      onChange={(e) => setGenCount(Number(e.target.value) || 1)}
                                      className="h-9 w-20 rounded-md border border-slate-200 bg-white px-2.5 text-sm"
                                    />
                                  </div>

                                  <select
                                    value={genSplit}
                                    onChange={(e) => setGenSplit(e.target.value as "development" | "test")}
                                    className="h-9 rounded-md border border-slate-200 bg-white px-3 text-sm"
                                  >
                                    <option value="test">Tập Test</option>
                                    <option value="development">Tập Development</option>
                                  </select>

                                    <Button size="sm" onClick={handleGenerate} disabled={generating}>
                                      <Sparkles className="h-3.5 w-3.5" />
                                      {generating ? "Đang sinh dữ liệu..." : "Sinh dữ liệu ngay"}
                                    </Button>

                                    {bannerMsg && <p className="text-xs font-medium text-blue-700">{bannerMsg}</p>}
                                </CardContent>
                            </Card>

                            {/* Dataset Table */}
                            <Card>
                                <CardHeader className="pb-3 border-b border-slate-100 flex flex-wrap flex-row items-center justify-between gap-3">
                                  <CardTitle>Danh sách cặp mã nguồn ({data?.total ?? 0})</CardTitle>
                                  <div className="flex flex-wrap items-center gap-2">
                                    <select
                                      value={filterLang}
                                      onChange={(e) => setFilterLang(e.target.value)}
                                      className="h-8 rounded-md border border-slate-200 px-2.5 text-xs bg-white"
                                    >
                                      <option value="all">Mọi ngôn ngữ</option>
                                      <option value="c">C</option>
                                      <option value="cpp">C++</option>
                                      <option value="java">Java</option>
                                      <option value="javascript">JavaScript</option>
                                      <option value="python">Python</option>
                                    </select>
                                    <select
                                      value={filterLabel}
                                      onChange={(e) => setFilterLabel(e.target.value)}
                                      className="h-8 rounded-md border border-slate-200 px-2.5 text-xs bg-white"
                                    >
                                      <option value="all">Mọi nhãn</option>
                                      <option value="PURE_FORMATTING">PURE_FORMATTING</option>
                                      <option value="COMMENT_ONLY">COMMENT_ONLY</option>
                                      <option value="LOGIC_CHANGE">LOGIC_CHANGE</option>
                                    </select>
                                    <select
                                      value={filterSplit}
                                      onChange={(e) => setFilterSplit(e.target.value)}
                                      className="h-8 rounded-md border border-slate-200 px-2.5 text-xs bg-white"
                                    >
                                      <option value="all">Mọi Split</option>
                                      <option value="test">Test</option>
                                      <option value="development">Development</option>
                                    </select>
                                  </div>
                                </CardHeader>
                                  <CardContent className="p-0">
                                    {loading ? (
            <p className="text-xs text-slate-500 py-8 text-center">Đang tải dữ liệu...</p>
                                    ) : !data || data.items.length === 0 ? (
                                        <p className="text-xs text-slate-500 py-8 text-center">
                                          Chưa có cặp dữ liệu nào phù hợp bộ lọc.
                                        </p>
                                        ) : (
                                        <div className="overflow-x-auto">
                                          <table className="w-full text-sm text-left">
                                              <thead className="text-[11px] uppercase text-slate-500 bg-slate-50 border-b border-slate-200">
                                                <tr>
                                                  <th className="py-2.5 px-4">Mã cặp</th>
                                                  <th className="py-2.5 px-3">Ngôn ngữ</th>
                                                  <th className="py-2.5 px-3">Nhãn thực tế</th>
                                                  <th className="py-2.5 px-3">Dự đoán AST</th>
                                                  <th className="py-2.5 px-3">Nguồn</th>
                                                  <th className="py-2.5 px-3">Split</th>
                                                  <th className="py-2.5 px-3">Thời gian</th>
                                                  <th className="py-2.5 px-4 text-right">Thao tác</th>
                                                </tr>
                                              </thead>
                                                <tbody className="divide-y divide-slate-100">
                                                  {data.items.map((item) => (
                                                        <tr key={item.id} className="hover:bg-slate-50/70">
                                                          <td className="py-2.5 px-4 font-mono text-xs font-medium text-slate-800">
                                                            {item.dataset_code}
                                                          </td>
                                                          <td className="py-2.5 px-3 uppercase font-mono text-xs text-slate-600">
                                                            {item.language}
                                                          </td>
                                                          <td className="py-2.5 px-3">
                                                            <select
                                                              value={item.ground_truth_label}
                                                              onChange={(e) =>
                                                                handleLabelUpdate(
                                                                  item.id,
                                                                  e.target.value as
                                                                  | "PURE_FORMATTING"
                                                                  | "COMMENT_ONLY"
                                                                  | "LOGIC_CHANGE"
                                                                )
                                                              }
                                                              className="rounded-md border border-slate-200 px-2 py-1 text-xs bg-white"
                                                            >
                                                              <option value="PURE_FORMATTING">PURE_FORMATTING</option>
                                                              <option value="COMMENT_ONLY">COMMENT_ONLY</option>
                                                              <option value="LOGIC_CHANGE">LOGIC_CHANGE</option>
                                                            </select>
                                                          </td>
                                                          <td className="py-2.5 px-3">
                                                            {item.predicted_label ? (
                                                              <ClassificationBadge classification={item.predicted_label} />
                                                            ) : (
                                                              <span className="text-xs text-slate-400">—</span>
                                                            )}
                                                          </td>
                                                            <td className="py-2.5 px-3 text-xs text-slate-500">{item.source_type}</td>
                                                            <td className="py-2.5 px-3 text-xs text-slate-600">{item.split}</td>
                                                            <td className="py-2.5 px-3 text-xs text-slate-600 tabular-nums">
                                                              {formatMs(item.processing_time_ms)}
                                                            </td>
                                                                <td className="py-2.5 px-4 text-right space-x-1 whitespace-nowrap">
                                                                  <Button variant="ghost" size="sm" onClick={() => setPreviewPair(item)}>
                                                                    <Eye className="h-3.5 w-3.5" />
                                                                  </Button>
                                                                  <Button
                                                                    variant="ghost"
                                                                    size="sm"
                                                                    className="text-red-600 hover:text-red-700"
                                                                    onClick={() => handleDelete(item.id)}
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

      {/* Manual Add Modal */ }
      { showAddModal && (
                                                        <div className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-[1px] flex items-center justify-center p-4">
                                                          <Card className="w-full max-w-2xl max-h-[90vh] overflow-y-auto">
                                                              <CardHeader className="flex flex-row items-center justify-between border-b border-slate-200">
                                                                <CardTitle>Thêm cặp mã nguồn thủ công</CardTitle>
                                                                <button onClick={() => setShowAddModal(false)}>
                                                                  <X className="h-4 w-4 text-slate-500" />
                                                                </button>
                                                              </CardHeader>
                                                              <CardContent className="pt-4">
                                                                <form onSubmit={handleCreateManual} className="space-y-4">
                                                                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                                                                    <div>
                                                                      <label className="text-xs font-medium text-slate-600">Ngôn ngữ</label>
                                                                      <select
                                                                        value={newLang}
                                                                        onChange={(e) => setNewLang(e.target.value as SupportedLanguage)}
                                                                        className="w-full h-9 rounded-md border border-slate-200 px-2 text-sm mt-1"
                                                                      >
                                                                        <option value="python">Python</option>
                                                                        <option value="c">C</option>
                                                                        <option value="cpp">C++</option>
                                                                        <option value="java">Java</option>
                                                                        <option value="javascript">JavaScript</option>
                                                                      </select>
                                                                    </div>
                                                                    <div>
                                                                      <label className="text-xs font-medium text-slate-600">Nhãn thực tế</label>
                                                                      <select
                                                                        value={newLabel}
                                                                        onChange={(e) => setNewLabel(e.target.value as any)}
                                                                        className="w-full h-9 rounded-md border border-slate-200 px-2 text-sm mt-1"
                                                                      >
                                                                        <option value="PURE_FORMATTING">PURE_FORMATTING</option>
                                                                        <option value="COMMENT_ONLY">COMMENT_ONLY</option>
                                                                        <option value="LOGIC_CHANGE">LOGIC_CHANGE</option>
                                                                      </select>
                                                                    </div>
                                                                    <div>
                                                                      <label className="text-xs font-medium text-slate-600">Split</label>
                                                                      <select
                                                                        value={newSplit}
                                                                        onChange={(e) => setNewSplit(e.target.value as any)}
                                                                        className="w-full h-9 rounded-md border border-slate-200 px-2 text-sm mt-1"
                                                                      >
                                                                        <option value="test">Test</option>
                                                                        <option value="development">Development</option>
                                                                      </select>
                                                                    </div>
                                                                    <div>
                                                                      <label className="text-xs font-medium text-slate-600">Nguồn</label>
                                                                      <input
                                                                        value={newSource}
                                                                        onChange={(e) => setNewSource(e.target.value)}
                                                                        className="w-full h-9 rounded-md border border-slate-200 px-2 text-sm mt-1"
                                                                      />
                                                                    </div>
                                                                  </div>
                                                                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                                                    <div>
                                                                      <label className="text-xs font-medium text-slate-600">Mã nguồn gốc</label>
                                                                      <textarea
                                                                        rows={7}
                                                                        value={newOrig}
                                                                        onChange={(e) => setNewOrig(e.target.value)}
                                                                        className="w-full rounded-md border border-slate-200 p-2 font-mono text-xs mt-1"
                                                                        required
                                                                      />
                                                                    </div>
                                                                    <div>
                                                                      <label className="text-xs font-medium text-slate-600">Mã nguồn thay đổi</label>
                                                                      <textarea
                                                                        rows={7}
                                                                        value={newMod}
                                                                        onChange={(e) => setNewMod(e.target.value)}
                                                                        className="w-full rounded-md border border-slate-200 p-2 font-mono text-xs mt-1"
                                                                        required
                                                                      />
                                                                    </div>
                                                                  </div>
                                                                  <div className="flex justify-end gap-2">
                                                                    <Button type="button" variant="outline" onClick={() => setShowAddModal(false)}>
                                                                      Hủy
                                                                    </Button>
                                                                    <Button type="submit">Lưu cặp dữ liệu</Button>
                                                                  </div>
                                                                </form>
                                                              </CardContent>
                                                          </Card>
                                                        </div>
      )}

                                                        {/* Preview Modal */}
                                                        {previewPair && (
                                                            <div className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-[1px] flex items-center justify-center p-4">
                                                              <Card className="w-full max-w-4xl max-h-[90vh] overflow-y-auto">
                                                                  <CardHeader className="flex flex-row items-center justify-between border-b border-slate-200">
                                                                    <div className="flex items-center gap-2">
                                                                      <CardTitle>{previewPair.dataset_code}</CardTitle>
                                                                      <ClassificationBadge classification={previewPair.ground_truth_label} />
                                                                    </div>
                                                                    <button onClick={() => setPreviewPair(null)}>
                                                                      <X className="h-4 w-4 text-slate-500" />
                                                                    </button>
                                                                  </CardHeader>
                                                                  <CardContent className="pt-4 grid grid-cols-1 md:grid-cols-2 gap-4">
                                                                    <div>
                                                                        <p className="text-xs font-medium text-slate-500 mb-1">Original</p>
                                                                        <pre className="bg-[#0f172a] text-slate-100 rounded-md p-3 text-xs font-mono overflow-auto max-h-80">
                                                                          {previewPair.original_code}
                                                                        </pre>
                                                                    </div>
                                                                    <div>
                                                                        <p className="text-xs font-medium text-slate-500 mb-1">Modified</p>
                                                                        <pre className="bg-[#0f172a] text-slate-100 rounded-md p-3 text-xs font-mono overflow-auto max-h-80">
                                                                          {previewPair.modified_code}
                                                                        </pre>
                                                                    </div>
                                                                  </CardContent>
                                                              </Card>
                                                            </div>
      )}
                                                          </div>
                                                        );
}
