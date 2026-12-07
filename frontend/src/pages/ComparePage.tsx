import React, { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import Editor, { type OnMount } from "@monaco-editor/react";
import {
  AlertTriangle,
  CheckCircle2,
  GitBranch,
  Play,
  Sparkles,
  Upload,
  Wand2,
} from "lucide-react";
import { ClassificationBadge } from "@/components/ClassificationBadge";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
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

const BANNER_STYLE: Record<string, string> = {
  PURE_FORMATTING: "bg-emerald-50 border-emerald-300 text-emerald-900",
  COMMENT_ONLY: "bg-amber-50 border-amber-300 text-amber-900",
  LOGIC_CHANGE: "bg-red-50 border-red-300 text-red-900",
  PARSE_ERROR: "bg-slate-100 border-slate-300 text-slate-800",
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
  const [activeTab, setActiveTab] = useState<"hunks" | "diff">("hunks");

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

  // Highlight changed logic and comment lines inside Monaco editors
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
    <div className="space-y-5">
      {/* Toolbar */}
      <Card>
        <CardContent className="pt-5 flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-2">
            <label className="text-xs font-semibold text-slate-600 uppercase">Ngôn ngữ:</label>
            <select
              value={language}
              onChange={(e) => handleLanguageChange(e.target.value as SupportedLanguage)}
              className="h-9 rounded-lg border border-slate-200 bg-white px-3 text-sm font-medium focus:outline-none focus:ring-2 focus:ring-blue-600"
            >
              <option value="python">Python (ast)</option>
              <option value="c">C (Tree-sitter)</option>
              <option value="cpp">C++ (Tree-sitter)</option>
              <option value="java">Java (Tree-sitter)</option>
              <option value="javascript">JavaScript (Tree-sitter)</option>
            </select>
          </div>

          <input
            type="text"
            placeholder="Tiêu đề phiên phân tích (tùy chọn)..."
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            className="h-9 flex-1 min-w-[200px] rounded-lg border border-slate-200 px-3 text-sm focus:outline-none focus:ring-2 focus:ring-blue-600"
          />

          <div className="flex flex-wrap items-center gap-1.5">
            <Button variant="outline" size="sm" onClick={() => applyPreset("formatted")}>
              Mẫu Format
            </Button>
            <Button variant="outline" size="sm" onClick={() => applyPreset("commentOnly")}>
              Mẫu Comment
            </Button>
            <Button variant="outline" size="sm" onClick={() => applyPreset("logicChange")}>
              Mẫu Logic
            </Button>
            <Button variant="outline" size="sm" onClick={() => applyPreset("syntaxErr")}>
              Mẫu Lỗi
            </Button>
          </div>

          <div className="flex items-center gap-2 ml-auto">
            <Button
              variant="secondary"
              size="sm"
              onClick={handleFormatModified}
              disabled={formatting}
            >
              <Wand2 className="h-4 w-4" />
              {formatting ? "Đang format..." : "Auto Format Modified"}
            </Button>
            <Button onClick={handleCompare} disabled={loading}>
              <Play className="h-4 w-4" />
              {loading ? "Đang phân tích..." : "Compare"}
            </Button>
          </div>
        </CardContent>
      </Card>

      {error && (
        <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700 flex items-center gap-2">
          <AlertTriangle className="h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* Dual Monaco Editors */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <Card className="overflow-hidden">
          <CardHeader className="py-3 px-4 bg-slate-50 border-b flex flex-row items-center justify-between">
            <div>
              <CardTitle className="text-sm">Original Code</CardTitle>
              <CardDescription>Mã nguồn phiên bản gốc</CardDescription>
            </div>
            <div>
              <input
                ref={origFileRef}
                type="file"
                accept=".c,.h,.cpp,.cc,.cxx,.hpp,.java,.js,.jsx,.mjs,.py"
                className="hidden"
                onChange={(e) => handleSingleFileRead(e, "orig")}
              />
              <Button
                variant="outline"
                size="sm"
                onClick={() => origFileRef.current?.click()}
              >
                <Upload className="h-3.5 w-3.5" />
                Tải tệp gốc
              </Button>
            </div>
          </CardHeader>
          <div className="h-[380px]">
            <Editor
              height="100%"
              language={MONACO_LANG[language]}
              value={originalCode}
              onChange={(val) => setOriginalCode(val ?? "")}
              onMount={handleOrigMount}
              options={{
                minimap: { enabled: false },
                fontSize: 13,
                scrollBeyondLastLine: false,
                automaticLayout: true,
              }}
            />
          </div>
        </Card>

        <Card className="overflow-hidden">
          <CardHeader className="py-3 px-4 bg-slate-50 border-b flex flex-row items-center justify-between">
            <div>
              <CardTitle className="text-sm">Modified Code</CardTitle>
              <CardDescription>Mã nguồn sau khi chỉnh sửa / format</CardDescription>
            </div>
            <div className="flex items-center gap-2">
              <input
                ref={modFileRef}
                type="file"
                accept=".c,.h,.cpp,.cc,.cxx,.hpp,.java,.js,.jsx,.mjs,.py"
                className="hidden"
                onChange={(e) => handleSingleFileRead(e, "mod")}
              />
              <Button
                variant="outline"
                size="sm"
                onClick={() => modFileRef.current?.click()}
              >
                <Upload className="h-3.5 w-3.5" />
                Tải tệp sửa
              </Button>
              {origFileRef.current?.files?.[0] && modFileRef.current?.files?.[0] && (
                <Button size="sm" variant="secondary" onClick={handleUploadBothFiles}>
                  Upload & Compare
                </Button>
              )}
            </div>
          </CardHeader>
          <div className="h-[380px]">
            <Editor
              height="100%"
              language={MONACO_LANG[language]}
              value={modifiedCode}
              onChange={(val) => setModifiedCode(val ?? "")}
              onMount={handleModMount}
              options={{
                minimap: { enabled: false },
                fontSize: 13,
                scrollBeyondLastLine: false,
                automaticLayout: true,
              }}
            />
          </div>
        </Card>
      </div>

      {/* Analysis Result */}
      {result && (
        <div className="space-y-4">
          <div
            className={cn(
              "rounded-xl border p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4",
              BANNER_STYLE[result.classification] ?? "bg-slate-50 border-slate-200"
            )}
          >
            <div className="space-y-1.5">
              <div className="flex flex-wrap items-center gap-2.5">
                <ClassificationBadge classification={result.classification} />
                <Badge variant="blue">Mức độ: {result.change_level}</Badge>
                <Badge variant="default">AST Similarity: {result.ast_similarity}%</Badge>
              </div>
              <p className="text-sm font-medium leading-relaxed">{result.explanation}</p>
            </div>
            <Button
              variant="outline"
              className="bg-white shrink-0"
              onClick={() => navigate("/ast-explorer")}
            >
              <GitBranch className="h-4 w-4" />
              Mở AST Explorer
            </Button>
          </div>

          {/* Summary Metrics Row */}
          <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
            <Card>
              <CardContent className="py-3.5">
                <p className="text-xs text-slate-500">Text Diff (dòng)</p>
                <p className="text-lg font-bold">{result.text_diff_lines}</p>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="py-3.5">
                <p className="text-xs text-slate-500">Node AST thay đổi</p>
                <p className="text-lg font-bold">{result.ast_changed_nodes}</p>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="py-3.5">
                <p className="text-xs text-slate-500">Tương đồng AST</p>
                <p className="text-lg font-bold">{result.ast_similarity}%</p>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="py-3.5">
                <p className="text-xs text-slate-500">Thời gian xử lý</p>
                <p className="text-lg font-bold">{formatMs(result.processing_time_ms)}</p>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="py-3.5">
                <p className="text-xs text-slate-500">SHA-256 Root Match</p>
                <p className="text-sm font-bold flex items-center gap-1 mt-1">
                  {result.original_root_hash === result.modified_root_hash ? (
                    <span className="text-emerald-700 inline-flex items-center gap-1">
                      <CheckCircle2 className="h-4 w-4" /> Khớp 100%
                    </span>
                  ) : (
                    <span className="text-red-700">Khác nhau</span>
                  )}
                </p>
              </CardContent>
            </Card>
          </div>

          {/* Detail Tabs */}
          <Card>
            <CardHeader className="pb-2 flex flex-row items-center justify-between border-b">
              <div className="flex items-center gap-2">
                <Button
                  size="sm"
                  variant={activeTab === "hunks" ? "default" : "ghost"}
                  onClick={() => setActiveTab("hunks")}
                >
                  <Sparkles className="h-3.5 w-3.5" />
                  Chi tiết thay đổi AST & Chú thích ({result.logic_hunks.length + result.comment_hunks.length})
                </Button>
                <Button
                  size="sm"
                  variant={activeTab === "diff" ? "default" : "ghost"}
                  onClick={() => setActiveTab("diff")}
                >
                  Unified Text Diff
                </Button>
              </div>
              <div className="hidden md:block text-xs font-mono text-slate-400">
                Orig SHA: {result.original_root_hash.slice(0, 14)}... | Mod SHA:{" "}
                {result.modified_root_hash.slice(0, 14)}...
              </div>
            </CardHeader>
            <CardContent className="pt-4">
              {activeTab === "hunks" ? (
                <div className="space-y-4">
                  {result.logic_hunks.length === 0 && result.comment_hunks.length === 0 ? (
                    <p className="text-sm text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-lg p-3">
                      Không có node logic hay chú thích nào thay đổi. Mọi khác biệt đều thuộc về khoảng trắng, thụt lề hoặc xuống dòng.
                    </p>
                  ) : (
                    <>
                      {result.logic_hunks.length > 0 && (
                        <div className="space-y-2">
                          <h4 className="text-xs font-semibold uppercase text-red-700">
                            Thay đổi cấu trúc AST / Logic ({result.logic_hunks.length})
                          </h4>
                          <div className="space-y-1.5">
                            {result.logic_hunks.map((h, idx) => (
                              <div
                                key={idx}
                                className="rounded-lg border border-red-200 bg-red-50/70 px-3 py-2 text-xs"
                              >
                                <span className="font-semibold uppercase mr-2 text-red-700">
                                  [{h.kind}]
                                </span>
                                <span className="font-mono text-slate-800 mr-2">{h.node_type}</span>
                                <span className="text-slate-700">{h.description}</span>
                              </div>
                            ))}
                          </div>
                        </div>
                      )}
                      {result.comment_hunks.length > 0 && (
                        <div className="space-y-2">
                          <h4 className="text-xs font-semibold uppercase text-amber-700">
                            Thay đổi chú thích ({result.comment_hunks.length})
                          </h4>
                          <div className="space-y-1.5">
                            {result.comment_hunks.map((c, idx) => (
                              <div
                                key={idx}
                                className="rounded-lg border border-amber-200 bg-amber-50/70 px-3 py-2 text-xs font-mono"
                              >
                                <span className="font-semibold uppercase mr-2 text-amber-800">
                                  [{c.kind}]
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
              ) : (
                <pre className="bg-slate-900 text-slate-100 rounded-lg p-4 text-xs font-mono overflow-auto max-h-80">
                  {result.text_diff_unified || "(Không có khác biệt văn bản)"}
                </pre>
              )}
            </CardContent>
          </Card>
        </div>
      )}
    </div>
  );
}

