import { useState, type FormEvent } from "react";
import { Button } from "../../components/ui/Button";
import { Card } from "../../components/ui/Card";
import { Select } from "../../components/ui/Select";
import { TextField } from "../../components/ui/TextField";
import { errorText } from "../../lib/api/errorText";
import { setEra } from "../../lib/format/era";
import { useOnlineStatus } from "../../lib/hooks/useOnlineStatus";
import { fieldErrors } from "../auth/authSchemas";
import { useAuth } from "../auth/authContext";
import { useSync } from "../sync/syncContext";
import { useSnapshotQuery } from "../sync/useSnapshotQuery";
import { fetchSettings, saveSettings } from "./api";
import { CategoriesSection } from "./CategoriesSection";
import { DataSection } from "./DataSection";
import {
  settingsBody,
  settingsFormSchema,
  settingsInitial,
  settingsResponseSchema,
  type Settings,
  type SettingsFormValues,
} from "./schemas";
import { StaleNotice } from "../../components/ui/StaleNotice";
import { PwaSection } from "../pwa/PwaSection";

const schema = settingsResponseSchema.shape.data;

function PreferencesForm({
  initial,
  onSaved,
}: {
  initial: Settings;
  onSaved: () => void;
}) {
  const { engine } = useSync();
  const online = useOnlineStatus();
  const [values, setValues] = useState<SettingsFormValues>(() =>
    settingsInitial(initial),
  );
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const set =
    (key: keyof SettingsFormValues) => (e: { target: { value: string } }) => {
      setValues((v) => ({ ...v, [key]: e.target.value }));
      setSaved(false);
    };

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    const parsed = settingsFormSchema.safeParse(values);
    if (!parsed.success) {
      setErrors(fieldErrors(parsed.error));

      return;
    }
    setErrors({});
    setFormError(null);
    setSubmitting(true);
    try {
      const result = await saveSettings(settingsBody(parsed.data));
      setEra(result.locale_year);
      await engine?.syncNow();
      onSaved();
      setSaved(true);
    } catch (e) {
      setFormError(errorText(e));
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Card title="การตั้งค่าทั่วไป">
      <form
        onSubmit={handleSubmit}
        noValidate
        aria-label="การตั้งค่าทั่วไป"
        className="space-y-4"
      >
        <div className="grid gap-3 sm:grid-cols-2">
          <TextField label="สกุลเงิน" value="THB (บาท)" readOnly disabled />
          <Select
            label="ปีที่แสดงในวันที่"
            value={values.locale_year}
            onChange={set("locale_year")}
          >
            <option value="BE">พุทธศักราช (พ.ศ.)</option>
            <option value="CE">คริสต์ศักราช (ค.ศ.)</option>
          </Select>
          <TextField
            label="วันเริ่มต้นของเดือนทางการเงิน (1–28)"
            inputMode="numeric"
            value={values.month_start_day}
            onChange={set("month_start_day")}
            error={errors.month_start_day}
            hint="ใช้กับการพยากรณ์เงินสด เช่น เงินเดือนออกวันที่ 25 ให้ตั้ง 25 (รายงานใช้เดือนปฏิทิน)"
          />
          <TextField
            label="วันรับเงินเดือนโดยทั่วไป (ไม่บังคับ)"
            inputMode="numeric"
            value={values.default_salary_day}
            onChange={set("default_salary_day")}
            error={errors.default_salary_day}
          />
          <TextField
            label="เงินสำรองฉุกเฉิน (บาท)"
            inputMode="decimal"
            value={values.emergency_fund_amount}
            onChange={set("emergency_fund_amount")}
            error={errors.emergency_fund_amount}
            hint="หักออกจาก “เงินที่ใช้จ่ายได้จริง” และใช้เตือนเมื่อเงินต่ำกว่าระดับนี้"
          />
          <TextField
            label="พยากรณ์ล่วงหน้าเริ่มต้น (เดือน, 1–36)"
            inputMode="numeric"
            value={values.forecast_default_months}
            onChange={set("forecast_default_months")}
            error={errors.forecast_default_months}
          />
        </div>
        {formError ? (
          <p
            role="alert"
            className="rounded-lg bg-red-50 p-3 text-sm text-red-700 dark:bg-red-950 dark:text-red-300"
          >
            {formError}
          </p>
        ) : null}
        {saved ? (
          <p
            role="status"
            className="rounded-lg bg-emerald-50 p-3 text-sm text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300"
          >
            บันทึกการตั้งค่าแล้ว
          </p>
        ) : null}
        {!online ? (
          <p className="text-sm text-amber-700 dark:text-amber-400">
            ออฟไลน์อยู่ การแก้ไขการตั้งค่าต้องเชื่อมต่ออินเทอร์เน็ต
          </p>
        ) : null}
        <Button type="submit" loading={submitting} disabled={!online}>
          บันทึกการตั้งค่า
        </Button>
      </form>
    </Card>
  );
}

export default function SettingsPage() {
  const { user } = useAuth();
  const { state } = useSync();
  const { view, reload } = useSnapshotQuery({
    key: "settings",
    fetcher: fetchSettings,
    schema,
  });

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <header>
        <h1 className="text-2xl font-semibold">ตั้งค่า</h1>
        <p className="text-sm text-slate-500 dark:text-slate-400">
          บัญชีผู้ใช้: {user?.name} ({user?.email})
        </p>
      </header>

      {view.status === "loading" ? <p>กำลังโหลดข้อมูล...</p> : null}
      {view.status === "error" ? (
        <div
          role="alert"
          className="space-y-3 rounded-2xl bg-red-50 p-4 text-sm text-red-700 dark:bg-red-950 dark:text-red-300"
        >
          <p>{view.message}</p>
          <Button variant="secondary" onClick={reload}>
            ลองใหม่
          </Button>
        </div>
      ) : null}
      {view.status === "ready" ? (
        <>
          <StaleNotice savedAt={view.savedAt} pending={state.pending} />
          <PreferencesForm initial={view.data} onSaved={reload} />
        </>
      ) : null}

      <CategoriesSection />
      <DataSection />
      <PwaSection />
    </div>
  );
}
