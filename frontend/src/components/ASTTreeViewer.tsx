import React, { useState } from "react";
import { ChevronDown, ChevronRight } from "lucide-react";
import { cn } from "@/lib/utils";
import type { ASTNodeData } from "@/types";

interface ASTTreeViewerProps {
  node: ASTNodeData;
  onlyChanged?: boolean;
  defaultExpandDepth?: number;
  expandSignal?: "expand" | "collapse" | null;
}

function hasChangedDescendant(node: ASTNodeData): boolean {
  if (node.status !== "unchanged") return true;
  return node.children.some(hasChangedDescendant);
}

const STATUS_STYLE: Record<ASTNodeData["status"], string> = {
  unchanged: "bg-slate-50 border-slate-200 text-slate-700",
  modified: "bg-red-50 border-red-300 text-red-900",
  added: "bg-emerald-50 border-emerald-300 text-emerald-900",
  removed: "bg-rose-50 border-rose-300 text-rose-900 line-through",
};

const STATUS_DOT: Record<ASTNodeData["status"], string> = {
  unchanged: "bg-slate-400",
  modified: "bg-red-500",
  added: "bg-emerald-500",
  removed: "bg-rose-600",
};

function TreeNode({
  node,
  depth,
  onlyChanged,
  defaultExpandDepth,
  expandSignal,
}: {
  node: ASTNodeData;
  depth: number;
  onlyChanged: boolean;
  defaultExpandDepth: number;
  expandSignal: "expand" | "collapse" | null;
}) {
  const [expanded, setExpanded] = useState(depth < defaultExpandDepth || node.status !== "unchanged");

  React.useEffect(() => {
    if (expandSignal === "expand") setExpanded(true);
    if (expandSignal === "collapse") setExpanded(depth < 1);
  }, [expandSignal, depth]);

  if (onlyChanged && !hasChangedDescendant(node)) {
    return null;
  }

  const hasChildren = node.children && node.children.length > 0;

  return (
    <div className="select-text">
      <div
        className={cn(
          "flex items-center gap-2 px-2 py-1 rounded-md border text-xs font-mono my-0.5 transition-colors",
          STATUS_STYLE[node.status]
        )}
        style={{ marginLeft: `${Math.min(depth, 12) * 14}px` }}
      >
        {hasChildren ? (
          <button
            type="button"
            onClick={() => setExpanded((v) => !v)}
            className="p-0.5 hover:bg-black/5 rounded"
          >
            {expanded ? (
              <ChevronDown className="h-3.5 w-3.5" />
            ) : (
              <ChevronRight className="h-3.5 w-3.5" />
            )}
          </button>
        ) : (
          <span className="w-4 inline-block" />
        )}

        <span className={cn("h-2 w-2 rounded-full shrink-0", STATUS_DOT[node.status])} />

        <span className="font-semibold">{node.type}</span>

        {node.value !== null && node.value !== undefined && (
          <span className="px-1.5 py-0.5 rounded bg-white/80 border border-black/10 text-blue-800 truncate max-w-[220px]">
            {node.value}
          </span>
        )}

        <span className="ml-auto flex items-center gap-2 text-[10px] text-slate-500 shrink-0">
          <span>
            L{node.start_line}
            {node.end_line !== node.start_line ? `-${node.end_line}` : ""}
          </span>
          <span className="hidden sm:inline font-mono text-slate-400">
            #{node.hash.slice(0, 8)}
          </span>
        </span>
      </div>

      {hasChildren && expanded && (
        <div>
          {node.children.map((child) => (
            <TreeNode
              key={child.id}
              node={child}
              depth={depth + 1}
              onlyChanged={onlyChanged}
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
  defaultExpandDepth = 3,
  expandSignal = null,
}: ASTTreeViewerProps) {
  return (
    <div className="overflow-auto max-h-[560px] pr-1">
      <TreeNode
        node={node}
        depth={0}
        onlyChanged={onlyChanged}
        defaultExpandDepth={defaultExpandDepth}
        expandSignal={expandSignal}
      />
    </div>
  );
}

