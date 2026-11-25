import { LogOut } from "lucide-react";
import { useEffect } from "react";
import { NavLink } from "react-router-dom";
import { Button } from "../ui/Button";
import { NAV_ITEMS } from "./navItems";

interface Props {
  userName: string;
  onClose: () => void;
  onLogout: () => void;
  loggingOut: boolean;
}

/** Phone-only bottom sheet with every menu. (No focus trap yet: planned for the accessibility review.) */
export function MoreSheet({ userName, onClose, onLogout, loggingOut }: Props) {
  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape") onClose();
    }
    window.addEventListener("keydown", onKey);

    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  return (
    <div
      className="fixed inset-0 z-40 md:hidden"
      role="dialog"
      aria-modal="true"
      aria-label="เมนูทั้งหมด"
    >
      <button
        type="button"
        aria-label="ปิดเมนู"
        className="absolute inset-0 bg-black/40"
        onClick={onClose}
      />
      <div className="absolute inset-x-0 bottom-0 max-h-[85dvh] overflow-y-auto rounded-t-2xl bg-white p-4 pb-[max(1rem,env(safe-area-inset-bottom))] dark:bg-slate-900">
        <div className="mb-3 flex items-center justify-between">
          <p className="text-sm text-slate-500 dark:text-slate-400">
            {userName}
          </p>
          <Button variant="ghost" onClick={onClose}>
            ปิด
          </Button>
        </div>
        <div className="grid grid-cols-3 gap-2">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;

            return (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.end}
                onClick={onClose}
                className={({ isActive }) =>
                  `flex flex-col items-center gap-1 rounded-xl p-3 text-center text-xs font-medium ${
                    isActive
                      ? "bg-teal-50 text-teal-700 dark:bg-teal-950 dark:text-teal-300"
                      : "text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800"
                  }`
                }
              >
                <Icon className="h-6 w-6" aria-hidden="true" />
                <span>{item.label}</span>
              </NavLink>
            );
          })}
        </div>
        <Button
          variant="secondary"
          className="mt-4 w-full gap-2"
          onClick={onLogout}
          loading={loggingOut}
        >
          <LogOut className="h-4 w-4" aria-hidden="true" />
          ออกจากระบบ
        </Button>
      </div>
    </div>
  );
}
