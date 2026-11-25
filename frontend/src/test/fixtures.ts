import { jsonResponse, testUser } from "./mockApi";

type Direction = "in" | "out" | "reserve";

function ev(
  date: string,
  label: string,
  kind: string,
  direction: Direction,
  amount: string,
  breakdown: { principal: string; interest: string; fee: string } | null = null,
) {
  return {
    date,
    label,
    kind,
    direction,
    amount,
    source_type: null as string | null,
    source_id: null as string | null,
    principal: breakdown?.principal ?? null,
    interest: breakdown?.interest ?? null,
    fee: breakdown?.fee ?? null,
  };
}

function month(over: Record<string, unknown>) {
  return {
    key: "2026-11",
    start: "2026-11-01",
    end: "2026-11-30",
    is_partial: false,
    opening_cash: "0.00",
    income_recurring: "0.00",
    income_planned: "0.00",
    expense_recurring: "0.00",
    expense_planned: "0.00",
    expense_general: "0.00",
    card_payments: "0.00",
    installments_total: "0.00",
    installment_principal: "0.00",
    installment_interest: "0.00",
    installment_fees: "0.00",
    savings_reserved: "0.00",
    total_in: "0.00",
    total_out: "0.00",
    closing_cash: "0.00",
    min_balance: "0.00",
    min_balance_date: "2026-11-01",
    reserved_cumulative: "0.00",
    free_cash: "0.00",
    risk: "ok",
    events: [] as ReturnType<typeof ev>[],
    ...over,
  };
}

/** Three months: Nov (partial, below the emergency fund), Dec (installment + savings), Jan. */
export function forecastFixture() {
  return {
    from: "2026-11-19",
    to: "2027-01-31",
    horizon_months: 3,
    generated_at: "2026-11-19T05:00:00+00:00",
    data_version: 5,
    opening_cash: "10000.00",
    emergency_fund: "3000.00",
    summary: {
      final_closing: "70100.00",
      lowest_balance: "2300.00",
      risk_months: ["2026-11"],
      total_installments: "2800.00",
      total_interest: "300.00",
      closing_after: { "1": "29300.00", "3": "70100.00" },
      recommended_monthly_saving: "16500.00",
    },
    months: [
      month({
        key: "2026-11",
        start: "2026-11-01",
        end: "2026-11-30",
        is_partial: true,
        opening_cash: "10000.00",
        income_recurring: "32000.00",
        expense_recurring: "7700.00",
        card_payments: "5000.00",
        total_in: "32000.00",
        total_out: "12700.00",
        closing_cash: "29300.00",
        min_balance: "2300.00",
        min_balance_date: "2026-11-20",
        free_cash: "26300.00",
        risk: "below_reserve",
        events: [
          ev(
            "2026-11-20",
            "ค่าผ่อนบ้าน",
            "expense_recurring",
            "out",
            "7700.00",
          ),
          ev("2026-11-25", "เงินเดือน", "income_recurring", "in", "32000.00"),
          ev("2026-11-25", "ชำระบัตร A", "card_payment", "out", "5000.00"),
        ],
      }),
      month({
        key: "2026-12",
        start: "2026-12-01",
        end: "2026-12-31",
        opening_cash: "29300.00",
        income_recurring: "32000.00",
        expense_recurring: "7700.00",
        card_payments: "5000.00",
        installments_total: "2800.00",
        installment_principal: "2500.00",
        installment_interest: "300.00",
        savings_reserved: "5000.00",
        total_in: "32000.00",
        total_out: "15500.00",
        closing_cash: "45800.00",
        min_balance: "18800.00",
        min_balance_date: "2026-12-20",
        reserved_cumulative: "5000.00",
        free_cash: "37800.00",
        events: [
          ev(
            "2026-12-01",
            "ออม: ทริปญี่ปุ่น",
            "savings_reserve",
            "reserve",
            "5000.00",
          ),
          ev(
            "2026-12-10",
            "ผ่อนโทรศัพท์ งวด 1",
            "installment",
            "out",
            "2800.00",
            { principal: "2500.00", interest: "300.00", fee: "0.00" },
          ),
          ev(
            "2026-12-20",
            "ค่าผ่อนบ้าน",
            "expense_recurring",
            "out",
            "7700.00",
          ),
          ev("2026-12-25", "เงินเดือน", "income_recurring", "in", "32000.00"),
          ev("2026-12-25", "ชำระบัตร A", "card_payment", "out", "5000.00"),
        ],
      }),
      month({
        key: "2027-01",
        start: "2027-01-01",
        end: "2027-01-31",
        opening_cash: "45800.00",
        income_recurring: "32000.00",
        expense_recurring: "7700.00",
        total_in: "32000.00",
        total_out: "7700.00",
        closing_cash: "70100.00",
        min_balance: "38100.00",
        min_balance_date: "2027-01-20",
        reserved_cumulative: "5000.00",
        free_cash: "62100.00",
        events: [
          ev(
            "2027-01-20",
            "ค่าผ่อนบ้าน",
            "expense_recurring",
            "out",
            "7700.00",
          ),
          ev("2027-01-25", "เงินเดือน", "income_recurring", "in", "32000.00"),
        ],
      }),
    ],
  };
}

export function dashboardFixture() {
  return {
    as_of: "2026-11-19",
    cash_now: "10000.00",
    emergency_fund: "3000.00",
    free_to_spend: "-700.00",
    month: {
      key: "2026-11",
      start: "2026-11-01",
      end: "2026-11-30",
      is_partial: true,
      income: "32000.00",
      expense_recurring: "7700.00",
      expense_general: "4500.00",
      card_payments: "5000.00",
      installments: "2800.00",
      savings_reserved: "1000.00",
      total_in: "32000.00",
      total_out: "20000.00",
      closing_cash: "22000.00",
      min_balance: "2300.00",
      risk: "below_reserve",
    },
    obligations_before_next_income: {
      amount: "7700.00",
      until: "2026-11-25",
      next_income_date: "2026-11-25",
    },
    cards: [
      {
        id: "c1",
        name: "บัตร A",
        bank: "KBank",
        credit_limit: "50000.00",
        issued: {
          statement_id: "s1",
          statement_date: "2026-11-05",
          due_date: "2026-11-25",
          statement_amount: "5000.00",
          outstanding: "5000.00",
          min_payment: "300.00",
          status: "unpaid",
          is_overdue: false,
        },
        open: { fresh_amount: "1200.00", due_date: "2026-12-25" },
        total_owed: "6200.00",
        available_credit: "43800.00",
      },
    ],
    installments: {
      active_count: 1,
      remaining_total: "33600.00",
      debt_free_date: "2027-11-10",
      items: [
        {
          id: "p1",
          name: "ผ่อนโทรศัพท์",
          funding_type: "account",
          remaining_installments: 12,
          remaining_principal: "30000.00",
          remaining_interest: "3600.00",
          remaining_total: "33600.00",
          next_due_date: "2026-12-10",
          next_amount: "2800.00",
        },
      ],
    },
    savings: {
      recommended_monthly: "16500.00",
      goals: [
        {
          id: "g1",
          name: "ทริปญี่ปุ่น",
          target_amount: "60000.00",
          saved_amount: "15000.00",
          progress_percent: "25.00",
          months_to_goal: 9,
        },
      ],
    },
    forecast: {
      closing_after: { "1": "22000.00", "3": "70100.00" },
      lowest_balance: "2300.00",
      risk_months: ["2026-11"],
    },
  };
}

/** Answers every endpoint the pages use. Tests override single URLs by wrapping it. */
export function defaultApi(url: string): Response {
  if (url.includes("/api/auth/me")) return jsonResponse({ user: testUser });
  if (url.includes("/api/dashboard"))
    return jsonResponse({ data: dashboardFixture() });
  if (url.includes("/api/forecast"))
    return jsonResponse({ data: forecastFixture(), cached: false });

  return jsonResponse({ message: "not found" }, 404);
}

/** Everything fails like a dropped connection, except the sign-in check. */
export function offlineApi(url: string): Response {
  if (url.includes("/api/auth/me")) return jsonResponse({ user: testUser });

  throw new TypeError("Failed to fetch");
}
