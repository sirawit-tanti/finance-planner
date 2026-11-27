import type { ReactNode } from "react";
import { Button } from "../../components/ui/Button";
import { Money } from "../../components/ui/Money";

interface Props {
  title: string;
  lines: string[];
  amount: string;
  isActive: boolean;
  online: boolean;
  busy: boolean;
  onEdit: () => void;
  onToggle: () => void;
  onDelete: () => void;
  children: ReactNode;
}

export function RuleCard({
  title,
  lines,
  amount,
  isActive,
  online,
  busy,
  onEdit,
  onToggle,
  onDelete,
  children,
}: Props) {
  const disabled = !online || busy;

  return (
    <section
      aria-label={title}
      className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900"
    >
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h3 className="text-lg font-semibold">
            {title}
            {!isActive ? (
              <span className="ml-2 rounded-full bg-slate-100 px-2 py-0.5 text-xs font-normal dark:bg-slate-800">
                ปิดใช้งาน
              </span>
            ) : null}
          </h3>
          {lines.map((line) => (
            <p
              key={line}
              className="text-xs text-slate-500 dark:text-slate-400"
            >
              {line}
            </p>
          ))}
        </div>
        <p className="text-xl font-semibold">
          <Money value={amount} />
        </p>
      </div>
      <div className="flex flex-wrap gap-2">
        <Button variant="secondary" onClick={onEdit} disabled={disabled}>
          แก้ไข
        </Button>
        <Button variant="ghost" onClick={onToggle} disabled={disabled}>
          {isActive ? "ปิดใช้งาน" : "เปิดใช้งาน"}
        </Button>
        <Button variant="ghost" onClick={onDelete} disabled={disabled}>
          ลบ
        </Button>
      </div>
      {children}
    </section>
  );
}
