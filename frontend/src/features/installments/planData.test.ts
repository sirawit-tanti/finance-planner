import { describe, expect, it } from "vitest";
import {
  buildPlanViews,
  parseItem,
  parsePlan,
  type ItemRow,
  type PlanRow,
} from "./planData";

function plan(over: Partial<PlanRow>): PlanRow {
  return {
    id: "p1",
    name: "ผ่อนโทรศัพท์",
    method: "flat",
    rate: "12.000000",
    price: "30000.00",
    financed: "30000.00",
    termCount: 12,
    frequency: "monthly",
    funding: "account",
    cardId: null,
    accountId: "a1",
    status: "active",
    totalInterest: "3600.00",
    totalPayable: "33600.00",
    ...over,
  };
}

function item(no: number, over: Partial<ItemRow> = {}): ItemRow {
  return {
    id: `i${no}`,
    planId: "p1",
    no,
    dueDate: `2026-${String(11 + no).padStart(2, "0")}-10`,
    principal: "2500.00",
    interest: "300.00",
    fee: "0.00",
    total: "2800.00",
    status: "pending",
    paidDate: null,
    ...over,
  };
}

describe("buildPlanViews", () => {
  it("sums what is left from the pending rows only", () => {
    const [view] = buildPlanViews(
      [plan({})],
      [item(1, { status: "paid", paidDate: "2026-11-10" }), item(2), item(3)],
      "2026-11-19",
    );

    expect(view).toMatchObject({
      pendingCount: 2,
      paidCount: 1,
      remainingTotal: "5600.00",
      remainingInterest: "600.00",
    });
    expect(view?.nextDue?.no).toBe(2);
    expect(view?.items.map((i) => i.no)).toEqual([1, 2, 3]);
  });

  it("counts overdue rows, and an upfront fee row is not an installment", () => {
    const [view] = buildPlanViews(
      [plan({})],
      [
        item(0, {
          principal: "0.00",
          interest: "0.00",
          fee: "600.00",
          total: "600.00",
          dueDate: "2026-10-01",
        }),
        item(1, { dueDate: "2026-11-10" }),
        item(2, { dueDate: "2026-12-10" }),
      ],
      "2026-11-19",
    );

    expect(view).toMatchObject({
      pendingCount: 2,
      overdueCount: 2,
      remainingTotal: "6200.00",
    });
  });

  it("lists active plans first", () => {
    const views = buildPlanViews(
      [
        plan({ id: "a", name: "ก", status: "completed" }),
        plan({ id: "b", name: "ข", status: "active" }),
        plan({ id: "c", name: "ค", status: "cancelled" }),
      ],
      [],
      "2026-11-19",
    );

    expect(views.map((v) => v.id)).toEqual(["b", "a", "c"]);
  });
});

describe("parsing", () => {
  it("reads a plan and a row from mirror data, with the null fields defaulted", () => {
    expect(
      parsePlan({
        id: "p1",
        name: "x",
        interest_method: "zero",
        annual_rate_percent: "0.000000",
        price: "1.00",
        financed_amount: "1.00",
        term_count: 3,
        frequency: "monthly",
        funding_type: "account",
        status: "active",
        total_interest: "0.00",
        total_payable: "1.00",
      }),
    ).toMatchObject({ cardId: null, termCount: 3 });
    expect(
      parseItem({
        id: "i1",
        plan_id: "p1",
        installment_no: 1,
        due_date: "2026-12-10",
        principal_part: "1.00",
        interest_part: "0.00",
        fee_part: "0.00",
        total_due: "1.00",
        status: "pending",
      }),
    ).toMatchObject({ paidDate: null, no: 1 });
    expect(parsePlan({ id: "x" })).toBeNull();
  });
});
