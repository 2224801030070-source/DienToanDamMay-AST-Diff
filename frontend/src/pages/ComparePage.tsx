import React, { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import Editor, { type OnMount } from "@monaco-editor/react";
import {
  AlertCircle,
  ArrowLeftRight,
  CheckCircle2,
  GitBranch,
  Maximize2,
  Play,
  Upload,
  Wand2,
} from "lucide-react";
import { ASTTreeViewer } from "@/components/ASTTreeViewer";
import { ClassificationBadge } from "@/components/ClassificationBadge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { useAnalysisContext } from "@/hooks/useAnalysisContext";
import { cn, formatMs } from "@/lib/utils";
import { compareCode, compareUploadedFiles, formatCode } from "@/services/api";
import type { CompareResponse, SupportedLanguage } from "@/types";

const MONACO_LANG: Record<SupportedLanguage, string> = {
  c: "c",
  cpp: "cpp",
  java: "java",
  javascript: "javascript",
  python: "python",
};

const PRESETS: Record<
  SupportedLanguage,
  { original: string; formatted: string; commentOnly: string; logicChange: string; syntaxErr: string }
> = {
  python: {
    original: `def calculate_total(items, tax_rate):
    subtotal=0
    for item in items:
        if item>0:
            subtotal+=item
    return subtotal*(1+tax_rate)
`,
    formatted: `def calculate_total(items, tax_rate):
    subtotal = 0
    for item in items:
        if item > 0:
            subtotal += item
    return subtotal * (1 + tax_rate)
`,
    commentOnly: `# Tính tổng tiền có thuế VAT
def calculate_total(items, tax_rate):
    subtotal=0
    for item in items:
        if item>0:  # Chỉ tính các giá trị dương
            subtotal+=item
    return subtotal*(1+tax_rate)
`,
    logicChange: `def calculate_total(items, tax_rate):
    subtotal = 0
    for item in items:
        if item >= 0:
            subtotal += item
    return subtotal * (1 - tax_rate)
`,
    syntaxErr: `def calculate_total(items, tax_rate:
    return items +
`,
  },
  c: {
    original: `#include <stdio.h>
int sum_positive(int arr[],int n){
int total=0;
for(int i=0;i<n;i++){
if(arr[i]>0){total+=arr[i];}
}
return total;
}
`,
    formatted: `#include <stdio.h>

int sum_positive(int arr[], int n) {
  int total = 0;
  for (int i = 0; i < n; i++) {
    if (arr[i] > 0) {
      total += arr[i];
    }
  }
  return total;
}
`,
    commentOnly: `#include <stdio.h>
// Cộng các phần tử dương trong mảng
int sum_positive(int arr[],int n){
int total=0;
for(int i=0;i<n;i++){
if(arr[i]>0){total+=arr[i];}
}
return total; // Trả về kết quả
}
`,
    logicChange: `#include <stdio.h>
int sum_positive(int arr[], int n) {
  int result = 0;
  for (int i = 0; i < n; i++) {
    if (arr[i] >= 0) {
      result += arr[i];
    }
  }
  return result;
}
`,
    syntaxErr: `int sum_positive(int arr[], int n { return 0; }`,
  },
  cpp: {
    original: `#include <vector>
int count_valid(const std::vector<int>& nums){
int cnt=0;
for(int x:nums){if(x>10)cnt++;}
return cnt;
}
`,
    formatted: `#include <vector>

int count_valid(const std::vector<int>& nums) {
  int cnt = 0;
  for (int x : nums) {
    if (x > 10) cnt++;
  }
  return cnt;
}
`,
    commentOnly: `#include <vector>
/* Đếm số lớn hơn 10 */
int count_valid(const std::vector<int>& nums){
int cnt=0;
for(int x:nums){if(x>10)cnt++;}
return cnt;
}
`,
    logicChange: `#include <vector>
int count_valid(const std::vector<int>& nums) {
  int cnt = 0;
  for (int x : nums) {
    if (x > 20) cnt += 2;
  }
  return cnt;
}
`,
    syntaxErr: `int count_valid(const std::vector<int>& nums) { return ;`,
  },
  java: {
    original: `public class Discount{
public double apply(double price,boolean vip){
if(vip){return price*0.8;}
return price;
}
}
`,
    formatted: `public class Discount {
  public double apply(double price, boolean vip) {
    if (vip) {
      return price * 0.8;
    }
    return price;
  }
}
`,
    commentOnly: `// Lớp tính chiết khấu khách hàng
public class Discount{
public double apply(double price,boolean vip){
if(vip){return price*0.8;} // Giảm 20%
return price;
}
}
`,
    logicChange: `public class Discount {
  public double apply(double price, boolean vip) {
    if (vip) {
      return price * 0.75;
    }
    return price * 0.95;
  }
}
`,
    syntaxErr: `public class Discount { public double apply( { return 0; } }`,
  },
  javascript: {
    original: `function filterUsers(users){
const out=[];
for(let i=0;i<users.length;i++){
if(users[i].active){out.push(users[i].name);}
}
return out;
}
`,
    formatted: `function filterUsers(users) {
  const out = [];
  for (let i = 0; i < users.length; i++) {
    if (users[i].active) {
      out.push(users[i].name);
    }
  }
  return out;
}
`,
    commentOnly: `// Lọc danh sách người dùng đang hoạt động
function filterUsers(users){
const out=[];
for(let i=0;i<users.length;i++){
if(users[i].active){out.push(users[i].name);}
}
return out;
}
`,
    logicChange: `function filterUsers(users) {
  const out = [];
  for (let i = 0; i < users.length; i++) {
    if (!users[i].active) {
      out.push(users[i].email);
    }
  }
  return out;
}
`,
    syntaxErr: `function filterUsers(users { return []; }`,
  },
};

  const VERDICT_ACCENT: Record<string, string> = {
    PURE_FORMATTING: "border-l-4 border-l-emerald-500 bg-white",
    COMMENT_ONLY: "border-l-4 border-l-amber-500 bg-white",
    LOGIC_CHANGE: "border-l-4 border-l-red-500 bg-white",
    PARSE_ERROR: "border-l-4 border-l-slate-500 bg-white",
  };

export function ComparePage() {
  const { activeAnalysis, setActiveAnalysis } = useAnalysisContext();
  const navigate = useNavigate();

  const [language, setLanguage] = useState<SupportedLanguage>(
    activeAnalysis?.language ?? "python"
  );
  const [title, setTitle] = useState<string>(activeAnalysis?.title ?? "");
  const [originalCode, setOriginalCode] = useState<string>(
    activeAnalysis?.original_code ?? PRESETS.python.original
  );
  const [modifiedCode, setModifiedCode] = useState<string>(
    activeAnalysis?.modified_code ?? PRESETS.python.formatted
  );
  const [result, setResult] = useState<CompareResponse | null>(activeAnalysis);
  const [loading, setLoading] = useState(false);
  const [formatting, setFormatting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<"summary" | "ast" | "diff">("summary");

  const origEditorRef = useRef<any>(null);
  const modEditorRef = useRef<any>(null);
  const origDecorations = useRef<string[]>([]);
  const modDecorations = useRef<string[]>([]);

  const origFileRef = useRef<HTMLInputElement>(null);
  const modFileRef = useRef<HTMLInputElement>(null);

  const handleOrigMount: OnMount = (editor) => {
    origEditorRef.current = editor;
  };
  const handleModMount: OnMount = (editor) => {
    modEditorRef.current = editor;
  };

  useEffect(() => {
    if (!result) return;
    const applyDecorations = (
      editor: any,
      prevIds: React.MutableRefObject<string[]>,
      isOrig: boolean
    ) => {
      if (!editor) return;
      const decs: any[] = [];
      for (const h of result.logic_hunks) {
        const s = isOrig ? h.orig_start_line : h.mod_start_line;
        const e = isOrig ? h.orig_end_line : h.mod_end_line;
        if (s && e) {
          decs.push({
            range: { startLineNumber: s, startColumn: 1, endLineNumber: e, endColumn: 1 },
            options: { isWholeLine: true, className: "monaco-diff-highlight-logic" },
          });
        }
      }
      for (const c of result.comment_hunks) {
        const line = isOrig ? c.orig_line : c.mod_line;
        if (line) {
          decs.push({
            range: { startLineNumber: line, startColumn: 1, endLineNumber: line, endColumn: 1 },
            options: { isWholeLine: true, className: "monaco-diff-highlight-comment" },
          });
        }
      }
      prevIds.current = editor.deltaDecorations(prevIds.current, decs);
    };

    applyDecorations(origEditorRef.current, origDecorations, true);
    applyDecorations(modEditorRef.current, modDecorations, false);
  }, [result]);

  const handleLanguageChange = (newLang: SupportedLanguage) => {
    setLanguage(newLang);
    setOriginalCode(PRESETS[newLang].original);
    setModifiedCode(PRESETS[newLang].formatted);
    setResult(null);
  };

  const applyPreset = (kind: "formatted" | "commentOnly" | "logicChange" | "syntaxErr") => {
    setOriginalCode(PRESETS[language].original);
    setModifiedCode(PRESETS[language][kind]);
    setResult(null);
  };

  const handleSwap = () => {
    setOriginalCode(modifiedCode);
    setModifiedCode(originalCode);
    setResult(null);
  };

  const handleCompare = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await compareCode({
        language,
        original_code: originalCode,
        modified_code: modifiedCode,
        title: title.trim() || undefined,
        save_history: true,
      });
      setResult(res);
      setActiveAnalysis(res);
    } catch (err: any) {
      setError(err?.response?.data?.detail || "Phân tích thất bại. Vui lòng kiểm tra kết nối backend.");
    } finally {
      setLoading(false);
    }
  };

  const handleFormatModified = async () => {
    setFormatting(true);
    setError(null);
    try {
      const res = await formatCode({ language, code: modifiedCode });
      setModifiedCode(res.formatted_code);
    } catch (err: any) {
      setError(err?.response?.data?.detail || "Không thể định dạng mã nguồn.");
    } finally {
      setFormatting(false);
    }
  };

  const handleSingleFileRead = (
    e: React.ChangeEvent<HTMLInputElement>,
    target: "orig" | "mod"
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const content = String(reader.result ?? "");
      if (target === "orig") setOriginalCode(content);
      else setModifiedCode(content);
    };
    reader.readAsText(file);
    e.target.value = "";
  };

  const handleUploadBothFiles = async () => {
    const f1 = origFileRef.current?.files?.[0];
    const f2 = modFileRef.current?.files?.[0];
    if (!f1 || !f2) return;
    setLoading(true);
    setError(null);
    try {
      const fd = new FormData();
      fd.append("original_file", f1);
      fd.append("modified_file", f2);
      fd.append("language", language);
      const res = await compareUploadedFiles(fd);
      setOriginalCode(res.original_code);
      setModifiedCode(res.modified_code);
      setResult(res);
      setActiveAnalysis(res);
    } catch (err: any) {
      setError(err?.response?.data?.detail || "Upload thất bại.");
    } finally {
      setLoading(false);
    }
  };

  return (
          <div className="space-y-4">
            {/* Primary Action Bar */}
            <div className="bg-white border border-slate-200 rounded-lg p-3.5 space-y-3">
              <div className="flex flex-wrap items-center gap-2.5">
                <select
                  value={language}
                  onChange={(e) => handleLanguageChange(e.target.value as SupportedLanguage)}
                  className="h-9 rounded-md border border-slate-200 bg-white px-3 text-sm font-medium text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-600"
                >
                  <option value="python">Python</option>
                  <option value="c">C</option>
                  <option value="cpp">C++</option>
                  <option value="java">Java</option>
                  <option value="javascript">JavaScript</option>
                </select>

                <input
                  type="text"
                  placeholder="Đặt tên lần so sánh (tùy chọn)..."
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  className="h-9 flex-1 min-w-[200px] rounded-md border border-slate-200 px-3 text-sm focus:outline-none focus:ring-2 focus:ring-blue-600"
                />

                <Button variant="outline" size="sm" onClick={handleSwap} title="Hoán đổi 2 khung code">
                  <ArrowLeftRight className="h-3.5 w-3.5" />
                  Đổi bên
                </Button>

            <Button
              variant="secondary"
              size="sm"
              onClick={handleFormatModified}
              disabled={formatting}
            >
              <Wand2 className="h-3.5 w-3.5" />
              {formatting ? "Đang format..." : "Chạy Formatter"}
            </Button>

            <Button onClick={handleCompare} disabled={loading}>
              <Play className="h-3.5 w-3.5" />
              {loading ? "Đang phân tích..." : "So sánh (Compare)"}
            </Button>
          </div>

          {/* Quick Sample Strip */}
          <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-100 text-xs">
            <span className="text-slate-400 font-medium">Mẫu thử nhanh:</span>
            <button
              type="button"
              onClick={() => applyPreset("formatted")}
              className="px-2.5 py-1 rounded-md bg-slate-100 hover:bg-slate-200/80 text-slate-700 font-medium transition-colors"
            >
              Chỉ đổi định dạng
            </button>
            <button
              type="button"
              onClick={() => applyPreset("commentOnly")}
              className="px-2.5 py-1 rounded-md bg-slate-100 hover:bg-slate-200/80 text-slate-700 font-medium transition-colors"
            >
              Chỉ thêm chú thích
            </button>
            <button
              type="button"
              onClick={() => applyPreset("logicChange")}
              className="px-2.5 py-1 rounded-md bg-slate-100 hover:bg-slate-200/80 text-slate-700 font-medium transition-colors"
            >
              Sửa logic code
            </button>
            <button
              type="button"
              onClick={() => applyPreset("syntaxErr")}
              className="px-2.5 py-1 rounded-md bg-slate-100 hover:bg-slate-200/80 text-slate-700 font-medium transition-colors"
            >
              Lỗi cú pháp
            </button>
          </div>
        </div>

        {error && (
            <div className="rounded-md border border-red-200 bg-red-50 px-4 py-2.5 text-xs text-red-700 flex items-center gap-2">
              <AlertCircle className="h-4 w-4 shrink-0" />
              <span>{error}</span>
            </div>
      )}

            {/* Side-by-side Monaco Editors */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              <Card className="overflow-hidden">
                    <div className="px-4 py-2.5 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-semibold text-slate-700">Original Code</span>
                        <span className="text-[11px] text-slate-400 font-mono">
                          {originalCode.split("\n").length} dòng
                        </span>
                      </div>
                      <div>
                        <input
                          ref={origFileRef}
                          type="file"
                          accept=".c,.h,.cpp,.cc,.cxx,.hpp,.java,.js,.jsx,.mjs,.py"
                          className="hidden"
                          onChange={(e) => handleSingleFileRead(e, "orig")}
                        />
              <button
                          type="button"
                          onClick={() => origFileRef.current?.click()}
                          className="inline-flex items-center gap-1 text-xs font-medium text-blue-700 hover:text-blue-900"
                        >
                        <Upload className="h-3 w-3" />
                        Nạp tệp
                      </button>
                    </div>
                </div>
                <div className="h-[360px]">
                  <Editor
                    height="100%"
                    language={MONACO_LANG[language]}
                    value={originalCode}
                    onChange={(val) => setOriginalCode(val ?? "")}
                    onMount={handleOrigMount}
                    options={{
                      minimap: { enabled: false },
                      fontSize: 13,
                      fontFamily: "JetBrains Mono, monospace",
                      scrollBeyondLastLine: false,
                      automaticLayout: true,
                    }}
                  />
                </div>
              </Card>

              <Card className="overflow-hidden">
                    <div className="px-4 py-2.5 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-semibold text-slate-700">Modified Code</span>
                        <span className="text-[11px] text-slate-400 font-mono">
                          {modifiedCode.split("\n").length} dòng
                        </span>
                      </div>
                        <div className="flex items-center gap-3">
                          <input
                            ref={modFileRef}
                            type="file"
                            accept=".c,.h,.cpp,.cc,.cxx,.hpp,.java,.js,.jsx,.mjs,.py"
                            className="hidden"
                            onChange={(e) => handleSingleFileRead(e, "mod")}
                          />
              <button
                            type="button"
                            onClick={() => modFileRef.current?.click()}
                            className="inline-flex items-center gap-1 text-xs font-medium text-blue-700 hover:text-blue-900"
                          >
                          <Upload className="h-3 w-3" />
                          Nạp tệp
                        </button>
                        {origFileRef.current?.files?.[0] && modFileRef.current?.files?.[0] && (
                <button
                  type="button"
                  onClick={handleUploadBothFiles}
                  className="text-xs font-semibold text-emerald-700 hover:underline"
                >
                  So sánh 2 tệp
                </button>
                        )}
                      </div>
                    </div>
                    <div className="h-[360px]">
                      <Editor
                        height="100%"
                        language={MONACO_LANG[language]}
                        value={modifiedCode}
                        onChange={(val) => setModifiedCode(val ?? "")}
                        onMount={handleModMount}
                        options={{
                          minimap: { enabled: false },
                          fontSize: 13,
                          fontFamily: "JetBrains Mono, monospace",
                          scrollBeyondLastLine: false,
                          automaticLayout: true,
                        }}
                      />
                    </div>
                  </Card>
                </div>

                {/* Verdict & Inspection Panel */}
                {result && (
                          <Card className="overflow-hidden">
                            {/* Verdict Header */}
                            <div className={cn("p-5 border-b border-slate-200", VERDICT_ACCENT[result.classification])}>
                              <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                                <div className="space-y-1.5">
                                  <div className="flex flex-wrap items-center gap-2.5">
                                    <ClassificationBadge classification={result.classification} showCode />
                                    <span className="text-xs text-slate-500">
                                      Mức độ: <strong className="text-slate-700">{result.change_level}</strong>
                                    </span>
                                    <span className="text-xs text-slate-500">·</span>
                                    <span className="text-xs text-slate-500 inline-flex items-center gap-1">
                                      SHA-256 gốc:{" "}
                                      {result.original_root_hash === result.modified_root_hash ? (
                                        <strong className="text-emerald-700 inline-flex items-center gap-1">
                                          <CheckCircle2 className="h-3.5 w-3.5" /> Trùng khớp
                                        </strong>
                                      ) : (
                                        <strong className="text-red-700">Khác nhau</strong>
                                      )}
                                    </span>
                                  </div>
                                  <p className="text-sm text-slate-700 leading-relaxed">{result.explanation}</p>
                                </div>

                                {/* Compact inline KPIs */}
                                <div className="flex items-center gap-5 shrink-0 text-xs bg-slate-50 border border-slate-200 rounded-md px-4 py-2.5">
                                  <div>
                                    <p className="text-slate-400">Text Diff</p>
                                    <p className="font-semibold text-slate-900 tabular-nums">{result.text_diff_lines} dòng</p>
                                  </div>
                                  <div className="h-6 w-px bg-slate-200" />
                                  <div>
                                    <p className="text-slate-400">AST Nodes</p>
                                    <p className="font-semibold text-slate-900 tabular-nums">{result.ast_changed_nodes}</p>
                                  </div>
                                  <div className="h-6 w-px bg-slate-200" />
                                  <div>
                                    <p className="text-slate-400">Tương đồng</p>
                                    <p className="font-semibold text-slate-900 tabular-nums">{result.ast_similarity}%</p>
                                  </div>
                                  <div className="h-6 w-px bg-slate-200" />
                                  <div>
                                    <p className="text-slate-400">Thời gian</p>
                                    <p className="font-semibold text-slate-900 tabular-nums">
                                      {formatMs(result.processing_time_ms)}
                                    </p>
                                  </div>
                                </div>
                              </div>
          </div>

                            {/* Clean Underline Tabs */}
                            <div className="px-5 border-b border-slate-200 flex items-center justify-between bg-slate-50/50">
                              <div className="flex items-center gap-5 text-xs font-medium">
                                <button
                                  type="button"
                                  onClick={() => setActiveTab("summary")}
                                  className={cn(
                                    "py-3 border-b-2 transition-colors",
                                    activeTab === "summary"
                                      ? "border-blue-700 text-blue-800 font-semibold"
                                      : "border-transparent text-slate-500 hover:text-slate-800"
                                  )}
                                >
                                  Chi tiết thay đổi ({result.logic_hunks.length + result.comment_hunks.length})
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setActiveTab("ast")}
                                  className={cn(
                                    "py-3 border-b-2 transition-colors inline-flex items-center gap-1.5",
                                    activeTab === "ast"
                                      ? "border-blue-700 text-blue-800 font-semibold"
                                      : "border-transparent text-slate-500 hover:text-slate-800"
                                  )}
                                >
                                  <GitBranch className="h-3.5 w-3.5" />
                                  Cây cú pháp AST
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setActiveTab("diff")}
                                  className={cn(
                                    "py-3 border-b-2 transition-colors",
                                    activeTab === "diff"
                                      ? "border-blue-700 text-blue-800 font-semibold"
                                      : "border-transparent text-slate-500 hover:text-slate-800"
                                  )}
                                >
                                  Text Diff
                                </button>
                              </div>

                              <button
                                type="button"
                                onClick={() => navigate("/ast-explorer")}
                                className="hidden sm:inline-flex items-center gap-1 text-xs font-medium text-blue-700 hover:text-blue-900"
                              >
                              <Maximize2 className="h-3 w-3" />
                              Mở toàn màn hình AST
                            </button>
                        </div>

          <div className="p-5">
            {activeTab === "summary" && (
              <div className="space-y-4">
                {result.logic_hunks.length === 0 && result.comment_hunks.length === 0 ? (
                  <p className="text-xs text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-md p-3">
                    Cấu trúc AST và chú thích giống nhau hoàn toàn. Chỉ có khác biệt về khoảng trắng, thụt lề hoặc xuống dòng.
                  </p>
                ) : (
                  <>
                    {result.logic_hunks.length > 0 && (
                      <div className="space-y-2">
                        <h4 className="text-xs font-semibold text-red-700">
                          Thay đổi cấu trúc AST / Logic ({result.logic_hunks.length})
                        </h4>
                        <div className="divide-y divide-red-100 border border-red-200 rounded-md overflow-hidden">
                          {result.logic_hunks.map((h, idx) => (
                            <div key={idx} className="bg-red-50/40 px-3.5 py-2 text-xs flex items-start gap-2">
                              <span className="font-mono font-semibold uppercase text-red-700 shrink-0">
                                {h.kind}
                              </span>
                              <span className="font-mono text-slate-800 shrink-0">{h.node_type}</span>
                              <span className="text-slate-600">{h.description}</span>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                    {result.comment_hunks.length > 0 && (
                      <div className="space-y-2">
                        <h4 className="text-xs font-semibold text-amber-800">
                          Thay đổi chú thích ({result.comment_hunks.length})
                        </h4>
                        <div className="divide-y divide-amber-100 border border-amber-200 rounded-md overflow-hidden">
                          {result.comment_hunks.map((c, idx) => (
                            <div key={idx} className="bg-amber-50/40 px-3.5 py-2 text-xs font-mono">
                              <span className="font-semibold uppercase text-amber-800 mr-2">
                                {c.kind}
                              </span>
                              {c.old_text && (
                                <span className="line-through text-red-700 mr-2">
                                  L{c.orig_line}: {c.old_text}
                                </span>
                              )}
                              {c.new_text && (
                                <span className="text-emerald-800">
                                  L{c.mod_line}: {c.new_text}
                                </span>
                              )}
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                  </>
                )}
              </div>
            )}

            {activeTab === "ast" && (
              <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
                <div className="border border-slate-200 rounded-md overflow-hidden">
                  <div className="px-3 py-2 bg-slate-50 border-b text-xs font-semibold text-slate-700 flex justify-between">
                    <span>Original AST ({result.original_ast.total_nodes} nodes)</span>
                    <span className="font-mono text-slate-400">
                      #{result.original_root_hash.slice(0, 10)}
                    </span>
                  </div>
                  <div className="p-2">
                    <ASTTreeViewer node={result.original_ast} />
                  </div>
                </div>
                <div className="border border-slate-200 rounded-md overflow-hidden">
                  <div className="px-3 py-2 bg-slate-50 border-b text-xs font-semibold text-slate-700 flex justify-between">
                    <span>Modified AST ({result.modified_ast.total_nodes} nodes)</span>
                    <span className="font-mono text-slate-400">
                      #{result.modified_root_hash.slice(0, 10)}
                    </span>
                  </div>
                  <div className="p-2">
                    <ASTTreeViewer node={result.modified_ast} />
                  </div>
                </div>
              </div>
            )}

                                {activeTab === "diff" && (
                                  <pre className="bg-[#0f172a] text-slate-100 rounded-md p-4 text-xs font-mono overflow-auto max-h-80">
                                    {result.text_diff_unified || "(Không có khác biệt văn bản)"}
                                  </pre>
                                )}
                              </div>
        </Card>
      )}
                      </div>
                      );
}
