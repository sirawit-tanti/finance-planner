import { Navigate, Outlet, useLocation } from "react-router-dom";
import { useAuth } from "../features/auth/authContext";

function FullScreenMessage({ text }: { text: string }) {
  return (
    <div className="flex min-h-dvh items-center justify-center bg-slate-50 text-slate-500 dark:bg-slate-950 dark:text-slate-400">
      {text}
    </div>
  );
}

/** Only an internal absolute path is accepted as a "go back to" target. */
function safeFrom(state: unknown): string {
  const from =
    typeof state === "object" && state !== null
      ? (state as { from?: unknown }).from
      : undefined;

  return typeof from === "string" &&
    from.startsWith("/") &&
    !from.startsWith("//")
    ? from
    : "/";
}

export function RequireAuth() {
  const { status } = useAuth();
  const location = useLocation();

  if (status === "loading") return <FullScreenMessage text="กำลังโหลด..." />;
  if (status === "unauthenticated") {
    return (
      <Navigate
        to="/login"
        replace
        state={{ from: location.pathname + location.search }}
      />
    );
  }

  return <Outlet />;
}

export function GuestOnly() {
  const { status } = useAuth();
  const location = useLocation();

  if (status === "loading") return <FullScreenMessage text="กำลังโหลด..." />;
  if (status === "authenticated")
    return <Navigate to={safeFrom(location.state)} replace />;

  return <Outlet />;
}
