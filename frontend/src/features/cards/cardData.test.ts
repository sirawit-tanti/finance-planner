import { describe, expect, it } from "vitest";
import {
  buildStatementViews,
  parsePayment,
  parseStatement,
  type PaymentItem,
  type StatementRow,
} from "./cardData";

const TODAY = "2026-11-19";

function statement(over: Partial<StatementRow>): StatementRow {
  return {
    id: "s1",
    cardId: "k1",
    cycleStart: "2026-10-06",
    statementDate: "2026-11-05",
    dueDate: "2026-11-25",
    amount: "1000.00",
    paid: "0.00",
    minPayment: "0.00",
    interest: "0.00",
    fees: "0.00",
    ...over,
  };
}

function payment(over: Partial<PaymentItem>): PaymentItem {
  return {
    id: "p1",
    statementId: "s1",
    accountId: "a1",
    date: "2026-11-10",
    amount: "200.00",
    note: null,
    dirty: false,
    deleted: false,
    ...over,
  };
}

const one = (s: StatementRow, p: PaymentItem[] = [], today = TODAY) =>
  buildStatementViews([s], p, today)[0]!;

describe("buildStatementViews", () => {
  it("an untouched statement is unpaid and payable", () => {
    expect(one(statement({}))).toMatchObject({
      effectivePaid: "0.00",
      outstanding: "1000.00",
      status: "unpaid",
      payable: true,
      pendingCount: 0,
    });
  });

  it("a payment made offline reduces the balance at once", () => {
    const view = one(statement({ paid: "200.00" }), [
      payment({ amount: "200.00" }),
      payment({ id: "p2", amount: "300.00", dirty: true }),
    ]);

    expect(view).toMatchObject({
      effectivePaid: "500.00",
      outstanding: "500.00",
      status: "partial",
      pendingCount: 1,
    });
    expect(view.payments).toHaveLength(2);
  });

  it("a deletion made offline puts the amount back and hides the payment", () => {
    const view = one(statement({ paid: "200.00" }), [
      payment({ amount: "200.00", dirty: true, deleted: true }),
    ]);

    expect(view).toMatchObject({
      effectivePaid: "0.00",
      outstanding: "1000.00",
      status: "unpaid",
      pendingCount: 1,
    });
    expect(view.payments).toHaveLength(0);
  });

  it("a fully paid statement owes nothing and is not payable", () => {
    expect(one(statement({ paid: "1000.00" }))).toMatchObject({
      outstanding: "0.00",
      status: "paid",
      payable: false,
    });
  });

  it("never shows a negative balance", () => {
    expect(one(statement({ amount: "100.00", paid: "150.00" }))).toMatchObject({
      outstanding: "0.00",
      status: "paid",
    });
  });

  it("only the latest issued bill of a card is payable; an older one with a balance was carried forward", () => {
    const views = buildStatementViews(
      [
        statement({
          id: "oct",
          statementDate: "2026-10-05",
          dueDate: "2026-10-25",
          amount: "500.00",
        }),
        statement({
          id: "nov",
          statementDate: "2026-11-05",
          amount: "1500.00",
        }),
        statement({
          id: "dec",
          statementDate: "2026-12-05",
          dueDate: "2026-12-25",
          amount: "200.00",
        }),
      ],
      [],
      TODAY,
    );

    expect(views.map((v) => v.id)).toEqual(["dec", "nov", "oct"]);
    const by = (id: string) => views.find((v) => v.id === id)!;
    expect(by("nov")).toMatchObject({
      issued: true,
      payable: true,
      carriedForward: false,
    });
    expect(by("oct")).toMatchObject({
      issued: true,
      payable: false,
      carriedForward: true,
    });
    expect(by("dec")).toMatchObject({
      issued: false,
      payable: false,
      carriedForward: false,
    });
  });

  it("keeps cards apart", () => {
    const views = buildStatementViews(
      [
        statement({ id: "a", cardId: "k1" }),
        statement({ id: "b", cardId: "k2" }),
      ],
      [],
      TODAY,
    );

    expect(views.every((v) => v.payable)).toBe(true);
  });

  it("overdue only after the due date and only while something is owed", () => {
    expect(one(statement({}), [], "2026-11-25").isOverdue).toBe(false);
    expect(one(statement({}), [], "2026-11-26").isOverdue).toBe(true);
    expect(
      one(statement({ paid: "1000.00" }), [], "2026-11-26").isOverdue,
    ).toBe(false);
  });
});

describe("parsing", () => {
  it("reads a statement and a payment from mirror data", () => {
    expect(
      parseStatement({
        id: "s1",
        credit_card_id: "k1",
        cycle_start: "2026-10-06",
        statement_date: "2026-11-05",
        due_date: "2026-11-25",
        statement_amount: "1000.00",
        paid_amount: "0.00",
        min_payment: "300.00",
        interest_charged: "0.00",
        fees_charged: "0.00",
      }),
    ).toMatchObject({ cardId: "k1", amount: "1000.00", minPayment: "300.00" });
    expect(
      parsePayment({
        id: "p1",
        statement_id: "s1",
        payment_date: "2026-11-10",
        amount: "200.00",
      }),
    ).toMatchObject({ accountId: null, note: null });
    expect(parseStatement({ id: "x" })).toBeNull();
  });
});
