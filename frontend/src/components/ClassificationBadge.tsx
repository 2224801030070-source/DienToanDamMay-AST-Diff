import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import type { ClassificationType } from "@/types";

const CONFIG: Record<
  ClassificationType,
  { variant: "green" | "yellow" | "red" | "gray"; label: string; dot: string; code: string }
> = {
  PURE_FORMATTING: {
    variant: "green",
      label: "Thuần định dạng",
        code: "PURE_FORMATTING",
          dot: "bg-emerald-500",
  },
  COMMENT_ONLY: {
    variant: "yellow",
      label: "Chỉ sửa chú thích",
        code: "COMMENT_ONLY",
          dot: "bg-amber-500",
  },
  LOGIC_CHANGE: {
    variant: "red",
      label: "Thay đổi logic",
        code: "LOGIC_CHANGE",
          dot: "bg-red-500",
  },
  PARSE_ERROR: {
    variant: "gray",
      label: "Lỗi cú pháp",
        code: "PARSE_ERROR",
          dot: "bg-slate-500",
  },
};

export function ClassificationBadge({
  classification,
  showCode = false,
}: {
  classification: ClassificationType | string;
  showCode?: boolean;
}) {
  const cfg = CONFIG[classification as ClassificationType] ?? {
    variant: "gray" as const,
    label: classification,
    code: classification,
    dot: "bg-slate-400",
  };
  return (
    <Badge variant={cfg.variant} title={cfg.code}>
      <span className={cn("h-1.5 w-1.5 rounded-full shrink-0", cfg.dot)} />
      <span>{showCode ? `${cfg.label} (${cfg.code})` : cfg.label}</span>
    </Badge>
  );
}
