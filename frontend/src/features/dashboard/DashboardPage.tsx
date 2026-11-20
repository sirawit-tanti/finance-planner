import { useEffect, useState } from "react";
import { Button } from "../../components/ui/Button";
import { Money } from "../../components/ui/Money";
import { toFormErrors } from "../../lib/api/errors";
import { formatDate } from "../../lib/format/date";
import { useAuth } from "../auth/authContext";
import { fetchDashboard, type DashboardSummary } from "./api";

type State =
  | { status: "loading" }
  | { status: "error"; message: string }
  | { status: "ready"; data: DashboardSummary };

function StatCard({
  label,
  value,
  signed,
}: {
  label: string;
  value: string;
  signed?: boolean;
}) {
  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
      <p className="text-sm text-slate-500 dark:text-slate-400">{label}</p>
      <p className="mt-1 text-2xl font-semibold">
        <Money value={value} signed={signed} />
      </p>
    </div>
  );
}

export default function DashboardPage() {
  const { user } = useAuth();
  const [state, setState] = useState<State>({ status: "loading" });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    fetchDashboard(controller.signal)
      .then((data) => setState({ status: "ready", data }))
      .catch((error: unknown) => {
        if (controller.signal.aborted) return;
        setState({
          status: "error",
          message: toFormErrors(error).message ?? "โหลดข้อมูลไม่สำเร็จ",
        });
      });

    return () => controller.abort();
  }, [attempt]);

  function retry() {
    setState({ status: "loading" });
    setAttempt((n) => n + 1);
  }

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <header>
        <h1 className="text-2xl font-semibold">ภาพรวมการเงิน</h1>
        <p className="text-sm text-slate-500 dark:text-slate-400">
          สวัสดี {user?.name}
        </p>
      </header>

      {state.status === "loading" ? <p>กำลังโหลดข้อมูล...</p> : null}

      {state.status === "error" ? (
        <div
          role="alert"
          className="space-y-3 rounded-2xl bg-red-50 p-4 text-sm text-red-700 dark:bg-red-950 dark:text-red-300"
        >
          <p>{state.message}</p>
          <Button variant="secondary" onClick={retry}>
            ลองใหม่
          </Button>
        </div>
      ) : null}

      {state.status === "ready" ? (
        <>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            ข้อมูล ณ {formatDate(state.data.as_of)}
          </p>
          <div className="grid gap-4 sm:grid-cols-3">
            <StatCard
              label="เงินสดคงเหลือ"
              value={state.data.cash_now}
              signed
            />
            <StatCard
              label="เงินที่ใช้จ่ายได้จริง"
              value={state.data.free_to_spend}
              signed
            />
            <StatCard
              label="เงินสำรองฉุกเฉิน"
              value={state.data.emergency_fund}
            />
          </div>
        </>
      ) : null}

      <p className="text-xs text-slate-400 dark:text-slate-500">
        หน้านี้เป็นหน้าชั่วคราวเพื่อทดสอบการเชื่อมต่อ Dashboard
        เต็มรูปแบบจะมาในขั้น 4.5c
      </p>
    </div>
  );
}
