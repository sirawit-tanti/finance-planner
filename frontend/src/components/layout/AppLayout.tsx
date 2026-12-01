import { LogOut, Menu, TriangleAlert } from "lucide-react";
import { useCallback, useState } from "react";
import { NavLink, Outlet } from "react-router-dom";
import { useAuth } from "../../features/auth/authContext";
import { SyncToast } from "../../features/sync/SyncToast";
import { InstallCard } from "../../features/pwa/InstallCard";
import { useSync } from "../../features/sync/syncContext";
import { Button } from "../ui/Button";
import { ConnectionBadge } from "./ConnectionBadge";
import { MoreSheet } from "./MoreSheet";
import { NAV_ITEMS } from "./navItems";
import { SyncNowButton } from "./SyncNowButton";
import { ThemeToggle } from "./ThemeToggle";

const PRIMARY = NAV_ITEMS.filter((item) => item.primary);

export function AppLayout() {
  const { user, logout } = useAuth();
  const { engine, state } = useSync();
  const [moreOpen, setMoreOpen] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);
  const closeMore = useCallback(() => setMoreOpen(false), []);

  async function handleLogout() {
    const unsynced = state.pending + state.failed;
    if (
      unsynced > 0 &&
      !window.confirm(
        `ยังมี ${unsynced} รายการที่ยังไม่ได้ซิงค์ การออกจากระบบจะทำให้รายการเหล่านี้หายไป ต้องการออกจากระบบหรือไม่?`,
      )
    ) {
      return;
    }

    setLoggingOut(true);
    try {
      await engine?.wipe(); // a shared device must not keep this user's financial data
    } finally {
      await logout();
    }
  }

  return (
    <div className="min-h-dvh bg-slate-50 text-slate-900 md:flex dark:bg-slate-950 dark:text-slate-100">
      {/* Desktop: sidebar with every menu */}
      <aside className="hidden border-r border-slate-200 bg-white md:sticky md:top-0 md:flex md:h-dvh md:w-64 md:shrink-0 md:flex-col dark:border-slate-800 dark:bg-slate-900">
        <div className="px-5 py-4 text-lg font-semibold text-teal-700 dark:text-teal-300">
          Finance Planner
        </div>
        <nav
          aria-label="เมนูหลัก"
          className="flex-1 space-y-1 overflow-y-auto px-3 py-2"
        >
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;

            return (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.end}
                className={({ isActive }) =>
                  `flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors ${
                    isActive
                      ? "bg-teal-50 text-teal-700 dark:bg-teal-950 dark:text-teal-300"
                      : "text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
                  }`
                }
              >
                <Icon className="h-5 w-5" aria-hidden="true" />
                {item.label}
              </NavLink>
            );
          })}
        </nav>
        <div className="space-y-2 border-t border-slate-200 p-3 dark:border-slate-800">
          <p className="truncate px-1 text-sm text-slate-500 dark:text-slate-400">
            {user?.name}
          </p>
          <Button
            variant="secondary"
            className="w-full gap-2"
            onClick={handleLogout}
            loading={loggingOut}
          >
            <LogOut className="h-4 w-4" aria-hidden="true" />
            ออกจากระบบ
          </Button>
        </div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-20 flex items-center justify-between gap-2 border-b border-slate-200 bg-white/90 px-4 pb-2 pt-[max(0.5rem,env(safe-area-inset-top))] backdrop-blur dark:border-slate-800 dark:bg-slate-900/90">
          <span className="font-semibold text-teal-700 md:hidden dark:text-teal-300">
            Finance Planner
          </span>
          <span className="hidden md:block" />
          <div className="flex items-center gap-1">
            <ConnectionBadge />
            <SyncNowButton />
            <ThemeToggle />
          </div>
        </header>

        {!state.persistent ? (
          <p
            role="note"
            className="flex items-start gap-2 bg-amber-50 px-4 py-2 text-sm text-amber-800 dark:bg-amber-950 dark:text-amber-200"
          >
            <TriangleAlert
              className="mt-0.5 h-4 w-4 shrink-0"
              aria-hidden="true"
            />
            พื้นที่จัดเก็บในเครื่องใช้ไม่ได้
            รายการที่ยังไม่ซิงค์จะหายเมื่อปิดแอป
          </p>
        ) : null}

        <InstallCard variant="banner" />

        <main className="flex-1 p-4 pb-28 md:p-8 md:pb-8">
          <Outlet />
        </main>
      </div>

      {/* Phone: bottom bar with the four main menus + "more" */}
      <nav
        aria-label="เมนูด่วน"
        className="fixed inset-x-0 bottom-0 z-30 flex border-t border-slate-200 bg-white pb-[env(safe-area-inset-bottom)] md:hidden dark:border-slate-800 dark:bg-slate-900"
      >
        {PRIMARY.map((item) => {
          const Icon = item.icon;

          return (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.end}
              className={({ isActive }) =>
                `flex flex-1 flex-col items-center gap-0.5 py-2 text-[11px] font-medium ${
                  isActive
                    ? "text-teal-700 dark:text-teal-300"
                    : "text-slate-500 dark:text-slate-400"
                }`
              }
            >
              <Icon className="h-5 w-5" aria-hidden="true" />
              {item.label}
            </NavLink>
          );
        })}
        <button
          type="button"
          onClick={() => setMoreOpen(true)}
          className="flex flex-1 flex-col items-center gap-0.5 py-2 text-[11px] font-medium text-slate-500 dark:text-slate-400"
        >
          <Menu className="h-5 w-5" aria-hidden="true" />
          เพิ่มเติม
        </button>
      </nav>

      {moreOpen ? (
        <MoreSheet
          userName={user?.name ?? ""}
          onClose={closeMore}
          onLogout={handleLogout}
          loggingOut={loggingOut}
        />
      ) : null}

      <SyncToast />
    </div>
  );
}
