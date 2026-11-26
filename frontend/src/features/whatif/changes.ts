import { formatDate, EMPTY_DATE } from "../../lib/format/date";
import { formatMoney } from "../../lib/format/money";
import {
  isMoneyInput,
  isPositiveMoneyInput,
  normalizeMoneyInput,
} from "../../lib/format/moneyInput";

export type SimpleChangeType =
  | "add_one_off"
  | "add_monthly_saving"
  | "remove_source"
  | "set_amount"
  | "payoff_plan";
export type ChangeType = SimpleChangeType | "add_installment";
export type ChangeBody = Record<string, unknown> & { type: string };

export const CHANGE_OPTIONS: { value: ChangeType; label: string }[] = [
  {
    value: "add_one_off",
    label: "เพิ่มรายรับ/รายจ่ายครั้งเดียว (เช่น ซื้อของชิ้นใหญ่)",
  },
  { value: "add_installment", label: "เพิ่มรายการผ่อนชำระ" },
  { value: "add_monthly_saving", label: "เพิ่มเงินออมรายเดือน" },
  { value: "remove_source", label: "ยกเลิกรายการ (ลดค่าใช้จ่ายประจำ ฯลฯ)" },
  { value: "set_amount", label: "เปลี่ยนยอด (เช่น เงินเดือนใหม่)" },
  { value: "payoff_plan", label: "ปิดบัญชีผ่อนก่อนกำหนด" },
];

export const SOURCE_TYPES = [
  { value: "income_source", label: "รายรับประจำ" },
  { value: "recurring_expense", label: "รายจ่ายประจำ" },
  { value: "installment_plan", label: "แผนผ่อนชำระ" },
  { value: "savings_goal", label: "เป้าหมายออม" },
  { value: "planned_item", label: "รายการล่วงหน้า" },
] as const;

export interface ChangeValues {
  kind: string;
  name: string;
  amount: string;
  date: string;
  monthly_amount: string;
  start_date: string;
  source_type: string;
  source_id: string;
  from_date: string;
  plan_id: string;
  interest_discount: string;
  early_fee: string;
}

export const EMPTY_VALUES: ChangeValues = {
  kind: "expense",
  name: "",
  amount: "",
  date: "",
  monthly_amount: "",
  start_date: "",
  source_type: "recurring_expense",
  source_id: "",
  from_date: "",
  plan_id: "",
  interest_discount: "0",
  early_fee: "0",
};

export type Validation =
  | { ok: true; body: ChangeBody }
  | { ok: false; errors: Record<string, string> };

const MONEY_MSG = "กรอกจำนวนเงินมากกว่า 0 (ทศนิยมไม่เกิน 2 ตำแหน่ง)";
const DATE_MSG = "กรุณาเลือกวันที่ที่ถูกต้อง";
const validDate = (v: string): boolean => formatDate(v) !== EMPTY_DATE;

/** Checks one change before it joins the list. The server checks every change again when the simulation runs. */
export function validateChange(
  type: SimpleChangeType,
  v: ChangeValues,
): Validation {
  const errors: Record<string, string> = {};
  const body: ChangeBody = { type };

  switch (type) {
    case "add_one_off":
      if (v.kind !== "income" && v.kind !== "expense")
        errors.kind = "เลือกประเภท";
      if (v.name.trim() === "") errors.name = "กรุณากรอกชื่อรายการ";
      if (!isPositiveMoneyInput(v.amount)) errors.amount = MONEY_MSG;
      if (!validDate(v.date)) errors.date = DATE_MSG;
      Object.assign(body, {
        kind: v.kind,
        name: v.name.trim(),
        amount: normalizeMoneyInput(v.amount),
        date: v.date,
      });
      break;

    case "add_monthly_saving":
      if (v.name.trim() === "") errors.name = "กรุณากรอกชื่อเป้าหมาย";
      if (!isPositiveMoneyInput(v.monthly_amount))
        errors.monthly_amount = MONEY_MSG;
      if (v.start_date !== "" && !validDate(v.start_date))
        errors.start_date = DATE_MSG;
      Object.assign(body, {
        name: v.name.trim(),
        monthly_amount: normalizeMoneyInput(v.monthly_amount),
      });
      if (v.start_date !== "") body.start_date = v.start_date;
      break;

    case "remove_source":
    case "set_amount":
      if (v.source_id === "") errors.source_id = "กรุณาเลือกรายการ";
      if (v.from_date !== "" && !validDate(v.from_date))
        errors.from_date = DATE_MSG;
      Object.assign(body, {
        source_type: v.source_type,
        source_id: v.source_id,
      });
      if (v.from_date !== "") body.from_date = v.from_date;
      if (type === "set_amount") {
        if (!isPositiveMoneyInput(v.amount)) errors.amount = MONEY_MSG;
        body.amount = normalizeMoneyInput(v.amount);
      }
      break;

    case "payoff_plan":
      if (v.plan_id === "") errors.plan_id = "กรุณาเลือกแผนผ่อน";
      if (!validDate(v.date)) errors.date = DATE_MSG;
      if (!isMoneyInput(v.interest_discount))
        errors.interest_discount = "กรอกจำนวนเงินไม่ติดลบ";
      if (!isMoneyInput(v.early_fee))
        errors.early_fee = "กรอกจำนวนเงินไม่ติดลบ";
      Object.assign(body, {
        plan_id: v.plan_id,
        date: v.date,
        interest_discount: normalizeMoneyInput(v.interest_discount),
        early_fee: normalizeMoneyInput(v.early_fee),
      });
      break;
  }

  return Object.keys(errors).length > 0
    ? { ok: false, errors }
    : { ok: true, body };
}

const str = (body: ChangeBody, key: string): string =>
  typeof body[key] === "string" ? (body[key] as string) : "";

/** A readable one-line description of a change. `lookup` turns (type, id) into a name. */
export function describeChange(
  body: ChangeBody,
  lookup: (type: string, id: string) => string | null,
): string {
  const money = (key: string): string => formatMoney(str(body, key));
  const from = str(body, "from_date")
    ? ` ตั้งแต่ ${formatDate(str(body, "from_date"))}`
    : "";
  const source = (): string => {
    const type =
      SOURCE_TYPES.find((s) => s.value === str(body, "source_type"))?.label ??
      "รายการ";
    const name =
      lookup(str(body, "source_type"), str(body, "source_id")) ?? "ไม่พบรายการ";

    return `${type} "${name}"`;
  };

  switch (body.type) {
    case "add_one_off":
      return `${str(body, "kind") === "income" ? "รายรับ" : "รายจ่าย"}ครั้งเดียว "${str(body, "name")}" ${money("amount")} วันที่ ${formatDate(str(body, "date"))}`;
    case "add_installment":
      return `เพิ่มผ่อน "${str(body, "name")}" ราคา ${money("price")} ${String(body.term_count)} งวด`;
    case "add_monthly_saving":
      return `ออมเพิ่มเดือนละ ${money("monthly_amount")} ("${str(body, "name")}")`;
    case "remove_source":
      return `ยกเลิก ${source()}${from}`;
    case "set_amount":
      return `เปลี่ยนยอด ${source()} เป็น ${money("amount")}${from}`;
    case "payoff_plan":
      return `ปิดบัญชีผ่อน "${lookup("installment_plan", str(body, "plan_id")) ?? "ไม่พบแผน"}" วันที่ ${formatDate(str(body, "date"))}`;
    default:
      return "การเปลี่ยนแปลงที่ไม่รู้จัก";
  }
}

/** Server messages are keyed "changes.<n>.<field>"; turn them into "รายการที่ n: ..." in order. */
export function changeErrorLines(fields: Record<string, string>): string[] {
  return Object.entries(fields)
    .map(([key, message]) => {
      const m = /^changes\.(\d+)\.(.+)$/.exec(key);

      return m
        ? {
            order: Number(m[1]),
            text: `การเปลี่ยนแปลงที่ ${Number(m[1]) + 1}: ${message}`,
          }
        : { order: -1, text: message };
    })
    .sort((a, b) => a.order - b.order)
    .map((x) => x.text);
}
