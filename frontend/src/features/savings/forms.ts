import { z } from "zod";
import { EMPTY_DATE, formatDate } from "../../lib/format/date";
import {
  isMoneyInput,
  isPositiveMoneyInput,
  normalizeMoneyInput,
} from "../../lib/format/moneyInput";
import type { Row } from "../../lib/sync/types";
import type { GoalRow } from "./savingsData";

const validDate = (v: string): boolean => formatDate(v) !== EMPTY_DATE;

export interface GoalFormValues {
  name: string;
  target_amount: string;
  monthly_amount: string;
  start_date: string;
  target_date: string;
}

export const goalFormSchema = z
  .object({
    name: z
      .string()
      .trim()
      .min(1, "กรุณากรอกชื่อเป้าหมาย")
      .max(255, "ชื่อยาวเกินไป"),
    target_amount: z
      .string()
      .trim()
      .refine(
        isPositiveMoneyInput,
        "กรอกเป้าหมายมากกว่า 0 (ทศนิยมไม่เกิน 2 ตำแหน่ง)",
      ),
    monthly_amount: z
      .string()
      .trim()
      .refine(isMoneyInput, "กรอกจำนวนเงินไม่ติดลบ ทศนิยมไม่เกิน 2 ตำแหน่ง"),
    start_date: z.string().refine(validDate, "กรุณาเลือกวันที่ที่ถูกต้อง"),
    target_date: z.string(),
  })
  .superRefine((v, ctx) => {
    if (v.target_date === "") return;
    if (!validDate(v.target_date))
      ctx.addIssue({
        code: "custom",
        path: ["target_date"],
        message: "กรุณาเลือกวันที่ที่ถูกต้อง",
      });
    else if (validDate(v.start_date) && v.target_date < v.start_date)
      ctx.addIssue({
        code: "custom",
        path: ["target_date"],
        message: "วันที่เป้าหมายต้องไม่ก่อนวันที่เริ่ม",
      });
  });

export function goalBody(v: GoalFormValues): Record<string, unknown> {
  return {
    name: v.name.trim(),
    target_amount: normalizeMoneyInput(v.target_amount),
    monthly_amount: normalizeMoneyInput(v.monthly_amount),
    start_date: v.start_date,
    target_date: v.target_date === "" ? null : v.target_date,
  };
}

export function goalInitial(
  goal: GoalRow | null,
  today: string,
): GoalFormValues {
  return goal === null
    ? {
        name: "",
        target_amount: "",
        monthly_amount: "",
        start_date: today,
        target_date: "",
      }
    : {
        name: goal.name,
        target_amount: goal.target,
        monthly_amount: goal.monthly,
        start_date: goal.startDate,
        target_date: goal.targetDate ?? "",
      };
}

export interface ContributionValues {
  amount: string;
  contribution_date: string;
  status: string;
}

/** A contribution already made cannot be dated in the future; a planned one can. */
export function contributionSchema(today: string) {
  return z
    .object({
      amount: z
        .string()
        .trim()
        .refine(
          isPositiveMoneyInput,
          "กรอกจำนวนเงินมากกว่า 0 (ทศนิยมไม่เกิน 2 ตำแหน่ง)",
        ),
      contribution_date: z
        .string()
        .refine(validDate, "กรุณาเลือกวันที่ที่ถูกต้อง"),
      status: z.enum(["actual", "planned"]),
    })
    .superRefine((v, ctx) => {
      if (
        v.status === "actual" &&
        validDate(v.contribution_date) &&
        v.contribution_date > today
      ) {
        ctx.addIssue({
          code: "custom",
          path: ["contribution_date"],
          message: "เงินออมที่ออมแล้วต้องไม่ลงวันที่อนาคต",
        });
      }
    });
}

export function contributionPayload(
  goalId: string,
  v: ContributionValues,
): Row {
  return {
    goal_id: goalId,
    contribution_date: v.contribution_date,
    amount: normalizeMoneyInput(v.amount),
    status: v.status,
  };
}
