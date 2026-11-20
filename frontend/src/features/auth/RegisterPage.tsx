import { useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import { Button } from "../../components/ui/Button";
import { TextField } from "../../components/ui/TextField";
import { toFormErrors } from "../../lib/api/errors";
import { useOnlineStatus } from "../../lib/hooks/useOnlineStatus";
import { useAuth } from "./authContext";
import { AuthShell } from "./AuthShell";
import { fieldErrors, registerFormSchema } from "./authSchemas";

export default function RegisterPage() {
  const { register } = useAuth();
  const online = useOnlineStatus();
  const [values, setValues] = useState({
    name: "",
    email: "",
    password: "",
    confirmPassword: "",
  });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();

    const parsed = registerFormSchema.safeParse(values);
    if (!parsed.success) {
      setErrors(fieldErrors(parsed.error));
      setFormError(null);
      return;
    }

    setErrors({});
    setFormError(null);
    setSubmitting(true);
    try {
      await register(parsed.data.name, parsed.data.email, parsed.data.password);
    } catch (error) {
      const { fields, message } = toFormErrors(error);
      setErrors(fields);
      setFormError(message);
      setSubmitting(false);
    }
  }

  return (
    <AuthShell title="สมัครสมาชิก" subtitle="สร้างบัญชีเพื่อเริ่มวางแผนการเงิน">
      <form onSubmit={handleSubmit} noValidate className="space-y-4">
        <TextField
          label="ชื่อ"
          autoComplete="name"
          value={values.name}
          onChange={(e) => setValues((v) => ({ ...v, name: e.target.value }))}
          error={errors.name}
        />
        <TextField
          label="อีเมล"
          type="email"
          autoComplete="email"
          inputMode="email"
          value={values.email}
          onChange={(e) => setValues((v) => ({ ...v, email: e.target.value }))}
          error={errors.email}
        />
        <TextField
          label="รหัสผ่าน"
          type="password"
          autoComplete="new-password"
          hint="อย่างน้อย 8 ตัวอักษร"
          value={values.password}
          onChange={(e) =>
            setValues((v) => ({ ...v, password: e.target.value }))
          }
          error={errors.password}
        />
        <TextField
          label="ยืนยันรหัสผ่าน"
          type="password"
          autoComplete="new-password"
          value={values.confirmPassword}
          onChange={(e) =>
            setValues((v) => ({ ...v, confirmPassword: e.target.value }))
          }
          error={errors.confirmPassword}
        />
        {formError ? (
          <p
            role="alert"
            className="rounded-lg bg-red-50 p-3 text-sm text-red-700 dark:bg-red-950 dark:text-red-300"
          >
            {formError}
          </p>
        ) : null}
        {!online ? (
          <p className="text-sm text-amber-700 dark:text-amber-400">
            ออฟไลน์อยู่ ต้องเชื่อมต่ออินเทอร์เน็ตเพื่อสมัครสมาชิก
          </p>
        ) : null}
        <Button type="submit" loading={submitting} className="w-full">
          สร้างบัญชี
        </Button>
      </form>
      <p className="text-center text-sm text-slate-600 dark:text-slate-400">
        มีบัญชีแล้ว?{" "}
        <Link
          to="/login"
          className="font-medium text-teal-700 underline dark:text-teal-300"
        >
          เข้าสู่ระบบ
        </Link>
      </p>
    </AuthShell>
  );
}
