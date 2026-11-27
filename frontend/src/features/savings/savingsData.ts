import { addMonths } from "../../lib/format/dateMath";
import {
  moneyCeilDiv,
  moneyCmp,
  moneyDiff,
  moneyPercent,
  moneySum,
} from "../../lib/money/exact";
import type { MirrorRecord } from "../../lib/sync/types";
import { str } from "../reference/refs";

export interface GoalRow {
  id: string;
  name: string;
  target: string;
  monthly: string;
  startDate: string;
  targetDate: string | null;
  isActive: boolean;
}

export interface ContributionRow {
  id: string;
  goalId: string;
  date: string;
  amount: string;
  status: string;
  /** not synced yet */
  dirty: boolean;
}

export function parseGoal(r: MirrorRecord): GoalRow | null {
  const name = str(r.data, "name");
  const target = str(r.data, "target_amount");
  const startDate = str(r.data, "start_date");
  if (name === null || target === null || startDate === null) return null;

  return {
    id: r.id,
    name,
    target,
    monthly: str(r.data, "monthly_amount") ?? "0.00",
    startDate,
    targetDate: str(r.data, "target_date"),
    isActive: r.data.is_active !== false,
  };
}

export function parseContribution(r: MirrorRecord): ContributionRow | null {
  const goalId = str(r.data, "goal_id");
  const date = str(r.data, "contribution_date");
  const amount = str(r.data, "amount");
  if (goalId === null || date === null || amount === null) return null;

  return {
    id: r.id,
    goalId,
    date,
    amount,
    status: str(r.data, "status") ?? "planned",
    dirty: r.dirty,
  };
}

export interface GoalView extends GoalRow {
  /** only "actual" contributions count */
  saved: string;
  /** 0.00 - 100.00 */
  percent: string;
  /** 0 = reached, null = never (no monthly amount) */
  monthsToGoal: number | null;
  estimatedDate: string | null;
  contributions: ContributionRow[];
}

/** Display figures from the local mirror (they include contributions not synced yet). */
export function buildGoalViews(
  goals: GoalRow[],
  contributions: ContributionRow[],
  today: string,
): GoalView[] {
  return goals
    .map((goal): GoalView => {
      const own = contributions
        .filter((c) => c.goalId === goal.id)
        .sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0));
      const saved = moneySum(
        own.filter((c) => c.status === "actual").map((c) => c.amount),
      );
      const raw = moneyPercent(saved, goal.target) ?? "0.00";
      const months = moneyCeilDiv(moneyDiff(goal.target, saved), goal.monthly);

      return {
        ...goal,
        saved,
        percent: moneyCmp(raw, "100") > 0 ? "100.00" : raw,
        monthsToGoal: months,
        estimatedDate: months === null ? null : addMonths(today, months),
        contributions: own,
      };
    })
    .sort(
      (a, b) =>
        Number(b.isActive) - Number(a.isActive) ||
        a.name.localeCompare(b.name, "th"),
    );
}
