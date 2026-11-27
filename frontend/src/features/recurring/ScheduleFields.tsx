import { Select } from "../../components/ui/Select";
import { TextField } from "../../components/ui/TextField";
import { FREQ_OPTIONS, SHIFT_OPTIONS, type ScheduleValues } from "./forms";
import { WEEKDAYS } from "./occurrences";

interface Props {
  values: ScheduleValues;
  errors: Record<string, string>;
  dayLabel: string;
  onChange: (patch: Partial<ScheduleValues>) => void;
}

/** Frequency, day, start / end dates and weekend shift: shared by the income and expense forms. */
export function ScheduleFields({ values, errors, dayLabel, onChange }: Props) {
  const dayRule =
    values.frequency === "monthly" || values.frequency === "yearly";

  return (
    <>
      <Select
        label="ความถี่"
        value={values.frequency}
        onChange={(e) => onChange({ frequency: e.target.value })}
        error={errors.frequency}
      >
        {FREQ_OPTIONS.map((f) => (
          <option key={f.value} value={f.value}>
            {f.label}
          </option>
        ))}
      </Select>
      {dayRule ? (
        <TextField
          label={dayLabel}
          inputMode="numeric"
          value={values.day}
          onChange={(e) => onChange({ day: e.target.value })}
          error={errors.day}
          hint="วันที่ 29–31 จะเลื่อนเป็นวันสุดท้ายของเดือนที่สั้นกว่า"
        />
      ) : (
        <Select
          label="วันในสัปดาห์"
          value={values.weekday}
          onChange={(e) => onChange({ weekday: e.target.value })}
          error={errors.weekday}
        >
          <option value="">เลือกวัน</option>
          {WEEKDAYS.map((name, index) => (
            <option key={name} value={String(index + 1)}>
              {name}
            </option>
          ))}
        </Select>
      )}
      <TextField
        label="วันที่เริ่มต้น"
        type="date"
        value={values.start_date}
        onChange={(e) => onChange({ start_date: e.target.value })}
        error={errors.start_date}
      />
      <TextField
        label="วันที่สิ้นสุด (ไม่บังคับ)"
        type="date"
        value={values.end_date}
        onChange={(e) => onChange({ end_date: e.target.value })}
        error={errors.end_date}
      />
      <Select
        label="ถ้าตรงเสาร์-อาทิตย์"
        value={values.shift_rule}
        onChange={(e) => onChange({ shift_rule: e.target.value })}
        error={errors.shift_rule}
      >
        {SHIFT_OPTIONS.map((s) => (
          <option key={s.value} value={s.value}>
            {s.label}
          </option>
        ))}
      </Select>
    </>
  );
}
