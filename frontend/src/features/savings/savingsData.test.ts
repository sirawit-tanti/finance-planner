import { describe, expect, it } from "vitest";
import {
  buildGoalViews,
  type ContributionRow,
  type GoalRow,
} from "./savingsData";

const goal = (over: Partial<GoalRow> = {}): GoalRow => ({
  id: "g1",
  name: "ทริปญี่ปุ่น",
  target: "60000.00",
  monthly: "5000.00",
  startDate: "2026-11-01",
  targetDate: null,
  isActive: true,
  ...over,
});
const contribution = (over: Partial<ContributionRow>): ContributionRow => ({
  id: "c1",
  goalId: "g1",
  date: "2026-11-10",
  amount: "15000.00",
  status: "actual",
  dirty: false,
  ...over,
});
const one = (g: GoalRow, c: ContributionRow[]) =>
  buildGoalViews([g], c, "2026-11-19")[0]!;

describe("buildGoalViews", () => {
  it("progress, months to go and the estimated date", () => {
    expect(one(goal(), [contribution({})])).toMatchObject({
      saved: "15000.00",
      percent: "25.00",
      monthsToGoal: 9,
      estimatedDate: "2027-08-19",
    });
  });

  it("planned contributions do not count", () => {
    expect(
      one(goal(), [
        contribution({}),
        contribution({ id: "c2", status: "planned", amount: "5000.00" }),
      ]).saved,
    ).toBe("15000.00");
  });

  it("a contribution made offline counts at once", () => {
    expect(
      one(goal(), [
        contribution({}),
        contribution({ id: "c2", amount: "2000.00", dirty: true }),
      ]).saved,
    ).toBe("17000.00");
  });

  it("a reached goal is capped at 100% and has nothing left to wait for", () => {
    expect(one(goal(), [contribution({ amount: "61000.00" })])).toMatchObject({
      percent: "100.00",
      monthsToGoal: 0,
      estimatedDate: "2026-11-19",
    });
  });

  it("without a monthly amount there is no estimate", () => {
    expect(one(goal({ monthly: "0.00" }), [contribution({})])).toMatchObject({
      monthsToGoal: null,
      estimatedDate: null,
    });
  });

  it("lists contributions newest first and active goals first", () => {
    const views = buildGoalViews(
      [
        goal({ id: "a", name: "ก", isActive: false }),
        goal({ id: "b", name: "ข" }),
      ],
      [
        contribution({ id: "old", goalId: "b", date: "2026-10-01" }),
        contribution({ id: "new", goalId: "b", date: "2026-11-01" }),
      ],
      "2026-11-19",
    );

    expect(views.map((v) => v.id)).toEqual(["b", "a"]);
    expect(views[0]?.contributions.map((c) => c.id)).toEqual(["new", "old"]);
  });
});
