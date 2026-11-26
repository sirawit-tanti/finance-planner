import { useState, type FormEvent } from "react";
import { Button } from "../../components/ui/Button";
import { Select } from "../../components/ui/Select";
import { TextField } from "../../components/ui/TextField";
import {
  EMPTY_VALUES,
  SOURCE_TYPES,
  validateChange,
  type ChangeBody,
  type ChangeValues,
  type SimpleChangeType,
} from "./changes";

export interface SourceOption {
  type: string;
  id: string;
  name: string;
}

interface Props {
  type: SimpleChangeType;
  sources: SourceOption[];
  /** active plans paid from an account (the only ones a payoff can be simulated for) */
  payoffPlans: SourceOption[];
  onAdd: (body: ChangeBody) => void;
}

export function ChangeForm({ type, sources, payoffPlans, onAdd }: Props) {
  const [values, setValues] = useState<ChangeValues>(EMPTY_VALUES);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const set = (key: keyof ChangeValues) => (e: { target: { value: string } }) =>
    setValues((v) => ({ ...v, [key]: e.target.value }));
  const items = sources.filter((s) => s.type === values.source_type);

  function handleSubmit(event: FormEvent) {
    event.preventDefault();
    const result = validateChange(type, values);
    if (!result.ok) {
      setErrors(result.errors);

      return;
    }
    setErrors({});
    onAdd(result.body);
    setValues((v) => ({ ...EMPTY_VALUES, source_type: v.source_type }));
  }

  return (
    <form
      onSubmit={handleSubmit}
      noValidate
      aria-label="เพิ่มการเปลี่ยนแปลง"
      className="space-y-3"
    >
      <div className="grid gap-3 sm:grid-cols-2">
        {type === "add_one_off" ? (
          <>
            <Select
              label="ประเภท"
              value={values.kind}
              onChange={set("kind")}
              error={errors.kind}
            >
              <option value="expense">รายจ่าย</option>
              <option value="income">รายรับ</option>
            </Select>
            <TextField
              label="ชื่อรายการ"
              value={values.name}
              onChange={set("name")}
              error={errors.name}
            />
            <TextField
              label="จำนวนเงิน (บาท)"
              inputMode="decimal"
              value={values.amount}
              onChange={set("amount")}
              error={errors.amount}
            />
            <TextField
              label="วันที่"
              type="date"
              value={values.date}
              onChange={set("date")}
              error={errors.date}
            />
          </>
        ) : null}

        {type === "add_monthly_saving" ? (
          <>
            <TextField
              label="ชื่อเป้าหมาย"
              value={values.name}
              onChange={set("name")}
              error={errors.name}
            />
            <TextField
              label="ออมเดือนละ (บาท)"
              inputMode="decimal"
              value={values.monthly_amount}
              onChange={set("monthly_amount")}
              error={errors.monthly_amount}
            />
            <TextField
              label="เริ่มออมตั้งแต่ (ไม่บังคับ)"
              type="date"
              value={values.start_date}
              onChange={set("start_date")}
              error={errors.start_date}
            />
          </>
        ) : null}

        {type === "remove_source" || type === "set_amount" ? (
          <>
            <Select
              label="ประเภทรายการ"
              value={values.source_type}
              onChange={(e) =>
                setValues((v) => ({
                  ...v,
                  source_type: e.target.value,
                  source_id: "",
                }))
              }
            >
              {SOURCE_TYPES.map((s) => (
                <option key={s.value} value={s.value}>
                  {s.label}
                </option>
              ))}
            </Select>
            <Select
              label="รายการที่จะเปลี่ยน"
              value={values.source_id}
              onChange={set("source_id")}
              error={errors.source_id}
            >
              <option value="">เลือกรายการ</option>
              {items.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </Select>
            {type === "set_amount" ? (
              <TextField
                label="ยอดใหม่ (บาท)"
                inputMode="decimal"
                value={values.amount}
                onChange={set("amount")}
                error={errors.amount}
              />
            ) : null}
            <TextField
              label="มีผลตั้งแต่วันที่ (ไม่บังคับ)"
              type="date"
              value={values.from_date}
              onChange={set("from_date")}
              error={errors.from_date}
            />
          </>
        ) : null}

        {type === "payoff_plan" ? (
          <>
            <Select
              label="แผนผ่อนที่จะปิดบัญชี"
              value={values.plan_id}
              onChange={set("plan_id")}
              error={errors.plan_id}
            >
              <option value="">เลือกแผน</option>
              {payoffPlans.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </Select>
            <TextField
              label="วันที่ปิดบัญชี"
              type="date"
              value={values.date}
              onChange={set("date")}
              error={errors.date}
            />
            <TextField
              label="ส่วนลดดอกเบี้ย (บาท)"
              inputMode="decimal"
              value={values.interest_discount}
              onChange={set("interest_discount")}
              error={errors.interest_discount}
              hint="ถ้าไม่ทราบ ปล่อยเป็น 0 (ไม่สมมติว่ามีส่วนลด)"
            />
            <TextField
              label="ค่าธรรมเนียมปิดบัญชี (บาท)"
              inputMode="decimal"
              value={values.early_fee}
              onChange={set("early_fee")}
              error={errors.early_fee}
            />
          </>
        ) : null}
      </div>
      <Button type="submit" variant="secondary">
        เพิ่มเข้าการจำลอง
      </Button>
    </form>
  );
}
