import { Badge } from "@/components/ui/badge";
import type { ClassificationType } from "@/types";

const CONFIG: Record<
  ClassificationType,
  { variant: "green" | "yellow" | "red" | "gray"; label: string }
> = {
  PURE_FORMATTING: { variant: "green", label: "PURE_FORMATTING" },
  COMMENT_ONLY: { variant: "yellow", label: "COMMENT_ONLY" },
  LOGIC_CHANGE: { variant: "red", label: "LOGIC_CHANGE" },
  PARSE_ERROR: { variant: "gray", label: "PARSE_ERROR" },
};

export function ClassificationBadge({
  classification,
}: {
  classification: ClassificationType | string;
}) {
  const cfg = CONFIG[classification as ClassificationType] ?? {
    variant: "gray" as const,
    label: classification,
  };
  return <Badge variant={cfg.variant}>{cfg.label}</Badge>;
}

