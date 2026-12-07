import React, { useState } from "react";
import { ChevronDown, ChevronRight } from "lucide-react";
import { cn } from "@/lib/utils";
import type { ASTNodeData } from "@/types";

interface ASTTreeViewerProps {
  node: ASTNodeData;
  onlyChanged?: boolean;
  searchQuery?: string;
  defaultExpandDepth?: number;
  expandSignal?: "expand" | "collapse" | null;
}

function hasChangedDescendant(node: ASTNodeData): boolean {
  if (node.status !== "unchanged") return true;
  return node.children.some(hasChangedDescendant);
}

  function matchesSearch(node: ASTNodeData, q: string): boolean {
    if (!q) return true;
const lower = q.toLowerCase();
if (
  node.type.toLowerCase().includes(lower) ||
  (node.value && node.value.toLowerCase().includes(lower))
) {
  return true;
}
return node.children.some((c) => matchesSearch(c, lower));
}

const ROW_STYLE: Record<ASTNodeData["status"], string> = {
  unchanged: "text-slate-700 hover:bg-slate-100/70",
  modified: "bg-red-50/90 text-red-900 hover:bg-red-100/70",
  added: "bg-emerald-50/90 text-emerald-900 hover:bg-emerald-100/70",
  removed: "bg-rose-50/90 text-rose-900 line-through hover:bg-rose-100/70",
};

  const DOT_COLOR: Record<ASTNodeData["status"], string> = {
    unchanged: "bg-slate-300",
    modified: "bg-red-500",
    added: "bg-emerald-500",
    removed: "bg-rose-600",
  };

function TreeNode({
  node,
  depth,
  onlyChanged,
  searchQuery,
  defaultExpandDepth,
  expandSignal,
}: {
  node: ASTNodeData;
  depth: number;
  onlyChanged: boolean;
  searchQuery: string;
  defaultExpandDepth: number;
  expandSignal: "expand" | "collapse" | null;
}) {
  const [expanded, setExpanded] = useState(
    depth < defaultExpandDepth || node.status !== "unchanged" || Boolean(searchQuery)
  );

  React.useEffect(() => {
    if (expandSignal === "expand") setExpanded(true);
    if (expandSignal === "collapse") setExpanded(depth < 1);
  }, [expandSignal, depth]);

  React.useEffect(() => {
    if (searchQuery) setExpanded(true);
  }, [searchQuery]);

  if (onlyChanged && !hasChangedDescendant(node)) return null;
  if (searchQuery && !matchesSearch(node, searchQuery)) return null;

  const hasChildren = node.children && node.children.length > 0;

  return (
    <div className="select-text">
      <div
        onClick={() => hasChildren && setExpanded((v) => !v)}
        className={cn(
          "flex items-center gap-1.5 px-2 py-1 rounded text-xs font-mono transition-colors",
          hasChildren && "cursor-pointer",
          ROW_STYLE[node.status]
        )}
        style={{ paddingLeft: `${Math.min(depth, 10) * 16 + 8}px` }}
      >
        {hasChildren ? (
            <span className="text-slate-400 shrink-0">
              {expanded ? (
                <ChevronDown className="h-3.5 w-3.5" />
              ) : (
                <ChevronRight className="h-3.5 w-3.5" />
              )}
          </span>
      ) : (
      <span className="w-3.5 shrink-0" />
        )}

      <span className={cn("h-1.5 w-1.5 rounded-full shrink-0", DOT_COLOR[node.status])} />

      <span className="font-medium">{node.type}</span>

      {node.value !== null && node.value !== undefined && (
          <span className="px-1.5 py-0.2 rounded bg-slate-100 text-[#1e40af] truncate max-w-[240px]">
            {node.value}
          </span>
        )}

            <span className="ml-auto flex items-center gap-2.5 text-[11px] text-slate-400 shrink-0">
              <span>
                L{node.start_line}
                {node.end_line !== node.start_line ? `–${node.end_line}` : ""}
              </span>
              <span className="hidden sm:inline">{node.hash.slice(0, 7)}</span>
            </span>
          </div>

          {hasChildren && expanded && (
              <div className="border-l border-slate-200/70 ml-3">
                {node.children.map((child) => (
                  <TreeNode
                    key={child.id}
                    node={child}
                    depth={depth + 1}
                    onlyChanged={onlyChanged}
                    searchQuery={searchQuery}
                    defaultExpandDepth={defaultExpandDepth}
                    expandSignal={expandSignal}
                  />
                ))}
              </div>
      )}
            </div>
          );
}

          export function ASTTreeViewer({
            node,
            onlyChanged = false,
            searchQuery = "",
            defaultExpandDepth = 3,
            expandSignal = null,
}: ASTTreeViewerProps) {
  return (
            <div className="overflow-auto max-h-[540px] py-1">
              <TreeNode
                node={node}
                depth={0}
                onlyChanged={onlyChanged}
                searchQuery={searchQuery}
                defaultExpandDepth={defaultExpandDepth}
                expandSignal={expandSignal}
              />
            </div>
            );
}
