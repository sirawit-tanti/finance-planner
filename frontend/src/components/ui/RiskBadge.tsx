import {
  CircleCheck,
  CircleX,
  TriangleAlert,
  type LucideIcon,
} from "lucide-react";
import { normalizeRisk, type Risk } from "../../features/forecast/schemas";

const MAP: Record<Risk, { label: string; Icon: LucideIcon; classes: string }> =
  {
    ok: {
      label: "ปกติ",
      Icon: CircleCheck,
      classes:
        "bg-emerald-50 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300",
    },
    below_reserve: {
      label: "ต่ำกว่าเงินสำรอง",
      Icon: TriangleAlert,
      classes:
        "bg-amber-50 text-amber-800 dark:bg-amber-950 dark:text-amber-300",
    },
    negative: {
      label: "เงินไม่พอ",
      Icon: CircleX,
      classes: "bg-red-50 text-red-700 dark:bg-red-950 dark:text-red-300",
    },
  };

/** Icon + text, never colour alone. */
export function RiskBadge({ risk }: { risk: string }) {
  const { label, Icon, classes } = MAP[normalizeRisk(risk)];

  return (
    <span
      className={`inline-flex items-center gap-1 whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-medium ${classes}`}
    >
      <Icon className="h-3.5 w-3.5" aria-hidden="true" />
      {label}
    </span>
  );
}
