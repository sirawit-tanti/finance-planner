export function reportFixture() {
  const month = (m: string, over: Record<string, string>) => ({
    month: m,
    income: "0.00",
    spending: "0.00",
    net: "0.00",
    installment_interest: "0.00",
    card_interest: "0.00",
    savings_added: "0.00",
    cash_expense: "0.00",
    card_payments: "0.00",
    installment_payments: "0.00",
    cash_out: "0.00",
    cash_net: "0.00",
    ...over,
  });
  const totals = {
    income: "32000.00",
    spending: "1900.00",
    net: "30100.00",
    installment_interest: "0.00",
    card_interest: "0.00",
    savings_added: "5000.00",
    cash_expense: "1100.00",
    card_payments: "0.00",
    installment_payments: "0.00",
    cash_out: "1100.00",
    cash_net: "30900.00",
  };

  return {
    range: {
      from: "2026-10",
      to: "2026-11",
      months: ["2026-10", "2026-11"],
      previous_from: "2026-08",
      previous_to: "2026-09",
    },
    monthly: {
      rows: [
        month("2026-10", {
          spending: "500.00",
          net: "-500.00",
          cash_expense: "500.00",
          cash_out: "500.00",
          cash_net: "-500.00",
        }),
        month("2026-11", {
          income: "32000.00",
          spending: "1400.00",
          net: "30600.00",
          savings_added: "5000.00",
          cash_expense: "600.00",
          cash_out: "600.00",
          cash_net: "31400.00",
        }),
      ],
      totals,
    },
    categories: {
      total: "1900.00",
      items: [
        {
          category_id: "c1",
          name: "อาหาร",
          amount: "1100.00",
          percent: "57.89",
        },
        {
          category_id: "c2",
          name: "เดินทาง",
          amount: "800.00",
          percent: "42.11",
        },
      ],
    },
    debt: {
      cards: [
        {
          id: "k1",
          name: "บัตร A",
          bank: "KBank",
          credit_limit: "50000.00",
          total_owed: "700.00",
          utilization_percent: "1.40",
        },
      ],
      installments: {
        remaining_principal: "27500.00",
        remaining_interest: "3300.00",
        remaining_fees: "0.00",
        interest_paid: "300.00",
        plans: [
          {
            id: "p1",
            name: "ผ่อนโทรศัพท์",
            status: "active",
            remaining_installments: 11,
            paid_installments: 1,
            remaining_principal: "27500.00",
            remaining_interest: "3300.00",
            remaining_fees: "0.00",
            interest_paid: "300.00",
          },
        ],
      },
      projection: [
        { month: "2026-11", remaining_principal: "27500.00" },
        { month: "2026-12", remaining_principal: "27500.00" },
        { month: "2027-01", remaining_principal: "25000.00" },
      ],
    },
    savings: {
      goals: [
        {
          id: "g1",
          name: "ทริปญี่ปุ่น",
          target_amount: "60000.00",
          saved_amount: "20000.00",
          percent: "33.33",
        },
      ],
      monthly: [
        { month: "2026-10", added: "15000.00", cumulative: "15000.00" },
        { month: "2026-11", added: "5000.00", cumulative: "20000.00" },
      ],
    },
    comparison: {
      current: { income: "32000.00", spending: "1900.00", net: "30100.00" },
      previous: { income: "0.00", spending: "0.00", net: "0.00" },
      delta: { income: "32000.00", spending: "1900.00", net: "30100.00" },
    },
  };
}
